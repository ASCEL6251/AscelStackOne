use chrono::NaiveDate;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{fs, fs::File, path::Path, sync::Mutex, time::Duration};
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

type Result<T> = std::result::Result<T, &'static str>;

struct Workspace {
    connection: Connection,
    _lock: File,
}

#[derive(Default)]
pub struct LocalStore(Mutex<Option<Workspace>>);

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
pub struct ProjectFields {
    name: String,
    team: String,
    status: String,
    due_date: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Project {
    id: String,
    #[serde(flatten)]
    fields: ProjectFields,
    revision: i64,
}

#[derive(Debug, Deserialize)]
pub struct ProjectChange {
    id: String,
    #[serde(flatten)]
    fields: ProjectFields,
    revision: Option<i64>,
}

const PROJECT_COLUMNS: &str = "id, name, team, status, due_date, revision";

fn project_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        fields: ProjectFields {
            name: row.get(1)?,
            team: row.get(2)?,
            status: row.get(3)?,
            due_date: row.get(4)?,
        },
        revision: row.get(5)?,
    })
}

fn open_database(path: &Path, key: &str) -> Result<Connection> {
    let db = Connection::open(path).map_err(|_| "local_storage_unavailable")?;
    db.pragma_update(None, "key", format!("x'{key}'"))
        .map_err(|_| "local_storage_unavailable")?;
    db.pragma_query_value(None, "cipher_version", |row| row.get::<_, String>(0))
        .map_err(|_| "local_storage_unavailable")?;
    db.busy_timeout(Duration::from_secs(3))
        .map_err(|_| "local_storage_unavailable")?;
    let version: i64 = db
        .pragma_query_value(None, "user_version", |row| row.get(0))
        .map_err(|_| "local_storage_unavailable")?;
    match version {
        0 => db.execute_batch(
            "BEGIN IMMEDIATE;
            CREATE TABLE projects (
                id TEXT PRIMARY KEY NOT NULL,
                name TEXT NOT NULL,
                team TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('Planned', 'In progress', 'In review', 'Completed')),
                due_date TEXT,
                revision INTEGER NOT NULL DEFAULT 1,
                updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
            ) STRICT;
            CREATE INDEX projects_recent ON projects (updated_at DESC, id DESC);
            PRAGMA user_version = 1;
            COMMIT;",
        ).map_err(|_| "local_storage_unavailable")?,
        1 => {}
        _ => return Err("local_workspace_newer"),
    }
    Ok(db)
}

fn storage_key(path: &Path) -> Result<String> {
    let entry = keyring::Entry::new("com.ascelstack.one.local-storage", "workspace-v1")
        .map_err(|_| "credential_store_unavailable")?;
    match entry.get_password() {
        Ok(key) if key.len() == 64 && key.bytes().all(|b| b.is_ascii_hexdigit()) => Ok(key),
        Err(keyring::Error::NoEntry) if !path.exists() => {
            let mut bytes = [0u8; 32];
            getrandom::fill(&mut bytes).map_err(|_| "secure_random_unavailable")?;
            let key = hex::encode(bytes);
            entry
                .set_password(&key)
                .map_err(|_| "credential_store_unavailable")?;
            Ok(key)
        }
        _ => Err("credential_store_unavailable"),
    }
}

fn with_workspace<T>(store: &LocalStore, work: impl FnOnce(&Connection) -> Result<T>) -> Result<T> {
    let state = store.0.lock().map_err(|_| "local_storage_unavailable")?;
    let workspace = state.as_ref().ok_or("local_workspace_closed")?;
    work(&workspace.connection)
}

fn all_projects(db: &Connection) -> Result<Vec<Project>> {
    let query = format!("SELECT {PROJECT_COLUMNS} FROM projects ORDER BY updated_at DESC, id DESC");
    let mut statement = db
        .prepare(&query)
        .map_err(|_| "local_storage_unavailable")?;
    let rows = statement
        .query_map([], project_row)
        .map_err(|_| "local_storage_unavailable")?;
    rows.collect::<rusqlite::Result<_>>()
        .map_err(|_| "local_storage_unavailable")
}

