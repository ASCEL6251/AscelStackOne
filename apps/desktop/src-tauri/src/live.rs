use reqwest::{Client, Method, Response, Url};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tauri::{AppHandle, State};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::Mutex;

type AppResult<T> = Result<T, &'static str>;

struct Handoff {
    id: String,
    verifier: String,
}

#[derive(Default)]
pub struct LiveState {
    pending: Option<Handoff>,
    session: Option<String>,
}

pub type Live = Mutex<LiveState>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Challenge {
    challenge_id: String,
    browser_url: String,
}

#[derive(Deserialize)]
struct Exchange {
    status: String,
    token: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoginStarted {
    code: String,
}

fn random_key() -> AppResult<String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|_| "secure_random_unavailable")?;
    Ok(hex::encode(bytes))
}

fn device_key(api_origin: &Url) -> AppResult<String> {
    if !cfg!(any(target_os = "macos", target_os = "windows")) {
        return Err("platform_unsupported");
    }
    let account = api_origin.origin().ascii_serialization();
    let entry = keyring::Entry::new("com.ascelstack.one.device", &account)
        .map_err(|_| "credential_store_unavailable")?;
    match entry.get_password() {
        Ok(secret) if secret.len() == 64 && secret.bytes().all(|byte| byte.is_ascii_hexdigit()) => {
            Ok(secret)
        }
        Err(keyring::Error::NoEntry) => {
            let secret = random_key()?;
            entry
                .set_password(&secret)
                .map_err(|_| "credential_store_unavailable")?;
            Ok(secret)
        }
        _ => Err("credential_store_unavailable"),
    }
}

fn origin() -> AppResult<Url> {
    let configured = option_env!("ASCELSTACK_API_ORIGIN").ok_or("not_configured")?;
    let url = Url::parse(configured).map_err(|_| "not_configured")?;
    let local = cfg!(debug_assertions)
        && url.scheme() == "http"
        && matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    if (url.scheme() == "https" || local) && url.origin().ascii_serialization() == configured {
        Ok(url)
    } else {
        Err("not_configured")
    }
}

fn client() -> AppResult<Client> {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(12))
        .build()
        .map_err(|_| "network_unavailable")
}

async fn api(
    method: Method,
    path: &str,
    query: Option<(&str, &str)>,
    token: Option<&str>,
    body: Option<Value>,
) -> AppResult<Response> {
    let mut url = origin()?.join(path).map_err(|_| "not_configured")?;
    if let Some((key, value)) = query {
        url.query_pairs_mut().append_pair(key, value);
    }
    let mut request = client()?.request(method, url);
    if let Some(token) = token {
        request = request.bearer_auth(token);
    }
    if let Some(body) = body {
        request = request.json(&body);
    }
    request.send().await.map_err(|_| "network_unavailable")
}

fn require_success(response: Response) -> AppResult<Response> {
    match response.status().as_u16() {
        status if (200..300).contains(&status) => Ok(response),
        400 => Err("invalid_input"),
        401 => Err("sign_in_required"),
        403 => Err("permission_denied"),
        404 => Err("not_found"),
        409 => Err("conflict"),
        410 => Err("expired"),
        422 => Err("unknown_staff"),
        429 => Err("rate_limited"),
        _ => Err("service_unavailable"),
    }
}

#[tauri::command]
pub fn live_available() -> bool {
    origin().is_ok()
}

