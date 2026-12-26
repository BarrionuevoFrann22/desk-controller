use serde::Serialize;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioState {
    pub master_volume: u8,
    pub master_muted: bool,
    pub mic_volume: u8,
    pub mic_muted: bool,
    pub default_output_id: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

pub fn auto_short_device_name(name: &str) -> String {
    let trimmed = name.trim();
    if let (Some(open), Some(close)) = (trimmed.find('('), trimmed.rfind(')')) {
        if close > open + 1 {
            let prefix = trimmed[..open].trim();
            let inside = trimmed[open + 1..close].trim();
            let prefix_lower = prefix.to_lowercase();
            let is_generic = matches!(
                prefix_lower.as_str(),
                "altavoces"
                    | "speakers"
                    | "auriculares"
                    | "headphones"
                    | "headset"
                    | "headset earphone"
            );
            let candidate = if is_generic && !inside.is_empty() {
                inside
            } else if !prefix.is_empty() {
                prefix
            } else {
                trimmed
            };
            return candidate.chars().take(14).collect::<String>().to_uppercase();
        }
    }
    trimmed.chars().take(14).collect::<String>().to_uppercase()
}

#[cfg(target_os = "windows")]
mod imp {
    use super::{AudioOutputDevice, AudioState};
    use std::ffi::c_void;
    use std::time::Duration;
    use windows::core::{IUnknown, Interface, GUID, HRESULT, PCWSTR};
    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Foundation::{BOOL, RPC_E_CHANGED_MODE};
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCapture, eCommunications, eConsole, eMultimedia, eRender, EDataFlow, ERole, IMMDevice,
        IMMDeviceEnumerator, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        COINIT_MULTITHREADED, STGM_READ,
    };
   use windows::Win32::UI::Input::KeyboardAndMouse::{
    MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS,
    KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, VIRTUAL_KEY, VK_F8, VK_F9, VK_LCONTROL, VK_LSHIFT,
    VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE,
    };

    // Interfaz COM interna de Windows para cambiar la salida predeterminada (Win7/10/11)
    const CLSID_POLICY_CONFIG_CLIENT: GUID =
        GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);
    const IID_POLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

    #[repr(C)]
    struct IPolicyConfigVtbl {
        query_interface:
            unsafe extern "system" fn(*mut c_void, *const GUID, *mut *mut c_void) -> HRESULT,
        add_ref: unsafe extern "system" fn(*mut c_void) -> u32,
        release: unsafe extern "system" fn(*mut c_void) -> u32,
        _get_mix_format: *const c_void,
        _get_device_format: *const c_void,
        _reset_device_format: *const c_void,
        _set_device_format: *const c_void,
        _get_processing_period: *const c_void,
        _set_processing_period: *const c_void,
        _get_share_mode: *const c_void,
        _set_share_mode: *const c_void,
        _get_property_value: *const c_void,
        _set_property_value: *const c_void,
        set_default_endpoint: unsafe extern "system" fn(*mut c_void, PCWSTR, ERole) -> HRESULT,
        _set_endpoint_visibility: *const c_void,
    }

    struct ComGuard {
        should_uninit: bool,
    }

    impl ComGuard {
        fn new() -> Result<Self, String> {
            unsafe {
                let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
                if hr.is_ok() {
                    Ok(Self {
                        should_uninit: true,
                    })
                } else if hr == RPC_E_CHANGED_MODE {
                    Ok(Self {
                        should_uninit: false,
                    })
                } else {
                    Err(format!("No se pudo inicializar COM de Windows: {hr:?}"))
                }
            }
        }
    }

    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.should_uninit {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    fn create_enumerator() -> Result<IMMDeviceEnumerator, String> {
        unsafe {
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("No se pudo crear MMDeviceEnumerator: {e}"))
        }
    }

    fn read_device_id(device: &IMMDevice) -> Result<String, String> {
        unsafe {
            let pwstr = device
                .GetId()
                .map_err(|e| format!("No se pudo leer el ID del dispositivo: {e}"))?;
            let id = pwstr.to_string().unwrap_or_default();
            CoTaskMemFree(Some(pwstr.0 as *const c_void));
            Ok(id)
        }
    }

    fn read_device_name(device: &IMMDevice) -> String {
        unsafe {
            let Ok(store) = device.OpenPropertyStore(STGM_READ) else {
                return "Dispositivo de audio".to_string();
            };
            let Ok(prop) = store.GetValue(&PKEY_Device_FriendlyName) else {
                return "Dispositivo de audio".to_string();
            };
            let text = prop.to_string();
            if text.trim().is_empty() {
                "Dispositivo de audio".to_string()
            } else {
                text
            }
        }
    }

    fn get_endpoint_volume(flow: EDataFlow, role: ERole) -> Result<IAudioEndpointVolume, String> {
        unsafe {
            let enumerator = create_enumerator()?;
            let device = enumerator
                .GetDefaultAudioEndpoint(flow, role)
                .map_err(|e| format!("No se encontró el dispositivo de audio por defecto: {e}"))?;
            let endpoint: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("No se pudo activar IAudioEndpointVolume: {e}"))?;
            Ok(endpoint)
        }
    }

    fn read_endpoint_state(flow: EDataFlow, role: ERole) -> Result<(u8, bool), String> {
        let endpoint = get_endpoint_volume(flow, role)?;
        unsafe {
            let scalar = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("Error al leer el nivel de volumen: {e}"))?;
            let muted = endpoint
                .GetMute()
                .map_err(|e| format!("Error al leer el estado de silencio: {e}"))?
                .as_bool();
            let pct = (scalar * 100.0).round().clamp(0.0, 100.0) as u8;
            Ok((pct, muted))
        }
    }

    fn get_default_output_id(enumerator: &IMMDeviceEnumerator) -> Option<String> {
        unsafe {
            let device = enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()?;
            read_device_id(&device).ok()
        }
    }

    pub fn get_audio_state() -> Result<AudioState, String> {
        let _com = ComGuard::new()?;
        let enumerator = create_enumerator()?;
        let default_output_id = get_default_output_id(&enumerator);
        let (master_volume, master_muted) = read_endpoint_state(eRender, eConsole)?;
        let (mic_volume, mic_muted) =
            read_endpoint_state(eCapture, eConsole).unwrap_or((100, false));

        Ok(AudioState {
            master_volume,
            master_muted,
            mic_volume,
            mic_muted,
            default_output_id,
        })
    }

    pub fn list_output_devices() -> Result<Vec<AudioOutputDevice>, String> {
        let _com = ComGuard::new()?;
        let enumerator = create_enumerator()?;
        let default_id = get_default_output_id(&enumerator);

        unsafe {
            let collection = enumerator
                .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
                .map_err(|e| format!("No se pudieron listar las salidas de audio: {e}"))?;
            let count = collection
                .GetCount()
                .map_err(|e| format!("Error al contar salidas de audio: {e}"))?;

            let mut devices = Vec::with_capacity(count as usize);
            for i in 0..count {
                if let Ok(device) = collection.Item(i) {
                    if let Ok(id) = read_device_id(&device) {
                        let name = read_device_name(&device);
                        let is_default = default_id.as_deref() == Some(id.as_str());
                        devices.push(AudioOutputDevice {
                            id,
                            name,
                            is_default,
                        });
                    }
                }
            }

            Ok(devices)
        }
    }

    pub fn set_default_output_device(device_id: &str) -> Result<(), String> {
        let _com = ComGuard::new()?;
        unsafe {
            let unknown: IUnknown =
                CoCreateInstance(&CLSID_POLICY_CONFIG_CLIENT, None, CLSCTX_ALL)
                    .map_err(|e| format!("No se pudo inicializar PolicyConfigClient: {e}"))?;

            let mut raw_ptr: *mut c_void = std::ptr::null_mut();
            let hr = unknown.query(&IID_POLICY_CONFIG, &mut raw_ptr);
            if hr.is_err() || raw_ptr.is_null() {
                return Err(format!(
                    "Windows no permitió acceder a IPolicyConfig ({hr:?})"
                ));
            }

            let vtbl = *(raw_ptr as *const *const IPolicyConfigVtbl);
            let wide: Vec<u16> = device_id.encode_utf16().chain(std::iter::once(0)).collect();
            let pcwstr = PCWSTR::from_raw(wide.as_ptr());

            let r_console = ((*vtbl).set_default_endpoint)(raw_ptr, pcwstr, eConsole);
            let r_media = ((*vtbl).set_default_endpoint)(raw_ptr, pcwstr, eMultimedia);
            let r_comm = ((*vtbl).set_default_endpoint)(raw_ptr, pcwstr, eCommunications);

            ((*vtbl).release)(raw_ptr);

            if r_console.is_err() && r_media.is_err() && r_comm.is_err() {
                return Err(format!(
                    "No se pudo cambiar la salida de audio en Windows ({r_console:?})"
                ));
            }
        }

        Ok(())
    }

    pub fn set_mic_mute(muted: bool) -> Result<bool, String> {
        let _com = ComGuard::new()?;
        unsafe {
            let enumerator = create_enumerator()?;
            let collection = enumerator
                .EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE)
                .map_err(|e| format!("No se pudieron listar los micrófonos activos: {e}"))?;

            let count = collection
                .GetCount()
                .map_err(|e| format!("Error al contar micrófonos: {e}"))?;

            let mut applied = 0usize;
            for i in 0..count {
                if let Ok(device) = collection.Item(i) {
                    if let Ok(endpoint) = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                    {
                        if endpoint.SetMute(BOOL::from(muted), std::ptr::null()).is_ok() {
                            applied += 1;
                        }
                    }
                }
            }

            if applied == 0 {
                return Err("No se encontró ningún micrófono activo para silenciar".to_string());
            }
        }

        Ok(muted)
    }

    pub fn adjust_master_volume(delta_pct: i32) -> Result<(u8, bool), String> {
        let _com = ComGuard::new()?;
        let endpoint = get_endpoint_volume(eRender, eConsole)?;
        unsafe {
            let current = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("No se pudo leer el volumen actual: {e}"))?;
            let current_pct = (current * 100.0).round() as i32;
            let target_pct = (current_pct + delta_pct).clamp(0, 100) as u8;
            let target_scalar = f32::from(target_pct) / 100.0;

            endpoint
                .SetMasterVolumeLevelScalar(target_scalar, std::ptr::null())
                .map_err(|e| format!("No se pudo aplicar el volumen: {e}"))?;

            if delta_pct > 0 {
                let _ = endpoint.SetMute(BOOL::from(false), std::ptr::null());
            }

            let muted = endpoint.GetMute().map(|m| m.as_bool()).unwrap_or(false);
            Ok((target_pct, muted))
        }
    }

    pub fn adjust_mic_volume(delta_pct: i32) -> Result<u8, String> {
        let _com = ComGuard::new()?;
        let endpoint = get_endpoint_volume(eCapture, eConsole)?;
        unsafe {
            let current = endpoint
                .GetMasterVolumeLevelScalar()
                .map_err(|e| format!("No se pudo leer la ganancia del micrófono: {e}"))?;
            let current_pct = (current * 100.0).round() as i32;
            let target_pct = (current_pct + delta_pct).clamp(0, 100) as u8;
            let target_scalar = f32::from(target_pct) / 100.0;

            endpoint
                .SetMasterVolumeLevelScalar(target_scalar, std::ptr::null())
                .map_err(|e| format!("No se pudo aplicar la ganancia del micrófono: {e}"))?;

            Ok(target_pct)
        }
    }

    pub fn toggle_master_mute() -> Result<bool, String> {
        let _com = ComGuard::new()?;
        let endpoint = get_endpoint_volume(eRender, eConsole)?;
        unsafe {
            let currently_muted = endpoint
                .GetMute()
                .map_err(|e| format!("No se pudo leer el estado de silencio: {e}"))?
                .as_bool();
            let next_muted = !currently_muted;
            endpoint
                .SetMute(BOOL::from(next_muted), std::ptr::null())
                .map_err(|e| format!("No se pudo silenciar la salida general: {e}"))?;
            Ok(next_muted)
        }
    }

    fn make_key_input(vk: VIRTUAL_KEY, key_up: bool) -> INPUT {
        let scan = unsafe { MapVirtualKeyW(u32::from(vk.0), MAPVK_VK_TO_VSC) } as u16;
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: scan,
                    dwFlags: if key_up {
                        KEYEVENTF_KEYUP
                    } else {
                        KEYBD_EVENT_FLAGS(0)
                    },
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        }
    }

    fn send_virtual_key(vk: VIRTUAL_KEY) {
        let inputs = [make_key_input(vk, false), make_key_input(vk, true)];
        unsafe {
            SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
        }
    }

    fn send_hotkey_combo(modifiers: Vec<VIRTUAL_KEY>, main_key: VIRTUAL_KEY) {
        std::thread::spawn(move || {
            for &vk in &modifiers {
                let input = [make_key_input(vk, false)];
                unsafe {
                    SendInput(&input, std::mem::size_of::<INPUT>() as i32);
                }
            }
            std::thread::sleep(Duration::from_millis(25));

            let key_down = [make_key_input(main_key, false)];
            unsafe {
                SendInput(&key_down, std::mem::size_of::<INPUT>() as i32);
            }
            std::thread::sleep(Duration::from_millis(50));

            let key_up = [make_key_input(main_key, true)];
            unsafe {
                SendInput(&key_up, std::mem::size_of::<INPUT>() as i32);
            }
            std::thread::sleep(Duration::from_millis(25));

            for &vk in modifiers.iter().rev() {
                let input = [make_key_input(vk, true)];
                unsafe {
                    SendInput(&input, std::mem::size_of::<INPUT>() as i32);
                }
            }
        });
    }

    pub fn send_media_play_pause() {
        send_virtual_key(VK_MEDIA_PLAY_PAUSE);
    }

    pub fn send_media_next() {
        send_virtual_key(VK_MEDIA_NEXT_TRACK);
    }

    /// Ctrl + Shift + F8
    pub fn send_discord_mute_toggle() {
    send_hotkey_combo(vec![VK_LCONTROL, VK_LSHIFT], VK_F8);
    }

    /// Ctrl + Shift + F9
    pub fn send_discord_deafen_toggle() {
        send_hotkey_combo(vec![VK_LCONTROL, VK_LSHIFT], VK_F9);
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::{AudioOutputDevice, AudioState};

    pub fn get_audio_state() -> Result<AudioState, String> {
        Ok(AudioState {
            master_volume: 65,
            master_muted: false,
            mic_volume: 100,
            mic_muted: false,
            default_output_id: None,
        })
    }

    pub fn list_output_devices() -> Result<Vec<AudioOutputDevice>, String> {
        Ok(Vec::new())
    }

    pub fn set_default_output_device(_device_id: &str) -> Result<(), String> {
        Ok(())
    }

    pub fn set_mic_mute(muted: bool) -> Result<bool, String> {
        Ok(muted)
    }

    pub fn adjust_master_volume(_delta_pct: i32) -> Result<(u8, bool), String> {
        Ok((65, false))
    }

    pub fn adjust_mic_volume(_delta_pct: i32) -> Result<u8, String> {
        Ok(100)
    }

    pub fn toggle_master_mute() -> Result<bool, String> {
        Ok(false)
    }

    pub fn send_media_play_pause() {}
    pub fn send_media_next() {}
    pub fn send_discord_mute_toggle() {}
    pub fn send_discord_deafen_toggle() {}
}

pub use imp::*;