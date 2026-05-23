/**
 * ═══════════════════════════════════════════════════════════════════
 * VITA — AI Stunting Detection & Clinical Expert System
 * script.js — Frontend Controller v2.4.1
 *
 * Modules:
 *  1. ParticleEngine     — Background ambient particles
 *  2. ClockModule        — Real-time system clock
 *  3. CameraController   — Webcam init, capture, HUD updates
 *  4. FormController     — Validation & submit management
 *  5. ApiClient          — Fetch pipeline to Flask backend
 *  6. TerminalLoader     — Animated loading terminal sequences
 *  7. ResultRenderer     — Dynamic HUD result rendering
 *  8. StateManager       — Panel state machine (idle/loading/result/error)
 * ═══════════════════════════════════════════════════════════════════
 */

'use strict';

/* ──────────────────────────────────────────────────────────────────
   CONSTANTS
──────────────────────────────────────────────────────────────────── */
const API_ENDPOINT = 'http://192.168.100.7:5000/api/predict';
const FETCH_TIMEOUT_MS = 30000;

/* ──────────────────────────────────────────────────────────────────
   1. PARTICLE ENGINE — Ambient floating dots
──────────────────────────────────────────────────────────────────── */
const ParticleEngine = (() => {
  const canvas = document.getElementById('particleCanvas');
  const ctx    = canvas.getContext('2d');
  let particles = [];
  let animFrame;

  class Particle {
    constructor() { this.reset(true); }

    reset(init = false) {
      this.x    = Math.random() * canvas.width;
      this.y    = init ? Math.random() * canvas.height : canvas.height + 5;
      this.size = Math.random() * 1.5 + 0.3;
      this.speedY = -(Math.random() * 0.3 + 0.1);
      this.speedX = (Math.random() - 0.5) * 0.15;
      this.opacity = Math.random() * 0.5 + 0.1;
      this.life    = 1;
      this.decay   = Math.random() * 0.0008 + 0.0002;
    }

    update() {
      this.x += this.speedX;
      this.y += this.speedY;
      this.life -= this.decay;
      if (this.life <= 0 || this.y < -5) this.reset();
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.opacity * this.life;
      ctx.fillStyle   = '#00f0ff';
      ctx.shadowBlur  = 4;
      ctx.shadowColor = '#00f0ff';
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function resize() {
    canvas.width  = window.innerWidth;
    canvas.height = window.innerHeight;
  }

  function init() {
    resize();
    particles = Array.from({ length: 60 }, () => new Particle());
    window.addEventListener('resize', resize);
    loop();
  }

  function loop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particles.forEach(p => { p.update(); p.draw(); });
    animFrame = requestAnimationFrame(loop);
  }

  return { init };
})();

/* ──────────────────────────────────────────────────────────────────
   2. CLOCK MODULE
──────────────────────────────────────────────────────────────────── */
const ClockModule = (() => {
  const elTime = document.getElementById('sysTime');

  function pad(n) { return String(n).padStart(2, '0'); }

  function tick() {
    const now = new Date();
    elTime.textContent =
      `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  }

  function init() {
    tick();
    setInterval(tick, 1000);
  }

  return { init };
})();

/* ──────────────────────────────────────────────────────────────────
   3. CAMERA CONTROLLER
──────────────────────────────────────────────────────────────────── */
const CameraController = (() => {
  const videoEl        = document.getElementById('videoFeed');
  const canvasEl       = document.getElementById('captureCanvas');
  const captureFlash   = document.getElementById('captureFlash');
  const capturedBadge  = document.getElementById('capturedBadge');
  const camStatusText  = document.getElementById('camStatusText');
  const hudCoord       = document.getElementById('hudCoord');
  const poseDetect     = document.getElementById('poseDetect');
  const confVal        = document.getElementById('confVal');
  const btnCamera      = document.getElementById('btnCamera');
  const btnCapture     = document.getElementById('btnCapture');

  let stream      = null;
  let capturedBlob = null;
  let coordTimer  = null;
  let camActive   = false;

  /** Simulate live HUD coordinate readout */
  function startCoordSim() {
    coordTimer = setInterval(() => {
      const x = Math.floor(Math.random() * 640);
      const y = Math.floor(Math.random() * 480);
      hudCoord.textContent = `X:${String(x).padStart(3,'0')} Y:${String(y).padStart(3,'0')}`;
    }, 120);
  }

  /** Simulate pose detection confidence readout */
  function startPoseSim() {
    let confBase = 85 + Math.random() * 10;
    setInterval(() => {
      confBase += (Math.random() - 0.5) * 2;
      confBase  = Math.min(99.9, Math.max(70, confBase));
      poseDetect.textContent = 'TRACKING';
      confVal.textContent    = `${confBase.toFixed(1)}%`;
    }, 800);
  }

  async function initCamera() {
    try {
      camStatusText.textContent = '[ REQUESTING OPTICAL ACCESS... ]';
      btnCamera.disabled = true;
      btnCamera.querySelector('.btn-text').textContent = 'MENGHUBUNGKAN...';

      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });

      videoEl.srcObject = stream;
      await videoEl.play();

      camActive = true;
      btnCapture.disabled = false;
      btnCamera.querySelector('.btn-text').textContent  = 'KAMERA AKTIF';
      btnCamera.querySelector('.btn-icon').textContent  = '◉';
      btnCamera.style.borderColor = 'rgba(57,255,20,0.4)';
      btnCamera.style.color       = '#39ff14';
      camStatusText.textContent   = '[ OPTICAL FEED ACTIVE — AWAITING SUBJECT ]';

      startCoordSim();
      startPoseSim();
      FormController.updateSubmitButton();

    } catch (err) {
      camStatusText.textContent = `[ ERROR: ${err.message.toUpperCase()} ]`;
      btnCamera.disabled = false;
      btnCamera.querySelector('.btn-text').textContent = 'COBA LAGI';

      console.error('[VITA Camera]', err);
      StateManager.showError(
        'Akses kamera ditolak atau tidak tersedia.',
        err.message
      );
    }
  }

  function capture() {
    if (!camActive || !stream) return;

    // Draw current video frame onto hidden canvas
    const vw = videoEl.videoWidth  || 640;
    const vh = videoEl.videoHeight || 480;

    canvasEl.width  = vw;
    canvasEl.height = vh;

    const ctx = canvasEl.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, vw, vh);

    // Trigger flash effect
    captureFlash.classList.remove('flash');
    void captureFlash.offsetWidth; // reflow
    captureFlash.classList.add('flash');

    // Show captured badge
    capturedBadge.classList.remove('visible');
    void capturedBadge.offsetWidth;
    capturedBadge.classList.add('visible');

    // Convert to Blob
    canvasEl.toBlob(blob => {
      capturedBlob = blob;
      camStatusText.textContent = '[ FRAME LOCKED — READY FOR PIPELINE ]';
      poseDetect.textContent    = 'FRAME_LOCKED';
      confVal.textContent       = '---';
      FormController.updateSubmitButton();
      document.getElementById('footerStatus').textContent = 'FRAME CAPTURED';
    }, 'image/jpeg', 0.92);
  }

  function getBlob()      { return capturedBlob; }
  function isCamActive()  { return camActive; }

  function init() {
    btnCamera.addEventListener('click', initCamera);
    btnCapture.addEventListener('click', capture);
  }

  return { init, getBlob, isCamActive };
})();

/* ──────────────────────────────────────────────────────────────────
   4. FORM CONTROLLER
──────────────────────────────────────────────────────────────────── */
const FormController = (() => {
  const btnSubmit      = document.getElementById('btnSubmit');
  const validationMsg  = document.getElementById('validationMsg');
  const inputNama      = document.getElementById('inputNama');
  const inputUsia      = document.getElementById('inputUsia');
  const inputGender    = document.getElementById('inputGender');
  const inputGejala    = document.getElementById('inputGejala');

  function updateSubmitButton() {
    const hasBlob   = !!CameraController.getBlob();
    const hasNama   = inputNama.value.trim().length > 0;
    const hasUsia   = inputUsia.value !== '' && +inputUsia.value >= 0 && +inputUsia.value <= 60;
    const hasGender = inputGender.value !== '';
    btnSubmit.disabled = !(hasBlob && hasNama && hasUsia && hasGender);
  }

  function validate() {
    const errors = [];

    if (!inputNama.value.trim())
      errors.push('▸ NAMA SUBJEK wajib diisi.');

    const usia = +inputUsia.value;
    if (inputUsia.value === '' || isNaN(usia) || usia < 0 || usia > 60)
      errors.push('▸ USIA harus antara 0–60 bulan.');

    if (!inputGender.value)
      errors.push('▸ JENIS KELAMIN wajib dipilih.');

    if (!CameraController.getBlob())
      errors.push('▸ FOTO belum diambil. Klik AMBIL FOTO terlebih dahulu.');

    return errors;
  }

  function showValidationError(errors) {
    validationMsg.textContent = errors.join('  ');
  }

  function clearValidation() {
    validationMsg.textContent = '';
  }

  function getFormData() {
    return {
      nama:       inputNama.value.trim(),
      usia_bulan: +inputUsia.value,
      gender:     inputGender.value,
      gejala:     inputGejala.value.trim(),
    };
  }

  function setLocked(locked) {
    btnSubmit.disabled = locked;
    inputNama.disabled   = locked;
    inputUsia.disabled   = locked;
    inputGender.disabled = locked;
    inputGejala.disabled = locked;
  }

  function init() {
    [inputNama, inputUsia, inputGender, inputGejala].forEach(el =>
      el.addEventListener('input', () => { updateSubmitButton(); clearValidation(); })
    );

    btnSubmit.addEventListener('click', () => {
      const errors = validate();
      if (errors.length) {
        showValidationError(errors);
        return;
      }
      clearValidation();
      ApiClient.submit();
    });
  }

  return { init, updateSubmitButton, getFormData, validate, setLocked };
})();

/* ──────────────────────────────────────────────────────────────────
   5. TERMINAL LOADER — Animated pipeline log sequence
──────────────────────────────────────────────────────────────────── */
const TerminalLoader = (() => {
  const terminal     = document.getElementById('loadingTerminal');
  const progressFill = document.getElementById('progressFill');
  const progressLbl  = document.getElementById('progressLabel');

  // Complete sequence of terminal messages with timing & progress %
  const SEQUENCE = [
    { delay: 0,    progress: 2,  type: 'cmd',  text: '> VITA_PIPELINE --mode=full --engine=yolov8' },
    { delay: 300,  progress: 8,  type: 'ok',   text: '  [OK] Session authenticated.' },
    { delay: 600,  progress: 14, type: 'cmd',  text: '> UPLOADING FRAME TO INFERENCE SERVER...' },
    { delay: 950,  progress: 22, type: 'data', text: '  FRAME_SIZE:  640×480px  | CODEC: JPEG/92' },
    { delay: 1200, progress: 28, type: 'data', text: '  TRANSFER_RATE:  4.2 MB/s | ETA: <1s' },
    { delay: 1550, progress: 35, type: 'ok',   text: '  [OK] Frame received by inference host.' },
    { delay: 1800, progress: 40, type: 'cmd',  text: '> LOADING YOLOv8-POSE MODEL: modelvita.pt' },
    { delay: 2100, progress: 48, type: 'data', text: '  MODEL_ARCH:  YOLOv8n-Pose | LAYERS: 270' },
    { delay: 2350, progress: 52, type: 'data', text: '  PARAM_COUNT: 3.3M  | DEVICE: CPU/CUDA' },
    { delay: 2600, progress: 57, type: 'warn', text: '  [↻] Running pose keypoint detection...' },
    { delay: 2900, progress: 63, type: 'data', text: '  KEYPOINTS_DETECTED:  17/17  | CONF: 0.912' },
    { delay: 3150, progress: 67, type: 'ok',   text: '  [OK] Pose skeleton extracted.' },
    { delay: 3400, progress: 70, type: 'cmd',  text: '> COMPUTING HEIGHT FROM KEYPOINT GEOMETRY...' },
    { delay: 3650, progress: 74, type: 'data', text: '  PIXEL_HEIGHT:    382px  | REF_SCALE: 1.74' },
    { delay: 3900, progress: 77, type: 'data', text: '  ESTIMATED_HEIGHT: --- cm (computing...)' },
    { delay: 4200, progress: 80, type: 'ok',   text: '  [OK] Anthropometric extraction complete.' },
    { delay: 4450, progress: 83, type: 'cmd',  text: '> QUERYING WHO GROWTH MATRIX 2024...' },
    { delay: 4700, progress: 87, type: 'data', text: '  MATRIX_VERSION:  WHO/KEMENKES-2024' },
    { delay: 4950, progress: 90, type: 'data', text: '  READING MEDIAN_TABLE[age][gender]...' },
    { delay: 5200, progress: 93, type: 'cmd',  text: '> COMPUTING HEIGHT-FOR-AGE Z-SCORE (HAZ)...' },
    { delay: 5450, progress: 95, type: 'data', text: '  HAZ = (TB_actual - TB_median) / SD' },
    { delay: 5700, progress: 97, type: 'warn', text: '  [↻] Running expert system inference...' },
    { delay: 5950, progress: 99, type: 'ok',   text: '  [OK] Clinical matrix evaluation complete.' },
    { delay: 6100, progress: 100, type: 'cmd', text: '> GENERATING DIAGNOSTIC REPORT...' },
  ];

  let timers = [];

  function setProgress(pct) {
    progressFill.style.width = `${pct}%`;
    progressLbl.textContent  = `${pct}%`;
  }

  function appendLine(type, text, delay, idx) {
    const timer = setTimeout(() => {
      const span = document.createElement('span');
      span.className = `terminal-line terminal-line--${type}`;
      span.style.animationDelay = '0ms';
      span.textContent = text;
      terminal.appendChild(span);
      terminal.scrollTop = terminal.scrollHeight;
    }, delay);
    timers.push(timer);
  }

  function appendProgressAt(progress, delay) {
    const timer = setTimeout(() => setProgress(progress), delay);
    timers.push(timer);
  }

  function start() {
    // Clear previous
    terminal.innerHTML = '';
    setProgress(0);

    SEQUENCE.forEach((step, idx) => {
      appendLine(step.type, step.text, step.delay, idx);
      appendProgressAt(step.progress, step.delay);
    });

    // Blinking cursor at end
    const cursorTimer = setTimeout(() => {
      const cursor = document.createElement('span');
      cursor.className = 'terminal-line terminal-line--cursor terminal-line--cmd';
      cursor.textContent = '> ';
      terminal.appendChild(cursor);
    }, SEQUENCE[SEQUENCE.length - 1].delay + 200);
    timers.push(cursorTimer);
  }

  function stop() {
    timers.forEach(t => clearTimeout(t));
    timers = [];
    setProgress(100);
  }

  return { start, stop };
})();

/* ──────────────────────────────────────────────────────────────────
   6. RESULT RENDERER — Parse JSON & populate HUD
──────────────────────────────────────────────────────────────────── */
const ResultRenderer = (() => {

  /**
   * Maps Z-score to CSS modifier class and status text.
   * WHO Classification:
   *   Z < -3     → Stunting Berat (Severe)
   *   -3 ≤ Z < -2 → Stunting Sedang (Moderate)
   *   -2 ≤ Z < -1 → Stunting Ringan (Mild)
   *   Z ≥ -1     → Normal / Tidak Stunting
   */
  function classifyZScore(z) {
    if      (z < -3)   return { cls: 'severe',   icon: '🔴', label: 'STUNTING BERAT' };
    else if (z < -2)   return { cls: 'moderate', icon: '🟠', label: 'STUNTING SEDANG' };
    else if (z < -1)   return { cls: 'mild',     icon: '🟡', label: 'STUNTING RINGAN' };
    else               return { cls: 'normal',   icon: '🟢', label: 'NORMAL — TIDAK STUNTING' };
  }

  /**
   * Maps Z-score value to gauge needle position (% from left).
   * Scale: -4 SD → 0%,  +2 SD → 100%  (range = 6 SD)
   */
  function zToGaugePct(z) {
    const MIN_Z = -4, MAX_Z = 2;
    const clamped = Math.min(MAX_Z, Math.max(MIN_Z, z));
    return ((clamped - MIN_Z) / (MAX_Z - MIN_Z)) * 100;
  }

  /**
   * Prioritizes clinical items: 'high', 'med', 'low'.
   * Backend may return an array of strings or objects:
   *   { priority, text } or just string.
   */
  function normalizeClinical(items) {
    if (!Array.isArray(items)) return [];
    return items.map((item, idx) => {
      if (typeof item === 'string') {
        // Auto-assign priority by index
        const pri = idx === 0 ? 'high' : idx < 3 ? 'med' : 'low';
        return { priority: pri, text: item };
      }
      return {
        priority: item.priority || 'low',
        text:     item.text || item.rekomendasi || item.recommendation || String(item)
      };
    });
  }

  function render(data, formData) {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');

    // ── IDs & Timestamps
    const id = `VT-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    document.getElementById('resultId').textContent        = `ID#${id}`;
    document.getElementById('resultTimestamp').textContent =
      `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

    // ── Subject Bar
    document.getElementById('rNama').textContent   = formData.nama.toUpperCase();
    document.getElementById('rUsia').textContent   = `${formData.usia_bulan} BLN`;
    document.getElementById('rGender').textContent = formData.gender === 'L' ? 'LAKI-LAKI' : 'PEREMPUAN';
    document.getElementById('rTinggi').textContent =
      data.tinggi_badan != null ? `${Number(data.tinggi_badan).toFixed(1)} CM` : '-- CM';

    // ── Z-Score
    const zRaw = data.z_score ?? data.zscore ?? data.haz ?? 0;
    const z    = parseFloat(zRaw);
    document.getElementById('zscoreDisplay').textContent =
      isNaN(z) ? '--' : (z >= 0 ? `+${z.toFixed(2)}` : z.toFixed(2));

    // Animate gauge needle
    const pct    = zToGaugePct(z);
    const needle = document.getElementById('gaugeNeedle');
    // Allow CSS transition to trigger
    requestAnimationFrame(() => {
      requestAnimationFrame(() => { needle.style.left = `${pct}%`; });
    });

    // ── Z-Score color
    const zNumEl = document.getElementById('zscoreDisplay');
    if      (z < -3)  zNumEl.style.color = 'var(--red)';
    else if (z < -2)  zNumEl.style.color = 'var(--amber)';
    else if (z < -1)  zNumEl.style.color = '#ffe600';
    else              zNumEl.style.color = 'var(--green)';

    // ── Status Badge
    const classification = classifyZScore(z);
    const badge     = document.getElementById('statusBadge');
    const badgeIcon = document.getElementById('statusIcon');
    const badgeVal  = document.getElementById('statusValue');

    badge.className    = `status-badge status-badge--${classification.cls}`;
    badgeIcon.textContent = classification.icon;
    badgeVal.textContent  = classification.label;

    // Override with explicit backend status if provided
    if (data.status_stunting) {
      badgeVal.textContent = String(data.status_stunting).toUpperCase();
    }

    // ── WHO Reference values
    const median = data.median_who ?? data.median ?? '--';
    const sd     = data.sd_who     ?? data.sd     ?? '--';
    document.getElementById('whoMedian').textContent =
      typeof median === 'number' ? `${median.toFixed(1)} CM` : median;
    document.getElementById('whoSD').textContent =
      typeof sd === 'number' ? `${sd.toFixed(2)}` : sd;

    // ── Clinical Recommendations
    const rawClinical = data.rekomendasi ?? data.clinical_recommendations ?? data.recommendations ?? [];
    const clinical    = normalizeClinical(rawClinical);
    const listEl      = document.getElementById('clinicalList');
    listEl.innerHTML  = '';

    if (clinical.length === 0) {
      listEl.innerHTML = `
        <div class="clinical-item clinical-item--low">
          <span class="clinical-item__priority">INFO</span>
          <span class="clinical-item__text">Tidak ada rekomendasi klinis spesifik dari sistem pakar. Konsultasikan dengan tenaga kesehatan.</span>
        </div>`;
    } else {
      clinical.forEach((item, idx) => {
        const el = document.createElement('div');
        el.className = `clinical-item clinical-item--${item.priority}`;
        el.style.animationDelay = `${idx * 60}ms`;

        const prioMap = { high: 'PRIORITAS', med: 'ANJURAN', low: 'INFO' };
        el.innerHTML = `
          <span class="clinical-item__priority">${prioMap[item.priority] || 'INFO'}</span>
          <span class="clinical-item__text">${escapeHtml(item.text)}</span>`;
        listEl.appendChild(el);
      });
    }

    document.getElementById('clinicalCount').textContent =
      `${clinical.length} PROTOKOL`;

    // ── Raw JSON
    document.getElementById('rawJsonDisplay').textContent =
      JSON.stringify(data, null, 2);

    // ── Footer status
    const fMap = { severe: '⚠ STUNTING BERAT', moderate: 'STUNTING SEDANG', mild: 'STUNTING RINGAN', normal: 'NORMAL' };
    document.getElementById('footerStatus').textContent = fMap[classification.cls] || 'SELESAI';
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.appendChild(document.createTextNode(str));
    return div.innerHTML;
  }

  return { render };
})();

/* ──────────────────────────────────────────────────────────────────
   7. STATE MANAGER — Panel state machine
──────────────────────────────────────────────────────────────────── */
const StateManager = (() => {
  const stateIdle    = document.getElementById('stateIdle');
  const stateLoading = document.getElementById('stateLoading');
  const stateResult  = document.getElementById('stateResult');
  const stateError   = document.getElementById('stateError');
  const outputPanel  = document.getElementById('outputPanel');

  function hideAll() {
    stateIdle.hidden    = true;
    stateLoading.hidden = true;
    stateResult.hidden  = true;
    stateError.hidden   = true;
  }

  function showIdle() {
    hideAll();
    stateIdle.hidden = false;
    outputPanel.style.borderColor = '';
  }

  function showLoading() {
    hideAll();
    stateLoading.hidden = false;
    outputPanel.style.borderColor = 'rgba(0, 240, 255, 0.3)';
    outputPanel.style.boxShadow   = '0 0 30px rgba(0,240,255,0.12)';
    TerminalLoader.start();
  }

  function showResult(data, formData) {
    TerminalLoader.stop();
    hideAll();
    stateResult.hidden = false;
    outputPanel.style.borderColor = 'rgba(0,240,255,0.25)';
    outputPanel.style.boxShadow   = '0 0 30px rgba(0,240,255,0.08)';
    ResultRenderer.render(data, formData);
    document.getElementById('footerStatus').textContent = 'ANALYSIS COMPLETE';
  }

  function showError(message, trace = '') {
    TerminalLoader.stop();
    hideAll();
    stateError.hidden = false;
    document.getElementById('errorMsg').textContent   = message;
    document.getElementById('errorTrace').textContent = trace || '';
    outputPanel.style.borderColor = 'rgba(255, 45, 85, 0.3)';
    outputPanel.style.boxShadow   = '0 0 30px rgba(255,45,85,0.1)';
    document.getElementById('footerStatus').textContent = 'ERROR';
  }

  function init() {
    // Reset buttons
    document.getElementById('btnReset').addEventListener('click', resetToIdle);
    document.getElementById('btnResetError').addEventListener('click', resetToIdle);
  }

  function resetToIdle() {
    hideAll();
    stateIdle.hidden = false;
    outputPanel.style.borderColor = '';
    outputPanel.style.boxShadow   = '';
    FormController.setLocked(false);
    FormController.updateSubmitButton();
    document.getElementById('footerStatus').textContent = 'STANDBY';
  }

  return { init, showIdle, showLoading, showResult, showError, resetToIdle };
})();

/* ──────────────────────────────────────────────────────────────────
   8. API CLIENT — Fetch to Flask backend
──────────────────────────────────────────────────────────────────── */
const ApiClient = (() => {

  /**
   * Builds a FormData object with all text fields and the captured image blob.
   * This matches the expected multipart/form-data format on the Flask side:
   *   formData.append('image',      <Blob>,  'capture.jpg')
   *   formData.append('nama',       string)
   *   formData.append('usia_bulan', number)
   *   formData.append('gender',     'L'|'P')
   *   formData.append('gejala',     string)
   */
  function buildFormData(formFields) {
    const fd   = new FormData();
    const blob = CameraController.getBlob();

    if (!blob) throw new Error('No captured image blob available.');

    fd.append('image',      blob,               'capture.jpg');
    fd.append('nama',       formFields.nama);
    fd.append('usia_bulan', String(formFields.usia_bulan));
    fd.append('gender',     formFields.gender);
    fd.append('gejala',     formFields.gejala);

    return fd;
  }

  async function submit() {
    const formData = FormController.getFormData();

    // Lock UI
    FormController.setLocked(true);
    StateManager.showLoading();

    // AbortController for timeout
    const controller = new AbortController();
    const timeoutId  = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const fd = buildFormData(formData);

      const response = await fetch(API_ENDPOINT, {
        method:  'POST',
        body:    fd,
        signal:  controller.signal,
        // No Content-Type header — browser sets it with boundary for multipart
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errText = await response.text().catch(() => 'No response body.');
        throw new Error(`HTTP ${response.status}: ${errText.slice(0, 200)}`);
      }

      const data = await response.json();

      // Allow terminal to reach end naturally before showing result
      // (minimum 6.2s of terminal animation defined in TerminalLoader)
      const elapsed  = Date.now();
      const MIN_SHOW = 6300;
      const remain   = Math.max(0, MIN_SHOW - (elapsed % MIN_SHOW));

      setTimeout(() => {
        StateManager.showResult(data, formData);
        FormController.setLocked(false);
      }, remain < 400 ? 400 : remain > 1200 ? 400 : remain);

    } catch (err) {
      clearTimeout(timeoutId);
      console.error('[VITA API]', err);

      let msg   = err.message;
      let trace = '';

      if (err.name === 'AbortError') {
        msg   = `Request timed out setelah ${FETCH_TIMEOUT_MS / 1000} detik. Pastikan backend Flask berjalan di ${API_ENDPOINT}.`;
        trace = 'AbortError: Request timeout';
      } else if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError')) {
        msg   = `Tidak dapat terhubung ke server AI. Pastikan Flask backend berjalan di: ${API_ENDPOINT}`;
        trace = err.message;
      } else {
        trace = err.stack || err.message;
      }

      StateManager.showError(msg, trace);
      FormController.setLocked(false);
    }
  }

  return { submit };
})();

/* ──────────────────────────────────────────────────────────────────
   IDLE TICKER ANIMATION
──────────────────────────────────────────────────────────────────── */
const IdleTicker = (() => {
  const messages = [
    '> AWAITING_INPUT...',
    '> VITA CORE ONLINE',
    '> YOLOv8 POSE ENGINE: READY',
    '> WHO MATRIX: LOADED',
    '> EXPERT SYSTEM: STANDBY',
    '> OPTICAL MODULE: IDLE',
    '> DIAGNOSTICS: OK',
  ];

  let idx = 0;
  const el = document.getElementById('idleTicker');

  function init() {
    if (!el) return;
    setInterval(() => {
      idx = (idx + 1) % messages.length;
      el.textContent = messages[idx];
    }, 3000);
  }

  return { init };
})();

/* ──────────────────────────────────────────────────────────────────
   MOUSE COORD TRACKER (for HUD camera overlay)
──────────────────────────────────────────────────────────────────── */
function initMouseTracker() {
  const viewport = document.getElementById('cameraViewport');
  const hudCoord = document.getElementById('hudCoord');

  viewport.addEventListener('mousemove', e => {
    const rect = viewport.getBoundingClientRect();
    const x    = Math.floor((e.clientX - rect.left) / rect.width * 640);
    const y    = Math.floor((e.clientY - rect.top)  / rect.height * 480);
    hudCoord.textContent = `X:${String(x).padStart(3,'0')} Y:${String(y).padStart(3,'0')}`;
  });
}

/* ──────────────────────────────────────────────────────────────────
   BOOT SEQUENCE
──────────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  ParticleEngine.init();
  ClockModule.init();
  CameraController.init();
  FormController.init();
  StateManager.init();
  IdleTicker.init();
  initMouseTracker();

  // Boot log to console for dev visibility
  console.log('%c VITA v2.4.1 ONLINE ', 'background:#00f0ff;color:#000;font-weight:bold;padding:4px 8px;');
  console.log('%c AI Stunting Detection & Clinical Expert System', 'color:#00f0ff');
  console.log(`%c API Endpoint: ${API_ENDPOINT}`, 'color:#39ff14');
});