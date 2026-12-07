import { SoundEngine } from './audio.js';
import { BodyTracker } from './bodyTracker.js';
import { GameRenderer } from './renderer.js';
import { RainbowBounceGame } from './game.js';
import { ITEM_TYPES, DIFFICULTY_PRESETS } from './stages.js';

const $ = (id) => document.getElementById(id);

const sound = new SoundEngine();
const tracker = new BodyTracker();
const renderer = new GameRenderer($('gameCanvas'), $('cornerCanvas'));

let game = null;
let statusMessageTimer = null;

function setStatusMessage(msg) {
  const el = $('missionText');
  if (el) el.textContent = msg;
  clearTimeout(statusMessageTimer);
}

function renderActiveEffects(effects) {
  const container = $('activeEffectsList');
  if (!container) return;

  const timedKeys = ['wide', 'super', 'giant', 'bridge', 'slow', 'magnet'];
  const active = timedKeys.filter((k) => effects[k] > 0);

  if (!active.length) {
    container.innerHTML = '<div class="effect-empty">아이템을 먹으면 여기에 반짝 떠요! ✨</div>';
    return;
  }

  container.innerHTML = active
    .map((key) => {
      const meta = ITEM_TYPES[key];
      const sec = Math.ceil(effects[key]);
      const pct = Math.min(100, Math.round((effects[key] / (meta.duration || 12)) * 100));
      return `
        <div class="effect-chip" style="border-color: ${meta.color}; background: ${meta.bg};">
          <div class="effect-chip-top">
            <span>${meta.emoji} ${meta.label}</span>
            <strong>${sec}초</strong>
          </div>
          <div class="effect-bar-track">
            <div class="effect-bar-fill" style="width:${pct}%; background:${meta.color};"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderHearts(hearts, maxHearts, safeMode) {
  const wrap = $('heartsRow');
  if (!wrap) return;
  if (safeMode) {
    wrap.innerHTML = '<span class="safe-badge">🛡️ 안심 모드 · 무제한 💖</span>';
    return;
  }
  let html = '';
  for (let i = 0; i < maxHearts; i++) {
    html += `<span class="heart-icon ${i < hearts ? 'on' : 'off'}">${i < hearts ? '💖' : '🤍'}</span>`;
  }
  wrap.innerHTML = html;
}

function syncHud(snap) {
  $('scoreValue').textContent = snap.score.toLocaleString();
  $('highScoreValue').textContent = snap.highScore.toLocaleString();
  $('stageBadge').textContent = snap.stageTitle;
  $('comboValue').textContent = snap.combo > 1 ? `${snap.combo}연속!` : '준비!';
  $('remainingCount').textContent = `남은 개수 ${snap.remainingTargets}`;

  renderHearts(snap.hearts, snap.maxHearts, snap.safeMode);
  renderActiveEffects(snap.effects);

  // Theme pills
  document.querySelectorAll('.theme-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === snap.themeId);
  });

  // Difficulty pills
  document.querySelectorAll('.diff-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === snap.difficulty);
  });

  // Demo button
  const btnDemo = $('btnDemo');
  if (btnDemo) {
    btnDemo.classList.toggle('active', snap.demoMode);
    $('demoLabel').textContent = snap.demoMode ? '체험 중' : '체험';
  }

  // Pause button
  const btnPause = $('btnPause');
  if (btnPause) {
    btnPause.classList.toggle('active', snap.mode === 'paused');
    $('pauseLabel').textContent = snap.mode === 'paused' ? '계속' : '멈춤';
  }

  // Safe mode checkbox & pill
  const chkSafe = $('chkSafeMode');
  if (chkSafe) chkSafe.checked = snap.safeMode;

  // Overlays
  $('startOverlay').classList.toggle('hidden', snap.mode !== 'start');
  $('pauseOverlay').classList.toggle('hidden', snap.mode !== 'paused');
  $('stageClearOverlay').classList.toggle('hidden', snap.mode !== 'stageClear');
  $('resultOverlay').classList.toggle('hidden', snap.mode !== 'result');

  if (snap.mode === 'stageClear') {
    $('clearStageText').textContent = `${snap.stageTitle} 모두 팡팡! 🎉`;
    $('clearScoreText').textContent = `현재 점수 ${snap.score.toLocaleString()}점 · 최고 콤보 ${snap.maxCombo}`;
  }
  if (snap.mode === 'result') {
    $('resultScoreText').textContent = `총 ${snap.score.toLocaleString()}점 · ${snap.totalPopped}개 터뜨렸어요!`;
    $('resultBestText').textContent = `우리 반 최고 기록: ${snap.highScore.toLocaleString()}점 (도달 ${snap.stageNum}단계)`;
  }
}

function updateTrackingBadge() {
  const pill = $('trackingStatusPill');
  const cornerLabel = $('cornerStatusLabel');
  if (!pill) return;

  let text = '👆 터치 · 체험 모드';
  let cls = 'status-manual';

  if (game && game.demoMode) {
    text = '🤖 자동 체험 중 (구름이 알아서 움직여요)';
    cls = 'status-demo';
  } else if (tracker.isCameraRunning && tracker.activeEngine !== 'manual') {
    if (tracker.video.videoWidth === 0) {
      text = '🟡 카메라 준비 중...';
      cls = 'status-wait';
    } else if (tracker.activeEngine === 'ai') {
      if (tracker.detected) {
        text = tracker.handsUp
          ? '🙌 만세! 공 출발!'
          : tracker.trackingSubMode === 'ai-motion-assist'
            ? '🟢 움직임 추적 중 (AI 보정)'
            : '🟢 AI 몸 인식 중';
        cls = 'status-ai';
      } else {
        text = '🟡 카메라 앞에서 살짝 움직여 보세요!';
        cls = 'status-wait';
      }
    } else {
      const loadingHint = tracker.aiStatus === 'loading' ? ' (AI 준비 중)' : '';
      text = tracker.detected
        ? `🟢 움직임 추적 중${loadingHint}`
        : `🟡 카메라 앞에서 살짝 움직여 보세요${loadingHint}`;
      cls = tracker.detected ? 'status-motion' : 'status-wait';
    }
  } else if (tracker.errorMessage) {
    text = '⚠️ 카메라 없음 · 터치/체험 가능';
    cls = 'status-manual';
  }

  pill.textContent = text;
  pill.className = `tracking-pill ${cls}`;
  if (cornerLabel) {
    cornerLabel.textContent =
      tracker.activeEngine === 'ai'
        ? tracker.trackingSubMode === 'ai-motion-assist'
          ? 'AI+움직임'
          : 'AI 전신 인식'
        : tracker.activeEngine === 'motion'
          ? '움직임 추적'
          : '터치 · 체험';
  }
}

async function refreshCameraList() {
  const select = $('cameraSelect');
  if (!select) return;
  const devices = await tracker.listVideoDevices();
  select.innerHTML = '';
  if (!devices.length) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '기본 카메라 (감지된 카메라 없음)';
    select.appendChild(opt);
    return;
  }
  devices.forEach((d, idx) => {
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || `카메라 ${idx + 1}`;
    if (d.deviceId === tracker.deviceId) opt.selected = true;
    select.appendChild(opt);
  });
}

async function startCameraWithUi(deviceId) {
  sound.unlock();
  const errBox = $('cameraErrorBanner');
  if (errBox) errBox.classList.add('hidden');

  if (game) {
    if (game.preferredTrackMode === 'manual') {
      game.preferredTrackMode = 'ai';
      tracker.setPreferredMode('ai');
    }
    game.bgMirrorEnabled = true;
    game.clearManualOverride();
    game.savePrefs();
    syncSettingsUi();
  }

  const res = await tracker.startCamera(deviceId);
  await refreshCameraList();

  if (!res.ok && res.error) {
    if (errBox) {
      errBox.textContent = res.error;
      errBox.classList.remove('hidden');
    }
    setStatusMessage(res.error);
  } else {
    setStatusMessage('카메라 연결 완료! 몸을 좌우로 움직여 구름을 조종해요!');
  }
  updateTrackingBadge();
}

function buildItemGuide() {
  const wrap = $('itemGuideList');
  if (!wrap) return;
  const keys = ['wide', 'multi', 'super', 'giant', 'bridge', 'slow', 'magnet', 'heart'];
  wrap.innerHTML = keys
    .map((k) => {
      const m = ITEM_TYPES[k];
      return `
        <div class="guide-row">
          <span class="guide-pill" style="background:${m.color};">${m.emoji} ${m.label}</span>
          <span class="guide-desc">${m.shortDesc}</span>
        </div>
      `;
    })
    .join('');
}

function syncSettingsUi() {
  document.querySelectorAll('.track-mode-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.track === game.preferredTrackMode);
  });
  document.querySelectorAll('.range-pill').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.range === game.rangeMode);
  });
  const bgOpacityRange = $('rngMirrorOpacity');
  if (bgOpacityRange) {
    bgOpacityRange.value = String(Math.round(game.bgMirrorOpacity * 100));
    $('lblMirrorOpacity').textContent = `${bgOpacityRange.value}%`;
  }
  const smoothRange = $('rngSmoothing');
  if (smoothRange) {
    smoothRange.value = String(Math.round(game.smoothing * 100));
    $('lblSmoothing').textContent = `${smoothRange.value}%`;
  }
  const btnMirror = $('btnMirrorBg');
  if (btnMirror) {
    btnMirror.classList.toggle('active', game.bgMirrorEnabled);
  }
}

function handleResize() {
  const size = renderer.resize();
  if (game) game.setSize(size.w, size.h);
}

function init() {
  game = new RainbowBounceGame(sound, {
    onHudUpdate: syncHud,
    onMessage: setStatusMessage
  });

  tracker.setPreferredMode(game.preferredTrackMode);
  tracker.setRangeMode(game.rangeMode);
  tracker.setSmoothing(game.smoothing);

  buildItemGuide();
  handleResize();
  syncHud(game.getSnapshot());
  syncSettingsUi();
  refreshCameraList();

  window.addEventListener('resize', handleResize);

  // Start overlay actions
  $('btnStartWithCamera').addEventListener('click', async () => {
    sound.unlock();
    await startCameraWithUi(tracker.deviceId || undefined);
    game.startNewGame(1);
  });

  $('btnStartTouchOnly').addEventListener('click', () => {
    sound.unlock();
    game.startNewGame(1);
  });

  // Top HUD buttons
  document.querySelectorAll('.theme-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.unlock();
      game.setTheme(btn.dataset.theme);
    });
  });

  $('btnSound').addEventListener('click', () => {
    sound.unlock();
    sound.setMuted(!sound.isMuted());
    $('soundIcon').textContent = sound.isMuted() ? '🔇' : '🔊';
    $('btnSound').classList.toggle('muted', sound.isMuted());
  });

  $('btnMirrorBg').addEventListener('click', () => {
    if (!tracker.isCameraRunning) {
      game.bgMirrorEnabled = true;
      game.savePrefs();
      syncSettingsUi();
      startCameraWithUi(tracker.deviceId || undefined);
      return;
    }
    game.bgMirrorEnabled = !game.bgMirrorEnabled;
    game.savePrefs();
    syncSettingsUi();
  });

  $('btnDemo').addEventListener('click', () => {
    sound.unlock();
    game.setDemoMode(!game.demoMode);
  });

  $('btnPause').addEventListener('click', () => {
    sound.unlock();
    game.togglePause();
  });

  $('btnResume').addEventListener('click', () => {
    sound.unlock();
    game.togglePause();
  });

  $('btnNextStageOverlay').addEventListener('click', () => {
    sound.unlock();
    game.startNextStage();
  });

  $('btnReplayResult').addEventListener('click', () => {
    sound.unlock();
    game.startNewGame(1);
  });

  $('btnReset').addEventListener('click', () => {
    sound.unlock();
    game.startNewGame(1);
  });

  $('btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  });

  // Settings Modal
  const modal = $('settingsModal');
  $('btnSettings').addEventListener('click', () => {
    refreshCameraList();
    syncSettingsUi();
    modal.classList.remove('hidden');
  });
  $('btnCloseSettings').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  $('btnEnableCameraSettings').addEventListener('click', () => {
    const devId = $('cameraSelect').value || undefined;
    startCameraWithUi(devId);
  });

  $('cameraSelect').addEventListener('change', (e) => {
    if (tracker.isCameraRunning) {
      startCameraWithUi(e.target.value || undefined);
    } else {
      tracker.deviceId = e.target.value || '';
    }
  });

  document.querySelectorAll('.track-mode-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.track;
      game.preferredTrackMode = m;
      game.savePrefs();
      tracker.setPreferredMode(m);
      syncSettingsUi();
      updateTrackingBadge();
    });
  });

  document.querySelectorAll('.diff-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      game.setDifficulty(btn.dataset.diff);
      syncHud(game.getSnapshot());
    });
  });

  $('chkSafeMode').addEventListener('change', (e) => {
    game.setSafeMode(e.target.checked);
  });

  document.querySelectorAll('.range-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      game.rangeMode = btn.dataset.range;
      game.savePrefs();
      tracker.setRangeMode(game.rangeMode);
      syncSettingsUi();
    });
  });

  $('rngMirrorOpacity').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    game.bgMirrorOpacity = val / 100;
    game.savePrefs();
    $('lblMirrorOpacity').textContent = `${val}%`;
  });

  $('rngSmoothing').addEventListener('input', (e) => {
    const val = Number(e.target.value);
    game.smoothing = val / 100;
    game.savePrefs();
    tracker.setSmoothing(game.smoothing);
    $('lblSmoothing').textContent = `${val}%`;
  });

  $('btnSkipStage').addEventListener('click', () => {
    modal.classList.add('hidden');
    game.startNextStage();
  });

  // Canvas Pointer / Touch Controls
  const canvas = $('gameCanvas');
  const updatePointerNorm = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    const relX = (clientX - rect.left) / Math.max(1, rect.width);
    const padHalf = (game.paddle.w * 0.5) / Math.max(1, rect.width);
    const denom = Math.max(0.05, 1 - padHalf * 2);
    const norm = Math.max(0, Math.min(1, (relX - padHalf) / denom));
    game.manualInput.pointerNormX = norm;
    game.manualInput.lastPointerMs = performance.now();
  };

  canvas.addEventListener('pointerdown', (e) => {
    sound.unlock();
    game.manualInput.pointerActive = true;
    updatePointerNorm(e.clientX);
    if (game.mode === 'playing') {
      game.launchWaitingBalls();
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!game.manualInput.pointerActive) return;
    updatePointerNorm(e.clientX);
  });

  window.addEventListener('pointerup', () => {
    game.manualInput.pointerActive = false;
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      game.manualInput.keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      if (e.key === 'd' || e.key === 'D') {
        if (e.shiftKey) {
          game.setDemoMode(!game.demoMode);
          return;
        }
      }
      game.manualInput.keys.right = true;
    } else if (e.key === ' ' || e.key === 'ArrowUp') {
      e.preventDefault();
      sound.unlock();
      if (game.mode === 'start') {
        game.startNewGame(1);
      } else if (game.mode === 'stageClear') {
        game.startNextStage();
      } else if (game.mode === 'result') {
        game.startNewGame(1);
      } else if (game.mode === 'paused') {
        game.togglePause();
      } else {
        game.launchWaitingBalls();
      }
    } else if (e.key === 'c' || e.key === 'C') {
      game.bgMirrorEnabled = !game.bgMirrorEnabled;
      game.savePrefs();
      syncSettingsUi();
    } else if (e.key === 'n' || e.key === 'N') {
      game.startNextStage();
    } else if (e.key === 'r' || e.key === 'R') {
      game.startNewGame(1);
    } else if (e.key === 'f' || e.key === 'F') {
      $('btnFullscreen').click();
    } else if (e.key === 'p' || e.key === 'P') {
      game.togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      game.manualInput.keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      game.manualInput.keys.right = false;
    }
  });

  // Main 60fps Animation Loop
  let lastMs = performance.now();
  let uiTickCounter = 0;

  function tick(nowMs) {
    const dt = (nowMs - lastMs) / 1000;
    lastMs = nowMs;

    tracker.update(nowMs);
    game.update(dt, nowMs, tracker);

    renderer.renderArena(game, tracker, {
      themeId: game.themeId,
      bgMirrorEnabled: game.bgMirrorEnabled,
      bgMirrorOpacity: game.bgMirrorOpacity,
      rangeMode: game.rangeMode,
      timeSec: nowMs * 0.001
    });

    renderer.renderCornerPreview(tracker, game.paddle.normX, game.rangeMode);

    uiTickCounter++;
    if (uiTickCounter % 8 === 0) {
      updateTrackingBadge();
      if (game.mode === 'playing') {
        renderActiveEffects(game.effects);
      }
    }

    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
  window.__rainbowDebug = { tracker, game, renderer };
}

window.addEventListener('DOMContentLoaded', init);
