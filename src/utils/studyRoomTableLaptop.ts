/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getISTClockSnapshot } from './istStudyThemeEngine';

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

function roundedQuadPath(
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  c: Pt,
  d: Pt,
  radiusPx: number
) {
  const pts = [a, b, c, d];
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.max(1e-4, Math.hypot(v1x, v1y));
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.max(1e-4, Math.hypot(v2x, v2y));

    const r = Math.min(radiusPx, len1 * 0.35, len2 * 0.35);
    const pStart = {
      x: curr.x + (v1x / len1) * r,
      y: curr.y + (v1y / len1) * r,
    };
    const pEnd = {
      x: curr.x + (v2x / len2) * r,
      y: curr.y + (v2y / len2) * r,
    };

    if (i === 0) {
      ctx.moveTo(pStart.x, pStart.y);
    } else {
      ctx.lineTo(pStart.x, pStart.y);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, pEnd.x, pEnd.y);
  }
  ctx.closePath();
}

/**
 * Computes exact perspective-calibrated 3D corners for the photorealistic CNC aluminum laptop
 * resting naturally on the left-front wooden study desk beside the student's notebook and hands.
 */
function getLaptopCorners(cover: { dx: number; dy: number; dw: number; dh: number }) {
  const pt = (nx: number, ny: number): Pt => ({
    x: cover.dx + nx * cover.dw,
    y: cover.dy + ny * cover.dh,
  });

  // Perspective-matched to the oak desk vanishing lines & angled naturally toward the boy
  // Clear of the pencil cup (nx: 0.348..0.381, ny: 0.718..0.818) and writing hand (nx: 0.44+)
  const BL = pt(0.258, 0.838); // Hinge left
  const BR = pt(0.350, 0.812); // Hinge right
  const FR = pt(0.398, 0.898); // Palmrest front-right
  const FL = pt(0.290, 0.936); // Palmrest front-left

  // Display lid forms a precision parallelogram with BL..BR so affine screen mapping is razor-sharp
  const SL = pt(0.240, 0.712); // Display lid top-left
  const SR = pt(0.332, 0.686); // Display lid top-right

  return { BL, BR, FR, FL, SL, SR };
}

// High-DPI offscreen canvas for photorealistic IDE & Study Dashboard running on the laptop display
const SCREEN_W = 520;
const SCREEN_H = 330;
let sharedScreenCanvas: HTMLCanvasElement | null = null;
let lastScreenDrawMs = -1;

export interface StudyLaptopLiveState {
  activeSubject?: string;
  focusState?: 'idle' | 'running' | 'paused' | 'onBreak';
  isFocusMode?: boolean;
  dailyGoalPct?: number;
  completedTasks?: number;
  totalTasks?: number;
  studyStreak?: number;
  todayStudiedMinutes?: number;
  dailyGoalMinutes?: number;
}

interface CodeToken {
  text: string;
  color: string;
}

interface AlgoCodeLine {
  tokens: CodeToken[];
}

function getLiveExamMetrics(cd: March3CountdownState, liveState?: StudyLaptopLiveState) {
  const rawSubj = (liveState?.activeSubject || 'Public Exam Prep').trim();
  const safeSubj = rawSubj.length > 15 ? `${rawSubj.slice(0, 14)}…` : rawSubj;
  const doneTasks = Math.max(0, Math.round(liveState?.completedTasks ?? 0));
  const totalTasks = Math.max(doneTasks, Math.round(liveState?.totalTasks ?? 5));
  const hasGoalPct = typeof liveState?.dailyGoalPct === 'number' && Number.isFinite(liveState.dailyGoalPct);
  const goalPct = clamp(Math.round(hasGoalPct ? liveState!.dailyGoalPct! : cd.progressPct), 0, 100);
  const studiedMins = Math.max(0, Math.round(liveState?.todayStudiedMinutes ?? 0));
  const goalMins = Math.max(1, Math.round(liveState?.dailyGoalMinutes ?? 180));
  const streak = Math.max(0, Math.round(liveState?.studyStreak ?? 0));
  const modeTag =
    liveState?.focusState === 'running'
      ? 'FOCUS_RUN'
      : liveState?.focusState === 'paused'
      ? 'PAUSED'
      : liveState?.focusState === 'onBreak'
      ? 'BREAK'
      : liveState?.isFocusMode
      ? 'CALM_FOCUS'
      : 'SYNCED';
  return {
    safeSubj,
    doneTasks,
    totalTasks,
    goalPct,
    hasGoalPct,
    studiedMins,
    goalMins,
    streak,
    modeTag,
  };
}

function buildCountdownAlgoLines(
  cd: March3CountdownState,
  liveState?: StudyLaptopLiveState
): AlgoCodeLine[] {
  const hh = String(cd.hours).padStart(2, '0');
  const mm = String(cd.minutes).padStart(2, '0');
  const ss = String(cd.seconds).padStart(2, '0');
  const m = getLiveExamMetrics(cd, liveState);

  return [
    {
      tokens: [
        { text: '# ', color: '#64748b' },
        { text: `IST Mar 3 Algo & Live Exam State (${cd.targetYear})`, color: '#7dd3fc' },
      ],
    },
    {
      tokens: [
        { text: 'sec ', color: '#e2e8f0' },
        { text: '= ', color: '#94a3b8' },
        { text: 'max', color: '#60a5fa' },
        { text: '(0, (mar3_utc - (utc_ms + 19_800_000)) // 1000)', color: '#cbd5e1' },
      ],
    },
    {
      tokens: [
        { text: 'd, rem ', color: '#fde047' },
        { text: '= ', color: '#94a3b8' },
        { text: 'divmod', color: '#c084fc' },
        { text: '(sec, 86_400); h, m, s = hms(rem) ', color: '#cbd5e1' },
        { text: `# ${cd.days}d ${hh}:${mm}:${ss}`, color: '#34d399' },
      ],
    },
    {
      tokens: [
        { text: 'mar3_state', color: '#38bdf8' },
        { text: '.subject ', color: '#e2e8f0' },
        { text: '= ', color: '#94a3b8' },
        { text: `"${m.safeSubj}" `, color: '#a5f3fc' },
        { text: `# tasks ${m.doneTasks}/${m.totalTasks}`, color: '#6ee7b7' },
      ],
    },
    {
      tokens: [
        { text: 'mar3_state', color: '#38bdf8' },
        { text: '.goal_pct ', color: '#e2e8f0' },
        { text: '= ', color: '#94a3b8' },
        { text: `${m.goalPct}% `, color: '#fde047' },
        { text: `# ${m.studiedMins}/${m.goalMins}m · ${m.streak}d streak`, color: '#94a3b8' },
      ],
    },
    {
      tokens: [
        { text: 'emit', color: '#c084fc' },
        { text: '("MAR_3_TICK", ', color: '#cbd5e1' },
        { text: `left="${cd.days}d ${hh}:${mm}:${ss}", mode="${m.modeTag}"`, color: '#7dd3fc' },
        { text: ')', color: '#cbd5e1' },
      ],
    },
  ];
}

interface March3CountdownState {
  targetYear: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  progressPct: number;
  isExamDay: boolean;
}

/**
 * Computes real-time countdown to the next upcoming March 3rd (09:00 AM IST).
 */
export function computeMarch3PublicCountdown(now: Date = new Date()): March3CountdownState {
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const nowUtcMs = now.getTime();
  const istNow = new Date(nowUtcMs + istOffsetMs);
  let targetYear = istNow.getUTCFullYear();

  // March 3rd at 09:00:00 IST == March 3rd at 03:30:00 UTC
  let targetUtcMs = Date.UTC(targetYear, 2, 3, 3, 30, 0);
  if (nowUtcMs > targetUtcMs + 12 * 60 * 60 * 1000) {
    targetYear += 1;
    targetUtcMs = Date.UTC(targetYear, 2, 3, 3, 30, 0);
  }

  const diffMs = Math.max(0, targetUtcMs - nowUtcMs);
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  // Academic year progress bar toward March 3rd (365-day span)
  const yearSpanMs = 365 * 24 * 3600 * 1000;
  const progressPct = clamp(((yearSpanMs - diffMs) / yearSpanMs) * 100, 4, 100);

  return {
    targetYear,
    days,
    hours,
    minutes,
    seconds,
    progressPct,
    isExamDay: diffMs === 0,
  };
}

function getISTTimeShort(): string {
  return getISTClockSnapshot().compactTimeLabel;
}

