# Plan Maestro — Desk Controller (Nombre provisorio)

Controlador físico de escritorio basado en ESP32 con aplicación de configuración y ejecución en segundo plano para Windows 11.

---

## 1. Arquitectura General y Principios
- **ESP32 "tonto" + App "inteligente":** El ESP32 solo lee los controles físicos, envía eventos simples por USB Serial y aplica colores al LED RGB. Toda la lógica de Windows, perfiles y configuración vive en la app de PC.
- **Consumo mínimo en reposo:** La app inicia minimizada en la bandeja del sistema (System Tray). Cuando el usuario cierra la ventana de configuración, **el WebView se destruye por completo** (no solo se oculta) para liberar RAM, dejando corriendo únicamente el backend en Rust (~5–15 MB RAM, ~0% CPU en reposo mediante lectura bloqueante por eventos, sin polling).
- **Armado 100% sin soldadura (fase inicial):** Prototipo en protoboard + cables Dupont + terminales pala 6.3 mm crimpeados con pinza. Carcasa definitiva en impresión 3D.

---

## 2. Stack Tecnológico (Cerrado)
- **Firmware ESP32:** C++ (Arduino IDE, Arduino ESP32 Core v3.x usando API moderna `ledcAttach` / `ledcWrite`).
- **Backend PC:** **Tauri v2** + **Rust** (Windows 11).
- **Frontend PC:** **React + TypeScript + Vite + Tailwind CSS** (estética moderna en modo oscuro, vista interactiva del controlador físico).
- **Persistencia:** Archivo `config.json` guardado en el directorio oficial de datos de la app (`AppData`), usando escritura atómica (archivo temporal + rename) para evitar corrupción.
- **Plugins obligatorios de Tauri v2:** `tauri-plugin-single-instance` (evita instancias duplicadas peleando por el puerto COM) y System Tray nativo.

---

## 3. Seguridad y Privacidad (Requisitos Obligatorios)
1. **100% Local / Sin Red:** La app NO abre puertos de red, NO hace peticiones HTTP, NO envía telemetría y NO incluye auto-updaters remotos.
2. **Radios del ESP32 apagadas:** El firmware debe desactivar explícitamente Wi-Fi y Bluetooth al iniciar (`WiFi.mode(WIFI_OFF)`, `btStop()`). La única interfaz activa es USB Serial.
3. **Principio de mínimo privilegio (Tauri v2):**
   - La app corre con permisos de usuario estándar (NO requiere privilegios de Administrador).
   - CSP (Content Security Policy) estricta: prohibido cargar scripts, estilos o fuentes externas.
   - Prohibido habilitar ejecución de shells/comandos arbitrarios (`tauri-plugin-shell` deshabilitado).
   - Acceso a disco limitado estrictamente al archivo `config.json` dentro de `AppData`.
4. **Validación estricta de entrada Serial:** Rust aplica lista blanca (allowlist) sobre los mensajes recibidos del ESP32 y limita el tamaño máximo de línea (ej. 64 bytes). Cualquier mensaje malformado o desconocido se descarta silenciosamente.
5. **Compatibilidad con anti-cheats:** Uso exclusivo de APIs oficiales de Windows (`WASAPI`, `SendInput`, `DDC/CI`). Prohibido inyectar DLLs, hacer hooks globales invasivos o leer memoria de otros procesos.
6. **Dependencias limpias:** Priorizar crates oficiales y ampliamente auditados (`windows`, `serialport`, `serde`, `serde_json`, `tauri`).

---

## 4. Hardware y Pinout Fijo (Regla estricta de 3.3V)
> **REGLA CRÍTICA DE HARDWARE:** El ESP32 trabaja a **3.3V** en sus pines GPIO. Tanto el encoder KY-040 (`+`) como la pata común del LED RGB deben conectarse a **3V3**, NUNCA a 5V/VIN.

- **Microcontrolador:** ESP32 NodeMCU 32S (30 pines, USB-C, chip USB-Serial CH340C).
- **Controles:**
  - 1x Encoder rotativo KY-040 (con pulsador integrado, giro 360°).
  - 2x Llaves palanca SPST ON-OFF (se usan solo las 2 patas del interruptor mecánico a GPIO + GND; la 3ra pata del LED interno de 12V NO se conecta). Las tapas rojas son opcionales.
