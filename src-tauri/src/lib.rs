mod audio;
mod config;
mod osd;

use audio::{auto_short_device_name, AudioOutputDevice, AudioState};
use config::{load_config, resolve_config_path, save_config_atomic, AppConfig, ConfigState};
use osd::{ensure_osd_window, show_osd_message, OsdState};
use serde::Serialize;
use std::sync::Mutex;
use std::time::Duration;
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
    action_label: String,
    volume: Option<u8>,
    mic_muted: Option<bool>,
    master_muted: Option<bool>,
    default_output_id: Option<String>,
}

fn action_short_label(action_id: &str) -> &'static str {
    match action_id {
        "mic_unmute" => "MIC ON",
        "mic_mute" => "MIC MUTE",
        "discord_unmute" => "DC MIC ON",
        "discord_mute" => "DC MUTE",
        "discord_mute_toggle" => "DC MIC",
        "discord_deafen" => "DC DEAFEN",
        "discord_undeafen" => "DC UNDEAF",
        "discord_deafen_toggle" => "DC DEAFEN",
        "audio_output" => "SALIDA",
        "audio_output_cycle" => "SIG. SALIDA",
        "master_volume" => "VOL MASTER",
        "app_volume" => "VOL APP",
        "mic_gain" => "GANANCIA",
        "media_play_pause" => "PLAY/PAUSE",
        "master_mute_toggle" => "MUTE",
        "media_next" => "SIGUIENTE",
        _ => "",
    }
}

fn action_full_label(action_id: &str) -> &'static str {
    match action_id {
        "mic_unmute" => "Micrófono Windows: Activar",
        "mic_mute" => "Micrófono Windows: Silenciar",
        "discord_unmute" => "Discord: Activar micrófono",
        "discord_mute" => "Discord: Silenciar micrófono",
        "discord_mute_toggle" => "Discord: Alternar micrófono",
        "discord_deafen" => "Discord: Ensordecer",
        "discord_undeafen" => "Discord: Quitar ensordecer",
        "discord_deafen_toggle" => "Discord: Alternar ensordecer",
        "audio_output" => "Cambiar salida de audio",
        "audio_output_cycle" => "Siguiente salida de audio",
        "master_volume" => "Volumen general",
        "app_volume" => "Volumen app activa",
        "mic_gain" => "Ganancia de micrófono",
        "media_play_pause" => "Reproducir / Pausar",
        "master_mute_toggle" => "Silenciar volumen general",
        "media_next" => "Siguiente pista",
        "none" => "Sin acción",
        _ => "Acción",
    }
}