function drawLaptopTopBar(
  ctx: CanvasRenderingContext2D,
  tabTitle: string,
  accentHex: string,
  tSec: number
) {
  const titleGrad = ctx.createLinearGradient(0, 0, SCREEN_W, 0);
  titleGrad.addColorStop(0, '#131c31');
  titleGrad.addColorStop(0.5, '#17223b');
  titleGrad.addColorStop(1, '#111a2e');
  ctx.fillStyle = titleGrad;
  ctx.fillRect(0, 0, SCREEN_W, 30);

  // Traffic light window controls
  const dots = ['#ff5f56', '#ffbd2e', '#27c93f'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = dots[i];
    ctx.beginPath();
    ctx.arc(16 + i * 14, 15, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Active app tab
  ctx.fillStyle = '#080d1a';
  ctx.fillRect(62, 4, 148, 26);
  ctx.fillStyle = accentHex;
  ctx.fillRect(62, 4, 148, 2.5);
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(tabTitle, 72, 20);

  // Personal Branding badge
  ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(218, 5, 186, 20, 5);
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('BK NITHILESHVAR', 230, 18.5);
  ctx.font = '600 9px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('· OS', 356, 18.5);

  // Live IST Clock Pill
  const runPulse = 0.6 + 0.4 * Math.sin(tSec * 4.2);
  ctx.fillStyle = `rgba(16, 185, 129, ${(0.18 + runPulse * 0.12).toFixed(2)})`;
  ctx.fillRect(SCREEN_W - 106, 6, 98, 18);
  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(SCREEN_W - 96, 15, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#ecfdf5';
  ctx.fillText(getISTTimeShort(), SCREEN_W - 88, 18.5);
}

function drawLaptopBottomDock(
  ctx: CanvasRenderingContext2D,
  activeView: number,
  cd: March3CountdownState
) {
  const dockY = SCREEN_H - 28;
  ctx.fillStyle = 'rgba(9, 14, 28, 0.94)';
  ctx.fillRect(0, dockY, SCREEN_W, 28);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, dockY);
  ctx.lineTo(SCREEN_W, dockY);
  ctx.stroke();

  const apps = [
    { label: 'MAR 3 COUNTDOWN', color: '#fbbf24' },
    { label: 'REVISION PLAN', color: '#34d399' },
    { label: 'STUDY LAB', color: '#38bdf8' },
  ];

  let x = 14;
  ctx.font = '700 9.5px "JetBrains Mono", monospace';
  for (let i = 0; i < apps.length; i++) {
    const isAct = i === activeView;
    const w = i === 0 ? 114 : i === 1 ? 98 : 82;
    ctx.fillStyle = isAct ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.03)';
    ctx.beginPath();
    ctx.roundRect(x, dockY + 5, w, 18, 5);
    ctx.fill();
    if (isAct) {
      ctx.fillStyle = apps[i].color;
      ctx.fillRect(x + 8, dockY + 21, w - 16, 2);
    }
    ctx.fillStyle = isAct ? apps[i].color : '#94a3b8';
    ctx.fillText(apps[i].label, x + 8, dockY + 17);
    x += w + 8;
  }

  // Always-live compact March 3rd readout on right side of dock
  ctx.textAlign = 'right';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#fde68a';
  const liveTag = `MAR 3: ${cd.days}D ${String(cd.hours).padStart(2, '0')}:${String(cd.minutes).padStart(2, '0')}:${String(cd.seconds).padStart(2, '0')}`;
  ctx.fillText(liveTag, SCREEN_W - 12, dockY + 17);
  ctx.textAlign = 'left';
}

function getTypingLineProgress(
  lines: AlgoCodeLine[],
  tSec: number,
  charsPerSec: number,
  reducedMotion: boolean
): { activeLine: number; activeCol: number } {
  if (reducedMotion || lines.length === 0) {
    return { activeLine: lines.length, activeCol: 999 };
  }
  // Subtle cadence with gentle ~12-char pause at end of each line before advancing
  const pauseSlots = 10;
  const lineLengths = lines.map(
    l => l.tokens.reduce((sum, tok) => sum + tok.text.length, 0) + pauseSlots
  );
  const totalSlots = lineLengths.reduce((sum, len) => sum + len, 0) + 18;
  let pos = Math.floor((tSec * charsPerSec) % Math.max(1, totalSlots));

  for (let i = 0; i < lines.length; i++) {
    if (pos < lineLengths[i]) {
      return { activeLine: i, activeCol: pos };
    }
    pos -= lineLengths[i];
  }
  return { activeLine: lines.length - 1, activeCol: 999 };
}

function renderTypedTokens(
  ctx: CanvasRenderingContext2D,
  tokens: CodeToken[],
  startX: number,
  y: number,
  maxChars: number,
  options?: {
    glowTrail?: boolean;
    tSec?: number;
    reducedMotion?: boolean;
  }
): number {
  const fullTypedLen = Math.min(
    maxChars,
    tokens.reduce((sum, tok) => sum + tok.text.length, 0)
  );
  const useTrail =
    Boolean(options?.glowTrail) && !options?.reducedMotion && fullTypedLen > 0;

  let cursorX = startX;
  let remaining = maxChars;
  let globalPos = 0;

  // Soft neon phosphor wash behind the most recently typed 5 characters
  if (useTrail) {
    let totalW = 0;
    let remW = maxChars;
    for (const tok of tokens) {
      if (remW <= 0) break;
      totalW += ctx.measureText(tok.text.slice(0, remW)).width;
      remW -= tok.text.length;
    }
    const trailW = Math.min(totalW, 34);
    if (trailW > 2) {
      const endX = startX + totalW;
      const washGrad = ctx.createLinearGradient(endX - trailW, y, endX + 2, y);
      washGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
      washGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.14)');
      washGrad.addColorStop(1, 'rgba(103, 232, 249, 0.28)');
      ctx.fillStyle = washGrad;
      ctx.fillRect(endX - trailW, y - 10, trailW + 2, 13);
    }
  }

  for (const tok of tokens) {
    if (remaining <= 0) break;
    const chunk = tok.text.slice(0, remaining);

    if (!useTrail || fullTypedLen - (globalPos + chunk.length) >= 6) {
      ctx.fillStyle = tok.color;
      ctx.fillText(chunk, cursorX, y);
      cursorX += ctx.measureText(chunk).width;
    } else {
      // Split between settled prefix and the smoothly glowing trailing characters
      const settleCount = Math.max(0, fullTypedLen - 6 - globalPos);
      if (settleCount > 0) {
        const settled = chunk.slice(0, settleCount);
        ctx.fillStyle = tok.color;
        ctx.fillText(settled, cursorX, y);
        cursorX += ctx.measureText(settled).width;
      }

      const tail = chunk.slice(settleCount);
      for (let c = 0; c < tail.length; c++) {
        const ch = tail[c];
        const distFromHead = fullTypedLen - (globalPos + settleCount + c); // 1 = newest char
        const strength = clamp((7 - distFromHead) / 6, 0.15, 1);

        ctx.save();
        ctx.shadowColor = distFromHead <= 2 ? '#67e8f9' : '#38bdf8';
        ctx.shadowBlur = 4 + strength * 11;
        ctx.fillStyle =
          distFromHead === 1
            ? '#ecfeff'
            : distFromHead === 2
            ? '#a5f3fc'
            : tok.color;
        ctx.fillText(ch, cursorX, y);
        ctx.restore();

        cursorX += ctx.measureText(ch).width;
      }
    }

    globalPos += chunk.length;
    remaining -= tok.text.length;
  }
  return cursorX;
}

function drawBlinkingNeonCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTop: number,
  width: number,
  height: number,
  tSec: number,
  reducedMotion: boolean
) {
  const blinkWave = Math.sin(tSec * 6.4);
  if (!reducedMotion && blinkWave <= -0.35) {
    // Faint residual phosphor afterglow during off phase of blink
    ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
    ctx.fillRect(x, yTop, width, height);
    return;
  }
  const intensity = reducedMotion ? 0.85 : clamp(0.68 + 0.32 * blinkWave, 0.45, 1);

  ctx.save();
  ctx.shadowColor = '#22d3ee';
  ctx.shadowBlur = (reducedMotion ? 6 : 13) * intensity;

  const curGrad = ctx.createLinearGradient(x, yTop, x, yTop + height);
  curGrad.addColorStop(0, '#a5f3fc');
  curGrad.addColorStop(0.5, '#22d3ee');
  curGrad.addColorStop(1, '#38bdf8');
  ctx.fillStyle = curGrad;
  ctx.globalAlpha = intensity;
  ctx.fillRect(x, yTop, width, height);

  // Hot white inner laser filament
  ctx.fillStyle = 'rgba(236, 254, 255, 0.92)';
  ctx.fillRect(x + width * 0.25, yTop + 1, Math.max(1, width * 0.4), Math.max(2, height - 2));
  ctx.restore();
}

