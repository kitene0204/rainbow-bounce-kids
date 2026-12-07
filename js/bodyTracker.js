/**
 * Interactive-whiteboard webcam body tracker.
 * Primary: MediaPipe PoseLandmarker (AI full-body / close-up head+shoulder tracking + Hands-Up launch)
 * Immediate, live-hybrid & offline fallback: Local luminance + foreground motion centroid tracker
 */

const MEDIAPIPE_BUNDLE_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const MOTION_W = 96;
const MOTION_H = 72;

export const RANGE_MARGINS = {
  narrow: 0.24,
  normal: 0.14,
  wide: 0.04
};

export class BodyTracker {
  constructor() {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.autoplay = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('muted', '');
    this.video.setAttribute('autoplay', '');
    this.video.setAttribute('aria-hidden', 'true');
    this.video.style.cssText =
      'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;z-index:-1;';
    this._ensureVideoMounted();

    this.stream = null;
    this.deviceId = '';
    this.isCameraRunning = false;
    this.errorMessage = '';
    this.videoResolution = '';
    this.frameCount = 0;

    // Modes & settings
    this.preferredMode = 'ai'; // 'ai' | 'motion' | 'manual'
    this.activeEngine = 'manual'; // 'ai' | 'motion' | 'manual'
    this.trackingSubMode = 'manual'; // 'ai-pose' | 'ai-motion-assist' | 'motion' | 'manual'
    this.aiStatus = 'idle'; // 'idle' | 'loading' | 'ready' | 'fallback'
    this.currentDelegate = 'GPU';
    this.rangeMode = 'normal';
    this.smoothing = 0.24;

    // Tracking output (normalized 0..1 in mirrored screen space: 0=left, 1=right)
    this.rawNormX = 0.5;
    this.mappedX = 0.5;
    this.smoothedX = 0.5;
    this.detected = false;
    this.confidence = 0;
    this.handsUp = false;
    this.handsUpSinceMs = 0;
    this.handsUpTriggered = false;
    this.landmarksView = null;

    // MediaPipe state
    this.poseLandmarker = null;
    this._visionMod = null;
    this._filesetResolver = null;
    this._aiInitPromise = null;
    this._cpuFallbackTried = false;
    this.lastVideoTime = -1;
    this.lastProcessMs = 0;
    this.lastAiDetectMs = 0;
    this._lastAiTimestampMs = 0;
    this.lastAiPoseFoundMs = 0;
    this._prevRawX = 0.5;

    // Lightweight local motion/silhouette fallback buffer
    this.motionCanvas = document.createElement('canvas');
    this.motionCanvas.width = MOTION_W;
    this.motionCanvas.height = MOTION_H;
    this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
    this.prevLuma = null;
    this.bgLuma = null;
    this.prevMean = null;
    this.currLuma = new Float32Array(MOTION_W * MOTION_H);
    this.colWeights = new Float32Array(MOTION_W);
    this.hotPoints = [];
  }

  _ensureVideoMounted() {
    if (document.body && !this.video.parentElement) {
      document.body.appendChild(this.video);
    }
  }