#[tauri::command]
pub async fn live_begin(
    app: AppHandle,
    state: State<'_, Live>,
    label: String,
) -> AppResult<LoginStarted> {
    let mut state = state.lock().await;
    if state.session.is_some() {
        return Err("already_signed_in");
    }
    state.pending = None;
    let origin = origin()?;
    let platform = match std::env::consts::OS {
        "macos" => "macos",
        "windows" => "windows",
        _ => return Err("platform_unsupported"),
    };
    let credential_origin = origin.clone();
    let device_key = tauri::async_runtime::spawn_blocking(move || device_key(&credential_origin))
        .await
        .map_err(|_| "credential_store_unavailable")??;
    let verifier = random_key()?;
    let verifier_hash = hex::encode(Sha256::digest(verifier.as_bytes()));
    let response = api(Method::POST, "/v1/desktop/challenges", None, None, Some(json!({
        "deviceKey": device_key, "verifierHash": verifier_hash, "platform": platform, "label": label,
    }))).await?;
    let challenge: Challenge = require_success(response)?
        .json()
        .await
        .map_err(|_| "service_unavailable")?;
    let browser_url = Url::parse(&challenge.browser_url).map_err(|_| "service_unavailable")?;
    let parameters: Vec<_> = browser_url.query_pairs().collect();
    if browser_url.origin() != origin.origin()
        || !browser_url.username().is_empty()
        || browser_url.password().is_some()
        || browser_url.path() != "/desktop/authorize"
        || browser_url.fragment().is_some()
        || parameters.len() != 1
        || parameters[0].0 != "challenge"
        || parameters[0].1 != challenge.challenge_id.as_str()
    {
        return Err("service_unavailable");
    }
    app.opener()
        .open_url(browser_url.as_str(), None::<&str>)
        .map_err(|_| "browser_unavailable")?;
    let code = challenge
        .challenge_id
        .chars()
        .take(8)
        .collect::<String>()
        .to_ascii_uppercase();
    state.pending = Some(Handoff {
        id: challenge.challenge_id,
        verifier,
    });
    Ok(LoginStarted { code })
}

#[tauri::command]
pub async fn live_poll(state: State<'_, Live>) -> AppResult<Value> {
    let mut state = state.lock().await;
    let handoff = state.pending.as_ref().ok_or("sign_in_required")?;
    let response = api(
        Method::POST,
        "/v1/desktop/exchange",
        None,
        None,
        Some(json!({
            "challengeId": handoff.id, "verifier": handoff.verifier,
        })),
    )
    .await?;
    let exchange: Exchange = require_success(response)?
        .json()
        .await
        .map_err(|_| "service_unavailable")?;
    match exchange.status.as_str() {
        "waiting" | "approval_required" => Ok(json!({ "status": exchange.status })),
        "ready" => {
            state.pending = None;
            state.session = Some(exchange.token.ok_or("service_unavailable")?);
            Ok(json!({ "status": "ready" }))
        }
        _ => Err("service_unavailable"),
    }
}

async fn request_with_session(
    state: State<'_, Live>,
    method: Method,
    path: &str,
    query: Option<(&str, &str)>,
    body: Option<Value>,
) -> AppResult<Value> {
    let mut state = state.lock().await;
    let token = state.session.as_deref().ok_or("sign_in_required")?;
    let response = api(method, path, query, Some(token), body).await?;
    if response.status().as_u16() == 401 {
        state.session = None;
    }
    let response = require_success(response)?;
    if response.status().as_u16() == 204 {
        return Ok(Value::Null);
    }
    response.json().await.map_err(|_| "service_unavailable")
}

#[tauri::command]
pub async fn live_member(state: State<'_, Live>) -> AppResult<Value> {
    request_with_session(state, Method::GET, "/v1/session", None, None).await
}

#[tauri::command]
pub async fn live_projects(state: State<'_, Live>, cursor: Option<String>) -> AppResult<Value> {
    request_with_session(
        state,
        Method::GET,
        "/v1/projects",
        cursor.as_deref().map(|value| ("cursor", value)),
        None,
    )
    .await
}

#[tauri::command]
pub async fn live_create_project(state: State<'_, Live>, project: Value) -> AppResult<Value> {
    request_with_session(state, Method::POST, "/v1/projects", None, Some(project)).await
}

#[tauri::command]
pub async fn live_devices(state: State<'_, Live>) -> AppResult<Value> {
    request_with_session(state, Method::GET, "/v1/devices", None, None).await
}

fn record_id(id: &str) -> AppResult<&str> {
    if id.len() == 36
        && id
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() || byte == b'-')
    {
        Ok(id)
    } else {
        Err("invalid_input")
    }
}

#[tauri::command]
pub async fn live_assignments(state: State<'_, Live>, project_id: String) -> AppResult<Value> {
    let path = format!("/v1/projects/{}/assignments", record_id(&project_id)?);
    request_with_session(state, Method::GET, &path, None, None).await
}

#[tauri::command]
pub async fn live_assign(
    state: State<'_, Live>,
    project_id: String,
    email: String,
) -> AppResult<Value> {
    let path = format!("/v1/projects/{}/assignments", record_id(&project_id)?);
    request_with_session(
        state,
        Method::POST,
        &path,
        None,
        Some(json!({ "email": email })),
    )
    .await
}

