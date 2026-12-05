use std::{env, fs, path::Path};

/// Build-time settings the app may read from `apps/desktop/.env`.
/// Only these keys are ever compiled into the binary — never put secrets here.
const ALLOWED: &[&str] = &["ASCELSTACK_API_ORIGIN"];

fn main() {
    let env_file = Path::new(env!("CARGO_MANIFEST_DIR")).join("../.env");
    println!("cargo:rerun-if-changed={}", env_file.display());

    for key in ALLOWED {
        println!("cargo:rerun-if-env-changed={key}");
        // A variable set in the shell takes precedence over the .env file.
        if env::var_os(key).is_some() {
            continue;
        }
        if let Some(value) = read_env_file(&env_file, key) {
            println!("cargo:rustc-env={key}={value}");
        }
    }

    tauri_build::build();
}

fn read_env_file(path: &Path, key: &str) -> Option<String> {
    let contents = fs::read_to_string(path).ok()?;
    contents.lines().find_map(|line| {
        let line = line.trim();
        if line.starts_with('#') {
            return None;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let (name, value) = line.split_once('=')?;
        if name.trim() != key {
            return None;
        }
        let value = value.trim().trim_matches(|c| c == '"' || c == '\'').trim_end_matches('/');
        (!value.is_empty()).then(|| value.to_string())
    })
}
