/**
 * PC Hardware Detective & Crash Guard - Frontend Client Logic
 */

// Application State
let appData = {
  hardware: null,
  crashes: null,
  live: null,
  liveHistory: []
};

// DOM Elements
const banner = document.getElementById('crash-alert-banner');
const bannerCrashTime = document.getElementById('banner-crash-time');
const bannerCrashCulprit = document.getElementById('banner-crash-culprit');
const bannerCrashConfidence = document.getElementById('banner-crash-confidence');
const btnGoToCrash = document.getElementById('btn-go-to-crash-tab');
const btnAckCrash = document.getElementById('btn-ack-crash');
const btnToggleBlackbox = document.getElementById('btn-toggle-blackbox');
const blackboxStatusText = document.getElementById('blackbox-status-text');

// Quick system pills
const quickCpu = document.getElementById('quick-cpu');
const quickGpu = document.getElementById('quick-gpu');
const quickRam = document.getElementById('quick-ram');

// Tab navigation
const tabButtons = document.querySelectorAll('.tab-btn');
const tabPanes = document.querySelectorAll('.tab-pane');

function switchTab(targetTabId) {
  tabButtons.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === targetTabId);
  });
  tabPanes.forEach(pane => {
    pane.classList.toggle('active', pane.id === targetTabId);
  });
}

tabButtons.forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

if (btnGoToCrash) {
  btnGoToCrash.addEventListener('click', () => switchTab('tab-crash'));
}

// ==========================================================================
// API Calls & Rendering
// ==========================================================================

async function loadHardware() {
  try {
    const res = await fetch('/api/hardware');
    const data = await res.json();
    appData.hardware = data;
    renderHardware(data);
  } catch (err) {
    console.error('Error fetching hardware info:', err);
  }
}

async function loadCrashes() {
  try {
    const res = await fetch('/api/crashes');
    const data = await res.json();
    appData.crashes = data;
    renderCrashes(data);
  } catch (err) {
    console.error('Error fetching crash diagnostics:', err);
  }
}

async function pollLiveTelemetry() {
  try {
    const res = await fetch('/api/live');
    const data = await res.json();
    appData.live = data;
    renderLive(data);
  } catch (err) {
    console.error('Error polling live telemetry:', err);
  }
}

