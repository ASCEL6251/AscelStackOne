//! Local folder backups. The person picks a folder with the native dialog; each backup is written to
//! `<folder>/AscelStack One Backups/<date time>/` as an Excel workbook (one sheet per dataset),
//! CSV files and plain-text files, with a manifest. Backups are written to a hidden `.partial`
//! directory first and renamed when complete, so a folder never holds a half-written backup.
//! Only directories that carry an AscelStack One manifest are ever listed or pruned.

use chrono::Local;
use rust_xlsxwriter::{Format, FormatAlign, Workbook};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::AppHandle;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

type BackupResult<T> = Result<T, String>;

const ROOT: &str = "AscelStack One Backups";
const APP: &str = "AscelStack One";
const MAX_DATASETS: usize = 40;
const MAX_COLUMNS: usize = 120;
const MAX_ROWS: usize = 250_000;
const XLSX_CELL_LIMIT: usize = 32_000;

#[derive(Deserialize)]
pub struct Formats {
    xlsx: bool,
    csv: bool,
    txt: bool,
}

#[derive(Deserialize)]
pub struct Dataset {
    name: String,
    title: String,
    columns: Vec<String>,
    #[serde(default)]
    money: Vec<String>,
    rows: Vec<Vec<Value>>,
    note: Option<String>,
}

