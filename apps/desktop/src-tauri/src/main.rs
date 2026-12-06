#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod live;
mod local;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(live::Live::default())
        .manage(local::LocalStore::default())
        .invoke_handler(tauri::generate_handler![
            local::local_available,
            local::local_open,
            local::local_save,
            local::local_close,
            live::live_available,
            live::live_begin,
            live::live_poll,
            live::live_member,
            live::live_projects,
            live::live_create_project,
            live::live_assignments,
            live::live_assign,
            live::live_unassign,
            live::live_devices,
            live::live_set_device,
            live::live_call,
            live::live_sign_out,
            backup::backup_pick_folder,
            backup::backup_folder_status,
            backup::backup_write,
            backup::backup_list,
            backup::backup_prune,
            backup::backup_open,
        ])
        .run(tauri::generate_context!())
        .expect("failed to launch AscelStack One");
}