- **Indicador:** 1x LED RGB 5mm **Ánodo Común** + 3 resistencias de 220 Ω (lógica PWM invertida: `duty = 255 - valor`).

| Componente | Pin físico | Pin ESP32 (30 pines) | Configuración |
| :--- | :--- | :--- | :--- |
| **Encoder KY-040** | `CLK` / `DT` / `SW` | `GPIO 32` / `33` / `25` | `+` a `3V3`, `GND` a `GND`. Lectura precisa por interrupciones / tabla de estados de cuadratura + debounce. |
| **Palanca 1** | 2 patas del switch | `GPIO 26` y `GND` | `INPUT_PULLUP` (`LOW` = cerrado/ON) + debounce. |
| **Palanca 2** | 2 patas del switch | `GPIO 27` y `GND` | `INPUT_PULLUP` (`LOW` = cerrado/ON) + debounce. |
| **LED RGB (Ánodo Común)** | `R` / `G` / `B` | `GPIO 19` / `21` / `22` | Pata larga (ánodo) a `3V3`. Cada pata de color con resistencia de `220 Ω` en serie. |

---

## 5. Protocolo Serial (Contrato ESP32 <-> Rust)
- **Velocidad:** `115200 baudios`, 8N1, texto plano UTF-8 terminado en `\n`.
- **Reconexión y auto-reset CH340C:** Al abrir el puerto COM, Rust debe esperar ~1.5 s (por el reinicio automático del CH340C) y reintentar `PING` hasta recibir `HELLO:CTRL_V1`. Si se desconecta el USB o la PC vuelve de suspensión, Rust reintenta reconectar automáticamente en segundo plano.

### Mensajes ESP32 -> PC
- `HELLO:CTRL_V1` — Respuesta al `PING` para autodetección del puerto COM.
- `STATE:SW1=<0|1>,SW2=<0|1>` — Respuesta a `GET_STATE` con la posición física actual de las palancas.
- `ENC:CW` / `ENC:CCW` — Giro horario / antihorario (un paso limpio por detent).
- `BTN:SHORT` / `BTN:DOUBLE` / `BTN:LONG` — 1 clic corto, doble clic, o mantener >= 1000 ms.
- `SW1:1` / `SW1:0` — Cambio de estado de Palanca 1.
- `SW2:1` / `SW2:0` — Cambio de estado de Palanca 2.

### Mensajes PC -> ESP32
- `PING` — Solicita identificación (`HELLO:CTRL_V1`).
- `GET_STATE` — Solicita el estado físico actual de las palancas (`STATE:...`).
- `LED:R,G,B` — Color base (`0–255` ya escalado según el brillo configurado en la app).
- `FLASH:R,G,B,MS` — Destello temporal durante `MS` milisegundos sin bloquear la lectura del encoder (implementado con `millis()`, prohibido usar `delay()`), regresando luego al último color `LED`.

---

## 6. Especificación Funcional

### Palancas 1 y 2 (Interruptores ON / OFF)
Cada palanca cuenta con opción de **"Invertir lógica"** en la app (para elegir qué posición física es ON/OFF) y soporta las siguientes acciones configurables:
1. **Mutear / Desmutear micrófono de Windows (WASAPI — Recomendado):** Estado absoluto (`SetMute`). Se sincroniza automáticamente al arrancar la PC con la posición física de la palanca y escucha cambios externos de Windows para mantener el LED actualizado.
2. **Ensordecer Discord absoluto (WASAPI):** Silencia simultáneamente todas las sesiones de audio de `Discord.exe` + el micrófono de Windows. Estado absoluto, nunca se desincroniza. Incluye sonido de feedback opcional en la app.
3. **Atajo de Discord (Toggle `F13` / `F14`):** Envía una tecla virtual libre para mutear/ensordecer dentro de Discord (para ver el ícono rojo). **Regla:** nunca se dispara automáticamente al iniciar Windows; permite elegir modo "cualquier cambio dispara el toggle" o "resincronizar manual desde la bandeja".
4. **Alternar salida de audio (v2.0):** Cambia entre dos dispositivos elegidos (ej. Auriculares <-> Parlantes/TV). Estado absoluto sincronizable al inicio.
5. *(Opcional futuro / en veremos)*: Grabar o clipear.

