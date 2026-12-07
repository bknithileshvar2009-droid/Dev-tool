/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Eye, Plus } from 'lucide-react';
import {
  computeWeeklyEyeStrainStats,
  EYE_STRAIN_UPDATED_EVENT,
  EyeStrainBreakRecord,
  formatShortDuration,
  logEyeStrainResetBreak,
  readLocalEyeStrainBreaks,
  syncEyeStrainBreaksFromCloud,
} from '../utils/eyeStrainTracker';

interface EyeStrainWeeklyChartProps {
  uid?: string | null;
}

export default function EyeStrainWeeklyChart({ uid }: EyeStrainWeeklyChartProps) {
  const [records, setRecords] = useState<EyeStrainBreakRecord[]>(() =>
    readLocalEyeStrainBreaks(uid)
  );
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);
  const [isLogging, setIsLogging] = useState(false);

  useEffect(() => {
    let active = true;
    setRecords(readLocalEyeStrainBreaks(uid));

    syncEyeStrainBreaksFromCloud(uid).then((merged) => {
      if (active) setRecords(merged);
    });

    const onUpdated = () => {
      if (active) setRecords(readLocalEyeStrainBreaks(uid));
    };
    window.addEventListener(EYE_STRAIN_UPDATED_EVENT, onUpdated);
    return () => {
      active = false;
      window.removeEventListener(EYE_STRAIN_UPDATED_EVENT, onUpdated);
    };
  }, [uid]);

  const summary = useMemo(() => computeWeeklyEyeStrainStats(records), [records]);

  const handleQuickLogReset = async () => {
    if (isLogging) return;
    setIsLogging(true);
    try {
      await logEyeStrainResetBreak(uid, 20, 'manual');
    } finally {
      setIsLogging(false);
    }
  };

  // SVG Layout geometry (responsive viewBox 640x180)
  const svgW = 640;
  const svgH = 182;
  const padL = 34;
  const padR = 44;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxCountScale = Math.max(3, summary.maxDailyCount);
  const maxDurScale = Math.max(60, summary.maxDailySeconds);
  const slotW = plotW / 7;
  const barW = Math.min(34, slotW * 0.44);

  const durationPoints = summary.days.map((day, i) => {
    const cx = padL + i * slotW + slotW * 0.5;
    const normDur = Math.min(1, day.totalSeconds / maxDurScale);
    const cy = padT + plotH - normDur * plotH;
    return { cx, cy, day };
  });

  const linePath = durationPoints
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.cy.toFixed(1)}`)
    .join(' ');

  const hoveredDay = hoveredDayIdx !== null ? summary.days[hoveredDayIdx] : null;

  return (
    <section
      className="rounded-2xl bg-white/[0.025] border border-white/10 p-4 sm:p-5 space-y-3.5"
      aria-label="20-20-20 Eye Strain Reset Weekly Chart"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
            <Eye className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              20-20-20 Eye Strain Reset — Past 7 Days
            </h3>
            <p className="text-[11px] text-white/60 tabular-nums mt-0.5">
              Weekly Resets:{' '}
              <span className="text-cyan-300 font-semibold">{summary.weeklyCount}</span>
              {' · '}
              Total Reset Time:{' '}
              <span className="text-emerald-300 font-semibold">
                {formatShortDuration(summary.weeklyTotalSeconds)}
              </span>
              {' · '}
              Avg Duration:{' '}
              <span className="text-white/85 font-semibold">
                {formatShortDuration(summary.avgDurationSeconds)}
              </span>
              {' · '}
              Active Days:{' '}
              <span className="text-white/85 font-semibold">{summary.activeDaysCount}/7</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-3 text-[11px] text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400/80 inline-block" />
              Frequency (Breaks)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
              Duration (Sec)
            </span>
          </div>

          <button
            type="button"
            onClick={handleQuickLogReset}
            disabled={isLogging}
            className="px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 disabled:opacity-50"
            title="Record a completed 20-20-20 Eye Strain Reset break right now"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Log 20-20-20 Reset</span>
          </button>
        </div>
      </div>

      {/* Hover Detail Line or Empty Hint */}
      <div className="flex items-center justify-between text-[11px] min-h-[18px]">
        {hoveredDay ? (
          <div className="text-white/85 tabular-nums font-medium">
            {hoveredDay.shortLabel} ({hoveredDay.dateLabel})
            {' · '}
            <span className="text-cyan-300 font-semibold">
              {hoveredDay.count} {hoveredDay.count === 1 ? 'reset' : 'resets'}
            </span>
            {' · '}
            <span className="text-emerald-300 font-semibold">
              {formatShortDuration(hoveredDay.totalSeconds)} total
            </span>
          </div>
        ) : summary.weeklyCount === 0 ? (
          <div className="text-white/50">
            No 20-20-20 breaks logged in the past 7 days yet. Complete one in Smart Break Suggestions or click &ldquo;Log 20-20-20 Reset&rdquo;.
          </div>
        ) : (
          <div className="text-white/50">
            Hover any day column to inspect exact reset frequency and cumulative eye rest duration.
          </div>
        )}
      </div>

      {/* Dual-Series SVG Visualization: Frequency Bars + Duration Line */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full min-w-[460px] h-44 select-none"
          role="img"
          aria-label="Bar and line chart showing daily 20-20-20 Eye Strain Reset frequency and duration over the past 7 days"
        >
          {/* Horizontal gridlines + Y axes (Left: Count, Right: Duration) */}
          {[0, 0.5, 1].map((frac, idx) => {
            const y = padT + plotH - frac * plotH;
            const countTick = Math.round(frac * maxCountScale);
            const secTick = Math.round(frac * maxDurScale);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke={frac === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)'}
                  strokeDasharray={frac === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fill="rgba(103,232,249,0.72)"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {countTick}
                </text>
                <text
                  x={svgW - padR + 8}
                  y={y + 3}
                  textAnchor="start"
                  fill="rgba(110,231,183,0.72)"
                  fontSize="10"
                  className="tabular-nums"
                >
                  {formatShortDuration(secTick)}
                </text>
              </g>
            );
          })}

          {/* Frequency Bars */}
          {summary.days.map((day, idx) => {
            const cx = padL + idx * slotW + slotW * 0.5;
            const barH = Math.max(day.count > 0 ? 6 : 2, (day.count / maxCountScale) * plotH);
            const bx = cx - barW * 0.5;
            const by = padT + plotH - barH;
            const isHovered = hoveredDayIdx === idx;

            return (
              <g
                key={day.dateStr}
                onMouseEnter={() => setHoveredDayIdx(idx)}
                onMouseLeave={() => setHoveredDayIdx(null)}
                className="cursor-pointer"
              >
                {/* Invisible wider hover hit area */}
                <rect
                  x={padL + idx * slotW}
                  y={padT}
                  width={slotW}
                  height={plotH + padB}
                  fill="transparent"
                />

                {isHovered && (
                  <rect
                    x={padL + idx * slotW + 4}
                    y={padT}
                    width={slotW - 8}
                    height={plotH}
                    rx="6"
                    fill="rgba(255,255,255,0.04)"
                  />
                )}

                <rect
                  x={bx}
                  y={by}
                  width={barW}
                  height={barH}
                  rx="5"
                  fill={
                    day.count === 0
                      ? 'rgba(255,255,255,0.08)'
                      : isHovered
                        ? '#22d3ee'
                        : 'rgba(34,211,238,0.68)'
                  }
                />

                {day.count > 0 && (
                  <text
                    x={cx}
                    y={Math.max(padT + 10, by - 5)}
                    textAnchor="middle"
                    fill="#cffafe"
                    fontSize="10"
                    fontWeight="700"
                    className="tabular-nums"
                  >
                    {day.count}
                  </text>
                )}

                {/* Day Label */}
                <text
                  x={cx}
                  y={padT + plotH + 16}
                  textAnchor="middle"
                  fill={day.isToday ? '#67e8f9' : 'rgba(255,255,255,0.65)'}
                  fontSize="10.5"
                  fontWeight={day.isToday ? '700' : '500'}
                >
                  {day.isToday ? 'Today' : day.shortLabel}
                </text>
                <text
                  x={cx}
                  y={padT + plotH + 28}
                  textAnchor="middle"
                  fill="rgba(255,255,255,0.38)"
                  fontSize="9"
                  className="tabular-nums"
                >
                  {day.dateLabel}
                </text>
              </g>
            );
          })}

          {/* Duration Polyline & Data Points */}
          <path
            d={linePath}
            fill="none"
            stroke="#34d399"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none"
          />
          {durationPoints.map(({ cx, cy, day }, idx) => (
            <circle
              key={`pt_${day.dateStr}`}
              cx={cx}
              cy={cy}
              r={hoveredDayIdx === idx ? 4.8 : day.totalSeconds > 0 ? 3.5 : 2.2}
              fill={day.totalSeconds > 0 ? '#10b981' : '#334155'}
              stroke="#0b1120"
              strokeWidth="1.5"
              className="pointer-events-none"
            />
          ))}
        </svg>
      </div>
    </section>
  );
}