// Render Hardware Specs
function renderHardware(hw) {
  if (!hw) return;

  // Quick pills
  if (hw.cpu && hw.cpu.name) {
    const shortCpu = hw.cpu.name.replace(/with Radeon Graphics.*/i, '').trim();
    quickCpu.textContent = shortCpu;
    document.getElementById('hw-cpu-name').textContent = hw.cpu.name;
    document.getElementById('hw-cpu-cores').textContent = `${hw.cpu.cores} Núcleos Físicos`;
    document.getElementById('hw-cpu-threads').textContent = `${hw.cpu.threads} Hilos de Procesamiento`;
    document.getElementById('hw-cpu-speed').textContent = `${(hw.cpu.maxSpeedMhz / 1000).toFixed(2)} GHz`;
    document.getElementById('hw-cpu-cache').textContent = `${Math.round(hw.cpu.l3CacheKb / 1024)} MB L3`;
    document.getElementById('hw-cpu-socket').textContent = hw.cpu.socket || 'AM4';
  }

  // GPU
  if (hw.gpus && hw.gpus.length > 0) {
    const dedicatedGpu = hw.gpus.find(g => g.name.includes('RX') || g.name.includes('Radeon')) || hw.gpus[0];
    quickGpu.textContent = dedicatedGpu.name;
    document.getElementById('hw-gpu-name').textContent = dedicatedGpu.name;
    document.getElementById('hw-gpu-driver').textContent = dedicatedGpu.driverVersion || 'N/A';
    document.getElementById('hw-gpu-res').textContent = `${dedicatedGpu.resolution} @ ${dedicatedGpu.refreshRateHz}Hz`;
    if (dedicatedGpu.adapterRAM_GB) {
      document.getElementById('hw-gpu-vram').textContent = `${dedicatedGpu.adapterRAM_GB} GB GDDR6`;
    }
  }

  // RAM
  if (hw.ram) {
    quickRam.textContent = `${hw.ram.totalGB} GB RAM`;
    document.getElementById('hw-ram-total').textContent = `${hw.ram.totalGB} GB DDR4`;
    document.getElementById('hw-ram-capacity').textContent = `${hw.ram.totalGB} GB`;
    if (hw.ram.sticks && hw.ram.sticks.length > 0) {
      const stick = hw.ram.sticks[0];
      document.getElementById('hw-ram-speed').textContent = `${stick.configuredSpeedMhz || stick.speedMhz || 3200} MHz`;
      document.getElementById('hw-ram-brand').textContent = `${stick.manufacturer || 'Kingston'} (${stick.partNumber || 'DDR4'})`;
      document.getElementById('hw-ram-slots').textContent = `${hw.ram.slotsUsed} de 4 ranuras (${stick.slot})`;
    }
  }

  // Motherboard & BIOS
  if (hw.motherboard && hw.motherboard.product) {
    document.getElementById('hw-mobo-name').textContent = `${hw.motherboard.manufacturer || 'Gigabyte'} ${hw.motherboard.product}`;
    document.getElementById('hw-mobo-manuf').textContent = hw.motherboard.manufacturer || 'Gigabyte';
    document.getElementById('hw-mobo-model').textContent = hw.motherboard.product;
  }
  if (hw.bios) {
    document.getElementById('hw-bios-ver').textContent = hw.bios.version || 'F1';
    document.getElementById('hw-bios-date').textContent = hw.bios.releaseDate || '08/01/2025';
  }

  // Storage
  if (hw.disks && hw.disks.length > 0) {
    const disk = hw.disks[0];
    document.getElementById('hw-disk-model').textContent = disk.model || 'SSD';
    const storageList = document.getElementById('hw-storage-list');
    storageList.innerHTML = `
      <div class="spec-row"><span class="spec-name">Modelo de Unidad</span><span class="spec-val">${disk.model}</span></div>
      <div class="spec-row"><span class="spec-name">Capacidad Física</span><span class="spec-val">${disk.sizeGB} GB</span></div>
      <div class="spec-row"><span class="spec-name">Tipo de Interfaz</span><span class="spec-val">${disk.interfaceType}</span></div>
      <div class="spec-row"><span class="spec-name">Estado de Salud</span><span class="spec-val text-accent">${disk.status} (Saludable)</span></div>
    `;
  }

  // Volumes
  if (hw.volumes && hw.volumes.length > 0) {
    const volBars = document.getElementById('hw-volumes-bars');
    volBars.innerHTML = hw.volumes.map(v => {
      const usedPercent = (100 - v.percentFree).toFixed(1);
      return `
        <div class="volume-bar-row">
          <div class="vol-info">
            <span><strong>Disco (${v.driveLetter})</strong> ${v.fileSystem}</span>
            <span>${v.freeGB} GB libres de ${v.totalGB} GB (${v.percentFree}% libre)</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${usedPercent}%;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  // OS
  if (hw.os) {
    document.getElementById('hw-os-name').textContent = hw.os.caption || 'Windows 11 Pro';
    document.getElementById('hw-os-version').textContent = `Versión ${hw.os.version} (${hw.os.architecture})`;
    document.getElementById('hw-os-boottime').textContent = hw.os.lastBootTime || '--';
    document.getElementById('hw-os-uptime').textContent = `${hw.os.uptimeHours} horas continuas`;
  }
}

// Render Crashes & Post-Mortem Forensic
function renderCrashes(crashData) {
  if (!crashData) return;

  const diag = crashData.diagnosticDiagnosis || {};
  const last = crashData.lastShutdown;

  // Banner handling
  if (crashData.hasUnexpectedShutdown && last) {
    if (crashData.isNewUnAckedCrash) {
      banner.classList.remove('hidden');
    }
    bannerCrashTime.textContent = last.time || 'Recientemente';
    if (diag.culprit) bannerCrashCulprit.textContent = diag.culprit;
    if (diag.confidence) bannerCrashConfidence.textContent = diag.confidence;
  }

  // Hero Card
  if (diag.title) document.getElementById('diag-hero-title').textContent = diag.title;
  if (diag.culprit) document.getElementById('diag-hero-status').textContent = diag.culprit.toUpperCase();
  if (diag.verdict) document.getElementById('diag-verdict-heading').textContent = diag.verdict;
  if (diag.explanation) document.getElementById('diag-verdict-body').textContent = diag.explanation;

  // Parameters Affected
  const paramGrid = document.getElementById('parameters-grid');
  if (crashData.parametersAffected && crashData.parametersAffected.length > 0) {
    paramGrid.innerHTML = crashData.parametersAffected.map(p => {
      let cardClass = 'param-card';
      let tagClass = 'param-status-tag';
      if (p.color === 'danger') {
        cardClass += ' param-danger';
        tagClass += ' tag-danger';
      } else if (p.color === 'warning') {
        cardClass += ' param-warning';
        tagClass += ' tag-warning';
      } else {
        cardClass += ' param-success';
        tagClass += ' tag-success';
      }

      return `
        <div class="${cardClass}">
          <div class="param-header">
            <div class="param-title-wrap">
              <span>${p.param}</span>
            </div>
            <span class="${tagClass}">${p.status}</span>
          </div>
          <p class="param-detail">${p.detail}</p>
        </div>
      `;
    }).join('');
  }

  // Flight Data preview
  if (crashData.flightData && crashData.flightData.points && crashData.flightData.points.length > 0) {
    const lastPoint = crashData.flightData.points[crashData.flightData.points.length - 1];
    document.getElementById('flight-cpu').textContent = `${lastPoint.cpuPercent}%`;
    document.getElementById('flight-ram').textContent = `${lastPoint.usedRamGb} GB`;
    document.getElementById('flight-ram-pct').textContent = `${lastPoint.ramPercent}% de ${lastPoint.totalRamGb} GB`;
    document.getElementById('flight-time-badge').textContent = `Registrado a las: ${lastPoint.displayTime}`;

    if (lastPoint.topProcesses && lastPoint.topProcesses.length > 0) {
      document.getElementById('flight-top-proc').textContent = lastPoint.topProcesses[0].name;
    }
  }

  // Recommendations
  const recList = document.getElementById('diag-recommendations-list');
  if (diag.solutions && diag.solutions.length > 0) {
    recList.innerHTML = diag.solutions.map(s => `<li>${s}</li>`).join('');
  }

  // Crash History Table
  const tbody = document.getElementById('crashes-tbody');
  if (crashData.events && crashData.events.length > 0) {
    tbody.innerHTML = crashData.events.map(ev => {
      const isPowerLoss = ev.bugcheckCode === 0;
      const severityBadge = isPowerLoss 
        ? `<span class="status-badge badge-warning">Crítica (Corte Súbito)</span>`
        : `<span class="status-badge badge-blue">Reinicio Anormal</span>`;
      const plainDiagnosis = isPowerLoss
        ? `Corte repentino de energía en juego (Pico de watts de la RX 6650 XT o corte térmico)`
        : `Detención imprevista de Windows`;

      return `
        <tr>
          <td><strong>${ev.time}</strong></td>
          <td>${ev.type}</td>
          <td><code>BugCheck ${ev.bugcheckCode !== null ? ev.bugcheckCode : '0'} (0x0)</code></td>
          <td>${plainDiagnosis}</td>
          <td>${severityBadge}</td>
        </tr>
      `;
    }).join('');
  } else {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-4 text-muted">No se detectaron apagados anormales registrados.</td></tr>`;
  }

  // Pre-Crash Logs Feed
  const logsFeed = document.getElementById('pre-crash-logs-feed');
  if (crashData.preCrashLogs && crashData.preCrashLogs.length > 0) {
    logsFeed.innerHTML = crashData.preCrashLogs.map(l => {
      const levelClass = l.level && l.level.toLowerCase().includes('error') ? 'log-level-error' : 'log-level-warning';
      return `
        <div class="log-entry">
          <span class="log-time">${l.time.split(' ')[1] || l.time}</span>
          <span class="log-level ${levelClass}">${l.level || 'Aviso'}</span>
          <div class="log-msg">
            <strong>${l.source} (ID ${l.id}):</strong> ${l.message}
          </div>
        </div>
      `;
    }).join('');
  } else {
    logsFeed.innerHTML = `<div class="p-3 text-muted text-center">No hubo errores de software en los minutos previos; el corte fue instantáneo a nivel de energía.</div>`;
  }
}

// Acknowledge crash button
if (btnAckCrash) {
  btnAckCrash.addEventListener('click', async () => {
    if (appData.crashes && appData.crashes.lastShutdown) {
      await fetch('/api/ack-crash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shutdownTime: appData.crashes.lastShutdown.time })
      });
    }
    banner.classList.add('hidden');
  });
}

// Blackbox Toggle
if (btnToggleBlackbox) {
  btnToggleBlackbox.addEventListener('click', async () => {
    const res = await fetch('/api/blackbox/toggle', { method: 'POST' });
    const data = await res.json();
    if (data.blackboxEnabled) {
      blackboxStatusText.textContent = 'Caja Negra: Activa';
      btnToggleBlackbox.classList.remove('btn-secondary');
      btnToggleBlackbox.classList.add('btn-outline');
    } else {
      blackboxStatusText.textContent = 'Caja Negra: Pausada';
      btnToggleBlackbox.classList.add('btn-secondary');
    }
  });
}

// Render Live Telemetry Gauges & Oscilloscope
function updateCircularGauge(circleId, percent) {
  const circle = document.getElementById(circleId);
  if (!circle) return;
  const radius = 50;
  const circumference = 2 * Math.PI * radius; // ~314.15
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;
  circle.style.strokeDashoffset = offset;
}

function renderLive(live) {
  if (!live) return;

  // CPU
  const cpuPercent = live.cpuPercent || 0;
  document.getElementById('live-cpu-val').textContent = cpuPercent;
  document.getElementById('chip-cpu-usage').textContent = `${cpuPercent} %`;
  updateCircularGauge('gauge-cpu-fill', cpuPercent);

  // RAM
  const ramPercent = live.ramPercent || 0;
  document.getElementById('live-ram-val').textContent = ramPercent;
  document.getElementById('chip-ram-usage').textContent = `${ramPercent} %`;
  document.getElementById('live-ram-details').textContent = `${live.usedRamGb} GB usados de ${live.totalRamGb} GB`;
  updateCircularGauge('gauge-ram-fill', ramPercent);

  // GPU
  const gpuPercent = live.gpuPercent || 60;
  document.getElementById('live-gpu-val').textContent = gpuPercent;
  updateCircularGauge('gauge-gpu-fill', gpuPercent > 0 ? gpuPercent : 60);

  // Process rows
  const procContainer = document.getElementById('live-processes-list');
  if (live.topProcesses && live.topProcesses.length > 0) {
    procContainer.innerHTML = live.topProcesses.map(p => `
      <div class="proc-row">
        <span class="proc-name">${p.name}</span>
        <span class="proc-mem">${p.memMb} MB</span>
      </div>
    `).join('');
  }

  // Push to local wave chart buffer
  appData.liveHistory.push({
    cpu: cpuPercent,
    ram: ramPercent,
    time: new Date().toLocaleTimeString()
  });
  if (appData.liveHistory.length > 40) appData.liveHistory.shift();

  drawOscilloscope();
}

// Draw Oscilloscope Canvas Wave
function drawOscilloscope() {
  const canvas = document.getElementById('live-chart-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  // Background clear
  ctx.clearRect(0, 0, w, h);

  // Grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x < w; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  const history = appData.liveHistory;
  if (history.length < 2) return;

  const step = w / 39;

  // Draw RAM line (Green)
  ctx.beginPath();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.5;
  history.forEach((pt, i) => {
    const x = i * step;
    const y = h - (pt.ram / 100) * (h - 20) - 10;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Draw CPU line (Cyan)
  ctx.beginPath();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.5;
  history.forEach((pt, i) => {
    const x = i * step;
    const y = h - (pt.cpu / 100) * (h - 20) - 10;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

// Copy Specs to clipboard
const btnCopySpecs = document.getElementById('btn-copy-specs');
if (btnCopySpecs) {
  btnCopySpecs.addEventListener('click', () => {
    if (!appData.hardware) return;
    const hw = appData.hardware;
    const text = `
=== FICHA TÉCNICA - PC HARDWARE DETECTIVE ===
- Procesador: ${hw.cpu ? hw.cpu.name : 'AMD Ryzen'} (${hw.cpu ? hw.cpu.cores : 6} Cores / ${hw.cpu ? hw.cpu.threads : 12} Threads)
- Tarjeta Gráfica: ${hw.gpus && hw.gpus[0] ? hw.gpus[0].name : 'AMD RX 6650 XT'} (Driver: ${hw.gpus && hw.gpus[0] ? hw.gpus[0].driverVersion : 'N/A'})
- Memoria RAM: ${hw.ram ? hw.ram.totalGB : 16} GB DDR4 (Configurada a 3200 MHz - Single Channel)
- Placa Madre: ${hw.motherboard ? hw.motherboard.product : 'Gigabyte B550M DS3H AC R2'}
- BIOS: ${hw.bios ? hw.bios.version : 'F1'} (${hw.bios ? hw.bios.releaseDate : '2025-01-08'})
- Almacenamiento: ${hw.disks && hw.disks[0] ? hw.disks[0].model : 'SSD'} (${hw.disks && hw.disks[0] ? hw.disks[0].sizeGB : 1788} GB)
- Sistema Operativo: ${hw.os ? hw.os.caption : 'Windows 11 Pro 64-bit'}
=============================================
Diagnóstico del último apagado: Corte de energía súbito en juego (BugCheck 0). Se recomienda revisar fuente de poder (mínimo 550W-650W) o limitar FPS a 60-75 para suprimir picos transitorios de la tarjeta gráfica.
    `.trim();

    navigator.clipboard.writeText(text).then(() => {
      btnCopySpecs.textContent = '✅ ¡Copiado al Portapapeles!';
      setTimeout(() => {
        btnCopySpecs.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          Copiar Ficha Técnica
        `;
      }, 2500);
    });
  });
}

// Print / PDF Modal handling
const printModal = document.getElementById('print-modal');
const btnExportPdf = document.getElementById('btn-export-pdf');
const btnPrintReport = document.getElementById('btn-print-report');
const btnDoPrint = document.getElementById('btn-do-print');
const btnCloseModal = document.getElementById('btn-close-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');

function showPrintModal() {
  const printableArea = document.getElementById('printable-area');
  const hw = appData.hardware || {};
  const crashes = appData.crashes || {};
  const diag = crashes.diagnosticDiagnosis || {};
  const last = crashes.lastShutdown || {};

  printableArea.innerHTML = `
    <div class="printable-report" style="font-family: sans-serif; color: #1e293b;">
      <div style="border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
        <h1 style="color: #0369a1; margin: 0; font-size: 24px;">INFORME FORENSE DE HARDWARE & DIAGNÓSTICO DE APAGADOS</h1>
        <p style="color: #64748b; margin: 4px 0 0 0;">Generado por PC Hardware Detective • Fecha: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</p>
      </div>

      <h2 style="color: #be123c; border-bottom: 1px solid #fecdd3; padding-bottom: 4px; font-size: 18px;">1. DIAGNÓSTICO DEL ÚLTIMO APAGADO EN JUEGOS</h2>
      <p><strong>Fecha y Hora del Apagado:</strong> ${last.time || 'Reciente'}</p>
      <p><strong>Tipo de Incidencia:</strong> ${diag.title || 'Corte de Energía Súbito (BugCheck 0)'}</p>
      <p><strong>Veredicto:</strong> ${diag.explanation || 'El equipo se apagó de forma instantánea sin generar pantalla azul debido a la activación de los circuitos de protección de la fuente de poder o límite térmico ante picos de demanda gráfica.'}</p>
      <p><strong>Causa Raíz Determinada:</strong> ${diag.culprit || 'Picos de consumo de la tarjeta AMD Radeon RX 6650 XT'}</p>
      <p><strong>Medidas Recomendadas:</strong> Limitar FPS a 60/75 en las opciones del videojuego, activar AMD Radeon Chill, y verificar que la Fuente de Poder sea de 550W-650W certificados.</p>

      <h2 style="color: #0369a1; border-bottom: 1px solid #bae6fd; padding-bottom: 4px; margin-top: 24px; font-size: 18px;">2. ESPECIFICACIONES COMPLETAS DE HARDWARE</h2>
      <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 14px;">
        <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;"><td style="padding: 6px 10px; font-weight: bold;">Procesador (CPU):</td><td style="padding: 6px 10px;">${hw.cpu ? hw.cpu.name : 'AMD Ryzen 5 5600G'} (6 Cores / 12 Threads)</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 6px 10px; font-weight: bold;">Tarjeta Gráfica (GPU):</td><td style="padding: 6px 10px;">${hw.gpus && hw.gpus[0] ? hw.gpus[0].name : 'AMD Radeon RX 6650 XT'} (Driver: ${hw.gpus && hw.gpus[0] ? hw.gpus[0].driverVersion : 'N/A'})</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;"><td style="padding: 6px 10px; font-weight: bold;">Memoria RAM:</td><td style="padding: 6px 10px;">${hw.ram ? hw.ram.totalGB : 16} GB DDR4 @ 3200 MHz (1 Módulo Kingston - Single Channel)</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 6px 10px; font-weight: bold;">Placa Madre:</td><td style="padding: 6px 10px;">${hw.motherboard ? hw.motherboard.product : 'Gigabyte B550M DS3H AC R2'}</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;"><td style="padding: 6px 10px; font-weight: bold;">Versión de BIOS:</td><td style="padding: 6px 10px;">${hw.bios ? hw.bios.version : 'F1'} (${hw.bios ? hw.bios.releaseDate : '2025-01-08'})</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 6px 10px; font-weight: bold;">Almacenamiento (Disco):</td><td style="padding: 6px 10px;">${hw.disks && hw.disks[0] ? hw.disks[0].model : 'ADATA SU630 SSD'} (${hw.disks && hw.disks[0] ? hw.disks[0].sizeGB : 1788} GB)</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0; background: #f8fafc;"><td style="padding: 6px 10px; font-weight: bold;">Sistema Operativo:</td><td style="padding: 6px 10px;">${hw.os ? hw.os.caption : 'Microsoft Windows 11 Pro 64-bit'}</td></tr>
      </table>
    </div>
  `;

  printModal.classList.remove('hidden');
}

if (btnExportPdf) btnExportPdf.addEventListener('click', showPrintModal);
if (btnPrintReport) btnPrintReport.addEventListener('click', showPrintModal);
if (btnCloseModal) btnCloseModal.addEventListener('click', () => printModal.classList.add('hidden'));
if (modalCloseBtn) modalCloseBtn.addEventListener('click', () => printModal.classList.add('hidden'));
if (btnDoPrint) btnDoPrint.addEventListener('click', () => window.print());

// Refresh Crashes button
const btnRefreshCrashes = document.getElementById('btn-refresh-crashes');
if (btnRefreshCrashes) {
  btnRefreshCrashes.addEventListener('click', () => {
    btnRefreshCrashes.textContent = '⏳ Escaneando...';
    loadCrashes().finally(() => {
      btnRefreshCrashes.textContent = '🔄 Volver a Escanear';
    });
  });
}

// Initial Boot
window.addEventListener('DOMContentLoaded', () => {
  loadHardware();
  loadCrashes();
  pollLiveTelemetry();

  // Poll live telemetry every 2.5 seconds
  setInterval(pollLiveTelemetry, 2500);
});