fn save_project(db: &Connection, mut change: ProjectChange) -> Result<Project> {
    let fields = &mut change.fields;
    fields.name = fields.name.trim().to_owned();
    fields.team = fields.team.trim().to_owned();
    if Uuid::parse_str(&change.id).is_err()
        || !(1..=120).contains(&fields.name.chars().count())
        || !(1..=80).contains(&fields.team.chars().count())
        || !matches!(
            fields.status.as_str(),
            "Planned" | "In progress" | "In review" | "Completed"
        )
        || fields.due_date.as_deref().is_some_and(|date| {
            date.len() != 10
                || NaiveDate::parse_from_str(date, "%Y-%m-%d")
                    .map_or(true, |parsed| parsed.to_string() != date)
        })
        || change.revision.is_some_and(|revision| revision < 1)
    {
        return Err("invalid_input");
    }
    let saved = match change.revision {
        Some(revision) => db.query_row(
            &format!(
                "UPDATE projects SET name=?2, team=?3, status=?4, due_date=?5,
                    revision=revision+1, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                 WHERE id=?1 AND revision=?6 RETURNING {PROJECT_COLUMNS}"
            ),
            params![
                change.id,
                fields.name,
                fields.team,
                fields.status,
                fields.due_date,
                revision
            ],
            project_row,
        ),
        None => db.query_row(
            &format!(
                "INSERT INTO projects (id, name, team, status, due_date) VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT (id) DO NOTHING RETURNING {PROJECT_COLUMNS}"
            ),
            params![
                change.id,
                fields.name,
                fields.team,
                fields.status,
                fields.due_date
            ],
            project_row,
        ),
    }
    .optional()
    .map_err(|_| "local_storage_unavailable")?;
    if let Some(project) = saved {
        return Ok(project);
    }
    if change.revision.is_none() {
        let existing = db
            .query_row(
                &format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE id=?1"),
                [&change.id],
                project_row,
            )
            .optional()
            .map_err(|_| "local_storage_unavailable")?;
        if let Some(project) = existing.filter(|project| &project.fields == fields) {
            return Ok(project);
        }
    }
    Err("conflict")
}

#[tauri::command]
pub fn local_available() -> bool {
    cfg!(feature = "local-workspace")
}

#[tauri::command]
pub async fn local_open(app: AppHandle) -> Result<Vec<Project>> {
    if !local_available() {
        return Err("not_configured");
    }
    tauri::async_runtime::spawn_blocking(move || {
        let store = app.state::<LocalStore>();
        let mut state = store.0.lock().map_err(|_| "local_storage_unavailable")?;
        if let Some(workspace) = state.as_ref() {
            return all_projects(&workspace.connection);
        }
        let directory = app
            .path()
            .app_local_data_dir()
            .map_err(|_| "local_storage_unavailable")?
            .join("local-workspace");
        fs::create_dir_all(&directory).map_err(|_| "local_storage_unavailable")?;
        let lock = fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .read(true)
            .write(true)
            .open(directory.join("workspace.lock"))
            .map_err(|_| "local_storage_unavailable")?;
        lock.try_lock().map_err(|_| "local_workspace_in_use")?;
        let path = directory.join("projects.sqlite");
        let key = storage_key(&path)?;
        let connection = open_database(&path, &key)?;
        let projects = all_projects(&connection)?;
        *state = Some(Workspace {
            connection,
            _lock: lock,
        });
        Ok(projects)
    })
    .await
    .map_err(|_| "local_storage_unavailable")?
}

#[tauri::command]
pub fn local_save(store: State<'_, LocalStore>, project: ProjectChange) -> Result<Project> {
    with_workspace(&store, |db| save_project(db, project))
}

#[tauri::command]
pub fn local_close(store: State<'_, LocalStore>) -> Result<()> {
    let mut state = store.0.lock().map_err(|_| "local_storage_unavailable")?;
    *state = None;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn persists_projects_in_an_encrypted_file_and_rejects_stale_updates() {
        let mut nonce = [0u8; 8];
        getrandom::fill(&mut nonce).unwrap();
        let path = std::env::temp_dir().join(format!("ascelstack-{}.sqlite", hex::encode(nonce)));
        let key = "79".repeat(32);
        let id = "05d2833b-ed28-4534-b6a7-1ff7662d8458".to_owned();
        let fields = ProjectFields {
            name: "Persistent project".into(),
            team: "Operations".into(),
            status: "Planned".into(),
            due_date: Some("2026-12-10".into()),
        };
        let change = |revision, fields| ProjectChange {
            id: id.clone(),
            fields,
            revision,
        };
        let db = open_database(&path, &key).unwrap();
        assert_eq!(
            save_project(&db, change(None, fields.clone()))
                .unwrap()
                .revision,
            1
        );
        assert_eq!(
            save_project(&db, change(None, fields.clone()))
                .unwrap()
                .revision,
            1
        );
        let updated = ProjectFields {
            status: "Completed".into(),
            ..fields.clone()
        };
        assert_eq!(
            save_project(&db, change(Some(1), updated.clone()))
                .unwrap()
                .revision,
            2
        );
        assert_eq!(
            save_project(&db, change(Some(1), fields)).unwrap_err(),
            "conflict"
        );
        drop(db);

        assert!(!fs::read(&path).unwrap().starts_with(b"SQLite format 3"));
        assert!(open_database(&path, &"ab".repeat(32)).is_err());
        let reopened = open_database(&path, &key).unwrap();
        let rows = all_projects(&reopened).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].fields, updated);
        drop(reopened);
        fs::remove_file(&path).unwrap();
    }
}
