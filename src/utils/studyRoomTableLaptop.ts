/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

interface Pt {
  x: number;
  y: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function bilerp(tl: Pt, tr: Pt, bl: Pt, br: Pt, u: number, v: number): Pt {
  const topX = lerp(tl.x, tr.x, u);
  const topY = lerp(tl.y, tr.y, u);
  const botX = lerp(bl.x, br.x, u);
  const botY = lerp(bl.y, br.y, u);
  return {
    x: lerp(topX, botX, v),
    y: lerp(topY, botY, v),
  };
}

function quadPath(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, c: Pt, d: Pt) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(c.x, c.y);
  ctx.lineTo(d.x, d.y);
  ctx.closePath();
}

function getLaptopCorners(cover: { dx: number; dy: number; dw: number; dh: number }) {
  const pt = (nx: number, ny: number): Pt => ({
    x: cover.dx + nx * cover.dw,
    y: cover.dy + ny * cover.dh,
  });

  // Calibrated cleanly onto open left-front wooden desk (clear of pencil cup, pads & arms)
  // Top screen quad forms an exact aligned parallelogram so affine Canvas2D text maps razor-sharp
  const BL = pt(0.276, 0.840); // Hinge left
  const BR = pt(0.356, 0.818); // Hinge right
  const FR = pt(0.402, 0.896); // Palmrest front-right
  const FL = pt(0.306, 0.930); // Palmrest front-left

  const SL = pt(0.258, 0.728); // Display lid top-left
  const SR = pt(0.338, 0.706); // Display lid top-right

  return { BL, BR, FR, FL, SL, SR };
}

// Offscreen high-DPI canvas for razor-sharp live software running inside the laptop screen
const SCREEN_W = 300;
const SCREEN_H = 190;
let sharedScreenCanvas: HTMLCanvasElement | null = null;
let lastScreenDrawMs = -1;

const CODE_SNIPPETS: { tokens: { text: string; color: string }[] }[] = [
  {
    tokens: [
      { text: 'import ', color: '#c084fc' },
      { text: 'torch, math', color: '#7dd3fc' },
    ],
  },
  {
    tokens: [
      { text: 'class ', color: '#c084fc' },
      { text: 'StudyAgent', color: '#fde047' },
      { text: '(nn.Module):', color: '#cbd5e1' },
    ],
  },
  {
    tokens: [
      { text: '  def ', color: '#c084fc' },
      { text: 'forward', color: '#60a5fa' },
      { text: '(self, x):', color: '#cbd5e1' },
    ],
  },
  {
    tokens: [
      { text: '    h = ', color: '#cbd5e1' },
      { text: 'F.gelu', color: '#34d399' },
      { text: '(self.attn(x))', color: '#93c5fd' },
    ],
  },
  {
    tokens: [
      { text: '    return ', color: '#c084fc' },
      { text: 'self.proj(h)', color: '#7dd3fc' },
    ],
  },
  {
    tokens: [
      { text: 'loss = ', color: '#e2e8f0' },
      { text: 'train_step', color: '#fbbf24' },
      { text: '(batch)', color: '#94a3b8' },
    ],
  },
  {
    tokens: [
      { text: 'if ', color: '#c084fc' },
      { text: 'epoch % 4 == 0:', color: '#e2e8f0' },
    ],
  },
  {
    tokens: [
      { text: '  log_metrics(', color: '#34d399' },
      { text: 'loss, acc=0.984', color: '#fca5a5' },
      { text: ')', color: '#34d399' },
    ],
  },
];

