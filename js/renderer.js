import { THEMES, ITEM_TYPES } from './stages.js';
import { RANGE_MARGINS } from './bodyTracker.js';

function drawRoundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export class GameRenderer {
  constructor(gameCanvas, cornerCanvas) {
    this.gameCanvas = gameCanvas;
    this.ctx = gameCanvas.getContext('2d');
    this.cornerCanvas = cornerCanvas;
    this.cornerCtx = cornerCanvas ? cornerCanvas.getContext('2d') : null;

    this.width = 800;
    this.height = 600;
    this.dpr = 1;

    this.cornerWidth = 220;
    this.cornerHeight = 148;

    this.bgClouds = [
      { rx: 0.16, ry: 0.16, scale: 1.0, speed: 0.008 },
      { rx: 0.56, ry: 0.11, scale: 0.85, speed: 0.006 },
      { rx: 0.84, ry: 0.24, scale: 1.15, speed: 0.007 }
    ];
  }

  resize() {
    const rect = this.gameCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.width = Math.max(320, rect.width);
    this.height = Math.max(320, rect.height);

    const bw = Math.round(this.width * dpr);
    const bh = Math.round(this.height * dpr);
    if (this.gameCanvas.width !== bw || this.gameCanvas.height !== bh) {
      this.gameCanvas.width = bw;
      this.gameCanvas.height = bh;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (this.cornerCanvas && this.cornerCtx) {
      const crect = this.cornerCanvas.getBoundingClientRect();
      if (crect.width > 20 && crect.height > 20) {
        this.cornerWidth = crect.width;
        this.cornerHeight = crect.height;
        const cbw = Math.round(crect.width * dpr);
        const cbh = Math.round(crect.height * dpr);
        if (this.cornerCanvas.width !== cbw || this.cornerCanvas.height !== cbh) {
          this.cornerCanvas.width = cbw;
          this.cornerCanvas.height = cbh;
        }
        this.cornerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    return { w: this.width, h: this.height };
  }

  _drawMirroredCoverVideo(ctx, video, destW, destH) {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const videoRatio = vw / vh;
    const destRatio = destW / destH;

    let drawW = destW;
    let drawH = destH;
    let offsetX = 0;
    let offsetY = 0;

    if (videoRatio > destRatio) {
      drawH = destH;
      drawW = destH * videoRatio;
      offsetX = (destW - drawW) * 0.5;
    } else {
      drawW = destW;
      drawH = destW / videoRatio;
      offsetY = (destH - drawH) * 0.5;
    }

    ctx.save();
    ctx.translate(destW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  }

  renderArena(state, tracker, options) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const {
      themeId = 'snacks',
      bgMirrorEnabled = true,
      bgMirrorOpacity = 0.48,
      rangeMode = 'normal',
      timeSec = 0
    } = options;

    const theme = THEMES[themeId] || THEMES.snacks;

    // 1. Pastel sky background
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, theme.skyTop);
    skyGrad.addColorStop(0.55, theme.skyMid);
    skyGrad.addColorStop(1, theme.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Optional mirrored webcam overlay inside play arena
    if (bgMirrorEnabled && tracker && tracker.isCameraRunning && tracker.video.videoWidth > 0) {
      ctx.save();
      ctx.globalAlpha = Math.max(0.15, Math.min(0.85, bgMirrorOpacity));
      this._drawMirroredCoverVideo(ctx, tracker.video, w, h);
      ctx.restore();

      // Very light pastel tint so both live player and game treats stay crisp
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, 0, w, h);
    } else {
      // Drifting background clouds when camera mirror is off or dim
      this._drawSkyClouds(ctx, w, h, timeSec);
    }

    // 3. Active tracking zone brackets + glowing guide beam
    if (tracker && tracker.isCameraRunning && tracker.activeEngine !== 'manual') {
      this._drawTrackingGuides(ctx, w, h, tracker, state.paddle, rangeMode, bgMirrorEnabled, timeSec);
    }

    // 4. Rainbow safety bridge at bottom
    if (state.effects.bridge > 0) {
      this._drawRainbowBridge(ctx, w, h, state.effects.bridge, timeSec);
    }

    // 5. Targets (Snacks / Balloons / Toys)
    for (const target of state.targets) {
      if (!target.alive) continue;
      this._drawTarget(ctx, target, theme, timeSec);
    }

    // 6. Falling Power-up Capsules
    for (const item of state.fallingItems) {
      this._drawFallingItem(ctx, item, timeSec);
    }

    // 7. Smiling Cloud Trampoline
    this._drawCloudPaddle(ctx, state.paddle, state.effects, state.balls, timeSec);

    // 8. Rainbow Bouncy Balls
    for (const ball of state.balls) {
      this._drawBall(ctx, ball, state.effects, timeSec);
    }

    // 9. Celebration Particles
    this._drawParticles(ctx, state.particles);

    // 10. Floating Korean Praise & Score Popups
    this._drawFloatingTexts(ctx, state.floatingTexts);
  }

  _drawSkyClouds(ctx, w, h, timeSec) {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    for (const c of this.bgClouds) {
      const cx = (((c.rx + timeSec * c.speed) % 1.24) - 0.12) * w;
      const cy = c.ry * h;
      const r = 34 * c.scale;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx - r * 0.8, cy + r * 0.25, r * 0.72, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.82, cy + r * 0.28, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawTrackingGuides(ctx, w, h, tracker, paddle, rangeMode, showHalo, timeSec) {
    const margin = RANGE_MARGINS[rangeMode] ?? 0.14;
    const leftX = w * margin;
    const rightX = w * (1 - margin);

    ctx.save();
    // Subtle play-zone floor markers
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.25)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(leftX, h * 0.56);
    ctx.lineTo(leftX, h - 18);
    ctx.moveTo(rightX, h * 0.56);
    ctx.lineTo(rightX, h - 18);
    ctx.stroke();
    ctx.setLineDash([]);

    if (tracker.detected) {
      const paddleCx = paddle.x + paddle.w * 0.5;
      const lm = tracker.landmarksView;
      const bodyX = lm ? lm.torsoX * w : tracker.rawNormX * w;
      const bodyY = lm ? lm.torsoY * h : h * 0.55;

      // Vertical rainbow guide beam connecting child's position to cloud trampoline
      const beamGrad = ctx.createLinearGradient(bodyX, bodyY, paddleCx, paddle.y);
      beamGrad.addColorStop(0, 'rgba(255, 107, 157, 0.35)');
      beamGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.32)');
      beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0.48)');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(bodyX, Math.max(h * 0.32, bodyY));
      ctx.lineTo(paddleCx, paddle.y + 4);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crisp bottom floor position indicator dot linking webcam tracking to cloud trampoline
      const dotY = h - 10;
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(paddleCx, dotY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Cute star halo around detected child when camera mirror is visible
      if (showHalo && lm) {
        const pulse = 1 + Math.sin(timeSec * 6) * 0.1;
        const hx = (lm.nose ? lm.nose.x : lm.torsoX) * w;
        const hy = (lm.nose ? lm.nose.y : lm.torsoY - 0.15) * h;

        ctx.fillStyle = tracker.handsUp ? 'rgba(251, 191, 36, 0.45)' : 'rgba(56, 189, 248, 0.28)';
        ctx.beginPath();
        ctx.arc(hx, hy, 22 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tracker.handsUp ? '🙌' : '⭐', hx, hy - 26);

        if (lm.leftShoulder && lm.rightShoulder) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(lm.leftShoulder.x * w, lm.leftShoulder.y * h);
          ctx.lineTo(lm.rightShoulder.x * w, lm.rightShoulder.y * h);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  _drawRainbowBridge(ctx, w, h, remainingSec, timeSec) {
    const y = h - 14;
    const alpha = remainingSec < 2.5 ? 0.45 + Math.abs(Math.sin(timeSec * 9)) * 0.55 : 0.95;
    ctx.save();
    ctx.globalAlpha = alpha;
    const grad = ctx.createLinearGradient(16, y, w - 16, y);
    grad.addColorStop(0, '#ff6b9d');
    grad.addColorStop(0.2, '#fb923c');
    grad.addColorStop(0.4, '#facc15');
    grad.addColorStop(0.6, '#4ade80');
    grad.addColorStop(0.8, '#38bdf8');
    grad.addColorStop(1, '#a78bfa');

    drawRoundRectPath(ctx, 14, y - 6, w - 28, 12, 6);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  _drawTarget(ctx, t, theme, timeSec) {
    const item = theme.items[t.variantIdx % theme.items.length];
    const x = t.x;
    const y = t.y;
    const w = t.w;
    const h = t.h;

    ctx.save();
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;

    if (t.hitFlash > 0) {
      const pop = 1 + t.hitFlash * 0.1;
      ctx.translate(cx, cy);
      ctx.scale(pop, pop);
      ctx.translate(-cx, -cy);
    }

    const isBalloon = theme.id === 'balloons';
    const radius = isBalloon ? Math.min(w, h) * 0.48 : Math.min(16, h * 0.36);

    // Subtle balloon string
    if (isBalloon) {
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, y + h - 1);
      ctx.quadraticCurveTo(cx + Math.sin(timeSec * 3 + t.col) * 4, y + h + 6, cx, y + h + 11);
      ctx.stroke();
    }

    // Soft drop shadow
    drawRoundRectPath(ctx, x + 1, y + 4, w - 2, h - 1, radius);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
    ctx.fill();

    // Base color or special block color
    let fillColor = item.color;
    let rimColor = '#ffffff';
    if (t.kind === 'gift') {
      fillColor = '#fbbf24';
      rimColor = '#fef08a';
    } else if (t.kind === 'bomb') {
      fillColor = '#ec4899';
      rimColor = '#fde047';
    }

    drawRoundRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = fillColor;
    ctx.fill();

    // Glossy top shine
    drawRoundRectPath(ctx, x + 6, y + 3.5, Math.max(8, w - 12), Math.max(4, h * 0.24), 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fill();

    // White marshmallow border
    drawRoundRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = t.kind === 'bomb' || t.kind === 'gift' ? 3 : 2.2;
    ctx.stroke();

    // Frost glazing for 2-hit treats
    if (t.kind === 'frost' && t.hp >= 2) {
      drawRoundRectPath(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(4, radius - 2));
      ctx.fillStyle = 'rgba(224, 242, 254, 0.46)';
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (t.kind === 'frost' && t.hp === 1 && t.maxHp > 1) {
      // Visible sugar crack line after first hit
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.25, y + 4);
      ctx.lineTo(x + w * 0.42, y + h * 0.52);
      ctx.lineTo(x + w * 0.32, y + h - 4);
      ctx.stroke();
    }

    // Ribbon cross for Gift Box
    if (t.kind === 'gift') {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.85)';
      ctx.fillRect(cx - 4, y + 2, 8, h - 4);
      ctx.fillRect(x + 2, cy - 3.5, w - 4, 7);
    }

    // Center icon & label
    const emojiSize = Math.max(15, Math.min(24, h * 0.56));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (t.kind === 'gift') {
      ctx.font = `${emojiSize}px sans-serif`;
      ctx.fillText('🎁', cx, cy + 1);
      if (t.hp > 1) {
        ctx.fillStyle = '#be123c';
        ctx.beginPath();
        ctx.arc(x + w - 10, y + 10, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 11px "Noto Sans KR", sans-serif';
        ctx.fillText(String(t.hp), x + w - 10, y + 10.5);
      }
    } else if (t.kind === 'bomb') {
      const pulse = 1 + Math.sin(timeSec * 6 + t.col) * 0.12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.font = `${emojiSize + 2}px sans-serif`;
      ctx.fillText('⭐', 0, 1);
      ctx.restore();
    } else {
      const showLabel = w >= 66 && h >= 32;
      if (showLabel) {
        ctx.font = `${Math.max(14, emojiSize - 2)}px sans-serif`;
        ctx.fillText(item.emoji, x + Math.min(20, w * 0.26), cy + 1);
        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.max(11, Math.min(13.5, h * 0.34))}px "Jua", "Noto Sans KR", sans-serif`;
        ctx.fillText(item.label, cx + 10, cy + 1);
      } else {
        ctx.font = `${emojiSize}px sans-serif`;
        ctx.fillText(item.emoji, cx, cy + 1);
      }
    }

    ctx.restore();
  }

  _drawFallingItem(ctx, item, timeSec) {
    const meta = ITEM_TYPES[item.type] || ITEM_TYPES.wide;
    const x = item.x;
    const y = item.y;
    const w = item.w;
    const h = item.h;
    const sway = Math.sin(timeSec * 5 + item.bobPhase) * 3;

    ctx.save();
    ctx.translate(sway, 0);

    // Outer glow
    drawRoundRectPath(ctx, x - 3, y - 3, w + 6, h + 6, h * 0.55);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();

    // Candy pill body
    drawRoundRectPath(ctx, x, y, w, h, h * 0.5);
    ctx.fillStyle = meta.color;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Emoji + readable Korean word
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '18px sans-serif';
    ctx.fillText(meta.emoji, x + 20, y + h * 0.52);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Jua", "Noto Sans KR", sans-serif';
    ctx.fillText(meta.label, x + w * 0.61, y + h * 0.52);

    ctx.restore();
  }

  _drawCloudPaddle(ctx, paddle, effects, balls, timeSec) {
    const cx = paddle.x + paddle.w * 0.5;
    const cy = paddle.y + paddle.h * 0.5;
    const sq = paddle.squash || 0;
    const scaleX = 1 + sq * 0.12;
    const scaleY = 1 - sq * 0.22;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleY);

    const hw = paddle.w * 0.5;
    const hh = paddle.h * 0.5;

    // Magnet aura
    if (effects.magnet > 0) {
      ctx.strokeStyle = `rgba(99, 102, 241, ${0.4 + Math.sin(timeSec * 8) * 0.25})`;
      ctx.lineWidth = 4;
      drawRoundRectPath(ctx, -hw - 8, -hh - 10, paddle.w + 16, paddle.h + 16, hh + 8);
      ctx.stroke();
    }

    // Soft shadow
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    drawRoundRectPath(ctx, -hw + 4, -hh + 6, paddle.w - 8, paddle.h, hh);
    ctx.fill();

    // Cloud puffs border + white fluffy body
    const puffs = [
      { x: -hw * 0.64, y: 2, r: hh * 0.92 },
      { x: -hw * 0.28, y: -hh * 0.34, r: hh * 1.15 },
      { x: hw * 0.14, y: -hh * 0.36, r: hh * 1.18 },
      { x: hw * 0.58, y: -hh * 0.08, r: hh * 0.96 },
      { x: hw * 0.72, y: 3, r: hh * 0.78 },
      { x: -hw * 0.75, y: 4, r: hh * 0.76 }
    ];

    const rimColor = effects.wide > 0 ? '#38bdf8' : effects.magnet > 0 ? '#818cf8' : '#7dd3fc';
    ctx.fillStyle = rimColor;
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r + 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    drawRoundRectPath(ctx, -hw - 3, -hh * 0.45 - 3, paddle.w + 6, paddle.h * 0.92 + 6, hh);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    drawRoundRectPath(ctx, -hw, -hh * 0.45, paddle.w, paddle.h * 0.92, hh);
    ctx.fill();

    // Wide timer bar inside cloud belly
    if (effects.wide > 0) {
      const ratio = Math.max(0, Math.min(1, effects.wide / 16));
      const barW = paddle.w * 0.66;
      drawRoundRectPath(ctx, -barW * 0.5, hh * 0.45, barW, 5, 2.5);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
      ctx.fill();
      drawRoundRectPath(ctx, -barW * 0.5, hh * 0.45, barW * ratio, 5, 2.5);
      ctx.fillStyle = '#0ea5e9';
      ctx.fill();
    }

    // Cute face looking toward nearest ball
    let lookX = 0;
    if (balls.length) {
      const dx = balls[0].x - cx;
      lookX = Math.max(-2.5, Math.min(2.5, dx * 0.012));
    }

    const eyeSpan = Math.min(26, paddle.w * 0.16);
    const eyeY = -2;
    const isBlink = paddle.blinkTimer > 0 && paddle.blinkTimer < 0.14;

    ctx.fillStyle = '#334155';
    if (isBlink) {
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-eyeSpan - 4, eyeY);
      ctx.lineTo(-eyeSpan + 4, eyeY);
      ctx.moveTo(eyeSpan - 4, eyeY);
      ctx.lineTo(eyeSpan + 4, eyeY);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-eyeSpan + lookX, eyeY, 3.3, 0, Math.PI * 2);
      ctx.arc(eyeSpan + lookX, eyeY, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-eyeSpan + lookX - 1, eyeY - 1, 1.1, 0, Math.PI * 2);
      ctx.arc(eyeSpan + lookX - 1, eyeY - 1, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks
    ctx.fillStyle = 'rgba(253, 164, 175, 0.72)';
    ctx.beginPath();
    ctx.ellipse(-eyeSpan - 11, 4, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(eyeSpan + 11, 4, 5.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Smile or happy "O" mouth on bounce
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    if (paddle.excitedTimer > 0) {
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(0, 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, 2, 7.5, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawBall(ctx, ball, effects, timeSec) {
    ctx.save();
    const isSuper = effects.super > 0;

    // Pastel trail
    for (let i = 0; i < ball.trail.length; i++) {
      const pt = ball.trail[i];
      const frac = (i + 1) / (ball.trail.length + 1);
      ctx.fillStyle = isSuper
        ? `rgba(249, 115, 22, ${frac * 0.38})`
        : `rgba(255, 107, 157, ${frac * 0.28})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, ball.r * (0.45 + frac * 0.45), 0, Math.PI * 2);
      ctx.fill();
    }

    // Outer glow
    ctx.fillStyle = isSuper
      ? `rgba(251, 146, 60, ${0.42 + Math.sin(timeSec * 12) * 0.15})`
      : 'rgba(251, 191, 36, 0.3)';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Rainbow ball body
    const grad = ctx.createLinearGradient(
      ball.x - ball.r,
      ball.y - ball.r,
      ball.x + ball.r,
      ball.y + ball.r
    );
    if (isSuper) {
      grad.addColorStop(0, '#fde047');
      grad.addColorStop(0.5, '#fb923c');
      grad.addColorStop(1, '#ef4444');
    } else {
      grad.addColorStop(0, '#ff6b9d');
      grad.addColorStop(0.35, '#fbbf24');
      grad.addColorStop(0.7, '#34d399');
      grad.addColorStop(1, '#38bdf8');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Gloss shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(ball.x - ball.r * 0.34, ball.y - ball.r * 0.36, ball.r * 0.32, ball.r * 0.18, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Cute tiny eyes
    if (ball.r >= 10) {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(ball.x - ball.r * 0.24, ball.y + 1, Math.max(1.5, ball.r * 0.11), 0, Math.PI * 2);
      ctx.arc(ball.x + ball.r * 0.24, ball.y + 1, Math.max(1.5, ball.r * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }

    // Waiting ball prompt bubble
    if (ball.stuck) {
      const hintText = effects.magnet > 0 ? '조준 후 곧 출발!' : '🙌 만세 또는 곧 출발!';
      ctx.font = '700 13px "Jua", "Noto Sans KR", sans-serif';
      const tw = ctx.measureText(hintText).width;
      const bw = tw + 22;
      const bx = Math.max(8, Math.min(this.width - bw - 8, ball.x - bw * 0.5));
      const by = ball.y - ball.r - 36;
      drawRoundRectPath(ctx, bx, by, bw, 26, 13);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hintText, bx + bw * 0.5, by + 13.5);
    }

    ctx.restore();
  }

  _drawParticles(ctx, particles) {
    ctx.save();
    for (const p of particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawFloatingTexts(ctx, texts) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of texts) {
      const alpha = Math.max(0, Math.min(1, ft.life / ft.maxLife));
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${ft.size || 20}px "Jua", "Noto Sans KR", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color || '#e11d48';
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }

  renderCornerPreview(tracker, paddleNormX, rangeMode) {
    if (!this.cornerCtx) return;
    const ctx = this.cornerCtx;
    const w = this.cornerWidth;
    const h = this.cornerHeight;

    ctx.clearRect(0, 0, w, h);

    if (!tracker || !tracker.isCameraRunning || tracker.video.videoWidth === 0) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#e0f2fe');
      bg.addColorStop(1, '#fce7f3');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '28px sans-serif';
      ctx.fillText('📷', w * 0.5, h * 0.36);
      ctx.font = '700 13px "Jua", "Noto Sans KR", sans-serif';
      ctx.fillText('카메라가 꺼져 있어요', w * 0.5, h * 0.62);
      ctx.font = '500 11px "Noto Sans KR", sans-serif';
      ctx.fillStyle = '#64748b';
      ctx.fillText('터치 · 체험 모드로 바로 가능!', w * 0.5, h * 0.78);
      return;
    }

    this._drawMirroredCoverVideo(ctx, tracker.video, w, h);

    // Active zone boundaries
    const margin = RANGE_MARGINS[rangeMode] ?? 0.14;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(w * margin, 6);
    ctx.lineTo(w * margin, h - 14);
    ctx.moveTo(w * (1 - margin), 6);
    ctx.lineTo(w * (1 - margin), h - 14);
    ctx.stroke();
    ctx.setLineDash([]);

    // Motion hot points in motion fallback mode
    if (tracker.activeEngine === 'motion' && tracker.hotPoints.length) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
      for (const hp of tracker.hotPoints) {
        ctx.beginPath();
        ctx.arc(hp.x * w, hp.y * h, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Skeleton highlights in AI mode
    if (tracker.detected && tracker.landmarksView) {
      const lm = tracker.landmarksView;
      if (lm.leftShoulder && lm.rightShoulder) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(lm.leftShoulder.x * w, lm.leftShoulder.y * h);
        ctx.lineTo(lm.rightShoulder.x * w, lm.rightShoulder.y * h);
        ctx.stroke();
      }
      if (lm.nose) {
        ctx.fillStyle = tracker.handsUp ? '#facc15' : '#ff6b9d';
        ctx.beginPath();
        ctx.arc(lm.nose.x * w, lm.nose.y * h, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      const tx = lm.torsoX * w;
      const ty = lm.torsoY * h;
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Bottom cloud indicator bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(0, h - 12, w, 12);
    const barW = 36;
    const barX = Math.max(2, Math.min(w - barW - 2, paddleNormX * (w - barW)));
    drawRoundRectPath(ctx, barX, h - 10, barW, 8, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}