#[derive(Deserialize)]
pub struct Snapshot {
    workspace: String,
    member: String,
    role: String,
    formats: Formats,
    datasets: Vec<Dataset>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct ManifestDataset {
    name: String,
    title: String,
    records: usize,
    note: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Manifest {
    app: String,
    format: u32,
    created_at: String,
    workspace: String,
    member: String,
    role: String,
    records: usize,
    datasets: Vec<ManifestDataset>,
    files: Vec<String>,
}

#[derive(Serialize)]
pub struct BackupEntry {
    name: String,
    path: String,
    created_at: String,
    records: usize,
    datasets: usize,
    bytes: u64,
    member: String,
}

#[derive(Serialize)]
pub struct FolderStatus {
    exists: bool,
    writable: bool,
    backups: usize,
}

fn root_of(folder: &str) -> BackupResult<PathBuf> {
    let folder = PathBuf::from(folder);
    if !folder.is_absolute() {
        return Err("Choose a folder with the Connect button.".into());
    }
    Ok(folder.join(ROOT))
}

/// Safe file name for datasets: lowercase letters, digits, '-' and '_' only.
fn safe_name(name: &str) -> BackupResult<String> {
    let ok = !name.is_empty()
        && name.len() <= 40
        && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_' || b == b'-');
    if ok { Ok(name.to_string()) } else { Err("Invalid dataset name.".into()) }
}

fn sheet_name(title: &str, used: &mut Vec<String>) -> String {
    let mut base: String = title
        .chars()
        .filter(|c| !matches!(c, '[' | ']' | ':' | '*' | '?' | '/' | '\\'))
        .take(28)
        .collect();
    if base.trim().is_empty() {
        base = "Sheet".into();
    }
    let mut name = base.clone();
    let mut n = 2;
    while used.iter().any(|u| u.eq_ignore_ascii_case(&name)) {
        name = format!("{} {}", base, n);
        n += 1;
    }
    used.push(name.clone());
    name
}

fn text_of(value: &Value) -> String {
    match value {
        Value::Null => String::new(),
        Value::Bool(b) => if *b { "Yes".into() } else { "No".into() },
        Value::Number(n) => n.to_string(),
        Value::String(s) => s.clone(),
        Value::Array(items) if items.iter().all(|v| !v.is_object() && !v.is_array()) => {
            items.iter().map(text_of).collect::<Vec<_>>().join("; ")
        }
        other => other.to_string(),
    }
}

fn record_title(columns: &[String], row: &[Value], index: usize) -> String {
    for key in ["number", "name", "company", "title", "customer", "vendor", "key", "slug"] {
        if let Some(pos) = columns.iter().position(|c| c == key) {
            let text = text_of(&row[pos]);
            if !text.is_empty() {
                return text;
            }
        }
    }
    format!("Record {}", index + 1)
}

fn validate(snapshot: &Snapshot) -> BackupResult<()> {
    if snapshot.datasets.is_empty() || snapshot.datasets.len() > MAX_DATASETS {
        return Err("Nothing to back up.".into());
    }
    if !(snapshot.formats.xlsx || snapshot.formats.csv || snapshot.formats.txt) {
        return Err("Choose at least one file format.".into());
    }
    for d in &snapshot.datasets {
        safe_name(&d.name)?;
        if d.columns.len() > MAX_COLUMNS || d.rows.len() > MAX_ROWS || d.rows.iter().any(|r| r.len() != d.columns.len()) {
            return Err(format!("The {} data is not in the expected shape.", d.title));
        }
    }
    Ok(())
}

fn write_xlsx(path: &Path, snapshot: &Snapshot, stamp: &str) -> BackupResult<()> {
    let mut book = Workbook::new();
    let head = Format::new().set_bold().set_background_color("1D2D3D").set_font_color("FFFFFF");
    let money = Format::new().set_num_format("₹#,##0.00");
    let wrap = Format::new().set_text_wrap().set_align(FormatAlign::Top);
    let title_fmt = Format::new().set_bold().set_font_size(16);
    let label = Format::new().set_bold();
    let err = |e: rust_xlsxwriter::XlsxError| format!("Could not write the Excel file: {e}");
    let mut used = vec!["Summary".to_string()];

    {
        let sheet = book.add_worksheet();
        sheet.set_name("Summary").map_err(err)?;
        sheet.write_string_with_format(0, 0, "AscelStack One backup", &title_fmt).map_err(err)?;
        let meta = [
            ("Workspace", snapshot.workspace.as_str()),
            ("Exported by", snapshot.member.as_str()),
            ("Role", snapshot.role.as_str()),
            ("Exported at", stamp),
        ];
        for (i, (k, v)) in meta.iter().enumerate() {
            sheet.write_string_with_format(2 + i as u32, 0, *k, &label).map_err(err)?;
            sheet.write_string(2 + i as u32, 1, *v).map_err(err)?;
        }
        let top = 7u32;
        for (c, h) in ["Sheet", "Records", "Note"].iter().enumerate() {
            sheet.write_string_with_format(top, c as u16, *h, &head).map_err(err)?;
        }
        for (i, d) in snapshot.datasets.iter().enumerate() {
            let r = top + 1 + i as u32;
            sheet.write_string(r, 0, &d.title).map_err(err)?;
            sheet.write_number(r, 1, d.rows.len() as f64).map_err(err)?;
            sheet.write_string(r, 2, d.note.as_deref().unwrap_or("")).map_err(err)?;
        }
        sheet.set_column_width(0, 24).map_err(err)?;
        sheet.set_column_width(1, 34).map_err(err)?;
        sheet.set_column_width(2, 60).map_err(err)?;
    }

    for d in &snapshot.datasets {
        let name = sheet_name(&d.title, &mut used);
        let sheet = book.add_worksheet();
        sheet.set_name(&name).map_err(err)?;
        for (c, col) in d.columns.iter().enumerate() {
            sheet.write_string_with_format(0, c as u16, col, &head).map_err(err)?;
        }
        for (r, row) in d.rows.iter().enumerate() {
            let r = r as u32 + 1;
            for (c, value) in row.iter().enumerate() {
                let c = c as u16;
                let is_money = d.money.iter().any(|m| m == &d.columns[c as usize]);
                match value {
                    Value::Null => {}
                    Value::Number(n) => {
                        let v = n.as_f64().unwrap_or(0.0);
                        if is_money { sheet.write_number_with_format(r, c, v, &money) } else { sheet.write_number(r, c, v) }
                            .map_err(err)?;
                    }
                    Value::Bool(b) => {
                        sheet.write_boolean(r, c, *b).map_err(err)?;
                    }
                    other => {
                        let mut text = text_of(other);
                        if text.len() > XLSX_CELL_LIMIT {
                            let mut cut = XLSX_CELL_LIMIT;
                            while !text.is_char_boundary(cut) { cut -= 1; }
                            text.truncate(cut);
                            text.push_str(" … (full text in the .txt file)");
                        }
                        if text.contains('\n') {
                            sheet.write_string_with_format(r, c, &text, &wrap).map_err(err)?;
                        } else {
                            sheet.write_string(r, c, &text).map_err(err)?;
                        }
                    }
                }
            }
        }
        if !d.columns.is_empty() {
            sheet.set_freeze_panes(1, 0).map_err(err)?;
            sheet.autofilter(0, 0, d.rows.len() as u32, d.columns.len() as u16 - 1).map_err(err)?;
            sheet.set_autofit_max_width(380).autofit();
        }
    }
    book.save(path).map_err(err)
}

fn write_csv(path: &Path, d: &Dataset) -> BackupResult<()> {
    let mut file = fs::File::create(path).map_err(|e| format!("Could not write {}: {e}", d.title))?;
    file.write_all("\u{feff}".as_bytes()).map_err(|e| e.to_string())?; // UTF-8 marker so Excel shows ₹ and Indian names correctly
    let mut out = csv::Writer::from_writer(file);
    out.write_record(&d.columns).map_err(|e| e.to_string())?;
    for row in &d.rows {
        let money_aware: Vec<String> = row.iter().enumerate().map(|(c, v)| {
            match v {
                Value::Number(n) if d.money.iter().any(|m| m == &d.columns[c]) => format!("{:.2}", n.as_f64().unwrap_or(0.0)),
                other => text_of(other),
            }
        }).collect();
        out.write_record(&money_aware).map_err(|e| e.to_string())?;
    }
    out.flush().map_err(|e| e.to_string())
}

fn write_txt(path: &Path, d: &Dataset, snapshot: &Snapshot, stamp: &str) -> BackupResult<()> {
    let mut s = String::new();
    s.push_str(&format!("AscelStack One — {}\n", d.title));
    s.push_str(&format!("Exported {} by {} ({})\n", stamp, snapshot.member, snapshot.role));
    s.push_str(&format!("{} record{}\n", d.rows.len(), if d.rows.len() == 1 { "" } else { "s" }));
    if let Some(note) = &d.note {
        s.push_str(&format!("Note: {}\n", note));
    }
    s.push_str(&"=".repeat(64));
    s.push('\n');
    let width = d.columns.iter().map(|c| c.chars().count()).max().unwrap_or(0).min(28);
    for (i, row) in d.rows.iter().enumerate() {
        s.push_str(&format!("\n#{}  {}\n", i + 1, record_title(&d.columns, row, i)));
        for (c, v) in row.iter().enumerate() {
            let col = &d.columns[c];
            let text = match v {
                Value::Number(n) if d.money.iter().any(|m| m == col) => format!("₹{:.2}", n.as_f64().unwrap_or(0.0)),
                other => text_of(other),
            };
            if text.is_empty() {
                continue;
            }
            let text = text.replace('\n', &format!("\n  {}  ", " ".repeat(width)));
            s.push_str(&format!("  {:<width$}  {}\n", col, text, width = width));
        }
    }
    fs::write(path, s).map_err(|e| format!("Could not write {}: {e}", d.title))
}

const README: &str = "AscelStack One backups
======================

This folder is connected to AscelStack One (System → Backup & storage).
Each sub-folder is one complete backup, named by the date and time it was taken:

  AscelStack-Workspace.xlsx   Excel workbook: a Summary sheet, then one sheet per area
                              (leads, customers, quotations, agreements, invoices, …).
  csv/                        One .csv file per area, for spreadsheets and other tools.
  txt/                        One readable .txt file per area, record by record.
  manifest.json               What the backup contains (used by the app to list backups).

Money columns are in Indian rupees. Backups hold business data in plain files: keep this
folder somewhere private (an encrypted disk, or a cloud folder only founders can open).
Do not edit files inside a backup folder if you want to keep it as an exact record.
";

#[tauri::command]
pub async fn backup_pick_folder(app: AppHandle) -> BackupResult<Option<String>> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("Choose a folder for AscelStack One backups")
        .pick_folder(move |folder| {
            let _ = tx.send(folder.and_then(|f| f.into_path().ok()));
        });
    let picked = rx.await.map_err(|_| "The folder picker closed unexpectedly.".to_string())?;
    let Some(path) = picked else { return Ok(None) };
    let root = path.join(ROOT);
    fs::create_dir_all(&root).map_err(|e| format!("This folder can’t be written to: {e}"))?;
    fs::write(root.join("README.txt"), README).map_err(|e| format!("This folder can’t be written to: {e}"))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[tauri::command]
pub fn backup_folder_status(folder: String) -> BackupResult<FolderStatus> {
    let base = PathBuf::from(&folder);
    let exists = base.is_absolute() && base.is_dir();
    if !exists {
        return Ok(FolderStatus { exists: false, writable: false, backups: 0 });
    }
    let root = root_of(&folder)?;
    let writable = fs::create_dir_all(&root).is_ok() && {
        let probe = root.join(".write-check");
        let ok = fs::write(&probe, b"ok").is_ok();
        let _ = fs::remove_file(&probe);
        ok
    };
    Ok(FolderStatus { exists, writable, backups: read_backups(&root).len() })
}

#[tauri::command]
pub async fn backup_write(folder: String, snapshot: Snapshot) -> BackupResult<BackupEntry> {
    tauri::async_runtime::spawn_blocking(move || write_backup(&folder, &snapshot))
        .await
        .map_err(|_| "The backup stopped unexpectedly.".to_string())?
}

fn write_backup(folder: &str, snapshot: &Snapshot) -> BackupResult<BackupEntry> {
    validate(snapshot)?;
    let base = PathBuf::from(folder);
    if !base.is_dir() {
        return Err("The backup folder is not available. Reconnect it, or plug in the drive.".into());
    }
    let root = root_of(folder)?;
    fs::create_dir_all(&root).map_err(|e| format!("This folder can’t be written to: {e}"))?;
    if !root.join("README.txt").exists() {
        let _ = fs::write(root.join("README.txt"), README);
    }
    let now = Local::now();
    let stamp = now.format("%d %b %Y, %H:%M:%S").to_string();
    let mut name = now.format("%Y-%m-%d %H-%M-%S").to_string();
    let mut n = 2;
    while root.join(&name).exists() {
        name = format!("{} ({})", now.format("%Y-%m-%d %H-%M-%S"), n);
        n += 1;
    }
    let partial = root.join(format!(".{}.partial", name));
    let _ = fs::remove_dir_all(&partial);
    fs::create_dir_all(&partial).map_err(|e| format!("Could not create the backup: {e}"))?;

    let result = (|| -> BackupResult<Vec<String>> {
        let mut files = Vec::new();
        if snapshot.formats.xlsx {
            write_xlsx(&partial.join("AscelStack-Workspace.xlsx"), snapshot, &stamp)?;
            files.push("AscelStack-Workspace.xlsx".to_string());
        }
        if snapshot.formats.csv {
            fs::create_dir_all(partial.join("csv")).map_err(|e| e.to_string())?;
            for d in &snapshot.datasets {
                let file = format!("csv/{}.csv", safe_name(&d.name)?);
                write_csv(&partial.join(&file), d)?;
                files.push(file);
            }
        }
        if snapshot.formats.txt {
            fs::create_dir_all(partial.join("txt")).map_err(|e| e.to_string())?;
            for d in &snapshot.datasets {
                let file = format!("txt/{}.txt", safe_name(&d.name)?);
                write_txt(&partial.join(&file), d, snapshot, &stamp)?;
                files.push(file);
            }
        }
        Ok(files)
    })();
    let files = match result {
        Ok(files) => files,
        Err(e) => {
            let _ = fs::remove_dir_all(&partial);
            return Err(e);
        }
    };

    let records = snapshot.datasets.iter().map(|d| d.rows.len()).sum();
    let manifest = Manifest {
        app: APP.into(),
        format: 1,
        created_at: now.to_rfc3339(),
        workspace: snapshot.workspace.clone(),
        member: snapshot.member.clone(),
        role: snapshot.role.clone(),
        records,
        datasets: snapshot.datasets.iter().map(|d| ManifestDataset {
            name: d.name.clone(), title: d.title.clone(), records: d.rows.len(), note: d.note.clone(),
        }).collect(),
        files,
    };
    let json = serde_json::to_vec_pretty(&manifest).map_err(|e| e.to_string())?;
    fs::write(partial.join("manifest.json"), json).map_err(|e| format!("Could not finish the backup: {e}"))?;
    let finished = root.join(&name);
    fs::rename(&partial, &finished).map_err(|e| {
        let _ = fs::remove_dir_all(&partial);
        format!("Could not finish the backup: {e}")
    })?;
    Ok(entry_of(&finished, &manifest))
}

fn dir_size(path: &Path) -> u64 {
    let Ok(entries) = fs::read_dir(path) else { return 0 };
    entries.flatten().map(|e| match e.metadata() {
        Ok(m) if m.is_dir() => dir_size(&e.path()),
        Ok(m) => m.len(),
        Err(_) => 0,
    }).sum()
}

fn entry_of(path: &Path, m: &Manifest) -> BackupEntry {
    BackupEntry {
        name: path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default(),
        path: path.to_string_lossy().into_owned(),
        created_at: m.created_at.clone(),
        records: m.records,
        datasets: m.datasets.len(),
        bytes: dir_size(path),
        member: m.member.clone(),
    }
}

/// Backups in `root`, newest first. Only folders whose manifest says they were written by this app.
fn read_backups(root: &Path) -> Vec<(PathBuf, Manifest)> {
    let Ok(entries) = fs::read_dir(root) else { return Vec::new() };
    let mut found: Vec<(PathBuf, Manifest)> = entries.flatten()
        .filter(|e| e.file_type().map(|t| t.is_dir()).unwrap_or(false))
        .filter(|e| !e.file_name().to_string_lossy().starts_with('.'))
        .filter_map(|e| {
            let manifest: Manifest = serde_json::from_slice(&fs::read(e.path().join("manifest.json")).ok()?).ok()?;
            (manifest.app == APP).then(|| (e.path(), manifest))
        })
        .collect();
    found.sort_by(|a, b| b.1.created_at.cmp(&a.1.created_at));
    found
}

#[tauri::command]
pub fn backup_list(folder: String) -> BackupResult<Vec<BackupEntry>> {
    let root = root_of(&folder)?;
    Ok(read_backups(&root).iter().take(200).map(|(p, m)| entry_of(p, m)).collect())
}

/// Keeps the newest `keep` backups and deletes older ones. Returns how many were removed.
#[tauri::command]
pub fn backup_prune(folder: String, keep: usize) -> BackupResult<usize> {
    if keep == 0 {
        return Ok(0);
    }
    let root = root_of(&folder)?;
    let mut removed = 0;
    for (path, _) in read_backups(&root).into_iter().skip(keep) {
        if path.parent() == Some(root.as_path()) && fs::remove_dir_all(&path).is_ok() {
            removed += 1;
        }
    }
    Ok(removed)
}

/// Opens the backups folder, or one backup inside it, in Finder / File Explorer.
#[tauri::command]
pub fn backup_open(app: AppHandle, folder: String, name: Option<String>) -> BackupResult<()> {
    let root = root_of(&folder)?;
    let target = match name {
        Some(name) => {
            let candidate = root.join(&name);
            let valid = !name.contains('/') && !name.contains('\\') && !name.starts_with('.')
                && read_backups(&root).iter().any(|(p, _)| p == &candidate);
            if !valid {
                return Err("That backup is no longer in the folder.".into());
            }
            candidate
        }
        None => root,
    };
    app.opener()
        .open_path(target.to_string_lossy(), None::<&str>)
        .map_err(|_| "Could not open the folder.".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Snapshot {
        serde_json::from_value(serde_json::json!({
            "workspace": "AscelStack Technologies", "member": "Test Founder", "role": "CTO",
            "formats": { "xlsx": true, "csv": true, "txt": true },
            "datasets": [
                { "name": "customers", "title": "Customers", "columns": ["id", "name", "services", "active"], "money": [],
                  "rows": [["c1", "Toxic Fitnessworld", ["Custom website for gym"], true]], "note": null },
                { "name": "agreements", "title": "Agreements", "columns": ["number", "value", "body"], "money": ["value"],
                  "rows": [["ASC-AG-2026-0001", 6000.0, "Line one\nLine two"]], "note": "Visible to founders" }
            ]
        })).unwrap()
    }

    #[test]
    fn writes_a_complete_backup_and_lists_and_prunes_it() {
        let dir = std::env::temp_dir().join(format!("ascel-backup-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        let folder = dir.to_string_lossy().into_owned();
        let first = write_backup(&folder, &sample()).unwrap();
        let root = dir.join(ROOT);
        let b = root.join(&first.name);
        assert!(b.join("AscelStack-Workspace.xlsx").metadata().unwrap().len() > 1000);
        let csv = fs::read_to_string(b.join("csv/agreements.csv")).unwrap();
        assert!(csv.contains("6000.00") && csv.contains("ASC-AG-2026-0001"));
        let txt = fs::read_to_string(b.join("txt/agreements.txt")).unwrap();
        assert!(txt.contains("₹6000.00") && txt.contains("#1  ASC-AG-2026-0001"));
        assert_eq!(first.records, 2);
        let _second = write_backup(&folder, &sample()).unwrap();
        assert_eq!(backup_list(folder.clone()).unwrap().len(), 2);
        fs::create_dir_all(root.join("not-ours")).unwrap();
        assert_eq!(backup_prune(folder.clone(), 1).unwrap(), 1);
        assert_eq!(backup_list(folder.clone()).unwrap().len(), 1);
        assert!(root.join("not-ours").exists(), "prune must never touch folders it did not create");
        assert!(!fs::read_dir(&root).unwrap().flatten().any(|e| e.file_name().to_string_lossy().ends_with(".partial")));
        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn rejects_unsafe_dataset_names() {
        let mut s = sample();
        s.datasets[0].name = "../escape".into();
        assert!(validate(&s).is_err());
    }
}