function renderLiveScreenTexture(elapsedSec: number): HTMLCanvasElement {
  if (!sharedScreenCanvas) {
    sharedScreenCanvas = document.createElement('canvas');
    sharedScreenCanvas.width = SCREEN_W;
    sharedScreenCanvas.height = SCREEN_H;
  }

  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;

  // Throttle internal screen UI redraw smoothly to ~30fps using monotonic wall clock
  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (lastScreenDrawMs >= 0 && nowMs >= lastScreenDrawMs && nowMs - lastScreenDrawMs < 30) {
    return sharedScreenCanvas;
  }
  lastScreenDrawMs = nowMs;

  const ctx = sharedScreenCanvas.getContext('2d');
  if (!ctx) return sharedScreenCanvas;

  // Local alias so all downstream expressions use safe finite seconds
  const tSec = safeElapsed;

  // 1. Deep Dark IDE Background
  const bg = ctx.createLinearGradient(0, 0, SCREEN_W, SCREEN_H);
  bg.addColorStop(0, '#0c1324');
  bg.addColorStop(1, '#080e1c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // 2. Top Title Bar + Window Controls + Active Tabs
  ctx.fillStyle = '#151e34';
  ctx.fillRect(0, 0, SCREEN_W, 20);

  const dots = ['#ff5f56', '#ffbd2e', '#27c93f'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = dots[i];
    ctx.beginPath();
    ctx.arc(12 + i * 11, 10, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // File Tab Pill
  ctx.fillStyle = '#0c1324';
  ctx.fillRect(52, 3, 86, 17);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(52, 3, 86, 2);
  ctx.font = 'bold 8.5px monospace';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText('neural_sim.py', 60, 14);

  ctx.fillStyle = '#64748b';
  ctx.fillText('solar_24h.ts', 148, 14);

  // Live "RUNNING" badge in top-right
  const runPulse = 0.6 + 0.4 * Math.sin(tSec * 4.5);
  ctx.fillStyle = `rgba(34, 197, 94, ${(0.22 + runPulse * 0.14).toFixed(2)})`;
  ctx.fillRect(SCREEN_W - 58, 4, 50, 12);
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(SCREEN_W - 50, 10, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = 'bold 7.5px monospace';
  ctx.fillText('LIVE', SCREEN_W - 43, 12.5);

  // 3. Left Explorer Sidebar
  ctx.fillStyle = '#0f172b';
  ctx.fillRect(0, 20, 50, SCREEN_H - 20);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(50, 20);
  ctx.lineTo(50, SCREEN_H);
  ctx.stroke();

  const files = ['src/', 'model', 'train', 'data', 'eval', 'logs'];
  ctx.font = '8px monospace';
  for (let i = 0; i < files.length; i++) {
    const fy = 33 + i * 15;
    if (i === 2) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.fillRect(2, fy - 9, 46, 13);
      ctx.fillStyle = '#7dd3fc';
    } else {
      ctx.fillStyle = i === 0 ? '#cbd5e1' : '#64748b';
    }
    ctx.fillText(files[i], 8, fy);
  }

  // 4. Live Typing & Scrolling Code Pane (y: 22..112)
  const codeLeft = 58;
  const lineH = 12.5;
  const totalCharsPerLine = 26;
  const typeRate = 11.5; // chars/sec
  const totalCycleChars = CODE_SNIPPETS.length * totalCharsPerLine;
  const globalChar = Math.floor((tSec * typeRate) % totalCycleChars);
  const activeLine = Math.floor(globalChar / totalCharsPerLine);
  const activeCol = globalChar % totalCharsPerLine;
  const scrollOffset = Math.max(0, activeLine - 5);

  ctx.save();
  ctx.beginPath();
  ctx.rect(51, 21, SCREEN_W - 51, 92);
  ctx.clip();

  ctx.font = '9.5px monospace';
  for (let idx = 0; idx < CODE_SNIPPETS.length; idx++) {
    const drawY = 34 + (idx - scrollOffset) * lineH;
    if (drawY < 24 || drawY > 112) continue;

    // Highlight active line
    if (idx === activeLine) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
      ctx.fillRect(52, drawY - 9, SCREEN_W - 54, lineH);
    }

    // Line number
    ctx.fillStyle = idx === activeLine ? '#7dd3fc' : '#475569';
    ctx.fillText(String(idx + 1).padStart(2, ' '), codeLeft, drawY);

    let cursorX = codeLeft + 18;
    const maxCharsThisLine = idx < activeLine ? 999 : idx === activeLine ? activeCol : 0;
    let remaining = maxCharsThisLine;

    for (const tok of CODE_SNIPPETS[idx].tokens) {
      if (remaining <= 0) break;
      const chunk = tok.text.slice(0, remaining);
      ctx.fillStyle = tok.color;
      ctx.fillText(chunk, cursorX, drawY);
      cursorX += ctx.measureText(chunk).width;
      remaining -= tok.text.length;
    }

    // Crisp blinking typing block cursor
    if (idx === activeLine && Math.sin(tSec * 7.5) > -0.25) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cursorX + 1, drawY - 8, 5, 10);
    }
  }
  ctx.restore();

  // 5. Lower Split Dashboard: Live AI Neural Waveform + Scrolling Terminal Output (y: 114..190)
  ctx.fillStyle = '#070b15';
  ctx.fillRect(50, 114, SCREEN_W - 50, SCREEN_H - 114);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.beginPath();
  ctx.moveTo(50, 114);
  ctx.lineTo(SCREEN_W, 114);
  ctx.stroke();

  // Left Monitor: Real-Time Loss & Signal Waveform Graph
  const gX = 56;
  const gY = 122;
  const gW = 114;
  const gH = 58;

  ctx.fillStyle = '#0b1222';
  ctx.fillRect(gX, gY, gW, gH);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
  for (let gx = 1; gx < 4; gx++) {
    ctx.beginPath();
    ctx.moveTo(gX + (gW * gx) / 4, gY);
    ctx.lineTo(gX + (gW * gx) / 4, gY + gH);
    ctx.stroke();
  }
  for (let gy = 1; gy < 3; gy++) {
    ctx.beginPath();
    ctx.moveTo(gX, gY + (gH * gy) / 3);
    ctx.lineTo(gX + gW, gY + (gH * gy) / 3);
    ctx.stroke();
  }

  // Animated Cyan Accuracy Curve
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const x = gX + t * gW;
    const wave =
      Math.sin(t * 7.5 - tSec * 2.8) * 9 +
      Math.cos(t * 14.0 - tSec * 1.9) * 4;
    const y = gY + gH * 0.52 - t * 10 + wave;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Animated Emerald Secondary Signal
  ctx.strokeStyle = '#34d399';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const x = gX + t * gW;
    const wave = Math.sin(t * 6.0 - tSec * 2.1 + 1.4) * 7;
    const y = gY + gH * 0.66 + wave;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Right Terminal Panel: Epoch Progress & Scrolling Metrics
  const termX = 176;
  ctx.font = '8px monospace';
  const epochNum = 10 + (Math.floor(tSec * 2.2) % 89);
  const accVal = (96.2 + Math.sin(tSec * 0.8) * 1.9).toFixed(1);
  const spinner = ['|', '/', '-', '\\'][Math.floor(tSec * 8) % 4];

  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`> train ${spinner}`, termX, 129);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`epoch: ${epochNum}/100`, termX, 141);
  ctx.fillStyle = '#4ade80';
  ctx.fillText(`acc:   ${accVal}%`, termX, 153);

  // Live animated training progress bar
  const prog = ((tSec * 0.16) % 1);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(termX, 162, 112, 7);
  const pGrad = ctx.createLinearGradient(termX, 0, termX + 112, 0);
  pGrad.addColorStop(0, '#38bdf8');
  pGrad.addColorStop(1, '#34d399');
  ctx.fillStyle = pGrad;
  ctx.fillRect(termX, 162, Math.max(8, 112 * prog), 7);

  ctx.fillStyle = '#fde047';
  ctx.fillText(`${Math.round(prog * 100)}% GPU OK`, termX, 179);

  return sharedScreenCanvas;
}

