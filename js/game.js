import {
  THEMES,
  ITEM_TYPES,
  DIFFICULTY_PRESETS,
  PRAISE_WORDS,
  buildStage,
  layoutTargets
} from './stages.js';

const STORAGE_KEY = 'rainbow_bounce_kids_v1';

export class RainbowBounceGame {
  constructor(sound, callbacks = {}) {
    this.sound = sound;
    this.callbacks = callbacks;

    this.width = 800;
    this.height = 600;

    // Persisted user/teacher preferences
    this.highScore = 0;
    this.themeId = 'snacks';
    this.difficulty = 'berry';
    this.safeMode = false;
    this.rangeMode = 'normal';
    this.smoothing = 0.24;
    this.bgMirrorEnabled = true;
    this.bgMirrorOpacity = 0.48;
    this.preferredTrackMode = 'ai';
    this._loadPrefs();

    // Runtime state
    this.mode = 'start'; // 'start' | 'playing' | 'paused' | 'stageClear' | 'result'
    this.stageNum = 1;
    this.stageMeta = null;
    this.targets = [];
    this.balls = [];
    this.fallingItems = [];
    this.particles = [];
    this.floatingTexts = [];

    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.totalPopped = 0;
    this.hearts = DIFFICULTY_PRESETS[this.difficulty].startHearts;
    this.maxHearts = DIFFICULTY_PRESETS[this.difficulty].startHearts;

    this.paddle = {
      normX: 0.5,
      x: 320,
      y: 540,
      w: 160,
      h: 34,
      baseW: 160,
      squash: 0,
      blinkTimer: 0,
      excitedTimer: 0
    };

    this.effects = {
      wide: 0,
      super: 0,
      giant: 0,
      bridge: 0,
      bridgeHits: 0,
      slow: 0,
      magnet: 0
    };

    this.demoMode = false;
    this.manualInput = {
      pointerActive: false,
      lastPointerMs: 0,
      pointerNormX: 0.5,
      keys: { left: false, right: false }
    };

    this.loadStage(1, { keepScore: false, waitForStart: true });
  }