### Perilla Central (Encoder KY-040)
- **Giro (CW / CCW):**
  - Volumen general de Windows con paso configurable (ej. 2%, 5%, etc.).
  - Volumen de una app específica (Spotify, Discord, navegador o app en primer plano), aplicando el cambio a **todas las sesiones de audio activas** de ese ejecutable (`*.exe`).
  - Brillo de monitor por DDC/CI (v2.0).
- **Botón integrado:**
  - **1 clic corto:** Play / Pausa, o Mutear el objetivo que controla la perilla.
  - **Doble clic:** Siguiente canción, o rotar qué aplicación controla la perilla en ese momento.
  - **Mantener 1 segundo:** Cambiar de perfil completo (ej. Escritorio, Juego, Estudio) o disparar atajo personalizado.

### LED RGB (Personalizable)
- **Control total:** Selector de color libre (por estado de palanca, por perfil y por app), control de intensidad (0–100%) y modo siempre apagado / siempre prendido.
- **Sistema de prioridades:** Ej. Alerta de micrófono muteado (rojo) pisa al color del perfil activo.
- **Destello de confirmación (`FLASH`):** Al rotar la app controlada con doble clic, parpadea brevemente con el color asignado a esa app y vuelve al color base.
- **Apagado automático configurable (v2.0):** Interruptor en la app para apagar el LED automáticamente al bloquear Windows o apagarse las pantallas.

---

## 7. Hoja de Ruta por Versiones

### [ ] v0.1 — Base, Bandeja y Simulador (Sin Hardware)
- Inicializar proyecto Tauri v2 + Rust + React + TypeScript + Tailwind CSS.
- Configurar `tauri-plugin-single-instance`, System Tray y destrucción del WebView al cerrar la ventana.
- Guardar y leer `config.json` de forma atómica con estructura preparada para perfiles y prioridades.
- Interfaz oscura moderna con representación interactiva de las 2 palancas, la perilla y el LED RGB.
- **Modo Simulador integrado** en la UI para disparar eventos virtuales (`ENC:CW`, `BTN:SHORT`, `SW1:1`, etc.) y probar el sistema antes de que llegue el hardware.

### [ ] v1.0 — MVP con Hardware Real
- Firmware definitivo en C++ para ESP32 respetando pinout, protocolo, `millis()` y radios apagadas.
- Módulo Serial en Rust con autodetección (`PING`/`HELLO`), `GET_STATE` al iniciar y reconexión automática.
- Acciones reales de Windows (WASAPI): volumen general con pasos configurables, 1 clic (Play/Pausa o Mute), doble clic (Siguiente), micrófono de Windows absoluto, Deafen absoluto y atajo `F13`.
- Control real de LED RGB por estado + slider de brillo (0–100%) + apagado manual.

### [ ] v1.5 — Mezclador por App, Perfiles y Prioridades RGB
- Detección dinámica de procesos con sesiones de audio en Windows (aplicando a todas las sesiones del mismo `.exe`).
- Rotación de apps con doble clic + destello `FLASH` personalizado por app.
- Perfiles múltiples configurables + cambio manteniendo 1 s la perilla.
- Motor de prioridades del LED RGB (alerta de mute > perfil activo).

### [ ] v2.0 — Control Total de Windows
- Alternar dispositivo de salida de audio con palanca (`IPolicyConfig` encapsulado).
- Control de brillo de monitores mediante DDC/CI.
- Inicio automático con Windows (configurable).
- Apagado automático del LED al bloquear sesión / apagar monitores (configurable).

---

## 8. Reglas de Colaboración para IA (Claude / Gemini)
- Trabajar **estrictamente una versión a la vez** sin adelantar código de versiones futuras (ej. no meter DDC/CI ni `IPolicyConfig` en v0.1 o v1.0).
- No modificar el pinout, el voltaje de 3.3V ni el protocolo Serial sin actualizar primero este archivo.
- Explicar cualquier archivo o cambio de forma clara, ya que el usuario está aprendiendo el stack paso a paso.
- Al terminar cada versión, actualizar los checkboxes `[x]` de la sección 7.