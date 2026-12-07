/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { DashboardWidgetKey } from './layoutPresetsData';

export interface LayoutViewport {
  width: number;
  height: number;
}

export interface WidgetBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PersistentWidgetLayoutState {
  version: 1;
  referenceViewport: LayoutViewport;
  widgets: Partial<Record<DashboardWidgetKey, WidgetBox>>;
  hasCustomLayout: boolean;
  updatedAt: number;
}

export const WIDGET_LAYOUT_STORAGE_KEY = 'apes_persistent_widget_layout_v1';

export const ALL_LAYOUT_WIDGET_KEYS: DashboardWidgetKey[] = [
  'motivation',
  'nameWidget',
  'clock',
  'countdown',
  'notification',
  'calendar',
  'tasks',
  'pomodoro',
  'scratchpad',
  'breakStats',
  'studyTracker',
];

export const WIDGET_MIN_SIZES: Record<DashboardWidgetKey, { minW: number; minH: number; defaultW: number; defaultH: number }> = {
  motivation: { minW: 260, minH: 120, defaultW: 480, defaultH: 165 },
  nameWidget: { minW: 240, minH: 70, defaultW: 480, defaultH: 100 },
  clock: { minW: 260, minH: 100, defaultW: 580, defaultH: 180 },
  countdown: { minW: 260, minH: 100, defaultW: 460, defaultH: 170 },
  notification: { minW: 260, minH: 100, defaultW: 460, defaultH: 170 },
  calendar: { minW: 260, minH: 180, defaultW: 380, defaultH: 340 },
  tasks: { minW: 260, minH: 180, defaultW: 360, defaultH: 340 },
  pomodoro: { minW: 260, minH: 160, defaultW: 380, defaultH: 260 },
  scratchpad: { minW: 260, minH: 140, defaultW: 420, defaultH: 360 },
  breakStats: { minW: 240, minH: 120, defaultW: 360, defaultH: 180 },
  studyTracker: { minW: 320, minH: 260, defaultW: 640, defaultH: 480 },
};

export function getSafeViewport(w?: number, h?: number): LayoutViewport {
  const width = Number.isFinite(w) && (w as number) >= 320 ? Math.round(w as number) : 1280;
  const height = Number.isFinite(h) && (h as number) >= 240 ? Math.round(h as number) : 720;
  return { width, height };
}

export function isValidWidgetNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Extracts valid numeric widget boxes from a dashboard config object.
 */
export function extractWidgetsFromConfig(
  configObj: Record<string, any> | null | undefined
): Partial<Record<DashboardWidgetKey, WidgetBox>> {
  const out: Partial<Record<DashboardWidgetKey, WidgetBox>> = {};
  if (!configObj || typeof configObj !== 'object') return out;

  for (const key of ALL_LAYOUT_WIDGET_KEYS) {
    const entry = configObj[key];
    const fallback = WIDGET_MIN_SIZES[key];
    if (entry && isValidWidgetNumber(entry.x) && isValidWidgetNumber(entry.y)) {
      out[key] = {
        x: entry.x,
        y: entry.y,
        width: isValidWidgetNumber(entry.width) && entry.width > 0 ? entry.width : fallback.defaultW,
        height: isValidWidgetNumber(entry.height) && entry.height > 0 ? entry.height : fallback.defaultH,
      };
    }
  }
  return out;
}

/**
 * Determines the canonical reference viewport for a config.
 * Uses saved layoutViewport if present; otherwise infers cleanly from saved boxes
 * so migrating existing custom layouts produces zero jump or clipping.
 */
export function inferReferenceViewport(
  configObj: Record<string, any> | null | undefined,
  currentViewport: LayoutViewport
): LayoutViewport {
  const savedVp = configObj?.layoutViewport;
  if (
    savedVp &&
    isValidWidgetNumber(savedVp.width) &&
    savedVp.width >= 320 &&
    isValidWidgetNumber(savedVp.height) &&
    savedVp.height >= 240
  ) {
    return {
      width: Math.round(savedVp.width),
      height: Math.round(savedVp.height),
    };
  }

  const widgets = extractWidgetsFromConfig(configObj);
  let maxRight = 0;
  let maxBottom = 0;
  for (const key of Object.keys(widgets) as DashboardWidgetKey[]) {
    const b = widgets[key]!;
    maxRight = Math.max(maxRight, b.x + b.width);
    maxBottom = Math.max(maxBottom, b.y + b.height);
  }

  return {
    width: Math.max(currentViewport.width, maxRight > 0 ? Math.ceil(maxRight + 12) : currentViewport.width),
    height: Math.max(currentViewport.height, maxBottom > 0 ? Math.ceil(maxBottom + 12) : currentViewport.height),
  };
}