function drawCodeMinimapPreview(
  ctx: CanvasRenderingContext2D,
  lines: AlgoCodeLine[],
  rect: { x: number; y: number; w: number; h: number },
  typing: { activeLine: number; activeCol: number },
  visibleRange: [number, number],
  tSec: number,
  reducedMotion: boolean
) {
  const { x, y, w, h } = rect;
  ctx.save();

  // Subtle recessed obsidian minimap pane + left border hairline
  ctx.fillStyle = 'rgba(5, 9, 20, 0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 0.5, y);
  ctx.lineTo(x + 0.5, y + h);
  ctx.stroke();

  const padTop = h > 80 ? 11 : 4;
  const rowStep = (h - padTop - 4) / Math.max(1, lines.length);
  const barH = clamp(rowStep * 0.46, 1.8, 3.2);

  // Viewport lens highlight framing visible lines
  const [visStart, visEnd] = visibleRange;
  const lensTop = y + padTop + visStart * rowStep - 2;
  const lensH = (visEnd - visStart + 1) * rowStep + 3;
  ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.fillRect(x + 1, lensTop, w - 2, lensH);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.fillRect(x + 1, lensTop, w - 2, 1);

  if (h > 80) {
    ctx.font = '700 6.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.fillText('MINIMAP', x + 6, y + 7.5);
  }

  // Color-coded miniature token blocks mirroring the countdown algorithm & state lines
  const usableW = w - 11;
  for (let i = 0; i < lines.length; i++) {
    const ry = y + padTop + i * rowStep + (rowStep - barH) * 0.4;
    const isAct = i === typing.activeLine;
    const maxChars =
      i < typing.activeLine ? 999 : isAct ? typing.activeCol : 0;

    if (isAct) {
      ctx.fillStyle = 'rgba(34, 211, 238, 0.14)';
      ctx.fillRect(x + 2, ry - 1.5, w - 5, barH + 3);
    }

    let cx = x + 5;
    let rem = maxChars;
    for (const tok of lines[i].tokens) {
      const len = tok.text.length;
      const segW = clamp((len / 60) * usableW, 1.5, usableW - (cx - (x + 5)));
      if (segW <= 0) break;

      if (rem > 0) {
        const typedFrac = clamp(rem / Math.max(1, len), 0, 1);
        ctx.fillStyle = tok.color;
        ctx.globalAlpha = isAct ? 0.92 : 0.62;
        ctx.fillRect(cx, ry, Math.max(1, segW * typedFrac), barH);
      } else {
        // Faint blueprint ghost bar for upcoming untyped segment
        ctx.fillStyle = '#334155';
        ctx.globalAlpha = 0.25;
        ctx.fillRect(cx, ry, segW, barH);
      }
      cx += segW + 1;
      rem -= len;
    }

    if (isAct && !reducedMotion && Math.sin(tSec * 6.4) > -0.3) {
      const headX = clamp(
        x + 5 + (Math.min(60, typing.activeCol) / 60) * usableW,
        x + 5,
        x + w - 5
      );
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#67e8f9';
      ctx.fillRect(headX, ry - 0.5, 2, barH + 1);
    }
  }

  // Thin IDE scrollbar thumb along far-right edge
  ctx.globalAlpha = 0.42;
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(x + w - 2.5, lensTop + 1, 1.5, Math.max(6, lensH - 2));
  ctx.restore();
}

