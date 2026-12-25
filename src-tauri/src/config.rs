use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub struct ConfigState(pub Mutex<AppConfig>);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitchConfig {
    pub label: String,
    pub on_action: String,
    pub off_action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncoderConfig {
    pub label: String,
    pub rotate_action: String,
    pub click_action: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedConfig {
    pub mode: String,
    pub color_hex: String,
    pub brightness: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct AppConfig {
    pub version: u32,
    pub switch1: SwitchConfig,
    pub switch2: SwitchConfig,
    pub encoder: EncoderConfig,
    pub led: LedConfig,
    pub serial_port: Option<String>,
    pub simulator_enabled: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            version: 1,
            switch1: SwitchConfig {
                label: "Palanca 1".to_string(),
                on_action: "mic_unmute".to_string(),
                off_action: "mic_mute".to_string(),
            },
            switch2: SwitchConfig {
                label: "Palanca 2".to_string(),
                on_action: "audio_headphones".to_string(),
                off_action: "audio_speakers".to_string(),
            },
            encoder: EncoderConfig {
                label: "Perilla Principal".to_string(),
                rotate_action: "master_volume".to_string(),
                click_action: "media_play_pause".to_string(),
            },
            led: LedConfig {
                mode: "status".to_string(),
                color_hex: "#10b981".to_string(),
                brightness: 80,
            },
            serial_port: None,
            simulator_enabled: true,
        }
    }
}

impl AppConfig {
    pub fn sanitize(&mut self) {
        self.led.brightness = self.led.brightness.min(100);
    }
}

pub fn resolve_config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("No se pudo obtener la carpeta de configuración: {e}"))?;
    Ok(dir.join("config.json"))
}

pub fn save_config_atomic(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let path = resolve_config_path(app)?;

    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("No se pudo crear la carpeta de configuración: {e}"))?;
    }

    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Error al serializar la configuración: {e}"))?;

    let tmp_path = path.with_extension("json.tmp");

    {
        let mut file = File::create(&tmp_path)
            .map_err(|e| format!("No se pudo crear el archivo temporal: {e}"))?;
        file.write_all(json.as_bytes())
            .map_err(|e| format!("No se pudo escribir el archivo temporal: {e}"))?;
        file.sync_all()
            .map_err(|e| format!("No se pudo sincronizar el archivo en disco: {e}"))?;
    }

    fs::rename(&tmp_path, &path)
        .map_err(|e| format!("No se pudo reemplazar config.json de forma atómica: {e}"))?;

    Ok(())
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let Ok(path) = resolve_config_path(app) else {
        return AppConfig::default();
    };

    if !path.exists() {
        let default_cfg = AppConfig::default();
        let _ = save_config_atomic(app, &default_cfg);
        return default_cfg;
    }

    match fs::read_to_string(&path) {
        Ok(content) => match serde_json::from_str::<AppConfig>(&content) {
            Ok(mut parsed) => {
                parsed.sanitize();
                parsed
            }
            Err(_) => {
                let backup_path = path.with_extension("json.bak");
                let _ = fs::rename(&path, &backup_path);
                let default_cfg = AppConfig::default();
                let _ = save_config_atomic(app, &default_cfg);
                default_cfg
            }
        },
        Err(_) => AppConfig::default(),
    }
}