/**
 * Projects a saved canonical widget box from referenceViewport to targetViewport
 * proportionally, preserving exact relative alignment, spacing, and non-overlap.
 *
 * When targetViewport matches referenceViewport (Normal Mode), returns the exact
 * saved coordinates with zero drift. When expanding into Full-Screen Mode or resizing,
 * scales the entire arrangement proportionally without ever mutating saved coordinates.
 */
export function projectWidgetBox(
  box: WidgetBox,
  referenceViewport: LayoutViewport,
  targetViewport: LayoutViewport,
  options?: { overrideHeight?: number }
): WidgetBox {
  const refW = Math.max(320, referenceViewport.width);
  const refH = Math.max(240, referenceViewport.height);
  const tgtW = Math.max(320, targetViewport.width);
  const tgtH = Math.max(240, targetViewport.height);

  const isExactSameViewport =
    Math.abs(tgtW - refW) <= 1 && Math.abs(tgtH - refH) <= 1;

  if (isExactSameViewport) {
    const w = Math.max(80, Math.round(box.width));
    const h = options?.overrideHeight !== undefined ? options.overrideHeight : Math.max(54, Math.round(box.height));
    return {
      x: Math.round(box.x),
      y: Math.round(box.y),
      width: w,
      height: h,
    };
  }

  const scaleX = tgtW / refW;
  const scaleY = tgtH / refH;

  const rawW = Math.max(120, Math.round(box.width * scaleX));
  const rawH =
    options?.overrideHeight !== undefined
      ? options.overrideHeight
      : Math.max(54, Math.round(box.height * scaleY));

  const width = Math.min(rawW, Math.max(120, tgtW - 8));
  const height = Math.min(rawH, Math.max(54, tgtH - 8));

  const rawX = Math.round(box.x * scaleX);
  const rawY = Math.round(box.y * scaleY);

  const x = Math.max(4, Math.min(Math.max(4, tgtW - width - 4), rawX));
  const y = Math.max(4, Math.min(Math.max(4, tgtH - height - 4), rawY));

  return { x, y, width, height };
}

/**
 * Inverse-projects a widget box dragged/resized in currentViewport back into
 * canonical referenceViewport coordinates so saved positions stay consistent
 * across Normal Mode, Full-Screen Mode, and window resizes.
 */
export function unprojectWidgetBox(
  screenBox: WidgetBox,
  referenceViewport: LayoutViewport,
  currentViewport: LayoutViewport
): WidgetBox {
  const refW = Math.max(320, referenceViewport.width);
  const refH = Math.max(240, referenceViewport.height);
  const curW = Math.max(320, currentViewport.width);
  const curH = Math.max(240, currentViewport.height);

  if (Math.abs(curW - refW) <= 1 && Math.abs(curH - refH) <= 1) {
    return {
      x: Math.round(screenBox.x),
      y: Math.round(screenBox.y),
      width: Math.round(screenBox.width),
      height: Math.round(screenBox.height),
    };
  }

  const invScaleX = refW / curW;
  const invScaleY = refH / curH;

  return {
    x: Number((screenBox.x * invScaleX).toFixed(2)),
    y: Number((screenBox.y * invScaleY).toFixed(2)),
    width: Number(Math.max(80, screenBox.width * invScaleX).toFixed(2)),
    height: Number(Math.max(54, screenBox.height * invScaleY).toFixed(2)),
  };
}

export function loadPersistentWidgetLayout(): PersistentWidgetLayoutState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WIDGET_LAYOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.referenceViewport &&
      isValidWidgetNumber(parsed.referenceViewport.width) &&
      isValidWidgetNumber(parsed.referenceViewport.height) &&
      parsed.widgets &&
      typeof parsed.widgets === 'object'
    ) {
      return {
        version: 1,
        referenceViewport: getSafeViewport(
          parsed.referenceViewport.width,
          parsed.referenceViewport.height
        ),
        widgets: parsed.widgets,
        hasCustomLayout: Boolean(parsed.hasCustomLayout),
        updatedAt: Number(parsed.updatedAt) || Date.now(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function savePersistentWidgetLayout(state: PersistentWidgetLayoutState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(WIDGET_LAYOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function syncPersistentWidgetLayoutFromConfig(
  configObj: Record<string, any>,
  fallbackViewport: LayoutViewport,
  markCustom?: boolean
): void {
  const widgets = extractWidgetsFromConfig(configObj);
  if (Object.keys(widgets).length === 0) return;

  const existing = loadPersistentWidgetLayout();
  const referenceViewport = inferReferenceViewport(configObj, fallbackViewport);

  savePersistentWidgetLayout({
    version: 1,
    referenceViewport,
    widgets,
    hasCustomLayout: markCustom ?? Boolean(configObj.hasCustomLayout || existing?.hasCustomLayout),
    updatedAt: Date.now(),
  });
}