#[tauri::command]
pub async fn live_unassign(
    state: State<'_, Live>,
    project_id: String,
    member_id: String,
) -> AppResult<Value> {
    let path = format!(
        "/v1/projects/{}/assignments/{}",
        record_id(&project_id)?,
        record_id(&member_id)?
    );
    request_with_session(state, Method::DELETE, &path, None, None).await
}

#[tauri::command]
pub async fn live_set_device(
    state: State<'_, Live>,
    device_id: String,
    status: String,
) -> AppResult<Value> {
    let device_id = record_id(&device_id)?;
    if !matches!(status.as_str(), "approved" | "revoked") {
        return Err("invalid_input");
    }
    request_with_session(
        state,
        Method::PATCH,
        &format!("/v1/devices/{device_id}"),
        None,
        Some(json!({ "status": status })),
    )
    .await
}

/// Workspace endpoints the interface may call. Anything else is refused before a request leaves the app.
fn workspace_path(path: &str) -> AppResult<&str> {
    let segments: Vec<&str> = path.strip_prefix("/v1/").ok_or("invalid_input")?.split('/').collect();
    let resource = |value: &str| {
        !value.is_empty() && value.len() <= 40 && value.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
    };
    let id = |value: &str| record_id(value).is_ok();
    let allowed = match segments.as_slice() {
        ["dashboard"] | ["members"] | ["permissions"] | ["audit"] => true,
        ["r", name] => resource(name),
        ["r", name, record] => resource(name) && id(record),
        ["members", member] => id(member),
        ["approvals", approval, "decision"] => id(approval),
        _ => false,
    };
    if allowed && path.len() <= 160 {
        Ok(path)
    } else {
        Err("invalid_input")
    }
}

/// Generic, allowlisted workspace request. The session token never leaves Rust.
#[tauri::command]
pub async fn live_call(
    state: State<'_, Live>,
    method: String,
    path: String,
    query: Option<Vec<(String, String)>>,
    body: Option<Value>,
) -> AppResult<Value> {
    let method = match method.as_str() {
        "GET" => Method::GET,
        "POST" => Method::POST,
        "PATCH" => Method::PATCH,
        "PUT" => Method::PUT,
        "DELETE" => Method::DELETE,
        _ => return Err("invalid_input"),
    };
    let path = workspace_path(&path)?;
    let query = query.unwrap_or_default();
    if query.len() > 3
        || query.iter().any(|(key, value)| {
            !matches!(key.as_str(), "cursor" | "q" | "rev") || value.len() > 256
        })
    {
        return Err("invalid_input");
    }
    let mut state = state.lock().await;
    let token = state.session.as_deref().ok_or("sign_in_required")?;
    let mut url = origin()?.join(path).map_err(|_| "not_configured")?;
    if !query.is_empty() {
        let mut pairs = url.query_pairs_mut();
        for (key, value) in &query {
            pairs.append_pair(key, value);
        }
    }
    let mut request = client()?.request(method, url).bearer_auth(token);
    if let Some(body) = body {
        request = request.json(&body);
    }
    let response = request.send().await.map_err(|_| "network_unavailable")?;
    let status = response.status().as_u16();
    if status == 401 {
        state.session = None;
    }
    match status {
        204 => Ok(Value::Null),
        200..=299 => response.json().await.map_err(|_| "service_unavailable"),
        422 => {
            let reason = response
                .json::<Value>()
                .await
                .ok()
                .and_then(|value| value.get("reason").and_then(Value::as_str).map(str::to_owned));
            Err(match reason.as_deref() {
                Some("invalid_items") => "invalid_items",
                Some("quotation_locked") => "quotation_locked",
                Some("invoice_locked") => "invoice_locked",
                Some("invoice_not_issued") => "invoice_not_issued",
                Some("expense_locked") => "expense_locked",
                Some("record_in_use") => "record_in_use",
                Some("permission_not_allowed") => "permission_not_allowed",
                _ => "invalid_input",
            })
        }
        _ => require_success(response).map(|_| Value::Null),
    }
}

#[tauri::command]
pub async fn live_sign_out(state: State<'_, Live>) -> AppResult<()> {
    let mut state = state.lock().await;
    state.pending = None;
    if let Some(token) = state.session.take() {
        let response = api(Method::DELETE, "/v1/session", None, Some(&token), None).await?;
        require_success(response)?;
    }
    Ok(())
}
