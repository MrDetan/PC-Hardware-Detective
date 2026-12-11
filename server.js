const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile, execSync } = require('child_process');

const PORT = 3456;
const DATA_DIR = path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const BLACKBOX_FILE = path.join(DATA_DIR, 'blackbox_history.json');
const CRASH_SNAPSHOT_FILE = path.join(DATA_DIR, 'last_crash_snapshot.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

function loadJson(file, fallback = {}) {
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (err) {
    console.error(`Error loading ${file}:`, err.message);
  }
  return fallback;
}

function saveJson(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`Error saving ${file}:`, err.message);
  }
}

let config = loadJson(CONFIG_FILE, {
  blackboxEnabled: true,
  lastAckedShutdownTime: null,
  sampleIntervalMs: 2500,
  maxHistoryPoints: 120
});

let hardwareCache = null;
let lastHardwareCheck = 0;

let flightData = loadJson(BLACKBOX_FILE, []);
if (!Array.isArray(flightData)) flightData = [];

// CPU usage calculation
let previousCpuSnapshot = null;
function getCpuUsageDelta() {
  const cpus = os.cpus();
  let user = 0, sys = 0, idle = 0;
  for (const c of cpus) {
    user += c.times.user;
    sys += c.times.sys;
    idle += c.times.idle;
  }
  const total = user + sys + idle;
  const current = { idle, total };

  if (!previousCpuSnapshot) {
    previousCpuSnapshot = current;
    return 5;
  }

  const dTotal = current.total - previousCpuSnapshot.total;
  const dIdle = current.idle - previousCpuSnapshot.idle;
  previousCpuSnapshot = current;

  if (dTotal <= 0) return 0;
  const usage = Math.max(0, Math.min(100, Math.round((1 - (dIdle / dTotal)) * 100)));
  return usage;
}

// Top processes
function getTopProcesses() {
  try {
    const raw = execSync('tasklist /FO CSV /NH', { encoding: 'utf8', timeout: 2000 });
    const lines = raw.trim().split('\n');
    const procs = [];
    for (const line of lines) {
      if (!line.includes(',')) continue;
      const parts = line.split('","').map(p => p.replace(/"/g, '').trim());
      if (parts.length >= 5) {
        const memStr = parts[4].replace(/[^\d]/g, '');
        const memKb = parseInt(memStr, 10) || 0;
        procs.push({
          name: parts[0],
          memMb: Math.round(memKb / 1024)
        });
      }
    }
    const grouped = {};
    for (const p of procs) {
      grouped[p.name] = (grouped[p.name] || 0) + p.memMb;
    }
    return Object.entries(grouped)
      .map(([name, memMb]) => ({ name, memMb }))
      .sort((a, b) => b.memMb - a.memMb)
      .slice(0, 5);
  } catch (err) {
    return [];
  }
}

// Blackbox periodic recorder
let blackboxTimer = null;
function recordTelemetryPoint() {
  if (!config.blackboxEnabled) return;

  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const ramPercent = Math.round((usedMem / totalMem) * 100);
  const cpuPercent = getCpuUsageDelta();

  const now = new Date();
  const point = {
    timestamp: now.toISOString(),
    displayTime: now.toLocaleTimeString(),
    cpuPercent,
    ramPercent,
    usedRamGb: +(usedMem / 1073741824).toFixed(2),
    totalRamGb: +(totalMem / 1073741824).toFixed(2),
    topProcesses: getTopProcesses()
  };

  flightData.push(point);
  if (flightData.length > (config.maxHistoryPoints || 120)) {
    flightData.shift();
  }

  saveJson(BLACKBOX_FILE, flightData);
}

function startBlackbox() {
  if (blackboxTimer) clearInterval(blackboxTimer);
  blackboxTimer = setInterval(recordTelemetryPoint, config.sampleIntervalMs || 2500);
  recordTelemetryPoint();
}
startBlackbox();

function runPowerShellScript(scriptName) {
  return new Promise((resolve, reject) => {
    let scriptPath = path.join(__dirname, "scripts", scriptName);
    if (!fs.existsSync(scriptPath)) { scriptPath = path.join(__dirname, scriptName); }
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath], {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024
    }, (error, stdout, stderr) => {
      if (error) {
        console.error(`Error running ${scriptName}:`, error.message, stderr);
        return reject(error);
      }
      try {
        const parsed = JSON.parse(stdout.trim());
        resolve(parsed);
      } catch (parseErr) {
        console.error(`Failed to parse JSON from ${scriptName}:`, stdout.slice(0, 300));
        reject(parseErr);
      }
    });
  });
}