fn resolve_device_osd_label(config: &AppConfig, device_id: &str, full_name: &str) -> String {
    if let Some(alias) = config.output_aliases.get(device_id) {
        let clean = alias.trim();
        if !clean.is_empty() {
            return clean.to_uppercase();
        }
    }
    auto_short_device_name(full_name)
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
fn get_audio_state() -> Result<AudioState, String> {
    audio::get_audio_state()
}

#[tauri::command]
fn list_output_devices() -> Result<Vec<AudioOutputDevice>, String> {
    audio::list_output_devices()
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

fn dispatch_hardware_event(
    app: &AppHandle,
    config: &AppConfig,
    osd_state: &OsdState,
    control: String,
    raw: String,
    value: i32,
) -> Result<(), String> {
    let (action_id, target_device_id): (&str, Option<&str>) = match control.as_str() {
        "switch1" => {
            if value == 1 {
                (
                    config.switch1.on_action.as_str(),
                    config.switch1.on_device_id.as_deref(),
                )
            } else {
                (
                    config.switch1.off_action.as_str(),
                    config.switch1.off_device_id.as_deref(),
                )
            }
        }
        "switch2" => {
            if value == 1 {
                (
                    config.switch2.on_action.as_str(),
                    config.switch2.on_device_id.as_deref(),
                )
            } else {
                (
                    config.switch2.off_action.as_str(),
                    config.switch2.off_device_id.as_deref(),
                )
            }
        }
        "encoder_rotate" => (config.encoder.rotate_action.as_str(), None),
        "encoder_click" => (config.encoder.click_action.as_str(), None),
        _ => ("none", None),
    };

    let mut resolved_label = action_full_label(action_id).to_string();
    let mut osd_title: Option<String> = None;
    let mut osd_subtitle: Option<String> = None;
    let mut osd_progress: Option<u8> = None;
    let mut synced_volume: Option<u8> = None;
    let mut synced_mic_muted: Option<bool> = None;
    let mut synced_master_muted: Option<bool> = None;
    let mut synced_output_id: Option<String> = None;

    match action_id {
        "mic_mute" => {
            audio::set_mic_mute(true)?;
            synced_mic_muted = Some(true);
            osd_title = Some("MIC MUTE".to_string());
        }
        "mic_unmute" => {
            audio::set_mic_mute(false)?;
            synced_mic_muted = Some(false);
            osd_title = Some("MIC ON".to_string());
        }
        "discord_mute" => {
            audio::send_discord_mute_toggle();
            osd_title = Some("DC MUTE".to_string());
        }
        "discord_unmute" => {
            audio::send_discord_mute_toggle();
            osd_title = Some("DC MIC ON".to_string());
        }
        "discord_mute_toggle" => {
            audio::send_discord_mute_toggle();
            osd_title = Some("DC MIC".to_string());
        }
        "discord_deafen" => {
            audio::send_discord_deafen_toggle();
            osd_title = Some("DC DEAFEN".to_string());
        }
        "discord_undeafen" => {
            audio::send_discord_deafen_toggle();
            osd_title = Some("DC UNDEAF".to_string());
        }
        "discord_deafen_toggle" => {
            audio::send_discord_deafen_toggle();
            osd_title = Some("DC DEAFEN".to_string());
        }
        "audio_output" => {
            if let Some(dev_id) = target_device_id {
                let devices = audio::list_output_devices()?;
                let found = devices.iter().find(|d| d.id == dev_id);
                if let Some(dev) = found {
                    audio::set_default_output_device(&dev.id)?;
                    let short = resolve_device_osd_label(config, &dev.id, &dev.name);
                    resolved_label = format!("Salida: {short}");
                    osd_title = Some(short);
                    synced_output_id = Some(dev.id.clone());
                    if let Ok(st) = audio::get_audio_state() {
                        synced_volume = Some(st.master_volume);
                        synced_master_muted = Some(st.master_muted);
                    }
                } else {
                    resolved_label = "Salida no conectada".to_string();
                    osd_title = Some("DESCONECTADO".to_string());
                }
            } else {
                resolved_label = "Salida sin asignar (elegila en el panel)".to_string();
                osd_title = Some("ELEGIR SALIDA".to_string());
            }
        }
        "audio_output_cycle" => {
            let active_devices = audio::list_output_devices()?;
            let pool: Vec<&AudioOutputDevice> = if config.cycle_outputs.is_empty() {
                active_devices.iter().collect()
            } else {
                let filtered: Vec<&AudioOutputDevice> = config
                    .cycle_outputs
                    .iter()
                    .filter_map(|id| active_devices.iter().find(|d| &d.id == id))
                    .collect();
                if filtered.is_empty() {
                    active_devices.iter().collect()
                } else {
                    filtered
                }
            };

            if pool.is_empty() {
                resolved_label = "Sin salidas de audio activas".to_string();
                osd_title = Some("SIN SALIDAS".to_string());
            } else {
                let current_idx = pool.iter().position(|d| d.is_default);
                let next_idx = match current_idx {
                    Some(idx) => (idx + 1) % pool.len(),
                    None => 0,
                };
                let target = pool[next_idx];
                audio::set_default_output_device(&target.id)?;
                let short = resolve_device_osd_label(config, &target.id, &target.name);
                resolved_label = format!("Salida: {short}");
                osd_title = Some(short);
                synced_output_id = Some(target.id.clone());
                if let Ok(st) = audio::get_audio_state() {
                    synced_volume = Some(st.master_volume);
                    synced_master_muted = Some(st.master_muted);
                }
            }
        }
        "master_volume" => {
            let delta = value * i32::from(config.encoder.step);
            let (vol, muted) = audio::adjust_master_volume(delta)?;
            synced_volume = Some(vol);
            synced_master_muted = Some(muted);
            resolved_label = format!("Volumen general ({vol}%)");
            osd_title = Some("VOL MASTER".to_string());
            osd_subtitle = Some(format!("{vol}%"));
            osd_progress = Some(vol);
        }
        "mic_gain" => {
            let delta = value * i32::from(config.encoder.step);
            let mic_vol = audio::adjust_mic_volume(delta)?;
            synced_volume = Some(mic_vol);
            resolved_label = format!("Ganancia de micrófono ({mic_vol}%)");
            osd_title = Some("GANANCIA".to_string());
            osd_subtitle = Some(format!("{mic_vol}%"));
            osd_progress = Some(mic_vol);
        }
        "master_mute_toggle" => {
            let muted = audio::toggle_master_mute()?;
            synced_master_muted = Some(muted);
            resolved_label = if muted {
                "Salida silenciada".to_string()
            } else {
                "Salida activada".to_string()
            };
            osd_title = Some(if muted { "MUTE ON" } else { "MUTE OFF" }.to_string());
        }
        "media_play_pause" => {
            audio::send_media_play_pause();
            osd_title = Some("PLAY/PAUSE".to_string());
        }
        "media_next" => {
            audio::send_media_next();
            osd_title = Some("SIGUIENTE".to_string());
        }
        "app_volume" => {
            let step = config.encoder.step;
            let sign = if value > 0 { "+" } else { "-" };
            resolved_label = format!("Volumen app activa ({sign}{step}%)");
        }
        "none" => {}
        other => {
            let short = action_short_label(other);
            if !short.is_empty() {
                osd_title = Some(short.to_string());
            }
        }
    }

    if let Some(title) = osd_title {
        let _ = show_osd_message(app, &config.osd, osd_state, title, osd_subtitle, osd_progress);
    }

    let payload = HardwareEvent {
        control,
        raw,
        value,
        action_label: resolved_label,
        volume: synced_volume,
        mic_muted: synced_mic_muted,
        master_muted: synced_master_muted,
        default_output_id: synced_output_id,
    };

    app.emit("hardware-event", payload)
        .map_err(|e| format!("Error al emitir evento de hardware: {e}"))
}

fn start_audio_watcher(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_state: Option<AudioState> = None;
        loop {
            if let Ok(current) = audio::get_audio_state() {
                if last_state.as_ref() != Some(&current) {
                    let _ = app.emit("audio-state-changed", current.clone());
                    last_state = Some(current);
                }
            }
            std::thread::sleep(Duration::from_millis(150));
        }
    });
}

#[tauri::command]
fn simulate_hardware_event(
    app: AppHandle,
    config_state: State<'_, ConfigState>,
    osd_state: State<'_, OsdState>,
    control: String,
    raw: String,
    value: i32,
) -> Result<(), String> {
    let config = {
        let guard = config_state
            .0
            .lock()
            .map_err(|_| "Error interno al leer la configuración".to_string())?;
        guard.clone()
    };

    dispatch_hardware_event(&app, &config, &osd_state, control, raw, value)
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
            get_audio_state,
            list_output_devices,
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
            start_audio_watcher(app.handle().clone());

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