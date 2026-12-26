use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

pub struct ConfigState(pub Mutex<AppConfig>);

fn default_encoder_step() -> u8 {
    5
}

fn default_true() -> bool {
    true
}

fn default_bg_preset() -> String {
    "pcb-traces".to_string()
}

fn default_bg_intensity() -> u8 {
    70
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitchConfig {
    pub label: String,
    pub on_action: String,
    pub off_action: String,
    #[serde(default)]
    pub on_device_id: Option<String>,
    #[serde(default)]
    pub off_device_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EncoderConfig {
    pub label: String,
    pub rotate_action: String,
    pub click_action: String,
    #[serde(default = "default_encoder_step")]
    pub step: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LedConfig {
    pub mode: String,
    pub color_hex: String,
    pub brightness: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OsdConfig {
    pub enabled: bool,
    pub position: String,
    pub color_hex: String,
    pub show_background: bool,
    pub duration_ms: u64,
}

impl Default for OsdConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            position: "bottom-right".to_string(),
            color_hex: "#f97316".to_string(),
            show_background: true,
            duration_ms: 1600,
        }
    }
}

impl OsdConfig {
    pub fn sanitize(&mut self) {
        const VALID_POSITIONS: [&str; 6] = [
            "top-left",
            "top-center",
            "top-right",
            "bottom-left",
            "bottom-center",
            "bottom-right",
        ];
        if !VALID_POSITIONS.contains(&self.position.as_str()) {
            self.position = "bottom-right".to_string();
        }
        if !self.color_hex.starts_with('#') || self.color_hex.len() != 7 {
            self.color_hex = "#f97316".to_string();
        }
        self.duration_ms = self.duration_ms.clamp(600, 4000);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackgroundConfig {
    #[serde(default = "default_bg_preset")]
    pub preset: String,
    #[serde(default = "default_true")]
    pub animated: bool,
    #[serde(default = "default_bg_intensity")]
    pub intensity: u8,
}

impl Default for BackgroundConfig {
    fn default() -> Self {
        Self {
            preset: default_bg_preset(),
            animated: true,
            intensity: default_bg_intensity(),
        }
    }
}

impl BackgroundConfig {
    pub fn sanitize(&mut self) {
        const VALID_PRESETS: [&str; 4] = [
            "studio-light",
            "dot-matrix",
            "pcb-traces",
            "ambient-mesh",
        ];
        if !VALID_PRESETS.contains(&self.preset.as_str()) {
            self.preset = default_bg_preset();
        }
        self.intensity = self.intensity.min(100);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub version: u32,
    pub switch1: SwitchConfig,
    pub switch2: SwitchConfig,
    pub encoder: EncoderConfig,
    pub led: LedConfig,
    #[serde(default)]
    pub osd: OsdConfig,
    #[serde(default)]
    pub background: BackgroundConfig,
    #[serde(default)]
    pub output_aliases: BTreeMap<String, String>,
    #[serde(default)]
    pub cycle_outputs: Vec<String>,
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    pub serial_port: Option<String>,
    pub simulator_enabled: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            version: 3,
            switch1: SwitchConfig {
                label: "Palanca 1".to_string(),
                on_action: "mic_unmute".to_string(),
                off_action: "mic_mute".to_string(),
                on_device_id: None,
                off_device_id: None,
            },
            switch2: SwitchConfig {
                label: "Palanca 2".to_string(),
                on_action: "audio_output".to_string(),
                off_action: "audio_output".to_string(),
                on_device_id: None,
                off_device_id: None,
            },
            encoder: EncoderConfig {
                label: "Perilla Principal".to_string(),
                rotate_action: "master_volume".to_string(),
                click_action: "media_play_pause".to_string(),
                step: 5,
            },
            led: LedConfig {
                mode: "status".to_string(),
                color_hex: "#22c55e".to_string(),
                brightness: 80,
            },
            osd: OsdConfig::default(),
            background: BackgroundConfig::default(),
            output_aliases: BTreeMap::new(),
            cycle_outputs: Vec::new(),
            close_to_tray: true,
            serial_port: None,
            simulator_enabled: true,
        }
    }
}

impl AppConfig {
    pub fn sanitize(&mut self) {
        if self.switch1.label.trim().is_empty() {
            self.switch1.label = "Palanca 1".to_string();
        }
        if self.switch2.label.trim().is_empty() {
            self.switch2.label = "Palanca 2".to_string();
        }
        if self.encoder.label.trim().is_empty() {
            self.encoder.label = "Perilla Principal".to_string();
        }

        for sw in [&mut self.switch1, &mut self.switch2] {
            if matches!(sw.on_action.as_str(), "audio_headphones" | "audio_speakers") {
                sw.on_action = "audio_output".to_string();
            }
            if matches!(sw.off_action.as_str(), "audio_headphones" | "audio_speakers") {
                sw.off_action = "audio_output".to_string();
            }
            if sw.on_device_id.as_deref().map(str::trim).unwrap_or("").is_empty() {
                sw.on_device_id = None;
            }
            if sw.off_device_id.as_deref().map(str::trim).unwrap_or("").is_empty() {
                sw.off_device_id = None;
            }
        }

        self.output_aliases = self
            .output_aliases
            .iter()
            .filter_map(|(k, v)| {
                let clean = v.trim().chars().take(16).collect::<String>();
                if k.trim().is_empty() || clean.is_empty() {
                    None
                } else {
                    Some((k.clone(), clean))
                }
            })
            .collect();

        self.cycle_outputs.retain(|id| !id.trim().is_empty());

        self.encoder.step = self.encoder.step.clamp(1, 20);
        if !matches!(self.led.mode.as_str(), "status" | "solid" | "off") {
            self.led.mode = "status".to_string();
        }
        if !self.led.color_hex.starts_with('#') || self.led.color_hex.len() != 7 {
            self.led.color_hex = "#22c55e".to_string();
        }
        self.led.brightness = self.led.brightness.min(100);
        self.osd.sanitize();
        self.background.sanitize();
    }
}

pub fn resolve_config_path(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_config_dir()
        .map_err(|e| format!("No se pudo resolver la carpeta de configuración: {e}"))?;
    Ok(dir.join("config.json"))
}

pub fn save_config_atomic(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let path = resolve_config_path(app)?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("No se pudo crear la carpeta de configuración: {e}"))?;
    }

    let tmp_path = path.with_extension("json.tmp");
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Error al serializar la configuración: {e}"))?;

    fs::write(&tmp_path, json)
        .map_err(|e| format!("Error al escribir el archivo temporal: {e}"))?;
    fs::rename(&tmp_path, &path)
        .map_err(|e| format!("Error al reemplazar config.json: {e}"))?;

    Ok(())
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let Ok(path) = resolve_config_path(app) else {
        return AppConfig::default();
    };

    if let Ok(content) = fs::read_to_string(&path) {
        if let Ok(mut parsed) = serde_json::from_str::<AppConfig>(&content) {
            parsed.sanitize();
            return parsed;
        }
    }

    let defaults = AppConfig::default();
    let _ = save_config_atomic(app, &defaults);
    defaults
}