  _loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.highScore === 'number') this.highScore = data.highScore;
      if (data.themeId && THEMES[data.themeId]) this.themeId = data.themeId;
      if (data.difficulty && DIFFICULTY_PRESETS[data.difficulty]) this.difficulty = data.difficulty;
      if (typeof data.safeMode === 'boolean') this.safeMode = data.safeMode;
      if (data.rangeMode) this.rangeMode = data.rangeMode;
      if (typeof data.smoothing === 'number') this.smoothing = data.smoothing;
      if (typeof data.bgMirrorEnabled === 'boolean') this.bgMirrorEnabled = data.bgMirrorEnabled;
      if (typeof data.bgMirrorOpacity === 'number') {
        this.bgMirrorOpacity =
          data.prefsVersion >= 2
            ? Math.max(0.15, Math.min(0.85, data.bgMirrorOpacity))
            : 0.48;
      }
      if (data.preferredTrackMode) this.preferredTrackMode = data.preferredTrackMode;
    } catch {
      // Ignore storage errors
    }
  }

  savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          prefsVersion: 2,
          highScore: this.highScore,
          themeId: this.themeId,
          difficulty: this.difficulty,
          safeMode: this.safeMode,
          rangeMode: this.rangeMode,
          smoothing: this.smoothing,
          bgMirrorEnabled: this.bgMirrorEnabled,
          bgMirrorOpacity: this.bgMirrorOpacity,
          preferredTrackMode: this.preferredTrackMode
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  clearManualOverride() {
    this.demoMode = false;
    this.manualInput.pointerActive = false;
    this.manualInput.lastPointerMs = 0;
  }

  setSize(w, h) {
    if (w <= 0 || h <= 0) return;
    const prevW = this.width;
    const prevH = this.height;
    this.width = w;
    this.height = h;

    if (this.targets.length) {
      layoutTargets(this.targets, w, h);
    }

    this._syncPaddleDimensions();
    this.paddle.y = h - 54;
    this.paddle.x = this.paddle.normX * Math.max(0, w - this.paddle.w);

    if (prevW > 0 && prevH > 0 && (prevW !== w || prevH !== h)) {
      const sx = w / prevW;
      const sy = h / prevH;
      for (const b of this.balls) {
        b.x *= sx;
        b.y *= sy;
      }
      for (const item of this.fallingItems) {
        item.x *= sx;
        item.y *= sy;
      }
    }
  }

  _syncPaddleDimensions() {
    const baseRatio = this.stageMeta ? this.stageMeta.paddleBaseRatio : 0.21;
    const baseW = Math.max(104, Math.min(260, this.width * baseRatio));
    this.paddle.baseW = baseW;
    const wideScale = this.effects.wide > 0 ? 1.6 : 1.0;
    this.paddle.w = Math.min(this.width * 0.46, baseW * wideScale);
    this.paddle.h = 34;
    this.paddle.y = this.height - 54;
  }

  _clearEffects() {
    this.effects.wide = 0;
    this.effects.super = 0;
    this.effects.giant = 0;
    this.effects.bridge = 0;
    this.effects.bridgeHits = 0;
    this.effects.slow = 0;
    this.effects.magnet = 0;
  }

  loadStage(stageNum, { keepScore = true, waitForStart = false } = {}) {
    this.stageNum = Math.max(1, stageNum);
    const preset = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.berry;
    if (!keepScore) {
      this.score = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.totalPopped = 0;
      this.maxHearts = preset.startHearts;
      this.hearts = preset.startHearts;
    }

    this._clearEffects();
    const built = buildStage(this.stageNum, this.difficulty, this.width, this.height);
    this.stageMeta = built.meta;
    this.targets = built.targets;
    this.fallingItems = [];
    this.particles = [];
    this.floatingTexts = [];

    this._syncPaddleDimensions();
    this.paddle.normX = 0.5;
    this.paddle.x = (this.width - this.paddle.w) * 0.5;

    this.balls = [this._createWaitingBall()];
    this.mode = waitForStart ? 'start' : 'playing';
    this._emitHud();
  }

  startNewGame(stageNum = 1) {
    this.loadStage(stageNum, { keepScore: false, waitForStart: false });
    this._addFloatingText(this.width * 0.5, this.height * 0.62, `${this.stageMeta.title} 출발! 🚀`, '#0284c7', 24);
    this._emitStatusMessage(`${this.stageMeta.title} — 몸을 좌우로 움직여 보세요!`);
  }

  startNextStage() {
    this.loadStage(this.stageNum + 1, { keepScore: true, waitForStart: false });
    this._addFloatingText(this.width * 0.5, this.height * 0.62, `${this.stageMeta.title}! ✨`, '#db2777', 24);
    this._emitStatusMessage(`${this.stageMeta.title} 시작! 조금 더 빨라졌어요!`);
  }

  togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this._emitHud();
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this._emitHud();
    }
  }

  setDemoMode(enabled) {
    this.demoMode = Boolean(enabled);
    if (this.demoMode && this.mode === 'start') {
      this.startNewGame(1);
    }
    this._emitHud();
  }

  setTheme(themeId) {
    if (!THEMES[themeId]) return;
    this.themeId = themeId;
    this.savePrefs();
    this._emitHud();
  }

  setDifficulty(diffKey) {
    if (!DIFFICULTY_PRESETS[diffKey]) return;
    this.difficulty = diffKey;
    const preset = DIFFICULTY_PRESETS[diffKey];
    this.maxHearts = preset.startHearts;
    this.hearts = Math.min(this.hearts, this.maxHearts);
    this.savePrefs();
    if (this.mode === 'start') {
      this.loadStage(1, { keepScore: false, waitForStart: true });
    } else {
      this.loadStage(this.stageNum, { keepScore: true, waitForStart: false });
    }
  }

  setSafeMode(enabled) {
    this.safeMode = Boolean(enabled);
    this.savePrefs();
    this._emitHud();
  }

  _createWaitingBall(offset = 0) {
    const preset = DIFFICULTY_PRESETS[this.difficulty] || DIFFICULTY_PRESETS.berry;
    const speedFactor = this.stageMeta ? this.stageMeta.speedFactor : 1.0;
    const baseSpeed = Math.min(560, Math.max(255, this.height * 0.50)) * speedFactor;
    const r = preset.ballRadius * (this.effects.giant > 0 ? 1.85 : 1);

    return {
      x: this.paddle.x + this.paddle.w * 0.5 + offset,
      y: this.paddle.y - r - 2,
      vx: 0,
      vy: 0,
      r,
      baseRadius: preset.ballRadius,
      baseSpeed,
      stuck: true,
      stuckOffset: offset,
      waitTimer: 1.5,
      trail: []
    };
  }

  launchWaitingBalls() {
    let launchedAny = false;
    for (const b of this.balls) {
      if (!b.stuck) continue;
      b.stuck = false;
      const offsetNorm = Math.max(-0.65, Math.min(0.65, b.stuckOffset / (this.paddle.w * 0.5 || 1)));
      const angle = -Math.PI * 0.5 + (offsetNorm !== 0 ? offsetNorm * 0.45 : (Math.random() - 0.5) * 0.36);
      const speed = this._getEffectiveBallSpeed(b);
      b.vx = Math.cos(angle) * speed;
      b.vy = Math.sin(angle) * speed;
      launchedAny = true;
    }
    if (launchedAny) {
      this.sound.playLaunch();
    }
  }

  _getEffectiveBallSpeed(ball) {
    return ball.baseSpeed * (this.effects.slow > 0 ? 0.72 : 1.0);
  }

  _emitHud() {
    if (this.callbacks.onHudUpdate) {
      this.callbacks.onHudUpdate(this.getSnapshot());
    }
  }

  _emitStatusMessage(msg) {
    if (this.callbacks.onMessage) {
      this.callbacks.onMessage(msg);
    }
  }

  getSnapshot() {
    return {
      mode: this.mode,
      themeId: this.themeId,
      difficulty: this.difficulty,
      safeMode: this.safeMode,
      stageNum: this.stageNum,
      stageTitle: this.stageMeta ? this.stageMeta.title : '1단계',
      score: this.score,
      highScore: this.highScore,
      combo: this.combo,
      maxCombo: this.maxCombo,
      totalPopped: this.totalPopped,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      demoMode: this.demoMode,
      effects: { ...this.effects },
      remainingTargets: this.targets.filter((t) => t.alive).length
    };
  }

  update(dt, nowMs, tracker) {
    const safeDt = Math.min(0.04, Math.max(0.001, dt));

    // Animate particles & floating texts even during stageClear/start
    this._updateParticlesAndText(safeDt);

    // Cloud blinking & squash decay
    this.paddle.blinkTimer += safeDt;
    if (this.paddle.blinkTimer > 4.2) this.paddle.blinkTimer = 0;
    if (this.paddle.squash > 0) this.paddle.squash = Math.max(0, this.paddle.squash - safeDt * 4.5);
    if (this.paddle.excitedTimer > 0) this.paddle.excitedTimer = Math.max(0, this.paddle.excitedTimer - safeDt);

    if (this.mode === 'start') {
      // Allow live webcam/touch steering preview on start screen without launching balls
      this._updatePaddlePosition(safeDt, nowMs, tracker);
      for (const b of this.balls) {
        if (b.stuck) {
          b.x = this.paddle.x + this.paddle.w * 0.5 + b.stuckOffset;
          b.y = this.paddle.y - b.r - 2;
        }
      }
      return;
    }

    if (this.mode !== 'playing') return;

    // 1. Update active item durations
    let effectsChanged = false;
    for (const key of ['wide', 'super', 'giant', 'bridge', 'slow', 'magnet']) {
      if (this.effects[key] > 0) {
        this.effects[key] = Math.max(0, this.effects[key] - safeDt);
        if (this.effects[key] === 0) effectsChanged = true;
      }
    }
    this._syncPaddleDimensions();

    // Update ball sizes when Giant Ball turns on/off
    for (const b of this.balls) {
      const targetR = b.baseRadius * (this.effects.giant > 0 ? 1.85 : 1.0);
      b.r += (targetR - b.r) * 0.2;
    }

    // 2. Paddle control priority: Demo AI > Keyboard/Recent Pointer > Webcam Body Tracker
    this._updatePaddlePosition(safeDt, nowMs, tracker);

    // 3. Hands-up launch gesture
    if (tracker && tracker.handsUpTriggered) {
      this.launchWaitingBalls();
    }

    // 4. Target animations (gentle wave bob & sliding top row)
    this._updateTargets(safeDt, nowMs * 0.001);

    // 5. Ball physics (sub-stepped)
    this._updateBalls(safeDt);

    // 6. Falling item capsules
    this._updateFallingItems(safeDt);

    // 7. Check Stage Clear
    const aliveCount = this.targets.reduce((acc, t) => acc + (t.alive ? 1 : 0), 0);
    if (aliveCount === 0 && this.mode === 'playing') {
      this.mode = 'stageClear';
      this.sound.playStageClear();
      this._spawnBurst(this.width * 0.35, this.height * 0.35, '#ff6b9d', 22);
      this._spawnBurst(this.width * 0.65, this.height * 0.35, '#facc15', 22);
      this._emitHud();
    } else if (effectsChanged) {
      this._emitHud();
    }
  }

  _updatePaddlePosition(dt, nowMs, tracker) {
    let targetNorm = this.paddle.normX;
    let lerpRate = 1.0;

    if (this.demoMode) {
      // Autopilot tracks lowest falling power-up or nearest descending ball
      let targetX = this.width * 0.5;
      let highestPriority = -Infinity;

      for (const item of this.fallingItems) {
        const prio = item.y * 1.1;
        if (prio > highestPriority) {
          highestPriority = prio;
          targetX = item.x + item.w * 0.5;
        }
      }
      if (this.fallingItems.length === 0 || highestPriority < this.height * 0.35) {
        let bestBall = null;
        let maxY = -1;
        for (const b of this.balls) {
          if (!b.stuck && b.y > maxY) {
            maxY = b.y;
            bestBall = b;
          }
        }
        if (bestBall) {
          targetX = bestBall.x + Math.sin(nowMs * 0.002) * 18;
        }
      }
      const playableW = Math.max(1, this.width - this.paddle.w);
      targetNorm = Math.max(0, Math.min(1, (targetX - this.paddle.w * 0.5) / playableW));
      lerpRate = Math.min(1, dt * 10);
    } else if (this.manualInput.keys.left || this.manualInput.keys.right) {
      const dir = (this.manualInput.keys.right ? 1 : 0) - (this.manualInput.keys.left ? 1 : 0);
      targetNorm = Math.max(0, Math.min(1, this.paddle.normX + dir * dt * 1.15));
      lerpRate = 1.0;
    } else if (
      this.manualInput.pointerActive ||
      nowMs - this.manualInput.lastPointerMs < 2000
    ) {
      targetNorm = this.manualInput.pointerNormX;
      lerpRate = Math.min(1, dt * 22);
    } else if (tracker && tracker.isCameraRunning && tracker.activeEngine !== 'manual' && tracker.detected) {
      targetNorm = tracker.smoothedX;
      lerpRate = Math.min(1, dt * 24);
    }

    this.paddle.normX += (targetNorm - this.paddle.normX) * lerpRate;
    this.paddle.normX = Math.max(0, Math.min(1, this.paddle.normX));
    this.paddle.x = this.paddle.normX * Math.max(0, this.width - this.paddle.w);
  }

  _updateTargets(dt, timeSec) {
    const amp = this.stageMeta ? this.stageMeta.wobbleAmp : 0;
    const slideSpeed = this.stageMeta ? this.stageMeta.slideSpeed : 0;

    for (const t of this.targets) {
      if (!t.alive) continue;
      if (t.hitFlash > 0) t.hitFlash = Math.max(0, t.hitFlash - dt * 5);

      let dx = 0;
      let dy = 0;
      if (amp > 0) {
        dy = Math.sin(timeSec * 2.3 + t.wobblePhase) * amp;
      }
      if (t.slideRow && slideSpeed > 0) {
        dx = Math.sin(timeSec * 1.15) * slideSpeed;
        t.slideOffset = dx;
      }

      t.x = Math.max(8, Math.min(this.width - t.w - 8, t.baseX + dx));
      t.y = t.baseY + dy;
    }
  }

  _updateBalls(dt) {
    const aliveAfterMiss = [];

    for (const ball of this.balls) {
      if (ball.stuck) {
        const clampedOffset = Math.max(
          -this.paddle.w * 0.42,
          Math.min(this.paddle.w * 0.42, ball.stuckOffset)
        );
        ball.x = this.paddle.x + this.paddle.w * 0.5 + clampedOffset;
        ball.y = this.paddle.y - ball.r - 2;
        ball.trail.length = 0;
        ball.waitTimer -= dt;
        if (ball.waitTimer <= 0) {
          ball.stuck = false;
          const offsetNorm = clampedOffset / (this.paddle.w * 0.5 || 1);
          const angle = -Math.PI * 0.5 + offsetNorm * 0.55 + (Math.random() - 0.5) * 0.14;
          const speed = this._getEffectiveBallSpeed(ball);
          ball.vx = Math.cos(angle) * speed;
          ball.vy = Math.sin(angle) * speed;
          this.sound.playLaunch();
        }
        aliveAfterMiss.push(ball);
        continue;
      }

      // Normalize speed to current effective speed (handles slow-motion toggle smoothly)
      const desiredSpeed = this._getEffectiveBallSpeed(ball);
      const curSpeed = Math.hypot(ball.vx, ball.vy) || desiredSpeed;
      const scale = desiredSpeed / curSpeed;
      ball.vx *= scale;
      ball.vy *= scale;

      const subSteps = Math.max(1, Math.ceil((desiredSpeed * dt) / Math.max(5, ball.r * 0.55)));
      const subDt = dt / subSteps;

      let missed = false;
      for (let s = 0; s < subSteps; s++) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        // Walls
        if (ball.x - ball.r < 0) {
          ball.x = ball.r;
          ball.vx = Math.abs(ball.vx);
          this.sound.playWallTap();
        } else if (ball.x + ball.r > this.width) {
          ball.x = this.width - ball.r;
          ball.vx = -Math.abs(ball.vx);
          this.sound.playWallTap();
        }
        if (ball.y - ball.r < 0) {
          ball.y = ball.r;
          ball.vy = Math.abs(ball.vy);
          this.sound.playWallTap();
        }

        // Paddle bounce (with forgiving +8px side grace)
        const padLeft = this.paddle.x - 8;
        const padRight = this.paddle.x + this.paddle.w + 8;
        const padTop = this.paddle.y;
        const padBot = this.paddle.y + this.paddle.h;

        if (
          ball.vy > 0 &&
          ball.y + ball.r >= padTop &&
          ball.y - ball.r <= padBot &&
          ball.x >= padLeft &&
          ball.x <= padRight
        ) {
          ball.y = padTop - ball.r - 0.5;
          const paddleCx = this.paddle.x + this.paddle.w * 0.5;
          const hitOffset = Math.max(-1, Math.min(1, (ball.x - paddleCx) / (this.paddle.w * 0.5)));

          if (this.effects.magnet > 0) {
            ball.stuck = true;
            ball.stuckOffset = ball.x - paddleCx;
            ball.waitTimer = 0.85;
            ball.vx = 0;
            ball.vy = 0;
          } else {
            const maxAngle = (62 * Math.PI) / 180;
            const bounceAngle = hitOffset * maxAngle;
            const spd = this._getEffectiveBallSpeed(ball);
            ball.vx = Math.sin(bounceAngle) * spd;
            ball.vy = -Math.cos(bounceAngle) * spd;
          }

          this.paddle.squash = 1;
          this.paddle.excitedTimer = 0.38;
          this._spawnBurst(ball.x, padTop, '#7dd3fc', 7);
          this.sound.playCloudBoing();
          break;
        }

        // Rainbow safety bridge bounce
        if (this.effects.bridge > 0 && ball.vy > 0 && ball.y + ball.r >= this.height - 20) {
          ball.y = this.height - 20 - ball.r;
          ball.vy = -Math.abs(ball.vy);
          this._enforceMinVerticalSpeed(ball);
          this.effects.bridgeHits += 1;
          if (this.effects.bridgeHits >= 4) {
            this.effects.bridge = 0;
          }
          this._spawnBurst(ball.x, this.height - 16, '#34d399', 10);
          this.sound.playBridgeBounce();
          this._emitHud();
          break;
        }

        // Target collisions
        this._checkTargetCollision(ball);

        // Floor miss
        if (ball.y - ball.r > this.height + 10) {
          missed = true;
          break;
        }
      }

      if (!missed) {
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 7) ball.trail.shift();
        aliveAfterMiss.push(ball);
      }
    }

    this.balls = aliveAfterMiss;

    if (this.balls.length === 0) {
      this.combo = 0;
      this.sound.playGentleMiss();

      if (this.safeMode) {
        this._addFloatingText(this.width * 0.5, this.height * 0.65, '괜찮아! 다시 통통! 🌈', '#0ea5e9', 22);
        this.balls = [this._createWaitingBall()];
      } else {
        this.hearts = Math.max(0, this.hearts - 1);
        if (this.hearts <= 0) {
          this.mode = 'result';
          this.sound.playCelebrateEnd();
        } else {
          this._addFloatingText(this.width * 0.5, this.height * 0.65, '힘내자! 화이팅! 💖', '#f43f5e', 22);
          this.balls = [this._createWaitingBall()];
        }
      }
      this._emitHud();
    }
  }

  _enforceMinVerticalSpeed(ball) {
    const spd = Math.hypot(ball.vx, ball.vy);
    if (spd <= 0) return;
    const minVy = spd * 0.36;
    if (Math.abs(ball.vy) < minVy) {
      const signY = ball.vy >= 0 ? 1 : -1;
      const signX = ball.vx >= 0 ? 1 : -1;
      ball.vy = signY * minVy;
      ball.vx = signX * Math.sqrt(Math.max(1, spd * spd - minVy * minVy));
    }
  }

  _checkTargetCollision(ball) {
    for (const t of this.targets) {
      if (!t.alive) continue;
      const closestX = Math.max(t.x, Math.min(ball.x, t.x + t.w));
      const closestY = Math.max(t.y, Math.min(ball.y, t.y + t.h));
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;
      if (dx * dx + dy * dy > ball.r * ball.r) continue;

      const isSuper = this.effects.super > 0;
      if (!isSuper) {
        const overlapX = Math.min(ball.x + ball.r - t.x, t.x + t.w - (ball.x - ball.r));
        const overlapY = Math.min(ball.y + ball.r - t.y, t.y + t.h - (ball.y - ball.r));
        if (overlapX < overlapY) {
          ball.vx = ball.x < t.x + t.w * 0.5 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
        } else {
          ball.vy = ball.y < t.y + t.h * 0.5 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
        }
        this._enforceMinVerticalSpeed(ball);
      }

      this._damageTarget(t, isSuper);
      // Only break out if rebounding normally so Super Ball can smash multiple in path
      if (!isSuper) break;
    }
  }

  _damageTarget(target, forceDestroy = false) {
    target.hp = forceDestroy ? 0 : target.hp - 1;
    const cx = target.x + target.w * 0.5;
    const cy = target.y + target.h * 0.5;

    if (target.hp > 0) {
      target.hitFlash = 1;
      this.sound.playFrostCrack();
      this._spawnBurst(cx, cy, '#bae6fd', 8);
      return;
    }

    target.alive = false;
    this.combo += 1;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.totalPopped += 1;

    const theme = THEMES[this.themeId] || THEMES.snacks;
    const visual = theme.items[target.variantIdx % theme.items.length];
    const pts = (10 + Math.min(this.combo, 12) * 5) * (target.kind === 'gift' ? 2 : 1);
    this.score += pts;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.savePrefs();
    }

    this._spawnBurst(cx, cy, visual.color, 13);

    if (this.combo > 0 && this.combo % 4 === 0) {
      const praise = PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)];
      this._addFloatingText(cx, cy - 12, praise, '#e11d48', 21);
    } else {
      this._addFloatingText(cx, cy - 6, `+${pts}`, '#0284c7', 16);
    }

    if (target.kind === 'bomb') {
      this.sound.playStarBomb();
      this._triggerStarBomb(target);
    } else {
      this.sound.playPop(this.combo);
    }

    // Drop item check
    const dropRate = this.stageMeta ? this.stageMeta.dropRate : 0.34;
    if (target.kind === 'gift' || Math.random() < dropRate) {
      this._spawnFallingItem(cx, cy);
    }

    this._emitHud();
  }

  _triggerStarBomb(centerTarget) {
    const cx = centerTarget.x + centerTarget.w * 0.5;
    const cy = centerTarget.y + centerTarget.h * 0.5;
    this._addFloatingText(cx, cy - 18, '별빛 팡팡! ⭐', '#f59e0b', 23);
    this._spawnBurst(cx, cy, '#fde047', 24);

    for (const neighbor of this.targets) {
      if (!neighbor.alive) continue;
      if (
        Math.abs(neighbor.row - centerTarget.row) <= 1 &&
        Math.abs(neighbor.col - centerTarget.col) <= 1
      ) {
        neighbor.alive = false;
        this.totalPopped += 1;
        this.score += 15;
        const ncx = neighbor.x + neighbor.w * 0.5;
        const ncy = neighbor.y + neighbor.h * 0.5;
        this._spawnBurst(ncx, ncy, '#f472b6', 9);
      }
    }
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.savePrefs();
    }
  }

  _spawnFallingItem(cx, cy) {
    const candidates = Object.values(ITEM_TYPES).filter((item) => {
      if (item.id === 'heart' && (this.safeMode || this.hearts >= this.maxHearts)) {
        return false;
      }
      return true;
    });

    const totalWeight = candidates.reduce((acc, it) => acc + it.weight, 0);
    let roll = Math.random() * totalWeight;
    let chosen = candidates[0];
    for (const it of candidates) {
      roll -= it.weight;
      if (roll <= 0) {
        chosen = it;
        break;
      }
    }

    const w = 122;
    const h = 36;
    this.fallingItems.push({
      type: chosen.id,
      x: Math.max(10, Math.min(this.width - w - 10, cx - w * 0.5)),
      y: cy,
      vy: Math.max(145, Math.min(220, this.height * 0.25)),
      w,
      h,
      bobPhase: Math.random() * Math.PI * 2
    });
  }

  _updateFallingItems(dt) {
    const remaining = [];
    const padLeft = this.paddle.x - 10;
    const padRight = this.paddle.x + this.paddle.w + 10;
    const padTop = this.paddle.y - 6;
    const padBot = this.paddle.y + this.paddle.h + 10;

    for (const item of this.fallingItems) {
      item.y += item.vy * dt;

      const hit =
        item.x + item.w >= padLeft &&
        item.x <= padRight &&
        item.y + item.h >= padTop &&
        item.y <= padBot;

      if (hit) {
        this._applyItem(item.type, item.x + item.w * 0.5, item.y);
        continue;
      }

      if (item.y < this.height + 40) {
        remaining.push(item);
      }
    }
    this.fallingItems = remaining;
  }

  _applyItem(type, cx, cy) {
    const meta = ITEM_TYPES[type];
    if (!meta) return;

    this.sound.playItemPickup(type);
    this.score += 30;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.savePrefs();
    }

    this._spawnBurst(cx, cy, meta.color, 16);
    this._addFloatingText(cx, cy - 18, `${meta.emoji} ${meta.label}`, meta.color, 22);
    this._emitStatusMessage(`${meta.emoji} ${meta.label} — ${meta.shortDesc}`);

    switch (type) {
      case 'wide':
        this.effects.wide = meta.duration;
        this._syncPaddleDimensions();
        break;
      case 'super':
        this.effects.super = meta.duration;
        break;
      case 'giant':
        this.effects.giant = meta.duration;
        break;
      case 'bridge':
        this.effects.bridge = meta.duration;
        this.effects.bridgeHits = 0;
        break;
      case 'slow':
        this.effects.slow = meta.duration;
        break;
      case 'magnet':
        this.effects.magnet = meta.duration;
        break;
      case 'heart':
        if (!this.safeMode) {
          this.hearts = Math.min(this.maxHearts, this.hearts + 1);
        }
        break;
      case 'multi': {
        this.launchWaitingBalls();
        const source = this.balls[0] || this._createWaitingBall();
        const extraAngles = [-0.45, 0.45];
        for (const deltaAng of extraAngles) {
          if (this.balls.length >= 6) break;
          const baseAng = Math.atan2(source.vy || -300, source.vx || 80);
          const spd = this._getEffectiveBallSpeed(source);
          const ang = baseAng + deltaAng;
          this.balls.push({
            x: source.x,
            y: source.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: source.r,
            baseRadius: source.baseRadius,
            baseSpeed: source.baseSpeed,
            stuck: false,
            stuckOffset: 0,
            waitTimer: 0,
            trail: []
          });
        }
        break;
      }
      default:
        break;
    }

    this._emitHud();
  }

  _spawnBurst(x, y, color, count = 10) {
    const palette = [color, '#fde047', '#ffffff', '#38bdf8'];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 170;
      const life = 0.42 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3.5 + Math.random() * 4.5,
        color: palette[i % palette.length],
        life,
        maxLife: life
      });
    }
  }

  _addFloatingText(x, y, text, color, size = 20) {
    this.floatingTexts.push({
      x: Math.max(80, Math.min(this.width - 80, x)),
      y,
      text,
      color,
      size,
      life: 1.05,
      maxLife: 1.05
    });
  }

  _updateParticlesAndText(dt) {
    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.life -= dt;
      return p.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.y -= 42 * dt;
      ft.life -= dt;
      return ft.life > 0;
    });
  }
}
