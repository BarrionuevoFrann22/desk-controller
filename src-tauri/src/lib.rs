mod config;
mod osd;

use config::{load_config, resolve_config_path, save_config_atomic, AppConfig, ConfigState};
use osd::{ensure_osd_window, show_osd_message, OsdState};
use serde::Serialize;
use std::sync::Mutex;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct HardwareEvent {
    control: String,
    raw: String,
    value: i32,
}

#[tauri::command]
fn get_config(state: State<'_, ConfigState>) -> Result<AppConfig, String> {
    let guard = state
        .0
        .lock()
        .map_err(|_| "Error interno al leer la configuración".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
fn save_config(
    app: AppHandle,
    state: State<'_, ConfigState>,
    mut config: AppConfig,
) -> Result<AppConfig, String> {
    config.sanitize();
    save_config_atomic(&app, &config)?;
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Error interno al actualizar la configuración".to_string())?;
    *guard = config.clone();
    Ok(config)
}

#[tauri::command]
fn reset_config(app: AppHandle, state: State<'_, ConfigState>) -> Result<AppConfig, String> {
    let default_cfg = AppConfig::default();
    save_config_atomic(&app, &default_cfg)?;
    let mut guard = state
        .0
        .lock()
        .map_err(|_| "Error interno al restablecer la configuración".to_string())?;
    *guard = default_cfg.clone();
    Ok(default_cfg)
}

#[tauri::command]
fn get_config_path(app: AppHandle) -> Result<String, String> {
    let path = resolve_config_path(&app)?;
    Ok(path.to_string_lossy().to_string())
}

#[tauri::command]
fn open_config_dir(app: AppHandle) -> Result<(), String> {
    let path = resolve_config_path(&app)?;
    let dir = path
        .parent()
        .ok_or_else(|| "No se pudo resolver la carpeta de configuración".to_string())?;
    std::fs::create_dir_all(dir)
        .map_err(|e| format!("No se pudo acceder a la carpeta: {e}"))?;

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(dir)
            .spawn()
            .map_err(|e| format!("No se pudo abrir el Explorador de archivos: {e}"))?;
    }

    #[cfg(not(target_os = "windows"))]
    let _ = dir;

    Ok(())
}

#[tauri::command]
fn simulate_hardware_event(
    app: AppHandle,
    control: String,
    raw: String,
    value: i32,
) -> Result<(), String> {
    let payload = HardwareEvent {
        control,
        raw,
        value,
    };
    app.emit("hardware-event", payload)
        .map_err(|e| format!("Error al emitir evento simulado: {e}"))
}

#[tauri::command]
fn show_osd(
    app: AppHandle,
    config_state: State<'_, ConfigState>,
    osd_state: State<'_, OsdState>,
    title: String,
    subtitle: Option<String>,
    progress: Option<u8>,
) -> Result<(), String> {
    let osd_cfg = {
        let guard = config_state
            .0
            .lock()
            .map_err(|_| "Error interno al leer la configuración OSD".to_string())?;
        guard.osd.clone()
    };

    show_osd_message(&app, &osd_cfg, &osd_state, title, subtitle, progress)
}

fn show_or_recreate_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    } else {
        let _ = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
            .title("Desk Controller")
            .inner_size(960.0, 640.0)
            .min_inner_size(820.0, 560.0)
            .center()
            .build();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_or_recreate_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            reset_config,
            get_config_path,
            open_config_dir,
            simulate_hardware_event,
            show_osd
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { .. } = event {
                    let close_to_tray = window
                        .state::<ConfigState>()
                        .0
                        .lock()
                        .map(|cfg| cfg.close_to_tray)
                        .unwrap_or(true);
                    if !close_to_tray {
                        window.app_handle().exit(0);
                    }
                }
            }
        })
        .setup(|app| {
            let initial_config = load_config(app.handle());
            app.manage(ConfigState(Mutex::new(initial_config)));
            app.manage(OsdState::default());

            let _ = ensure_osd_window(app.handle());

            let open_item =
                MenuItem::with_id(app, "open", "Abrir Desk Controller", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &quit_item])?;

            let mut tray = TrayIconBuilder::with_id("main-tray")
                .tooltip("Desk Controller")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "open" => show_or_recreate_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_or_recreate_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }

            tray.build(app)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error al construir la aplicación Tauri")
        .run(|_app_handle, event| {
            if let RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}