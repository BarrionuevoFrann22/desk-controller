use crate::config::OsdConfig;
use serde::Serialize;
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Arc,
};
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, Position, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

const OSD_WIDTH: f64 = 230.0;
const OSD_HEIGHT: f64 = 64.0;

pub struct OsdState(pub Arc<AtomicU64>);

impl Default for OsdState {
    fn default() -> Self {
        Self(Arc::new(AtomicU64::new(0)))
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OsdPayload {
    pub title: String,
    pub subtitle: Option<String>,
    pub progress: Option<u8>,
    pub position: String,
    pub color_hex: String,
    pub show_background: bool,
    pub duration_ms: u64,
}

pub fn ensure_osd_window(app: &AppHandle) -> Result<WebviewWindow, String> {
    if let Some(window) = app.get_webview_window("osd") {
        return Ok(window);
    }

    let window = WebviewWindowBuilder::new(
        app,
        "osd",
        WebviewUrl::App("index.html?view=osd".into()),
    )
    .title("Desk Controller OSD")
    .inner_size(OSD_WIDTH, OSD_HEIGHT)
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .focused(false)
    .visible(false)
    .build()
    .map_err(|e| format!("No se pudo crear la ventana OSD: {e}"))?;

    let _ = window.set_ignore_cursor_events(true);
    Ok(window)
}

fn position_osd_window(window: &WebviewWindow, position: &str) {
    let monitor = window
        .primary_monitor()
        .ok()
        .flatten()
        .or_else(|| window.current_monitor().ok().flatten());

    let Some(monitor) = monitor else {
        return;
    };

    let scale = monitor.scale_factor();
    let m_pos = monitor.position();
    let m_size = monitor.size();

    let win_w = (OSD_WIDTH * scale).round() as i32;
    let win_h = (OSD_HEIGHT * scale).round() as i32;
    let margin_x = (20.0 * scale).round() as i32;
    let margin_top = (20.0 * scale).round() as i32;
    let margin_bottom = (62.0 * scale).round() as i32;

    let screen_w = m_size.width as i32;
    let screen_h = m_size.height as i32;

    let x = match position {
        "top-left" | "bottom-left" => m_pos.x + margin_x,
        "top-center" | "bottom-center" => m_pos.x + (screen_w - win_w) / 2,
        _ => m_pos.x + screen_w - win_w - margin_x,
    };

    let y = match position {
        "top-left" | "top-center" | "top-right" => m_pos.y + margin_top,
        _ => m_pos.y + screen_h - win_h - margin_bottom,
    };

    let _ = window.set_position(Position::Physical(PhysicalPosition::new(x, y)));
}

pub fn show_osd_message(
    app: &AppHandle,
    osd_cfg: &OsdConfig,
    osd_state: &OsdState,
    title: String,
    subtitle: Option<String>,
    progress: Option<u8>,
) -> Result<(), String> {
    if !osd_cfg.enabled {
        return Ok(());
    }

    let window = ensure_osd_window(app)?;
    position_osd_window(&window, &osd_cfg.position);
    let _ = window.set_ignore_cursor_events(true);

    let payload = OsdPayload {
        title,
        subtitle,
        progress: progress.map(|p| p.min(100)),
        position: osd_cfg.position.clone(),
        color_hex: osd_cfg.color_hex.clone(),
        show_background: osd_cfg.show_background,
        duration_ms: osd_cfg.duration_ms,
    };

    let _ = window.show();
    window
        .emit("osd-show", payload)
        .map_err(|e| format!("Error al emitir evento OSD: {e}"))?;

    let token = osd_state.0.fetch_add(1, Ordering::SeqCst) + 1;
    let counter = Arc::clone(&osd_state.0);
    let app_clone = app.clone();
    let hide_after_ms = osd_cfg.duration_ms + 240;

    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(hide_after_ms));
        if counter.load(Ordering::SeqCst) == token {
            if let Some(win) = app_clone.get_webview_window("osd") {
                let _ = win.hide();
            }
        }
    });

    Ok(())
}