/**
 * Draws a crisp, perspective-accurate, Japanese anime-illustrated laptop & mouse
 * seated flush on the wooden study desk inside Layer 2 (before ambient room multiply).
 */
export function drawAnimeStudyTableLaptop(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  elapsedSec: number,
  solarAltDeg: number,
  ledGlowStrength: number
): void {
  const { dx, dy, dw, dh } = cover;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isFinite(dw) || !Number.isFinite(dh) || dw <= 2 || dh <= 2) {
    return;
  }
  const px = Math.max(0.55, dw / 1376);
  const { BL, BR, FR, FL, SL, SR } = getLaptopCorners(cover);

  const nightMix = 1 - smoothstep(-6, 10, solarAltDeg);
  const goldenMix =
    smoothstep(-2, 5, solarAltDeg) * (1 - smoothstep(14, 28, solarAltDeg));
  const ledFactor = clamp(ledGlowStrength / 100, 0, 1);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Directional Desk Contact Shadow
  const shadowGrad = ctx.createLinearGradient(
    (BL.x + BR.x) * 0.5,
    (BL.y + BR.y) * 0.5,
    FL.x - dw * 0.012,
    FL.y + dh * 0.018
  );
  shadowGrad.addColorStop(0, 'rgba(18, 9, 4, 0.58)');
  shadowGrad.addColorStop(0.75, 'rgba(18, 9, 4, 0.44)');
  shadowGrad.addColorStop(1, 'rgba(18, 9, 4, 0)');
  ctx.fillStyle = shadowGrad;
  quadPath(
    ctx,
    { x: BL.x - dw * 0.008, y: BL.y + dh * 0.004 },
    { x: BR.x + dw * 0.006, y: BR.y + dh * 0.003 },
    { x: FR.x + dw * 0.008, y: FR.y + dh * 0.012 },
    { x: FL.x - dw * 0.012, y: FL.y + dh * 0.014 }
  );
  ctx.fill();

  // 2. Chassis Side & Front Metallic Rim Thickness
  const thickBack = 3.2 * px;
  const thickFront = 4.8 * px;
  const FL_bot = { x: FL.x, y: FL.y + thickFront };
  const FR_bot = { x: FR.x, y: FR.y + thickFront };
  const BL_bot = { x: BL.x, y: BL.y + thickBack };

  ctx.fillStyle = '#252b36';
  ctx.strokeStyle = '#090c12';
  ctx.lineWidth = 1.65 * px;
  quadPath(ctx, BL, FL, FL_bot, BL_bot);
  ctx.fill();
  ctx.stroke();

  const frontLipGrad = ctx.createLinearGradient(FL.x, FL.y, FR.x, FR.y);
  frontLipGrad.addColorStop(0, '#363f4f');
  frontLipGrad.addColorStop(0.5, '#465063');
  frontLipGrad.addColorStop(1, '#29303c');
  ctx.fillStyle = frontLipGrad;
  quadPath(ctx, FL, FR, FR_bot, FL_bot);
  ctx.fill();
  ctx.stroke();

  const notchL = bilerp(FL, FR, FL_bot, FR_bot, 0.43, 0.15);
  const notchR = bilerp(FL, FR, FL_bot, FR_bot, 0.57, 0.15);
  ctx.strokeStyle = '#0a0d13';
  ctx.lineWidth = 1.4 * px;
  ctx.beginPath();
  ctx.moveTo(notchL.x, notchL.y);
  ctx.lineTo(notchR.x, notchR.y);
  ctx.stroke();

  // 3. Upper Brushed Slate-Silver Keyboard Deck Surface
  const deckGrad = ctx.createLinearGradient(BL.x, BL.y, FR.x, FR.y);
  deckGrad.addColorStop(0, goldenMix > 0.25 ? '#4c525f' : '#3d4554');
  deckGrad.addColorStop(0.55, '#343b49');
  deckGrad.addColorStop(1, '#292f3b');
  ctx.fillStyle = deckGrad;
  ctx.strokeStyle = '#090c12';
  ctx.lineWidth = 1.7 * px;
  quadPath(ctx, BL, BR, FR, FL);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle =
    goldenMix > 0.2
      ? 'rgba(255, 204, 142, 0.45)'
      : 'rgba(192, 224, 255, 0.32)';
  ctx.lineWidth = 1.1 * px;
  ctx.beginPath();
  ctx.moveTo(FL.x + 2 * px, FL.y - 0.5 * px);
  ctx.lineTo(FR.x - 1.5 * px, FR.y - 0.5 * px);
  ctx.lineTo(BR.x - 1 * px, BR.y + 1 * px);
  ctx.stroke();

  // 4. Recessed Keyboard Well + Chiclet Keys
  const kbTL = bilerp(BL, BR, FL, FR, 0.10, 0.11);
  const kbTR = bilerp(BL, BR, FL, FR, 0.90, 0.11);
  const kbBL = bilerp(BL, BR, FL, FR, 0.10, 0.56);
  const kbBR = bilerp(BL, BR, FL, FR, 0.90, 0.56);

  ctx.fillStyle = '#12161f';
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = 1.2 * px;
  quadPath(ctx, kbTL, kbTR, kbBR, kbBL);
  ctx.fill();
  ctx.stroke();

  const rows = 5;
  const cols = 12;
  const keyBacklightAlpha = lerp(0.18, 0.52, nightMix) * (0.4 + 0.6 * ledFactor);
  for (let r = 0; r < rows; r++) {
    const v0 = (r + 0.16) / rows;
    const v1 = (r + 0.84) / rows;
    const rowCols = r === rows - 1 ? 8 : cols;
    for (let c = 0; c < rowCols; c++) {
      let u0 = (c + 0.12) / rowCols;
      let u1 = (c + 0.88) / rowCols;
      if (r === rows - 1 && c === 3) {
        u0 = 2.6 / rowCols;
        u1 = 5.4 / rowCols;
      } else if (r === rows - 1 && (c === 4 || c === 5)) {
        continue;
      }
      const p0 = bilerp(kbTL, kbTR, kbBL, kbBR, u0, v0);
      const p1 = bilerp(kbTL, kbTR, kbBL, kbBR, u1, v0);
      const p2 = bilerp(kbTL, kbTR, kbBL, kbBR, u1, v1);
      const p3 = bilerp(kbTL, kbTR, kbBL, kbBR, u0, v1);
      ctx.fillStyle = '#1d2330';
      quadPath(ctx, p0, p1, p2, p3);
      ctx.fill();

      ctx.strokeStyle = `rgba(170, 222, 255, ${keyBacklightAlpha.toFixed(3)})`;
      ctx.lineWidth = 0.65 * px;
      ctx.beginPath();
      ctx.moveTo(p3.x, p3.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
  }

  // 5. Large Glass Trackpad
  const tpTL = bilerp(BL, BR, FL, FR, 0.34, 0.63);
  const tpTR = bilerp(BL, BR, FL, FR, 0.66, 0.63);
  const tpBL = bilerp(BL, BR, FL, FR, 0.34, 0.93);
  const tpBR = bilerp(BL, BR, FL, FR, 0.66, 0.93);
  ctx.fillStyle = '#262c38';
  ctx.strokeStyle = '#131720';
  ctx.lineWidth = 1.1 * px;
  quadPath(ctx, tpTL, tpTR, tpBR, tpBL);
  ctx.fill();
  ctx.stroke();

  // 6. Clutch Hinge
  const hTL = bilerp(SL, SR, BL, BR, 0.14, 0.96);
  const hTR = bilerp(SL, SR, BL, BR, 0.86, 0.96);
  const hBL = bilerp(BL, BR, FL, FR, 0.14, 0.04);
  const hBR = bilerp(BL, BR, FL, FR, 0.86, 0.04);
  ctx.fillStyle = '#11151d';
  quadPath(ctx, hTL, hTR, hBR, hBL);
  ctx.fill();

  // 7. Outer Metallic Display Lid + Crisp Anime Ink Contour
  const lidThick = 2.6 * px;
  const SL_back = { x: SL.x - lidThick, y: SL.y - lidThick * 0.4 };
  const SR_back = { x: SR.x - lidThick * 0.4, y: SR.y - lidThick * 0.5 };
  const BL_back = { x: BL.x - lidThick, y: BL.y };

  ctx.fillStyle = '#2d3544';
  ctx.strokeStyle = '#090c12';
  ctx.lineWidth = 1.6 * px;
  quadPath(ctx, SL_back, SR_back, SR, SL);
  ctx.fill();
  ctx.stroke();
  quadPath(ctx, SL_back, SL, BL, BL_back);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0e121b';
  ctx.strokeStyle = '#07090e';
  ctx.lineWidth = 1.75 * px;
  quadPath(ctx, SL, SR, BR, BL);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle =
    goldenMix > 0.2
      ? 'rgba(255, 212, 162, 0.52)'
      : 'rgba(195, 225, 255, 0.45)';
  ctx.lineWidth = 1.1 * px;
  ctx.beginPath();
  ctx.moveTo(SL.x + 1.5 * px, SL.y + 1 * px);
  ctx.lineTo(SR.x - 1 * px, SR.y + 1 * px);
  ctx.lineTo(BR.x - 1 * px, BR.y - 1 * px);
  ctx.stroke();

  const camPt = bilerp(SL, SR, BL, BR, 0.5, 0.032);
  ctx.fillStyle = '#2f3d52';
  ctx.beginPath();
  ctx.arc(camPt.x, camPt.y, 1.35 * px, 0, Math.PI * 2);
  ctx.fill();

  // 8. Live Running Code Editor + Neural AI Signal Graph on Display Surface
  const scTL = bilerp(SL, SR, BL, BR, 0.045, 0.068);
  const scTR = bilerp(SL, SR, BL, BR, 0.955, 0.068);
  const scBL = bilerp(SL, SR, BL, BR, 0.045, 0.920);
  const scBR = bilerp(SL, SR, BL, BR, 0.955, 0.920);

  const liveScreen = renderLiveScreenTexture(elapsedSec);
  ctx.save();
  quadPath(ctx, scTL, scTR, scBR, scBL);
  ctx.clip();

  // Exact affine matrix mapping (0,0)->scTL, (SCREEN_W,0)->scTR, (0,SCREEN_H)->scBL
  const a = (scTR.x - scTL.x) / SCREEN_W;
  const b = (scTR.y - scTL.y) / SCREEN_W;
  const c = (scBL.x - scTL.x) / SCREEN_H;
  const d = (scBL.y - scTL.y) / SCREEN_H;
  ctx.transform(a, b, c, d, scTL.x, scTL.y);
  ctx.drawImage(liveScreen, 0, 0, SCREEN_W, SCREEN_H);
  ctx.restore();

  // Subtle diagonal glass reflection sheen across screen
  const glA = bilerp(scTL, scTR, scBL, scBR, 0.08, 0);
  const glB = bilerp(scTL, scTR, scBL, scBR, 0.34, 0);
  const glC = bilerp(scTL, scTR, scBL, scBR, 0.14, 1);
  const glD = bilerp(scTL, scTR, scBL, scBR, 0.0, 0.78);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.075)';
  quadPath(ctx, glA, glB, glC, glD);
  ctx.fill();

  // 9. Sleek Dark Wireless Mouse Seated Cleanly Beside Laptop
  const mousePt = {
    x: cover.dx + 0.398 * dw,
    y: cover.dy + 0.926 * dh,
  };
  ctx.fillStyle = 'rgba(18, 9, 4, 0.50)';
  ctx.beginPath();
  ctx.ellipse(
    mousePt.x - 2 * px,
    mousePt.y + 2.5 * px,
    0.0115 * dw,
    0.011 * dh,
    -0.28,
    0,
    Math.PI * 2
  );
  ctx.fill();

  const mouseGradRadius = Math.max(2, 0.012 * dw);
  const mGrad = ctx.createRadialGradient(
    mousePt.x + 2 * px,
    mousePt.y - 2 * px,
    0.5,
    mousePt.x,
    mousePt.y,
    mouseGradRadius
  );
  mGrad.addColorStop(0, '#3e4656');
  mGrad.addColorStop(1, '#181d27');
  ctx.fillStyle = mGrad;
  ctx.strokeStyle = '#090c12';
  ctx.lineWidth = 1.5 * px;
  ctx.beginPath();
  ctx.ellipse(mousePt.x, mousePt.y, 0.0105 * dw, 0.010 * dh, -0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(165, 215, 255, 0.55)';
  ctx.lineWidth = 1.2 * px;
  ctx.beginPath();
  ctx.moveTo(mousePt.x - 3 * px, mousePt.y - 2.5 * px);
  ctx.lineTo(mousePt.x - 0.5 * px, mousePt.y - 0.5 * px);
  ctx.stroke();

  ctx.restore();
}

/**
 * Re-draws the self-luminous screen texture gently on top of Layer 3's dark multiply pass
 * and casts realistic cyan bounce glow onto the surrounding table at twilight/night.
 */
export function drawAnimeLaptopScreenGlow(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  elapsedSec: number,
  solarAltDeg: number,
  lightingFactor: number
): void {
  if (
    !Number.isFinite(cover.dx) ||
    !Number.isFinite(cover.dy) ||
    !Number.isFinite(cover.dw) ||
    !Number.isFinite(cover.dh) ||
    cover.dw <= 2 ||
    cover.dh <= 2
  ) {
    return;
  }
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const { BL, BR, FR, FL, SL, SR } = getLaptopCorners(cover);
  const nightStrength = 1 - smoothstep(-8, 16, solarAltDeg);
  const pulse = 0.88 + 0.12 * Math.sin(safeElapsed * 1.9);
  const glowAlpha = (0.14 + nightStrength * 0.34) * clamp(0.35 + lightingFactor * 0.65, 0.25, 1) * pulse;

  // Keep the running code UI self-luminous even during dark midnight room multiply!
  const scTL = bilerp(SL, SR, BL, BR, 0.045, 0.068);
  const scTR = bilerp(SL, SR, BL, BR, 0.955, 0.068);
  const scBL = bilerp(SL, SR, BL, BR, 0.045, 0.920);
  const scBR = bilerp(SL, SR, BL, BR, 0.955, 0.920);

  const liveScreen = renderLiveScreenTexture(elapsedSec);
  ctx.save();
  quadPath(ctx, scTL, scTR, scBR, scBL);
  ctx.clip();
  ctx.globalAlpha = clamp(0.35 + nightStrength * 0.60, 0.35, 0.95);
  const a = (scTR.x - scTL.x) / SCREEN_W;
  const b = (scTR.y - scTL.y) / SCREEN_W;
  const c = (scBL.x - scTL.x) / SCREEN_H;
  const d = (scBL.y - scTL.y) / SCREEN_H;
  ctx.transform(a, b, c, d, scTL.x, scTL.y);
  ctx.drawImage(liveScreen, 0, 0, SCREEN_W, SCREEN_H);
  ctx.restore();

  const scCenter = bilerp(SL, SR, BL, BR, 0.5, 0.5);
  const deckCenter = bilerp(BL, BR, FL, FR, 0.5, 0.45);

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  const haloRadius = Math.max(4, cover.dw * 0.085);
  const scrHalo = ctx.createRadialGradient(
    scCenter.x,
    scCenter.y,
    1,
    scCenter.x,
    scCenter.y,
    haloRadius
  );
  scrHalo.addColorStop(0, `rgba(116, 206, 255, ${(glowAlpha * 0.62).toFixed(3)})`);
  scrHalo.addColorStop(0.55, `rgba(88, 174, 248, ${(glowAlpha * 0.24).toFixed(3)})`);
  scrHalo.addColorStop(1, 'rgba(88, 174, 248, 0)');
  ctx.fillStyle = scrHalo;
  ctx.beginPath();
  ctx.ellipse(scCenter.x, scCenter.y, haloRadius, Math.max(4, cover.dh * 0.095), -0.2, 0, Math.PI * 2);
  ctx.fill();

  const deskRadius = Math.max(4, cover.dw * 0.095);
  const deskGlow = ctx.createRadialGradient(
    deckCenter.x,
    deckCenter.y,
    1,
    deckCenter.x + cover.dw * 0.015,
    deckCenter.y + cover.dh * 0.015,
    deskRadius
  );
  deskGlow.addColorStop(0, `rgba(116, 206, 255, ${(glowAlpha * 0.44).toFixed(3)})`);
  deskGlow.addColorStop(0.6, `rgba(92, 180, 248, ${(glowAlpha * 0.14).toFixed(3)})`);
  deskGlow.addColorStop(1, 'rgba(92, 180, 248, 0)');
  ctx.fillStyle = deskGlow;
  ctx.beginPath();
  ctx.ellipse(
    deckCenter.x + cover.dw * 0.015,
    deckCenter.y + cover.dh * 0.015,
    deskRadius,
    Math.max(3, cover.dh * 0.055),
    -0.25,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.restore();
}