function renderLiveScreenTexture(
  elapsedSec: number,
  reducedMotion = false,
  liveState?: StudyLaptopLiveState
): HTMLCanvasElement {
  if (!sharedScreenCanvas) {
    sharedScreenCanvas = document.createElement('canvas');
    sharedScreenCanvas.width = SCREEN_W;
    sharedScreenCanvas.height = SCREEN_H;
  }

  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;

  const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  if (lastScreenDrawMs >= 0 && nowMs >= lastScreenDrawMs && nowMs - lastScreenDrawMs < 32) {
    return sharedScreenCanvas;
  }
  lastScreenDrawMs = nowMs;

  const ctx = sharedScreenCanvas.getContext('2d');
  if (!ctx) return sharedScreenCanvas;

  const tSec = safeElapsed;
  const cd = computeMarch3PublicCountdown(new Date());
  const metrics = getLiveExamMetrics(cd, liveState);
  const algoLines = buildCountdownAlgoLines(cd, liveState);

  // Rotate calmly across 3 live study apps (24s full cycle)
  const cycleSec = tSec % 24;
  const activeView = cycleSec < 10 ? 0 : cycleSec < 15.5 ? 1 : 2;

  // 1. High-Contrast OLED Obsidian Background
  const bg = ctx.createLinearGradient(0, 0, SCREEN_W, SCREEN_H);
  bg.addColorStop(0, '#0a1022');
  bg.addColorStop(0.55, '#070b18');
  bg.addColorStop(1, '#040711');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);

  // Subtle ambient glow aura matching the active study app
  const auraColor =
    activeView === 0
      ? 'rgba(251, 191, 36, 0.14)'
      : activeView === 1
      ? 'rgba(52, 211, 153, 0.13)'
      : 'rgba(56, 189, 248, 0.14)';
  const topAura = ctx.createRadialGradient(SCREEN_W * 0.5, 95, 10, SCREEN_W * 0.5, 95, 250);
  topAura.addColorStop(0, auraColor);
  topAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = topAura;
  ctx.fillRect(0, 30, SCREEN_W, SCREEN_H - 58);

  if (activeView === 0) {
    // =========================================================================
    // APP 1 (FLAGSHIP): LIVE PUBLIC EXAM COUNTDOWN FOR MARCH 3RD
    // =========================================================================
    drawLaptopTopBar(ctx, 'public_exam_mar3.app', '#fbbf24', tSec);

    // Header Title + Target Date Badge
    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('PUBLIC EXAM COUNTDOWN', 22, 62);

    // Glowing March 3rd Target Pill
    ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(SCREEN_W - 178, 44, 156, 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.fillText(`MARCH 3, ${cd.targetYear} · IST`, SCREEN_W - 100, 60);
    ctx.textAlign = 'left';

    // 4 Oversized Real-Time Digital Countdown Tiles (DAYS / HRS / MIN / SEC)
    const boxes = [
      { value: String(cd.days).padStart(2, '0'), label: 'DAYS', accent: '#fbbf24', tint: 'rgba(251, 191, 36, 0.14)' },
      { value: String(cd.hours).padStart(2, '0'), label: 'HOURS', accent: '#38bdf8', tint: 'rgba(56, 189, 248, 0.13)' },
      { value: String(cd.minutes).padStart(2, '0'), label: 'MINUTES', accent: '#a78bfa', tint: 'rgba(167, 139, 250, 0.13)' },
      { value: String(cd.seconds).padStart(2, '0'), label: 'SECONDS', accent: '#34d399', tint: 'rgba(52, 211, 153, 0.15)' },
    ];

    const boxW = 110;
    const boxH = 104;
    const gap = 12;
    const startX = (SCREEN_W - (boxW * 4 + gap * 3)) * 0.5;
    const boxY = 82;

    for (let i = 0; i < boxes.length; i++) {
      const bx = startX + i * (boxW + gap);
      const b = boxes[i];

      // Frosted dark tile with glowing top accent bar
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = b.accent;
      ctx.lineWidth = i === 3 ? 1.8 : 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, boxY, boxW, boxH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.tint;
      ctx.beginPath();
      ctx.roundRect(bx + 1, boxY + 1, boxW - 2, 30, [9, 9, 2, 2]);
      ctx.fill();

      // Big crisp tabular digits
      ctx.textAlign = 'center';
      ctx.font = '900 44px "JetBrains Mono", "Inter", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = b.accent;
      ctx.shadowBlur = i === 3 ? 14 : 9;
      ctx.fillText(b.value, bx + boxW * 0.5, boxY + 62);
      ctx.shadowBlur = 0;

      // Unit label
      ctx.font = '800 10.5px "JetBrains Mono", monospace';
      ctx.fillStyle = b.accent;
      ctx.fillText(b.label, bx + boxW * 0.5, boxY + 90);
    }
    ctx.textAlign = 'left';

    // Exam Readiness Progress Bar
    const barX = 22;
    const barY = 206;
    const barW = SCREEN_W - 44;

    ctx.font = '700 10.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('PUBLIC EXAM TIMELINE PROGRESS', barX, barY);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fde047';
    ctx.fillText(`${cd.progressPct.toFixed(1)}% COMPLETE`, barX + barW, barY);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(barX, barY + 8, barW, 11, 5.5);
    ctx.fill();

    const pGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    pGrad.addColorStop(0, '#f59e0b');
    pGrad.addColorStop(0.5, '#38bdf8');
    pGrad.addColorStop(1, '#34d399');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.roundRect(barX, barY + 8, Math.max(20, barW * (cd.progressPct / 100)), 11, 5.5);
    ctx.fill();

    // Subtle Live Countdown Algorithm & Exam State Typing Strip beneath timeline bar
    const boxCodeX = 22;
    const boxCodeY = 232;
    const boxCodeW = SCREEN_W - 44;
    const boxCodeH = 58;

    ctx.fillStyle = 'rgba(7, 12, 26, 0.84)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(boxCodeX, boxCodeY, boxCodeW, boxCodeH, 7);
    ctx.fill();
    ctx.stroke();

    // Mini header tag + live exam state pill
    ctx.font = '700 8.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.fillText('LIVE ALGO & STATE · countdown_algo.py', boxCodeX + 10, boxCodeY + 13);
    ctx.textAlign = 'right';
    ctx.fillStyle = metrics.modeTag === 'FOCUS_RUN' ? '#34d399' : '#fde047';
    ctx.fillText(
      `${metrics.modeTag} · ${metrics.safeSubj} · ${metrics.goalPct}%`,
      boxCodeX + boxCodeW - 10,
      boxCodeY + 13
    );
    ctx.textAlign = 'left';

    const typing = getTypingLineProgress(algoLines, tSec, 11.5, reducedMotion);
    const prevIdx = Math.max(0, Math.min(algoLines.length - 2, typing.activeLine - 1));
    const visiblePair: [number, number] = [
      prevIdx,
      Math.min(algoLines.length - 1, prevIdx + 1),
    ];

    const bodyY = boxCodeY + 16;
    const bodyH = boxCodeH - 18;
    const gutterW = 24;
    const miniW = 48;
    const codeViewportX = boxCodeX + gutterW + 4;
    const codeViewportW = boxCodeW - gutterW - miniW - 8;

    // Subtle IDE Left Line-Number Gutter
    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    ctx.fillRect(boxCodeX + 1, bodyY, gutterW, bodyH);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boxCodeX + gutterW + 1, bodyY);
    ctx.lineTo(boxCodeX + gutterW + 1, bodyY + bodyH);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(boxCodeX + 2, bodyY, gutterW + codeViewportW + 2, bodyH);
    ctx.clip();

    ctx.font = '10.2px "JetBrains Mono", monospace';
    for (let row = 0; row < visiblePair.length; row++) {
      const lineIdx = visiblePair[row];
      const ly = boxCodeY + 30 + row * 17;
      const isCurrent = lineIdx === typing.activeLine;

      if (isCurrent) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
        ctx.fillRect(boxCodeX + gutterW + 2, ly - 11, codeViewportW + 2, 15);
        // Active-line neon accent indicator on left edge of gutter
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(boxCodeX + 1, ly - 10, 2, 13);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = isCurrent ? '#38bdf8' : '#475569';
      ctx.fillText(String(lineIdx + 1).padStart(2, '0'), boxCodeX + gutterW - 3, ly);
      ctx.textAlign = 'left';

      const maxChars =
        lineIdx < typing.activeLine
          ? 999
          : lineIdx === typing.activeLine
          ? typing.activeCol
          : 0;
      const endX = renderTypedTokens(
        ctx,
        algoLines[lineIdx].tokens,
        codeViewportX,
        ly,
        maxChars,
        { glowTrail: isCurrent, tSec, reducedMotion }
      );

      if (isCurrent) {
        drawBlinkingNeonCursor(ctx, endX + 2, ly - 9.5, 5, 11.5, tSec, reducedMotion);
      }
    }
    ctx.restore();

    // Compact IDE Minimap Preview on right side of code strip
    drawCodeMinimapPreview(
      ctx,
      algoLines,
      {
        x: boxCodeX + boxCodeW - miniW - 2,
        y: bodyY,
        w: miniW,
        h: bodyH,
      },
      typing,
      visiblePair,
      tSec,
      reducedMotion
    );
  } else if (activeView === 1) {
    // =========================================================================
    // APP 2: LIVE REVISION PLANNER & FOCUS SPRINT DASHBOARD
    // =========================================================================
    drawLaptopTopBar(ctx, 'revision_hub.app', '#34d399', tSec);

    // Pinned March 3rd Mini Countdown Header Banner
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(18, 40, SCREEN_W - 36, 28, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#fde047';
    ctx.fillText(
      `★ PUBLIC EXAM (MAR 3):  ${cd.days} DAYS · ${String(cd.hours).padStart(2, '0')}H ${String(cd.minutes).padStart(2, '0')}M ${String(cd.seconds).padStart(2, '0')}S LEFT`,
      30,
      58
    );

    // Left Card: Animated Focus Ring Gauge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(18, 80, 190, 206, 10);
    ctx.fill();
    ctx.stroke();

    const ringCx = 113;
    const ringCy = 162;
    const ringR = 52;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    const ringProg = metrics.hasGoalPct
      ? clamp(metrics.goalPct / 100, 0.04, 1)
      : 0.68 + 0.18 * Math.sin(tSec * 0.45);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ringCx, ringCy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringProg);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '900 24px "JetBrains Mono", monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${metrics.hasGoalPct ? metrics.goalPct : Math.round(ringProg * 100)}%`, ringCx, ringCy + 5);
    ctx.font = '700 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(`${metrics.studiedMins}/${metrics.goalMins} MIN`, ringCx, ringCy + 22);

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`${metrics.modeTag} · ${metrics.streak}D STREAK`, ringCx, 248);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('BK NITHILESHVAR', ringCx, 268);
    ctx.textAlign = 'left';

    // Right Card: Live Today's Exam Revision Tasks & March 3 State Sync
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(222, 80, 280, 206, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#34d399';
    ctx.fillText(`MAR 3 STATE · ${metrics.doneTasks}/${metrics.totalTasks} TASKS`, 238, 102);

    const tasks = [
      { title: `${metrics.safeSubj} · Core Sprint`, done: false, tag: 'ACTIVE' },
      { title: 'Mathematics · Integration Drills', done: metrics.doneTasks >= 1, tag: metrics.doneTasks >= 1 ? 'DONE' : 'QUEUED' },
      { title: 'Physics · Wave Optics Proofs', done: metrics.doneTasks >= 2, tag: metrics.doneTasks >= 2 ? 'DONE' : 'NEXT' },
      { title: 'CS · Python & SQL Mock Paper', done: metrics.doneTasks >= 3, tag: metrics.doneTasks >= 3 ? 'DONE' : 'NEXT' },
      { title: 'Full Timed 3h Public Mock', done: metrics.doneTasks >= 4, tag: 'MAR 3' },
    ];

    for (let i = 0; i < tasks.length; i++) {
      const ty = 114 + i * 27;
      const item = tasks[i];
      ctx.fillStyle = item.tag === 'ACTIVE' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(255, 255, 255, 0.03)';
      ctx.beginPath();
      ctx.roundRect(234, ty, 256, 22, 5.5);
      ctx.fill();

      ctx.fillStyle = item.done ? '#34d399' : item.tag === 'ACTIVE' ? '#38bdf8' : '#64748b';
      ctx.beginPath();
      ctx.arc(245, ty + 11, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = item.done ? '#94a3b8' : '#f1f5f9';
      ctx.fillText(item.title, 256, ty + 14.5);

      ctx.textAlign = 'right';
      ctx.font = '800 8.8px "JetBrains Mono", monospace';
      ctx.fillStyle =
        item.done ? '#34d399' : item.tag === 'ACTIVE' ? '#38bdf8' : '#fde047';
      ctx.fillText(item.tag, 482, ty + 14.5);
      ctx.textAlign = 'left';
    }

    // Subtle 1-line live algorithm state ticker strip at bottom of Revision Hub
    const stateLines = algoLines.slice(3);
    const hubTyping = getTypingLineProgress(stateLines, tSec, 11.5, reducedMotion);
    const hubIdx = Math.min(stateLines.length - 1, hubTyping.activeLine);
    ctx.fillStyle = 'rgba(7, 12, 26, 0.85)';
    ctx.beginPath();
    ctx.roundRect(234, 253, 256, 24, 5);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(238, 254, 248, 22);
    ctx.clip();
    ctx.font = '9.2px "JetBrains Mono", monospace';
    const hubEndX = renderTypedTokens(
      ctx,
      stateLines[hubIdx].tokens,
      240,
      268.5,
      hubTyping.activeCol,
      { glowTrail: true, tSec, reducedMotion }
    );
    drawBlinkingNeonCursor(ctx, hubEndX + 2, 260, 4.5, 10, tSec, reducedMotion);
    ctx.restore();
  } else {
    // =========================================================================
    // APP 3: LIVE COUNTDOWN ALGORITHMS CODE LAB & TELEMETRY WAVEFORM
    // =========================================================================
    drawLaptopTopBar(ctx, 'countdown_algo.py', '#38bdf8', tSec);

    // Subtle syntax-highlighted live countdown algorithm editor with IDE gutter & minimap
    const editorX = 14;
    const editorY = 34;
    const editorW = SCREEN_W - 28;
    const editorH = 134;
    const gutterW = 28;
    const minimapW = 58;
    const codeLeft = editorX + gutterW + 6;
    const lineH = 20;
    const typing = getTypingLineProgress(algoLines, tSec, 12.5, reducedMotion);
    const { activeLine, activeCol } = typing;

    // Editor frame & IDE Side Gutter
    ctx.fillStyle = 'rgba(6, 10, 22, 0.72)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(editorX, editorY, editorW, editorH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
    ctx.fillRect(editorX + 1, editorY + 1, gutterW, editorH - 2);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(editorX + gutterW + 0.5, editorY + 1);
    ctx.lineTo(editorX + gutterW + 0.5, editorY + editorH - 1);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(editorX + 1, editorY + 1, editorW - minimapW - 4, editorH - 2);
    ctx.clip();

    ctx.font = '10.6px "JetBrains Mono", monospace';
    for (let idx = 0; idx < algoLines.length; idx++) {
      const drawY = 51 + idx * lineH;
      const isCurrent = idx === activeLine;
      if (isCurrent) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.10)';
        ctx.fillRect(editorX + gutterW + 1, drawY - 13, editorW - gutterW - minimapW - 4, lineH - 2);
        // Active line neon gutter indicator
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(editorX + 1, drawY - 12, 2.5, lineH - 4);
      } else if (idx >= 3) {
        // Subtle dot marker beside live March 3rd state update lines
        ctx.fillStyle = 'rgba(52, 211, 153, 0.55)';
        ctx.beginPath();
        ctx.arc(editorX + 7, drawY - 3.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = isCurrent ? '#38bdf8' : '#475569';
      ctx.fillText(String(idx + 1).padStart(2, '0'), editorX + gutterW - 4, drawY);
      ctx.textAlign = 'left';

      const maxChars = idx < activeLine ? 999 : idx === activeLine ? activeCol : 0;
      const cursorX = renderTypedTokens(
        ctx,
        algoLines[idx].tokens,
        codeLeft,
        drawY,
        maxChars,
        { glowTrail: isCurrent, tSec, reducedMotion }
      );

      if (isCurrent) {
        drawBlinkingNeonCursor(ctx, cursorX + 2, drawY - 10.5, 5.5, 13, tSec, reducedMotion);
      }
    }
    ctx.restore();

    // Right IDE Minimap Preview beside the live countdown algorithm code
    drawCodeMinimapPreview(
      ctx,
      algoLines,
      {
        x: editorX + editorW - minimapW - 1,
        y: editorY + 1,
        w: minimapW,
        h: editorH - 2,
      },
      typing,
      [0, Math.max(0, algoLines.length - 1)],
      tSec,
      reducedMotion
    );

    // Lower live Focus Telemetry Graph + March 3rd Terminal
    const gX = 18;
    const gY = 178;
    const gW = 248;
    const gH = 108;
    ctx.fillStyle = '#0a1020';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(gX, gY, gW, gH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const t = i / 44;
      const x = gX + 6 + t * (gW - 12);
      const wave =
        Math.sin(t * 7.2 - tSec * 2.6) * 14 +
        Math.cos(t * 13.5 - tSec * 1.8) * 6;
      const y = gY + gH * 0.56 - t * 16 + wave;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Right terminal readout with live March 3rd countdown & real-time state updates
    const termX = 282;
    const spinner = reducedMotion
      ? '●'
      : ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧'][Math.floor(tSec * 10) % 8];
    ctx.fillStyle = '#080e1c';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.beginPath();
    ctx.roundRect(termX, gY, 220, gH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`$ mar3-exam-sync ${spinner}`, termX + 10, gY + 20);
    ctx.fillStyle = '#fde047';
    ctx.fillText(`TARGET : MARCH 3, ${cd.targetYear}`, termX + 10, gY + 38);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(
      `LEFT   : ${cd.days}d ${String(cd.hours).padStart(2, '0')}h ${String(cd.minutes).padStart(2, '0')}m ${String(cd.seconds).padStart(2, '0')}s`,
      termX + 10,
      gY + 56
    );
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText(`SUBJ   : ${metrics.safeSubj}`, termX + 10, gY + 74);
    ctx.fillStyle = '#34d399';
    ctx.fillText(
      `STATE  : ${metrics.modeTag} · ${metrics.goalPct}% (${metrics.doneTasks}/${metrics.totalTasks})`,
      termX + 10,
      gY + 92
    );
  }

  // Persistent Bottom App Dock + Live March 3 Countdown Ticker
  drawLaptopBottomDock(ctx, activeView, cd);

  return sharedScreenCanvas;
}

/**
 * Draws a photorealistic illuminated acrylic-and-titanium executive desk nameplate
 * displaying "BK NITHILESHVAR" seated on the polished wooden study desk.
 */
function drawExecutiveDeskNameplate(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  px: number,
  nightMix: number,
  goldenMix: number,
  elapsedSec: number
): void {
  const { dx, dy, dw, dh } = cover;
  const pt = (nx: number, ny: number): Pt => ({
    x: dx + nx * dw,
    y: dy + ny * dh,
  });

  // Positioned on the open wooden desk surface at the front-right of the notebook (nx: 0.452..0.562, ny: 0.916..0.954)
  // Angled slightly toward the viewer & matching the desk perspective
  const baseBL = pt(0.452, 0.944);
  const baseBR = pt(0.564, 0.940);
  const baseFR = pt(0.568, 0.954);
  const baseFL = pt(0.448, 0.958);

  const glassTL = pt(0.454, 0.914);
  const glassTR = pt(0.562, 0.910);

  ctx.save();

  // 1. Soft Ambient Occlusion & Warm LED Spill on Wood Desk Under Nameplate
  const centerBaseX = (baseFL.x + baseFR.x) * 0.5;
  const centerBaseY = (baseFL.y + baseFR.y) * 0.5;
  const shadowRx = Math.max(8, (baseFR.x - baseFL.x) * 0.62);
  const shadowRy = Math.max(3, dh * 0.014);

  const aoGrad = ctx.createRadialGradient(
    centerBaseX,
    centerBaseY + 2 * px,
    1,
    centerBaseX,
    centerBaseY + 2 * px,
    shadowRx
  );
  aoGrad.addColorStop(0, 'rgba(12, 6, 2, 0.68)');
  aoGrad.addColorStop(0.65, 'rgba(16, 8, 3, 0.36)');
  aoGrad.addColorStop(1, 'rgba(16, 8, 3, 0)');
  ctx.fillStyle = aoGrad;
  ctx.beginPath();
  ctx.ellipse(centerBaseX, centerBaseY + 2 * px, shadowRx, shadowRy, -0.03, 0, Math.PI * 2);
  ctx.fill();

  // 2. Frosted Dark-Crystal Acrylic Plaque Body
  const plaqueGrad = ctx.createLinearGradient(glassTL.x, glassTL.y, baseBR.x, baseBR.y);
  plaqueGrad.addColorStop(0, 'rgba(18, 28, 46, 0.86)');
  plaqueGrad.addColorStop(0.5, 'rgba(11, 18, 32, 0.92)');
  plaqueGrad.addColorStop(1, 'rgba(7, 12, 22, 0.96)');
  ctx.fillStyle = plaqueGrad;
  roundedQuadPath(ctx, glassTL, glassTR, baseBR, baseBL, 3.2 * px);
  ctx.fill();

  // Beveled diamond-polished crystal edge highlight
  const edgeGlow = 0.55 + 0.25 * nightMix + 0.1 * Math.sin(elapsedSec * 1.8);
  ctx.strokeStyle =
    goldenMix > 0.25
      ? `rgba(255, 214, 138, ${edgeGlow.toFixed(3)})`
      : `rgba(125, 211, 252, ${edgeGlow.toFixed(3)})`;
  ctx.lineWidth = 1.15 * px;
  roundedQuadPath(ctx, glassTL, glassTR, baseBR, baseBL, 3.2 * px);
  ctx.stroke();

  // 3. Brushed Champagne-Gold & Anodized Titanium Pedestal Base
  const metalGrad = ctx.createLinearGradient(baseBL.x, baseBL.y, baseFR.x, baseFR.y);
  metalGrad.addColorStop(0, '#475569');
  metalGrad.addColorStop(0.35, '#94a3b8');
  metalGrad.addColorStop(0.7, '#334155');
  metalGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = metalGrad;
  roundedQuadPath(ctx, baseBL, baseBR, baseFR, baseFL, 2 * px);
  ctx.fill();

  // Glowing LED light-guide strip embedded along top of pedestal base
  const ledStripL = bilerp(baseBL, baseBR, baseFL, baseFR, 0.06, 0.15);
  const ledStripR = bilerp(baseBL, baseBR, baseFL, baseFR, 0.94, 0.15);
  ctx.strokeStyle = goldenMix > 0.25 ? '#fde047' : '#38bdf8';
  ctx.lineWidth = 1.4 * px;
  ctx.beginPath();
  ctx.moveTo(ledStripL.x, ledStripL.y);
  ctx.lineTo(ledStripR.x, ledStripR.y);
  ctx.stroke();

  // 4. Laser-Etched Glowing "BK NITHILESHVAR" Typography on the Desk Nameplate
  const textCenter = bilerp(glassTL, glassTR, baseBL, baseBR, 0.5, 0.54);
  const angle = Math.atan2(glassTR.y - glassTL.y, glassTR.x - glassTL.x);
  const plaqueWidth = Math.hypot(glassTR.x - glassTL.x, glassTR.y - glassTL.y);
  const fontSize = Math.max(6.5, plaqueWidth * 0.098);

  ctx.save();
  ctx.translate(textCenter.x, textCenter.y);
  ctx.rotate(angle);
  ctx.font = `800 ${fontSize.toFixed(1)}px "Inter", "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isWarm = goldenMix > 0.25 || nightMix > 0.45;
  const sigGlow = isWarm ? 'rgba(251, 191, 36, 0.85)' : 'rgba(56, 189, 248, 0.85)';
  ctx.shadowColor = sigGlow;
  ctx.shadowBlur = 7 * px;
  ctx.fillStyle = isWarm ? '#fef3c7' : '#f0f9ff';
  ctx.fillText('BK NITHILESHVAR', 0, -0.8 * px);

  // Subtle animated signature shimmer & luminous calligraphic underline stroke
  const sweepPhase = (elapsedSec * 0.26) % 1;
  const halfW = plaqueWidth * 0.42;
  const sheenX = -halfW + sweepPhase * halfW * 2;
  const underY = fontSize * 0.62;

  const lineGrad = ctx.createLinearGradient(-halfW, underY, halfW, underY);
  lineGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  lineGrad.addColorStop(
    Math.max(0.05, Math.min(0.95, sweepPhase)),
    isWarm ? 'rgba(253, 224, 71, 0.92)' : 'rgba(125, 211, 252, 0.92)'
  );
  lineGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.shadowBlur = 4 * px;
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = Math.max(0.8, 1.15 * px);
  ctx.beginPath();
  ctx.moveTo(-halfW, underY);
  ctx.lineTo(halfW, underY);
  ctx.stroke();

  // Gentle traveling specular highlight dot along signature line
  const glintAlpha = Math.sin(sweepPhase * Math.PI) * 0.72;
  if (glintAlpha > 0.04) {
    ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sheenX, underY, Math.max(1.1, 1.45 * px), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.restore();
}

/**
 * Draws a photorealistic CNC-machined anodized aluminum laptop, backlit scissor keyboard,
 * high-gloss anti-reflective display with live coding workspace, wireless ergonomic mouse,
 * and executive desk nameplate seated naturally on the wooden study desk.
 */
export function drawAnimeStudyTableLaptop(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  elapsedSec: number,
  solarAltDeg: number,
  ledGlowStrength: number,
  reducedMotion = false,
  liveState?: StudyLaptopLiveState
): void {
  const { dx, dy, dw, dh } = cover;
  if (
    !Number.isFinite(dx) ||
    !Number.isFinite(dy) ||
    !Number.isFinite(dw) ||
    !Number.isFinite(dh) ||
    dw <= 2 ||
    dh <= 2
  ) {
    return;
  }
  const px = Math.max(0.55, dw / 1376);
  const { BL, BR, FR, FL, SL, SR } = getLaptopCorners(cover);

  const nightMix = 1 - smoothstep(-6, 10, solarAltDeg);
  const goldenMix =
    smoothstep(-2, 5, solarAltDeg) * (1 - smoothstep(14, 28, solarAltDeg));
  const dayLightMix = smoothstep(-2, 22, solarAltDeg);
  const ledFactor = clamp(ledGlowStrength / 100, 0, 1);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // =========================================================================
  // 1. MULTI-STAGE PHOTOREALISTIC AMBIENT OCCLUSION & DIRECTIONAL CAST SHADOW
  // =========================================================================
  // Soft wide penumbra cast toward the viewer/left away from the panoramic window light
  const penumbraGrad = ctx.createLinearGradient(
    (BL.x + BR.x) * 0.5,
    (BL.y + BR.y) * 0.5,
    FL.x - dw * 0.018,
    FL.y + dh * 0.024
  );
  penumbraGrad.addColorStop(0, `rgba(14, 7, 3, ${(0.46 + dayLightMix * 0.16).toFixed(3)})`);
  penumbraGrad.addColorStop(0.65, `rgba(18, 9, 4, ${(0.34 + dayLightMix * 0.12).toFixed(3)})`);
  penumbraGrad.addColorStop(1, 'rgba(18, 9, 4, 0)');
  ctx.fillStyle = penumbraGrad;
  roundedQuadPath(
    ctx,
    { x: BL.x - dw * 0.011, y: BL.y + dh * 0.005 },
    { x: BR.x + dw * 0.008, y: BR.y + dh * 0.004 },
    { x: FR.x + dw * 0.010, y: FR.y + dh * 0.014 },
    { x: FL.x - dw * 0.016, y: FL.y + dh * 0.018 },
    7 * px
  );
  ctx.fill();

  // Tight dark ambient-occlusion contact shadow directly under the CNC aluminum chassis & rubber feet
  const thickBack = 3.6 * px;
  const thickFront = 5.4 * px;
  const FL_bot = { x: FL.x, y: FL.y + thickFront };
  const FR_bot = { x: FR.x, y: FR.y + thickFront };
  const BL_bot = { x: BL.x, y: BL.y + thickBack };

  ctx.fillStyle = 'rgba(8, 4, 2, 0.82)';
  roundedQuadPath(
    ctx,
    { x: BL_bot.x - 1.5 * px, y: BL_bot.y + 1.5 * px },
    { x: BR.x + 1.5 * px, y: BR.y + thickBack + 1.2 * px },
    { x: FR_bot.x + 1.8 * px, y: FR_bot.y + 2.2 * px },
    { x: FL_bot.x - 2.2 * px, y: FL_bot.y + 2.4 * px },
    4 * px
  );
  ctx.fill();

  // =========================================================================
  // 2. CNC ANODIZED ALUMINUM UNIBODY SIDE & FRONT PROFILE WITH WOOD BOUNCE
  // =========================================================================
  // Left anodized aluminum side wall with subtle USB-C / MagSafe port details
  const sideWallGrad = ctx.createLinearGradient(BL.x, BL.y, FL_bot.x, FL_bot.y);
  sideWallGrad.addColorStop(0, '#333b48');
  sideWallGrad.addColorStop(0.55, '#475163');
  sideWallGrad.addColorStop(0.85, '#3b3532'); // Subtle warm oak wood-bounce tint on lower bevel
  sideWallGrad.addColorStop(1, '#1e232d');
  ctx.fillStyle = sideWallGrad;
  quadPath(ctx, BL, FL, FL_bot, BL_bot);
  ctx.fill();

  // Precision machined USB-C / Thunderbolt ports & headphone jack on left chassis edge
  for (let p = 0; p < 3; p++) {
    const u0 = 0.16 + p * 0.11;
    const u1 = u0 + (p === 2 ? 0.04 : 0.065);
    const portA = bilerp(BL, FL, BL_bot, FL_bot, u0, 0.32);
    const portB = bilerp(BL, FL, BL_bot, FL_bot, u1, 0.32);
    const portC = bilerp(BL, FL, BL_bot, FL_bot, u1, 0.72);
    const portD = bilerp(BL, FL, BL_bot, FL_bot, u0, 0.72);
    ctx.fillStyle = p === 0 ? '#f59e0b' : '#090c12'; // MagSafe amber LED on first port
    quadPath(ctx, portA, portB, portC, portD);
    ctx.fill();
  }

  // Front anodized aluminum edge with metallic specular gradient & thumb lift indent
  const frontLipGrad = ctx.createLinearGradient(FL.x, FL.y, FR.x, FR.y);
  frontLipGrad.addColorStop(0, '#454f60');
  frontLipGrad.addColorStop(0.32, '#647084');
  frontLipGrad.addColorStop(0.62, '#515c6e');
  frontLipGrad.addColorStop(1, '#2f3744');
  ctx.fillStyle = frontLipGrad;
  quadPath(ctx, FL, FR, FR_bot, FL_bot);
  ctx.fill();

  // Warm wood-grain reflection along the bottom 1.2px bevel of the front edge
  ctx.strokeStyle = 'rgba(184, 122, 68, 0.38)';
  ctx.lineWidth = 1.1 * px;
  ctx.beginPath();
  ctx.moveTo(FL_bot.x + 2 * px, FL_bot.y - 0.6 * px);
  ctx.lineTo(FR_bot.x - 2 * px, FR_bot.y - 0.6 * px);
  ctx.stroke();

  // CNC-milled center thumb-scoop opening notch
  const notchTL = bilerp(FL, FR, FL_bot, FR_bot, 0.41, 0.0);
  const notchTR = bilerp(FL, FR, FL_bot, FR_bot, 0.59, 0.0);
  const notchBR = bilerp(FL, FR, FL_bot, FR_bot, 0.57, 0.52);
  const notchBL = bilerp(FL, FR, FL_bot, FR_bot, 0.43, 0.52);
  ctx.fillStyle = '#181d26';
  quadPath(ctx, notchTL, notchTR, notchBR, notchBL);
  ctx.fill();

  // =========================================================================
  // 3. ANISOTROPIC BRUSHED TITANIUM-SILVER TOP KEYBOARD DECK
  // =========================================================================
  const deckGrad = ctx.createLinearGradient(BL.x, BL.y, FR.x, FR.y);
  if (goldenMix > 0.2) {
    deckGrad.addColorStop(0, '#686b75');
    deckGrad.addColorStop(0.38, '#535864');
    deckGrad.addColorStop(0.75, '#3e4450');
    deckGrad.addColorStop(1, '#2d333e');
  } else {
    deckGrad.addColorStop(0, '#5a6475');
    deckGrad.addColorStop(0.35, '#485262');
    deckGrad.addColorStop(0.72, '#38404f');
    deckGrad.addColorStop(1, '#2a313d');
  }
  ctx.fillStyle = deckGrad;
  roundedQuadPath(ctx, BL, BR, FR, FL, 4.2 * px);
  ctx.fill();

  // Soft blue-cyan bounce light from the screen onto the upper palmrest/deck
  const deckBounceCenter = bilerp(BL, BR, FL, FR, 0.5, 0.25);
  const deckBounceGrad = ctx.createRadialGradient(
    deckBounceCenter.x,
    deckBounceCenter.y,
    1,
    deckBounceCenter.x,
    deckBounceCenter.y,
    dw * 0.055
  );
  deckBounceGrad.addColorStop(0, `rgba(56, 189, 248, ${(0.12 + nightMix * 0.16).toFixed(3)})`);
  deckBounceGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = deckBounceGrad;
  roundedQuadPath(ctx, BL, BR, FR, FL, 4.2 * px);
  ctx.fill();

  // Diamond-cut chamfered metallic rim highlight around the aluminum deck perimeter
  // Shifts naturally to warm tungsten desk-lamp rim light at night
  ctx.strokeStyle =
    nightMix > 0.45
      ? `rgba(255, 206, 138, ${(0.35 + nightMix * 0.30).toFixed(3)})`
      : goldenMix > 0.2
      ? 'rgba(255, 220, 175, 0.55)'
      : 'rgba(214, 234, 255, 0.46)';
  ctx.lineWidth = 0.95 * px;
  roundedQuadPath(ctx, BL, BR, FR, FL, 4.2 * px);
  ctx.stroke();

  // =========================================================================
  // 4. MICRO-PERFORATED SPEAKER GRILLES + RECESSED 6-ROW SCISSOR KEYBOARD
  // =========================================================================
  // Left & Right micro-perforated speaker grille strips flanking the keyboard well
  const drawSpeakerGrille = (uLeft: number, uRight: number) => {
    for (let r = 0; r < 9; r++) {
      const v = lerp(0.11, 0.55, r / 8);
      for (let c = 0; c < 2; c++) {
        const u = lerp(uLeft, uRight, c);
        const dotPt = bilerp(BL, BR, FL, FR, u, v);
        ctx.fillStyle = 'rgba(12, 15, 22, 0.72)';
        ctx.beginPath();
        ctx.arc(dotPt.x, dotPt.y, 0.55 * px, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };
  drawSpeakerGrille(0.038, 0.062);
  drawSpeakerGrille(0.938, 0.962);

  // Recessed Matte-Black Anodized Keyboard Well
  const kbTL = bilerp(BL, BR, FL, FR, 0.085, 0.085);
  const kbTR = bilerp(BL, BR, FL, FR, 0.915, 0.085);
  const kbBL = bilerp(BL, BR, FL, FR, 0.085, 0.585);
  const kbBR = bilerp(BL, BR, FL, FR, 0.915, 0.585);

  const wellGrad = ctx.createLinearGradient(kbTL.x, kbTL.y, kbBR.x, kbBR.y);
  wellGrad.addColorStop(0, '#0d1017');
  wellGrad.addColorStop(1, '#151a24');
  ctx.fillStyle = wellGrad;
  roundedQuadPath(ctx, kbTL, kbTR, kbBR, kbBL, 2.2 * px);
  ctx.fill();

  // Inner recessed well shadow line
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.lineWidth = 0.9 * px;
  roundedQuadPath(ctx, kbTL, kbTR, kbBR, kbBL, 2.2 * px);
  ctx.stroke();

  // Photorealistic 6-Row Backlit Scissor-Switch Keyboard Layout
  const rows = 6;
  const cols = 14;
  const keyBacklightAlpha = clamp(lerp(0.24, 0.68, nightMix) * (0.45 + 0.55 * ledFactor), 0.15, 0.75);

  for (let r = 0; r < rows; r++) {
    // Function row (r === 0) is slightly slimmer vertically like a real MacBook Pro
    const rowTopNorm = r === 0 ? 0.02 : 0.13 + (r - 1) * 0.174;
    const rowBotNorm = r === 0 ? 0.11 : rowTopNorm + 0.145;

    let colCursor = 0;
    while (colCursor < cols) {
      let keySpan = 1;
      //Realistic key widths (Tab, Caps, Shift, Spacebar)
      if (r === 0 && colCursor === 0) keySpan = 1.2;
      else if (r === 1 && colCursor === 13) keySpan = 1.0; // Backspace
      else if (r === 2 && colCursor === 0) keySpan = 1.35; // Tab
      else if (r === 3 && colCursor === 0) keySpan = 1.55; // Caps Lock
      else if (r === 3 && colCursor >= 12) keySpan = cols - colCursor; // Return
      else if (r === 4 && colCursor === 0) keySpan = 1.85; // Left Shift
      else if (r === 4 && colCursor >= 12) keySpan = cols - colCursor; // Right Shift
      else if (r === 5 && colCursor === 4) keySpan = 5.0; // Spacebar

      const u0 = clamp((colCursor + 0.09) / cols, 0.008, 0.992);
      const u1 = clamp((colCursor + keySpan - 0.09) / cols, u0 + 0.02, 0.992);

      const p0 = bilerp(kbTL, kbTR, kbBL, kbBR, u0, rowTopNorm);
      const p1 = bilerp(kbTL, kbTR, kbBL, kbBR, u1, rowTopNorm);
      const p2 = bilerp(kbTL, kbTR, kbBL, kbBR, u1, rowBotNorm);
      const p3 = bilerp(kbTL, kbTR, kbBL, kbBR, u0, rowBotNorm);

      // Matte black keycap fill with subtle top-surface sheen
      ctx.fillStyle = r === 0 && colCursor === 0 ? '#242b38' : '#1b202b';
      quadPath(ctx, p0, p1, p2, p3);
      ctx.fill();

      // Backlit key rim underglow
      ctx.strokeStyle = `rgba(186, 230, 255, ${keyBacklightAlpha.toFixed(3)})`;
      ctx.lineWidth = 0.55 * px;
      ctx.beginPath();
      ctx.moveTo(p3.x, p3.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      // Touch ID biometric circular sensor ring on top-right key (r=0, last key)
      if (r === 0 && colCursor >= cols - 1) {
        const centerTouch = bilerp(p0, p1, p3, p2, 0.5, 0.5);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 0.6 * px;
        ctx.beginPath();
        ctx.arc(centerTouch.x, centerTouch.y, 1.4 * px, 0, Math.PI * 2);
        ctx.stroke();
      } else if (r > 0 && r < 5) {
        // Micro backlit key legend dash in center of keycap
        const legL = bilerp(p0, p1, p3, p2, 0.32, 0.46);
        const legR = bilerp(p0, p1, p3, p2, 0.64, 0.46);
        ctx.strokeStyle = `rgba(224, 242, 254, ${(keyBacklightAlpha * 0.72).toFixed(3)})`;
        ctx.lineWidth = 0.55 * px;
        ctx.beginPath();
        ctx.moveTo(legL.x, legL.y);
        ctx.lineTo(legR.x, legR.y);
        ctx.stroke();
      }

      colCursor += keySpan;
    }
  }

  // =========================================================================
  // 5. PRECISION FORCE-TOUCH GLASS TRACKPAD
  // =========================================================================
  const tpTL = bilerp(BL, BR, FL, FR, 0.31, 0.63);
  const tpTR = bilerp(BL, BR, FL, FR, 0.69, 0.63);
  const tpBL = bilerp(BL, BR, FL, FR, 0.31, 0.94);
  const tpBR = bilerp(BL, BR, FL, FR, 0.69, 0.94);

  const tpGrad = ctx.createLinearGradient(tpTL.x, tpTL.y, tpBR.x, tpBR.y);
  tpGrad.addColorStop(0, '#3a4252');
  tpGrad.addColorStop(0.5, '#303746');
  tpGrad.addColorStop(1, '#262c38');
  ctx.fillStyle = tpGrad;
  roundedQuadPath(ctx, tpTL, tpTR, tpBR, tpBL, 2.2 * px);
  ctx.fill();

  // Chamfered metallic trackpad border
  ctx.strokeStyle = 'rgba(15, 20, 28, 0.85)';
  ctx.lineWidth = 0.95 * px;
  roundedQuadPath(ctx, tpTL, tpTR, tpBR, tpBL, 2.2 * px);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(200, 225, 255, 0.25)';
  ctx.lineWidth = 0.65 * px;
  ctx.beginPath();
  ctx.moveTo(tpBL.x + 2 * px, tpBL.y);
  ctx.lineTo(tpBR.x - 2 * px, tpBR.y);
  ctx.stroke();

  // =========================================================================
  // 6. CYLINDRICAL MACHINED CLUTCH HINGE BARREL
  // =========================================================================
  const hTL = bilerp(SL, SR, BL, BR, 0.12, 0.955);
  const hTR = bilerp(SL, SR, BL, BR, 0.88, 0.955);
  const hBL = bilerp(BL, BR, FL, FR, 0.12, 0.045);
  const hBR = bilerp(BL, BR, FL, FR, 0.88, 0.045);
  const hingeGrad = ctx.createLinearGradient(hTL.x, hTL.y, hBL.x, hBL.y);
  hingeGrad.addColorStop(0, '#090b10');
  hingeGrad.addColorStop(0.45, '#2b3342');
  hingeGrad.addColorStop(1, '#0b0e14');
  ctx.fillStyle = hingeGrad;
  quadPath(ctx, hTL, hTR, hBR, hBL);
  ctx.fill();

  // =========================================================================
  // 7. CNC ALUMINUM DISPLAY LID, EDGE BEVEL & GLASS BEZEL WITH CAMERA NOTCH
  // =========================================================================
  const lidThick = 2.8 * px;
  const SL_back = { x: SL.x - lidThick, y: SL.y - lidThick * 0.38 };
  const SR_back = { x: SR.x - lidThick * 0.38, y: SR.y - lidThick * 0.45 };
  const BL_back = { x: BL.x - lidThick, y: BL.y };

  // Aluminum lid outer thickness edge catching window light
  const lidEdgeGrad = ctx.createLinearGradient(SL_back.x, SL_back.y, BL.x, BL.y);
  lidEdgeGrad.addColorStop(0, goldenMix > 0.2 ? '#9ca3af' : '#7b879c');
  lidEdgeGrad.addColorStop(0.5, '#525c6e');
  lidEdgeGrad.addColorStop(1, '#2b323f');
  ctx.fillStyle = lidEdgeGrad;
  quadPath(ctx, SL_back, SR_back, SR, SL);
  ctx.fill();
  quadPath(ctx, SL_back, SL, BL, BL_back);
  ctx.fill();

  // Gloss obsidian display glass bezel
  const bezelGrad = ctx.createLinearGradient(SL.x, SL.y, BR.x, BR.y);
  bezelGrad.addColorStop(0, '#0c1018');
  bezelGrad.addColorStop(1, '#06080d');
  ctx.fillStyle = bezelGrad;
  roundedQuadPath(ctx, SL, SR, BR, BL, 4.0 * px);
  ctx.fill();

  // Specular window/lamp rim reflection along top and left edge of display lid
  ctx.strokeStyle =
    nightMix > 0.45
      ? `rgba(255, 202, 132, ${(0.40 + nightMix * 0.28).toFixed(3)})`
      : goldenMix > 0.2
      ? 'rgba(255, 218, 168, 0.65)'
      : 'rgba(204, 232, 255, 0.55)';
  ctx.lineWidth = 1.05 * px;
  roundedQuadPath(ctx, SL, SR, BR, BL, 4.0 * px);
  ctx.stroke();

  // =========================================================================
  // 8. HIGH-DPI LIVE CODING & STUDY INTERFACE ON LAPTOP DISPLAY
  // =========================================================================
  const scTL = bilerp(SL, SR, BL, BR, 0.036, 0.055);
  const scTR = bilerp(SL, SR, BL, BR, 0.964, 0.055);
  const scBL = bilerp(SL, SR, BL, BR, 0.036, 0.932);
  const scBR = bilerp(SL, SR, BL, BR, 0.964, 0.932);

  const liveScreen = renderLiveScreenTexture(elapsedSec, reducedMotion, liveState);
  ctx.save();
  quadPath(ctx, scTL, scTR, scBR, scBL);
  ctx.clip();

  const a = (scTR.x - scTL.x) / SCREEN_W;
  const b = (scTR.y - scTL.y) / SCREEN_W;
  const c = (scBL.x - scTL.x) / SCREEN_H;
  const d = (scBL.y - scTL.y) / SCREEN_H;
  ctx.transform(a, b, c, d, scTL.x, scTL.y);
  ctx.drawImage(liveScreen, 0, 0, SCREEN_W, SCREEN_H);
  ctx.restore();

  // Top-center camera notch, FaceTime optical lens & active green camera LED dot
  const notchL = bilerp(SL, SR, BL, BR, 0.43, 0.050);
  const notchR = bilerp(SL, SR, BL, BR, 0.57, 0.050);
  const notchBL2 = bilerp(SL, SR, BL, BR, 0.44, 0.092);
  const notchBR2 = bilerp(SL, SR, BL, BR, 0.56, 0.092);
  ctx.fillStyle = '#07090e';
  quadPath(ctx, notchL, notchR, notchBR2, notchBL2);
  ctx.fill();

  const camPt = bilerp(SL, SR, BL, BR, 0.49, 0.070);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(camPt.x, camPt.y, 1.3 * px, 0, Math.PI * 2);
  ctx.fill();

  const ledPt = bilerp(SL, SR, BL, BR, 0.525, 0.070);
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(ledPt.x, ledPt.y, 0.85 * px, 0, Math.PI * 2);
  ctx.fill();

  // Multi-layer anti-reflective optical glass sheen across display surface
  const glA = bilerp(scTL, scTR, scBL, scBR, 0.04, 0);
  const glB = bilerp(scTL, scTR, scBL, scBR, 0.36, 0);
  const glC = bilerp(scTL, scTR, scBL, scBR, 0.14, 1);
  const glD = bilerp(scTL, scTR, scBL, scBR, 0.0, 0.82);
  const glassSheenGrad = ctx.createLinearGradient(glA.x, glA.y, glC.x, glC.y);
  glassSheenGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.09 + dayLightMix * 0.05).toFixed(3)})`);
  glassSheenGrad.addColorStop(0.5, 'rgba(186, 230, 255, 0.05)');
  glassSheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0.01)');
  ctx.fillStyle = glassSheenGrad;
  quadPath(ctx, glA, glB, glC, glD);
  ctx.fill();

  // =========================================================================
  // 9. PHOTOREALISTIC ERGONOMIC WIRELESS MOUSE BESIDE LAPTOP
  // =========================================================================
  const mousePt = {
    x: cover.dx + 0.398 * dw,
    y: cover.dy + 0.928 * dh,
  };
  // Soft directional mouse shadow on oak desk
  const mShadowGrad = ctx.createRadialGradient(
    mousePt.x - 1.5 * px,
    mousePt.y + 2.5 * px,
    1,
    mousePt.x - 1.5 * px,
    mousePt.y + 2.5 * px,
    0.015 * dw
  );
  mShadowGrad.addColorStop(0, 'rgba(12, 6, 2, 0.65)');
  mShadowGrad.addColorStop(0.6, 'rgba(16, 8, 3, 0.32)');
  mShadowGrad.addColorStop(1, 'rgba(16, 8, 3, 0)');
  ctx.fillStyle = mShadowGrad;
  ctx.beginPath();
  ctx.ellipse(
    mousePt.x - 1.5 * px,
    mousePt.y + 2.5 * px,
    0.014 * dw,
    0.012 * dh,
    -0.28,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Sculpted space-gray ergonomic mouse body
  const mouseGradRadius = Math.max(2, 0.013 * dw);
  const mGrad = ctx.createRadialGradient(
    mousePt.x + 2 * px,
    mousePt.y - 2.5 * px,
    0.5,
    mousePt.x,
    mousePt.y,
    mouseGradRadius
  );
  mGrad.addColorStop(0, '#5a6578');
  mGrad.addColorStop(0.55, '#2e3543');
  mGrad.addColorStop(1, '#141821');
  ctx.fillStyle = mGrad;
  ctx.beginPath();
  ctx.ellipse(mousePt.x, mousePt.y, 0.011 * dw, 0.0105 * dh, -0.28, 0, Math.PI * 2);
  ctx.fill();

  // Machined aluminum scroll wheel & subtle cyan DPI indicator
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.35 * px;
  ctx.beginPath();
  ctx.moveTo(mousePt.x - 3.2 * px, mousePt.y - 2.6 * px);
  ctx.lineTo(mousePt.x - 0.6 * px, mousePt.y - 0.5 * px);
  ctx.stroke();

  // =========================================================================
  // 10. ILLUMINATED EXECUTIVE DESK NAMEPLATE ("BK NITHILESHVAR")
  // =========================================================================
  drawExecutiveDeskNameplate(ctx, cover, px, nightMix, goldenMix, elapsedSec);

  ctx.restore();
}