  async listVideoDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput');
    } catch {
      return [];
    }
  }

  async _waitForVideoFrames(timeoutMs = 2000) {
    const start = performance.now();
    if (this.video.readyState < 1) {
      await new Promise((resolve) => {
        const onMeta = () => {
          this.video.removeEventListener('loadedmetadata', onMeta);
          resolve();
        };
        this.video.addEventListener('loadedmetadata', onMeta, { once: true });
        setTimeout(resolve, 600);
      });
    }

    try {
      await this.video.play();
    } catch {
      // Some browsers resolve play() later; continue polling dimensions
    }

    while (performance.now() - start < timeoutMs) {
      if (this.video.videoWidth > 0 && this.video.readyState >= 2) {
        return true;
      }
      await new Promise((r) => setTimeout(r, 40));
    }
    return this.video.videoWidth > 0;
  }

  async startCamera(deviceId) {
    this.stopCamera();
    this._ensureVideoMounted();
    this.errorMessage = '';

    if (
      !window.isSecureContext &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1'
    ) {
      this.errorMessage =
        '보안 주소(localhost 또는 HTTPS)에서 열어야 카메라가 켜져요. 지금은 터치나 체험 모드로 놀 수 있어요!';
      this.activeEngine = 'manual';
      this.trackingSubMode = 'manual';
      return { ok: false, error: this.errorMessage };
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.errorMessage =
        '이 브라우저에서는 카메라를 지원하지 않아요. 화면 터치나 자동 체험으로 놀아 보세요!';
      this.activeEngine = 'manual';
      this.trackingSubMode = 'manual';
      return { ok: false, error: this.errorMessage };
    }

    const targetId = deviceId !== undefined ? deviceId : this.deviceId;
    const videoConstraints = {
      width: { ideal: 640 },
      height: { ideal: 480 },
      frameRate: { ideal: 30 }
    };
    if (targetId) {
      videoConstraints.deviceId = { exact: targetId };
    } else {
      videoConstraints.facingMode = 'user';
    }

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false
      });
    } catch (err) {
      const name = err && err.name ? err.name : '';
      if (name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'ConstraintNotSatisfiedError') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false
          });
        } catch (fallbackErr) {
          this.errorMessage = this._translateError(fallbackErr);
          this.isCameraRunning = false;
          this.activeEngine = 'manual';
          this.trackingSubMode = 'manual';
          return { ok: false, error: this.errorMessage };
        }
      } else {
        this.errorMessage = this._translateError(err);
        this.isCameraRunning = false;
        this.activeEngine = 'manual';
        this.trackingSubMode = 'manual';
        return { ok: false, error: this.errorMessage };
      }
    }

    try {
      this.stream = stream;
      const track = stream.getVideoTracks()[0];
      const settings = track && track.getSettings ? track.getSettings() : null;
      this.deviceId = (settings && settings.deviceId) || targetId || '';

      this.video.srcObject = stream;
      await this._waitForVideoFrames(2000);

      this.isCameraRunning = true;
      this.videoResolution =
        this.video.videoWidth > 0 ? `${this.video.videoWidth}x${this.video.videoHeight}` : '';
      this.frameCount = 0;
      this.prevLuma = null;
      this.bgLuma = null;
      this.prevMean = null;
      this.lastVideoTime = -1;
      this.lastProcessMs = 0;
      this.lastAiDetectMs = 0;
      this.lastAiPoseFoundMs = 0;
      this.detected = false;
      this.handsUp = false;
      this.handsUpSinceMs = 0;
      this.handsUpTriggered = false;

      if (this.preferredMode === 'manual') {
        this.activeEngine = 'manual';
        this.trackingSubMode = 'manual';
      } else if (this.preferredMode === 'motion') {
        this.activeEngine = 'motion';
        this.trackingSubMode = 'motion';
      } else {
        // Start immediately with local motion while AI model loads in background
        const aiReady = Boolean(this.poseLandmarker && this.aiStatus === 'ready');
        this.activeEngine = aiReady ? 'ai' : 'motion';
        this.trackingSubMode = aiReady ? 'ai-pose' : 'motion';
        this._ensureAiLoaded();
      }

      return { ok: true };
    } catch (err) {
      this.errorMessage = this._translateError(err);
      this.stopCamera();
      return { ok: false, error: this.errorMessage };
    }
  }

  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.isCameraRunning = false;
    this.videoResolution = '';
    this.frameCount = 0;
    this.detected = false;
    this.confidence = 0;
    this.landmarksView = null;
    this.handsUp = false;
    this.handsUpTriggered = false;
    this.activeEngine = 'manual';
    this.trackingSubMode = 'manual';
  }

  setPreferredMode(mode) {
    this.preferredMode = mode;
    if (!this.isCameraRunning || mode === 'manual') {
      this.activeEngine = 'manual';
      this.trackingSubMode = 'manual';
      this.landmarksView = null;
      this.detected = false;
      return;
    }
    if (mode === 'motion') {
      this.activeEngine = 'motion';
      this.trackingSubMode = 'motion';
      this.landmarksView = null;
      return;
    }
    const aiReady = Boolean(this.poseLandmarker && this.aiStatus === 'ready');
    this.activeEngine = aiReady ? 'ai' : 'motion';
    this.trackingSubMode = aiReady ? 'ai-pose' : 'motion';
    this._ensureAiLoaded();
  }

  setRangeMode(rangeMode) {
    if (RANGE_MARGINS[rangeMode] !== undefined) {
      this.rangeMode = rangeMode;
    }
  }

  setSmoothing(val) {
    this.smoothing = Math.max(0.06, Math.min(0.6, Number(val) || 0.24));
  }

  _translateError(err) {
    const name = err && err.name ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return '카메라 권한이 거부되었어요. 주소창 왼쪽 아이콘에서 카메라를 허용하거나 터치·체험으로 놀아 보세요!';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return '연결된 카메라를 찾지 못했어요. 웹캠 연결을 확인하거나 터치·체험으로 놀 수 있어요!';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return '다른 프로그램이 카메라를 사용 중이에요. 화면 터치나 체험 모드로 바로 놀 수 있어요!';
    }
    return '카메라를 켤 수 없어요. 터치나 키보드, 자동 체험으로 바로 놀아 보세요!';
  }

  async _createLandmarker(delegate) {
    const { PoseLandmarker } = this._visionMod;
    return PoseLandmarker.createFromOptions(this._filesetResolver, {
      baseOptions: {
        modelAssetPath: POSE_MODEL_URL,
        delegate
      },
      runningMode: 'VIDEO',
      numPoses: 2,
      minPoseDetectionConfidence: 0.30,
      minPosePresenceConfidence: 0.30,
      minTrackingConfidence: 0.30
    });
  }

  async _ensureAiLoaded() {
    if (this.poseLandmarker && this.aiStatus === 'ready') {
      if (this.isCameraRunning && this.preferredMode === 'ai') {
        this.activeEngine = 'ai';
      }
      return this.poseLandmarker;
    }
    if (this._aiInitPromise) return this._aiInitPromise;

    this.aiStatus = 'loading';
    this._aiInitPromise = (async () => {
      try {
        const visionMod = await import(MEDIAPIPE_BUNDLE_URL);
        this._visionMod = visionMod;
        this._filesetResolver = await visionMod.FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

        let landmarker = null;
        try {
          this.currentDelegate = 'GPU';
          landmarker = await this._createLandmarker('GPU');
        } catch {
          this.currentDelegate = 'CPU';
          this._cpuFallbackTried = true;
          landmarker = await this._createLandmarker('CPU');
        }

        this.poseLandmarker = landmarker;
        this.aiStatus = 'ready';
        if (this.isCameraRunning && this.preferredMode === 'ai') {
          this.activeEngine = 'ai';
          this.trackingSubMode = 'ai-pose';
        }
        return landmarker;
      } catch (err) {
        console.warn('[BodyTracker] MediaPipe Pose fallback to local motion:', err);
        this.poseLandmarker = null;
        this.aiStatus = 'fallback';
        if (this.isCameraRunning && this.preferredMode === 'ai') {
          this.activeEngine = 'motion';
          this.trackingSubMode = 'motion';
        }
        return null;
      }
    })();

    return this._aiInitPromise;
  }

  async _reinitAiCpu() {
    if (this._cpuFallbackTried || !this._visionMod || !this._filesetResolver) {
      this.poseLandmarker = null;
      this.aiStatus = 'fallback';
      this.activeEngine = 'motion';
      this.trackingSubMode = 'motion';
      return;
    }
    this._cpuFallbackTried = true;
    this.aiStatus = 'loading';
    try {
      this.currentDelegate = 'CPU';
      const landmarker = await this._createLandmarker('CPU');
      this.poseLandmarker = landmarker;
      this.aiStatus = 'ready';
      if (this.isCameraRunning && this.preferredMode === 'ai') {
        this.activeEngine = 'ai';
      }
    } catch (err) {
      console.warn('[BodyTracker] CPU Pose fallback failed, staying on local motion:', err);
      this.poseLandmarker = null;
      this.aiStatus = 'fallback';
      if (this.isCameraRunning && this.preferredMode === 'ai') {
        this.activeEngine = 'motion';
        this.trackingSubMode = 'motion';
      }
    }
  }

  _mapRange(normX) {
    const margin = RANGE_MARGINS[this.rangeMode] ?? 0.14;
    const span = Math.max(0.1, 1 - margin * 2);
    return Math.max(0, Math.min(1, (normX - margin) / span));
  }

  _applySmoothing(targetMappedX) {
    const delta = Math.abs(targetMappedX - this.smoothedX);
    // Adaptive smoothing: calm when steady, snappy when stepping or leaning fast
    const adaptive = Math.min(0.75, this.smoothing + delta * 0.9);
    this.smoothedX += (targetMappedX - this.smoothedX) * adaptive;
  }

  update(nowMs) {
    if (!this.isCameraRunning || this.preferredMode === 'manual') {
      this.activeEngine = 'manual';
      this.trackingSubMode = 'manual';
      this.detected = false;
      this.handsUpTriggered = false;
      return;
    }

    if (this.video.readyState < 2 || this.video.videoWidth === 0) {
      return;
    }

    if (!this.videoResolution) {
      this.videoResolution = `${this.video.videoWidth}x${this.video.videoHeight}`;
    }

    const currentTime = this.video.currentTime;
    const hasNewFrame =
      currentTime !== this.lastVideoTime || nowMs - this.lastProcessMs >= 45;

    const aiReady = Boolean(
      this.preferredMode === 'ai' &&
        this.poseLandmarker &&
        this.aiStatus === 'ready'
    );

    if (hasNewFrame) {
      if (aiReady) {
        if (nowMs - this.lastAiDetectMs >= 28) {
          this.lastVideoTime = currentTime;
          this.lastProcessMs = nowMs;
          this.lastAiDetectMs = nowMs;
          this.frameCount++;
          this.activeEngine = 'ai';
          this._updateAiPose(nowMs);
        }
      } else {
        this.lastVideoTime = currentTime;
        this.lastProcessMs = nowMs;
        this.frameCount++;
        this.activeEngine = 'motion';
        this.trackingSubMode = 'motion';
        this._updateMotionFallback();
      }
    }

    if (this.detected) {
      this.mappedX = this._mapRange(this.rawNormX);
      this._applySmoothing(this.mappedX);
    }
  }

  _updateAiPose(nowMs) {
    let result;
    try {
      const ts = Math.max(this._lastAiTimestampMs + 1, Math.floor(performance.now()));
      this._lastAiTimestampMs = ts;
      result = this.poseLandmarker.detectForVideo(this.video, ts);
    } catch (err) {
      console.warn('[BodyTracker] detectForVideo failed:', err);
      const oldLandmarker = this.poseLandmarker;
      this.poseLandmarker = null;
      try {
        oldLandmarker?.close?.();
      } catch {
        // Ignore close errors
      }
      if (this.currentDelegate === 'GPU' && !this._cpuFallbackTried) {
        this._reinitAiCpu();
      } else {
        this.aiStatus = 'fallback';
      }
      this.activeEngine = 'motion';
      this.trackingSubMode = 'motion';
      this._updateMotionFallback();
      return;
    }

    const poses = result && result.landmarks ? result.landmarks : [];
    if (!poses.length) {
      this.handsUp = false;
      this.handsUpSinceMs = 0;
      this.handsUpTriggered = false;

      // Live hybrid safety net: if AI pose doesn't see full upper body, let motion centroid steer seamlessly
      if (nowMs - this.lastAiPoseFoundMs > 400) {
        this.trackingSubMode = 'ai-motion-assist';
        this._updateMotionFallback();
      } else {
        this.confidence = Math.max(0, this.confidence - 0.06);
      }
      return;
    }

    // Active Student Lock: select closest/largest centered student
    let bestPose = poses[0];
    let bestScore = -Infinity;

    for (const lm of poses) {
      const ls = lm[11];
      const rs = lm[12];
      const nose = lm[0];
      const shoulderSpan = ls && rs ? Math.abs(ls.x - rs.x) : 0.14;
      const cxRaw = ls && rs ? (ls.x + rs.x) * 0.5 : nose ? nose.x : 0.5;
      const cxMirror = 1 - cxRaw;
      const distPrev = Math.abs(cxMirror - this._prevRawX);
      const distCenter = Math.abs(cxMirror - 0.5);
      const score = shoulderSpan * 3.0 - distPrev * 0.55 - distCenter * 0.25;
      if (score > bestScore) {
        bestScore = score;
        bestPose = lm;
      }
    }

    // Include shoulders, face/ears (for close-up desktop webcams), and hips
    const weightedPts = [
      { idx: 11, w: 0.28 }, // left shoulder
      { idx: 12, w: 0.28 }, // right shoulder
      { idx: 0, w: 0.16 },  // nose
      { idx: 7, w: 0.08 },  // left ear
      { idx: 8, w: 0.08 },  // right ear
      { idx: 23, w: 0.06 }, // left hip
      { idx: 24, w: 0.06 }  // right hip
    ];

    let sumX = 0;
    let sumY = 0;
    let sumW = 0;
    let visSum = 0;
    let visCount = 0;

    for (const p of weightedPts) {
      const lm = bestPose[p.idx];
      if (!lm) continue;
      const vis = lm.visibility !== undefined ? lm.visibility : 0.8;
      if (vis < 0.20) continue;
      const effW = p.w * vis;
      sumX += lm.x * effW;
      sumY += lm.y * effW;
      sumW += effW;
      visSum += vis;
      visCount++;
    }

    if (sumW <= 0.04) {
      if (nowMs - this.lastAiPoseFoundMs > 400) {
        this.trackingSubMode = 'ai-motion-assist';
        this._updateMotionFallback();
      }
      return;
    }

    const rawCenterX = sumX / sumW;
    const rawCenterY = sumY / sumW;
    const mirroredX = Math.max(0, Math.min(1, 1 - rawCenterX));

    this.rawNormX = mirroredX;
    this._prevRawX = mirroredX;
    this.detected = true;
    this.lastAiPoseFoundMs = nowMs;
    this.trackingSubMode = 'ai-pose';
    this.confidence = Math.min(1, (visSum / Math.max(1, visCount)) * 1.15);

    // Keep background motion buffer synced silently in case we switch to hybrid assist
    this.prevLuma = null;

    const ls = bestPose[11];
    const rs = bestPose[12];
    const nose = bestPose[0];
    const lw = bestPose[15];
    const rw = bestPose[16];

    const toMirrorPt = (pt) =>
      pt && (pt.visibility === undefined || pt.visibility > 0.30)
        ? { x: 1 - pt.x, y: pt.y }
        : null;

    this.landmarksView = {
      torsoX: mirroredX,
      torsoY: rawCenterY,
      nose: toMirrorPt(nose),
      leftShoulder: toMirrorPt(ls),
      rightShoulder: toMirrorPt(rs),
      leftWrist: toMirrorPt(lw),
      rightWrist: toMirrorPt(rw),
      confidence: this.confidence
    };

    // Hands-up ("만세!") launch gesture: both wrists clearly above nose or shoulders
    const shoulderY =
      ls && rs ? Math.min(ls.y, rs.y) : nose ? nose.y + 0.08 : rawCenterY;
    const thresholdY = nose ? Math.min(nose.y + 0.02, shoulderY - 0.03) : shoulderY - 0.05;
    const lwUp = lw && (lw.visibility === undefined || lw.visibility > 0.30) && lw.y < thresholdY;
    const rwUp = rw && (rw.visibility === undefined || rw.visibility > 0.30) && rw.y < thresholdY;

    if (lwUp && rwUp) {
      if (!this.handsUpSinceMs) this.handsUpSinceMs = nowMs;
      if (nowMs - this.handsUpSinceMs >= 250) {
        if (!this.handsUp) {
          this.handsUpTriggered = true;
        }
        this.handsUp = true;
      }
    } else {
      this.handsUp = false;
      this.handsUpSinceMs = 0;
      this.handsUpTriggered = false;
    }
  }

  _updateMotionFallback() {
    this.motionCtx.save();
    this.motionCtx.scale(-1, 1);
    this.motionCtx.drawImage(this.video, -MOTION_W, 0, MOTION_W, MOTION_H);
    this.motionCtx.restore();

    const data = this.motionCtx.getImageData(0, 0, MOTION_W, MOTION_H).data;
    const total = MOTION_W * MOTION_H;

    let frameMean = 0;
    for (let i = 0; i < total; i++) {
      const p = i * 4;
      const luma = data[p] * 0.299 + data[p + 1] * 0.587 + data[p + 2] * 0.114;
      this.currLuma[i] = luma;
      frameMean += luma;
    }
    frameMean /= total;

    if (!this.prevLuma) {
      this.prevLuma = new Float32Array(this.currLuma);
      this.bgLuma = new Float32Array(this.currLuma);
      this.prevMean = frameMean;
      return;
    }

    const globalShift = frameMean - (this.prevMean || frameMean);
    this.prevMean = frameMean;

    this.colWeights.fill(0);
    this.hotPoints.length = 0;

    let activeScore = 0;
    const yStart = Math.floor(MOTION_H * 0.05);
    const yEnd = Math.floor(MOTION_H * 0.95);

    for (let y = yStart; y < yEnd; y++) {
      for (let x = 0; x < MOTION_W; x++) {
        const idx = y * MOTION_W + x;
        const curr = this.currLuma[idx];
        const prev = this.prevLuma[idx] + globalShift;
        const bg = this.bgLuma[idx] + globalShift * 0.5;

        const diffMotion = Math.abs(curr - prev);
        const diffFg = Math.abs(curr - bg);

        let weight = 0;
        if (diffMotion > 11) weight += Math.min(3, (diffMotion - 11) / 10);
        if (diffFg > 16) weight += Math.min(1.2, (diffFg - 16) / 20);

        if (weight > 0.25) {
          this.colWeights[x] += weight;
          activeScore += weight;
          if (this.hotPoints.length < 48 && (x + y) % 3 === 0) {
            this.hotPoints.push({ x: x / MOTION_W, y: y / MOTION_H });
          }
        }

        // Slowly adapt background model where not strongly moving
        const alpha = diffMotion > 14 ? 0.008 : 0.03;
        this.bgLuma[idx] = this.bgLuma[idx] * (1 - alpha) + curr * alpha;
        this.prevLuma[idx] = curr;
      }
    }

    if (activeScore > 6) {
      // Find strongest horizontal window centroid so classroom edges don't skew center
      let bestCol = Math.floor(MOTION_W * 0.5);
      let bestWin = 0;
      const winR = 8;
      for (let c = 0; c < MOTION_W; c++) {
        let s = 0;
        const lo = Math.max(0, c - winR);
        const hi = Math.min(MOTION_W - 1, c + winR);
        for (let k = lo; k <= hi; k++) s += this.colWeights[k];
        if (s > bestWin) {
          bestWin = s;
          bestCol = c;
        }
      }

      let wSum = 0;
      let wxSum = 0;
      const lo = Math.max(0, bestCol - 15);
      const hi = Math.min(MOTION_W - 1, bestCol + 15);
      for (let c = lo; c <= hi; c++) {
        const w = this.colWeights[c];
        wSum += w;
        wxSum += c * w;
      }

      if (wSum > 1.5) {
        const nx = (wxSum / wSum) / MOTION_W;
        this.rawNormX = Math.max(0, Math.min(1, nx));
        this._prevRawX = this.rawNormX;
        this.detected = true;
        this.confidence = Math.min(1, activeScore / 110);
        this.landmarksView = {
          torsoX: this.rawNormX,
          torsoY: 0.5,
          nose: null,
          leftShoulder: null,
          rightShoulder: null,
          leftWrist: null,
          rightWrist: null,
          confidence: this.confidence
        };
      }
    } else {
      // Hold last confident X gently when standing still
      this.confidence = Math.max(0.15, this.confidence * 0.94);
    }
    this.handsUp = false;
    this.handsUpTriggered = false;
  }
}
