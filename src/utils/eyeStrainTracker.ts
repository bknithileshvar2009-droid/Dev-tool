/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ref as rtdbRef, set as rtdbSet, get as rtdbGet } from 'firebase/database';
import { rtdb, getLocalDateString } from './firebase';

export type EyeStrainBreakSource = 'smart_break' | 'manual' | 'camera_reminder';

export interface EyeStrainBreakRecord {
  id: string;
  timestamp: number;
  dateStr: string; // YYYY-MM-DD in local timezone
  durationSec: number;
  source: EyeStrainBreakSource;
}

export interface DailyEyeStrainStat {
  dateStr: string;
  shortLabel: string; // e.g., "Mon"
  dateLabel: string;  // e.g., "Dec 7"
  count: number;
  totalSeconds: number;
  isToday: boolean;
}

export interface WeeklyEyeStrainSummary {
  days: DailyEyeStrainStat[];
  weeklyCount: number;
  weeklyTotalSeconds: number;
  avgDurationSeconds: number;
  maxDailyCount: number;
  maxDailySeconds: number;
  activeDaysCount: number;
}

const STORAGE_PREFIX = 'apes_eye_strain_breaks_v1_';
export const EYE_STRAIN_UPDATED_EVENT = 'apes-eye-strain-updated';

function getStorageKey(uid?: string | null): string {
  return `${STORAGE_PREFIX}${uid || 'guest'}`;
}

export function readLocalEyeStrainBreaks(uid?: string | null): EyeStrainBreakRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    const parsed: EyeStrainBreakRecord[] = raw ? JSON.parse(raw) : [];
    // If signed-in user has none yet, also include any guest records logged before sign-in
    if (uid) {
      const guestRaw = window.localStorage.getItem(getStorageKey(null));
      if (guestRaw) {
        const guestParsed: EyeStrainBreakRecord[] = JSON.parse(guestRaw);
        const byId = new Map<string, EyeStrainBreakRecord>();
        for (const item of guestParsed) byId.set(item.id, item);
        for (const item of parsed) byId.set(item.id, item);
        return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
      }
    }
    return Array.isArray(parsed) ? parsed.sort((a, b) => a.timestamp - b.timestamp) : [];
  } catch {
    return [];
  }
}

function writeLocalEyeStrainBreaks(uid: string | null | undefined, records: EyeStrainBreakRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    // Keep up to 180 days of history compactly
    const cutoffMs = Date.now() - 180 * 24 * 60 * 60 * 1000;
    const trimmed = records
      .filter((r) => r && typeof r.timestamp === 'number' && r.timestamp >= cutoffMs)
      .sort((a, b) => a.timestamp - b.timestamp);
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export async function logEyeStrainResetBreak(
  uid: string | null | undefined,
  durationSec: number = 20,
  source: EyeStrainBreakSource = 'smart_break'
): Promise<EyeStrainBreakRecord> {
  const now = Date.now();
  const safeDuration = Math.max(10, Math.min(600, Math.round(durationSec || 20)));
  const record: EyeStrainBreakRecord = {
    id: `eye_${now}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: now,
    dateStr: getLocalDateString(new Date(now)),
    durationSec: safeDuration,
    source,
  };

  const existing = readLocalEyeStrainBreaks(uid);
  existing.push(record);
  writeLocalEyeStrainBreaks(uid, existing);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EYE_STRAIN_UPDATED_EVENT, { detail: record }));
  }

  if (uid) {
    try {
      await rtdbSet(rtdbRef(rtdb, `users/${uid}/eyeStrainBreaks/${record.id}`), record);
    } catch {
      // Offline / permission fallback handled by local persistence
    }
  }

  return record;
}

export async function syncEyeStrainBreaksFromCloud(
  uid?: string | null
): Promise<EyeStrainBreakRecord[]> {
  const localRecords = readLocalEyeStrainBreaks(uid);
  if (!uid) return localRecords;

  try {
    const snap = await Promise.race([
      rtdbGet(rtdbRef(rtdb, `users/${uid}/eyeStrainBreaks`)),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500)),
    ]);

    if (!snap || !snap.exists()) {
      return localRecords;
    }

    const remoteObj = snap.val() as Record<string, EyeStrainBreakRecord>;
    const mergedMap = new Map<string, EyeStrainBreakRecord>();
    for (const r of localRecords) {
      if (r?.id) mergedMap.set(r.id, r);
    }
    for (const [id, r] of Object.entries(remoteObj || {})) {
      if (r && typeof r.timestamp === 'number') {
        mergedMap.set(id, { ...r, id: r.id || id });
      }
    }

    const merged = Array.from(mergedMap.values()).sort((a, b) => a.timestamp - b.timestamp);
    writeLocalEyeStrainBreaks(uid, merged);
    return merged;
  } catch {
    return localRecords;
  }
}

export function computeWeeklyEyeStrainStats(
  records: EyeStrainBreakRecord[],
  referenceDate: Date = new Date()
): WeeklyEyeStrainSummary {
  const todayStr = getLocalDateString(referenceDate);
  const days: DailyEyeStrainStat[] = [];
  const byDate = new Map<string, { count: number; totalSeconds: number }>();

  for (const r of records) {
    const key = r.dateStr || getLocalDateString(new Date(r.timestamp));
    const cur = byDate.get(key) || { count: 0, totalSeconds: 0 };
    cur.count += 1;
    cur.totalSeconds += Math.max(0, Math.round(r.durationSec || 20));
    byDate.set(key, cur);
  }

  let weeklyCount = 0;
  let weeklyTotalSeconds = 0;
  let maxDailyCount = 0;
  let maxDailySeconds = 0;
  let activeDaysCount = 0;

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offset
    );
    const dateStr = getLocalDateString(d);
    const shortLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
    const dateLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const entry = byDate.get(dateStr) || { count: 0, totalSeconds: 0 };

    weeklyCount += entry.count;
    weeklyTotalSeconds += entry.totalSeconds;
    if (entry.count > maxDailyCount) maxDailyCount = entry.count;
    if (entry.totalSeconds > maxDailySeconds) maxDailySeconds = entry.totalSeconds;
    if (entry.count > 0) activeDaysCount += 1;

    days.push({
      dateStr,
      shortLabel,
      dateLabel,
      count: entry.count,
      totalSeconds: entry.totalSeconds,
      isToday: dateStr === todayStr,
    });
  }

  return {
    days,
    weeklyCount,
    weeklyTotalSeconds,
    avgDurationSeconds: weeklyCount > 0 ? Math.round(weeklyTotalSeconds / weeklyCount) : 0,
    maxDailyCount,
    maxDailySeconds,
    activeDaysCount,
  };
}

export function formatShortDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s === 0) return '0s';
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}