/**
 * Re-draws the self-luminous laptop screen texture & nameplate glow on top of Layer 3's
 * ambient room multiply pass and casts realistic cyan/amber light onto the oak desk.
 */
export function drawAnimeLaptopScreenGlow(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  elapsedSec: number,
  solarAltDeg: number,
  lightingFactor: number,
  reducedMotion = false,
  liveState?: StudyLaptopLiveState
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
  const goldenMix =
    smoothstep(-2, 5, solarAltDeg) * (1 - smoothstep(14, 28, solarAltDeg));
  const pulse = 0.90 + 0.10 * Math.sin(safeElapsed * 1.9);
  const glowAlpha =
    (0.16 + nightStrength * 0.36) *
    clamp(0.35 + lightingFactor * 0.65, 0.25, 1) *
    pulse;

  // Keep the high-DPI running code UI self-luminous even during midnight study!
  const scTL = bilerp(SL, SR, BL, BR, 0.036, 0.055);
  const scTR = bilerp(SL, SR, BL, BR, 0.964, 0.055);
  const scBL = bilerp(SL, SR, BL, BR, 0.036, 0.932);
  const scBR = bilerp(SL, SR, BL, BR, 0.964, 0.932);

  const liveScreen = renderLiveScreenTexture(elapsedSec, reducedMotion, liveState);
  ctx.save();
  quadPath(ctx, scTL, scTR, scBR, scBL);
  ctx.clip();
  ctx.globalAlpha = clamp(0.45 + nightStrength * 0.52, 0.45, 0.97);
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

  // Screen bloom halo
  const haloRadius = Math.max(4, cover.dw * 0.09);
  const scrHalo = ctx.createRadialGradient(
    scCenter.x,
    scCenter.y,
    1,
    scCenter.x,
    scCenter.y,
    haloRadius
  );
  scrHalo.addColorStop(0, `rgba(116, 206, 255, ${(glowAlpha * 0.64).toFixed(3)})`);
  scrHalo.addColorStop(0.55, `rgba(88, 174, 248, ${(glowAlpha * 0.25).toFixed(3)})`);
  scrHalo.addColorStop(1, 'rgba(88, 174, 248, 0)');
  ctx.fillStyle = scrHalo;
  ctx.beginPath();
  ctx.ellipse(
    scCenter.x,
    scCenter.y,
    haloRadius,
    Math.max(4, cover.dh * 0.10),
    -0.2,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Desk wood reflection bounce in front of laptop
  const deskRadius = Math.max(4, cover.dw * 0.105);
  const deskGlow = ctx.createRadialGradient(
    deckCenter.x,
    deckCenter.y,
    1,
    deckCenter.x + cover.dw * 0.015,
    deckCenter.y + cover.dh * 0.018,
    deskRadius
  );
  deskGlow.addColorStop(0, `rgba(116, 206, 255, ${(glowAlpha * 0.46).toFixed(3)})`);
  deskGlow.addColorStop(0.6, `rgba(92, 180, 248, ${(glowAlpha * 0.16).toFixed(3)})`);
  deskGlow.addColorStop(1, 'rgba(92, 180, 248, 0)');
  ctx.fillStyle = deskGlow;
  ctx.beginPath();
  ctx.ellipse(
    deckCenter.x + cover.dw * 0.015,
    deckCenter.y + cover.dh * 0.018,
    deskRadius,
    Math.max(3, cover.dh * 0.06),
    -0.25,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Re-illuminate the "BK NITHILESHVAR" desk nameplate after room darkening
  const px = Math.max(0.55, cover.dw / 1376);
  drawExecutiveDeskNameplate(
    ctx,
    cover,
    px,
    nightStrength,
    goldenMix,
    safeElapsed
  );

  ctx.restore();
}