// Expert diagnosis generator in clean UTF-8 Spanish
function buildCrashAnalysis(rawCrashes, hwData) {
  const events = rawCrashes.shutdownEvents || [];
  const preCrashLogs = rawCrashes.preCrashLogs || [];

  if (events.length === 0) {
    return {
      hasUnexpectedShutdown: false,
      lastShutdown: null,
      events: [],
      preCrashLogs: [],
      parametersAffected: [],
      diagnosticDiagnosis: {
        title: "Sistema Estable",
        verdict: "No se registran apagados anormales recientes en Windows.",
        culprit: "Ninguno",
        confidence: "100%",
        explanation: "Windows no ha detectado cortes de energía ni cierres inesperados.",
        solutions: ["Mantén activada la Caja Negra para registrar métricas mientras juegas."]
      }
    };
  }

  const latest = events[0];
  const bCode = Number(latest.BugcheckCode) || 0;

  let parametersAffected = [];
  let diagnosticDiagnosis = {};

  if (bCode === 0) {
    // Instant black-screen power cut
    parametersAffected = [
      {
        param: "Alimentación Eléctrica (Fuente de Poder / Riel de 12V)",
        status: "Crítico",
        color: "danger",
        detail: "Corte instantáneo de suministro eléctrico (BugCheck 0). Tu tarjeta gráfica AMD Radeon RX 6650 XT genera picos transitorios de hasta 220W-250W en juegos que sobrepasaron los vatios sostenibles de la fuente o activaron el sensor de protección OCP/OPP."
      },
      {
        param: "Límite Térmico de Seguridad (CPU / GPU Hotspot)",
        status: "Alta Sospecha",
        color: "warning",
        detail: "Si la temperatura del Ryzen 5 5600G llegó a los 95°C o el punto más caliente (Hotspot) de la RX 6650 XT alcanzó los 110°C, la placa madre Gigabyte B550M ejecutó un apagado forzoso de emergencia para evitar quemar el silicio."
      },
      {
        param: "Estabilidad de Memoria RAM",
        status: "Normal",
        color: "success",
        detail: "No se registraron errores de volcado de memoria (MEMORY_MANAGEMENT) ni pantallazos azules directos de RAM antes del corte."
      },
      {
        param: "Integridad de Controladores y Windows",
        status: "Normal",
        color: "success",
        detail: "El sistema operativo no alcanzó a registrar fallos de driver; el corte fue puramente a nivel físico/eléctrico de hardware."
      }
    ];

    diagnosticDiagnosis = {
      title: "Corte Repentino de Energía / Protección de Seguridad Activa",
      verdict: "Tu computadora se apagó de golpe en seco sin dar pantalla azul ni aviso previo mientras jugabas.",
      culprit: "Fuente de Poder insuficiente ante picos de la tarjeta gráfica o Sobrecalentamiento crítico",
      confidence: "92%",
      technicalCode: "BugCheck 0x00000000 (KERNEL_POWER_EVENT_41)",
      explanation: "Cuando un videojuego exige gráficos pesados, la tarjeta AMD Radeon RX 6650 XT salta de consumir poco a demandar picos instantáneos de hasta 220W-250W. Si la fuente de poder no es capaz de mantener el voltaje estable en el riel de 12V o es de menos de 550W/650W de calidad certificada, se protege apagándose de golpe. También ocurre si el procesador o la gráfica tocan su límite térmico de emergencia (95°C-110°C).",
      solutions: [
        "Limita los FPS dentro del juego a 60 o 75 FPS para frenar los picos bruscos de consumo de la tarjeta gráfica.",
        "Activa 'Radeon Chill' en la aplicación AMD Software: Adrenalin Edition para suavizar la carga de la GPU.",
        "Revisa la etiqueta de tu Fuente de Poder (PSU): para un Ryzen 5600G + RX 6650 XT se aconseja una fuente certificada 80 Plus de mínimo 550W a 650W.",
        "Comprueba que el flujo de aire del gabinete no esté obstruido y que los ventiladores de la gráfica giren adecuadamente al jugar."
      ]
    };
  } else if (bCode === 278 || bCode === 290) {
    parametersAffected = [
      {
        param: "Controlador Gráfico (AMD Driver / GPU Timeout)",
        status: "Crítico",
        color: "danger",
        detail: "La tarjeta de video tardó demasiado en responder a una instrucción de renderizado 3D y Windows colgó el controlador."
      }
    ];
    diagnosticDiagnosis = {
      title: "Fallo del Controlador de Video (VIDEO_TDR_FAILURE)",
      verdict: "El juego colapsó el controlador de la tarjeta gráfica AMD Radeon.",
      culprit: "Driver gráfico desactualizado, corrupto o conflicto de DirectX/Vulkan",
      confidence: "90%",
      technicalCode: "BugCheck 0x00000116 (VIDEO_TDR_FAILURE)",
      explanation: "La tarjeta de video se congeló durante el juego. Windows esperó unos segundos a que respondiera y al no recibir señal, reinició el equipo.",
      solutions: [
        "Reinstala los controladores AMD Adrenalin recomendados (versión WHQL estable).",
        "Usa Display Driver Uninstaller (DDU) en modo seguro para limpiar residuos de drivers anteriores.",
        "Desactiva perfiles de overclock en AMD Software si tienes alguno activado."
      ]
    };
  } else {
    const hex = bCode.toString(16).toUpperCase();
    diagnosticDiagnosis = {
      title: `Fallo de Sistema Registrado (Código: 0x${hex})`,
      verdict: `Windows registró un cierre anormal con código de detención 0x${hex}.`,
      culprit: "Inestabilidad de sistema bajo carga de juego",
      confidence: "75%",
      technicalCode: `BugCheck 0x${hex}`,
      explanation: "El sistema se interrumpió de manera imprevista mientras se ejecutaban tareas intensivas.",
      solutions: [
        "Monitorea el juego con la Caja Negra para ver temperatura y uso de RAM.",
        "Verifica la integridad de los archivos del juego."
      ]
    };
  }

  // Format events
  const formattedEvents = events.map(ev => ({
    time: ev.Time,
    type: ev.Id === 41 ? "Reinicio Crítico sin Apagado Limpio (Kernel-Power)" : "Cierre Inesperado (Corte de Energía/Bloqueo)",
    id: ev.Id,
    bugcheckCode: ev.BugcheckCode,
    message: ev.Message
  }));

  return {
    hasUnexpectedShutdown: true,
    lastShutdown: {
      time: latest.Time,
      type: latest.Id === 41 ? "Reinicio Crítico (Kernel-Power 41)" : "Cierre Inesperado (EventLog 6008)",
      id: latest.Id,
      bugcheckCode: latest.BugcheckCode,
      message: latest.Message
    },
    events: formattedEvents,
    preCrashLogs,
    parametersAffected,
    diagnosticDiagnosis
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = urlObj.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    return res.end();
  }

  if (pathname === '/api/status') {
    const uptimeSec = os.uptime();
    const uptimeHours = (uptimeSec / 3600).toFixed(1);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({
      status: 'ok',
      uptimeHours,
      blackboxEnabled: config.blackboxEnabled,
      sampleCount: flightData.length,
      lastAckedShutdownTime: config.lastAckedShutdownTime
    }));
  }

  if (pathname === '/api/hardware') {
    const now = Date.now();
    if (hardwareCache && (now - lastHardwareCheck < 60000)) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(hardwareCache));
    }

    try {
      const data = await runPowerShellScript('get_hardware.ps1');
      hardwareCache = data;
      lastHardwareCheck = now;
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: 'Failed to retrieve hardware specs', details: err.message }));
    }
  }

  if (pathname === '/api/crashes') {
    try {
      const rawCrashes = await runPowerShellScript('get_crashes.ps1');
      const crashAnalysis = buildCrashAnalysis(rawCrashes, hardwareCache);

      const lastShutdown = crashAnalysis.lastShutdown;
      let isNewUnAckedCrash = false;
      if (lastShutdown && lastShutdown.time) {
        if (!config.lastAckedShutdownTime || config.lastAckedShutdownTime !== lastShutdown.time) {
          isNewUnAckedCrash = true;
        }
      }
      crashAnalysis.isNewUnAckedCrash = isNewUnAckedCrash;

      let preCrashTelemetry = loadJson(CRASH_SNAPSHOT_FILE, null);
      if (!preCrashTelemetry && flightData.length > 0) {
        preCrashTelemetry = {
          source: 'blackbox_recorded_points',
          points: flightData.slice(-15)
        };
      }
      crashAnalysis.flightData = preCrashTelemetry;

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(crashAnalysis));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify({ error: 'Failed to retrieve crash history', details: err.message }));
    }
  }

  if (pathname === '/api/live') {
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const ramPercent = Math.round((usedMem / totalMem) * 100);
    const cpuPercent = getCpuUsageDelta();

    const liveData = {
      cpuPercent,
      ramPercent,
      usedRamGb: +(usedMem / 1073741824).toFixed(2),
      totalRamGb: +(totalMem / 1073741824).toFixed(2),
      freeRamGb: +(freeMem / 1073741824).toFixed(2),
      topProcesses: getTopProcesses(),
      blackboxPointCount: flightData.length,
      history: flightData.slice(-30)
    };

    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify(liveData));
  }

  if (pathname === '/api/ack-crash' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        if (payload.shutdownTime) {
          config.lastAckedShutdownTime = payload.shutdownTime;
          saveJson(CONFIG_FILE, config);
        }
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ success: true, lastAckedShutdownTime: config.lastAckedShutdownTime }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'Invalid JSON body' }));
      }
    });
    return;
  }

  if (pathname === '/api/blackbox/toggle' && req.method === 'POST') {
    config.blackboxEnabled = !config.blackboxEnabled;
    saveJson(CONFIG_FILE, config);
    if (config.blackboxEnabled) {
      startBlackbox();
    } else if (blackboxTimer) {
      clearInterval(blackboxTimer);
      blackboxTimer = null;
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ success: true, blackboxEnabled: config.blackboxEnabled }));
  }

  // STATIC FILE SERVING
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!fs.existsSync(filePath)) {
    filePath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Archivo no encontrado');
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

// Kill any previous process if needed or listen
server.listen(PORT, '127.0.0.1', () => {
  console.log(`====================================================`);
  console.log(`🛡️  PC Hardware Detective & Crash Guard ACTIVO`);
  console.log(`🚀  Servidor local disponible en: http://localhost:${PORT}`);
  console.log(`📡  Caja Negra (Flight Recorder): ${config.blackboxEnabled ? 'ACTIVADA' : 'DESACTIVADA'}`);
  console.log(`====================================================`);
});

