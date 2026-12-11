# PC Hardware Detective & Crash Guard

Herramienta local de auditoría de hardware, monitoreo en tiempo real y diagnóstico forense de apagados inesperados (`Kernel-Power 41` / BSOD) para **Windows**, con interfaz web en `localhost:3456`.

---

## Características

- **Diagnóstico Forense de Apagados:** Analiza eventos recientes del sistema en Windows (`scripts/get_crashes.ps1`) para distinguir entre fallos de software (BSOD) y cortes eléctricos o térmicos (`Kernel-Power 41`).
- **Caja Negra (Flight Recorder):** Registra periódicamente uso de CPU, RAM y procesos principales en disco para conservar contexto antes de un apagado repentino.
- **Informe Completo de Hardware:** Recopila información de CPU, GPU, memoria RAM, placa madre, BIOS y almacenamiento mediante PowerShell (`scripts/get_hardware.ps1`), con opción de exportar/imprimir o copiar ficha técnica.
- **Monitor en Tiempo Real:** Medidores dinámicos y gráfica en vivo de consumo de CPU, RAM y procesos activos (`scripts/get_live.ps1`).
- **Lanzador Nativo para Windows:** Incluye scripts `.bat` / `.vbs` y lanzador en C# (`HardwareDetective.cs`) para iniciar el servidor Node y abrir la interfaz automáticamente.

---

## Requisitos

- **Windows 10 / 11** (usa WMI/CIM y Event Log vía PowerShell)
- **[Node.js](https://nodejs.org/)** (para ejecutar `server.js`)

---

## Instalación y Uso

```bash
git clone https://github.com/MrDetan/PC-Hardware-Detective.git
cd PC-Hardware-Detective
```

### Opción 1: Lanzador rápido (Windows)
Haz doble clic en:
- `Iniciar Hardware Detective.bat` (con consola visible), o
- `Iniciar Hardware Detective (Silencioso).vbs` (en segundo plano)

### Opción 2: Desde terminal
```bash
node server.js
```
Luego abre **[http://localhost:3456](http://localhost:3456)** en tu navegador.

---

## Estructura del Proyecto

- `server.js` — Servidor HTTP local, API de telemetría y registro de caja negra
- `public/` — Interfaz web (`index.html`, `app.js`, `style.css`, `icon.svg`)
- `scripts/` — Scripts PowerShell (`get_hardware.ps1`, `get_crashes.ps1`, `get_live.ps1`, `make_icon.ps1`, `make_shortcut.ps1`)
- `src/` & `HardwareDetective.cs` — Lanzador ejecutable para Windows

## Licencia
MIT
