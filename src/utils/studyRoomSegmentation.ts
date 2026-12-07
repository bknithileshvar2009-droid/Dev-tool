/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BOY_MESH_ROI_NORM } from './studyRoomMeshDeformer';

export interface SegmentedSpriteLayer {
  canvas: HTMLCanvasElement;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  pivotNormX: number;
  pivotNormY: number;
  pivotLocalX: number;
  pivotLocalY: number;
}

export interface SegmentedStudyRoomAssets {
  width: number;
  height: number;
  cleanRoomCanvas: HTMLCanvasElement;
  staticRoomCanvas: HTMLCanvasElement;
  boySpriteCanvas: HTMLCanvasElement;
  mug: SegmentedSpriteLayer;
}

type Poly = [number, number][];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function pointInPoly(px: number, py: number, poly: Poly): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-7) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Pixel-verified foreground classifier for anime_study_room_main_1796480431613.jpg:
 * Captures dark sweatshirt (16,19,24), cool steel-blue sleeve/hair highlights,
 * dark-brown skin, black ink outlines, sunglasses, watch, and pen.
 */
function isBoyPixel(r: number, g: number, b: number, a: number): boolean {
  if (a < 22) return false;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const sat = maxC - minC;

  if (lum > 172) return false;
  if (lum > 142 && sat < 26) return false;

  // Exclude bright warm beige cove wall & sunlit wooden desk
  if (r - b >= 38 && lum >= 92) return false;
  if (r >= 132 && g >= 106 && b >= 88 && r - b >= 24) return false;

  if (lum < 88 && r - b < 32) return true;
  if (b >= r - 6 && lum < 162) return true;
  if (r > g && g >= b - 3 && lum < 138 && r >= 48 && r <= 148 && r - b >= 8) return true;

  return false;
}

function dilateMaskRegion(
  mask: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number
): Uint8Array {
  const out = new Uint8Array(mask);
  const minX = Math.max(0, x0);
  const minY = Math.max(0, y0);
  const maxX = Math.min(w - 1, x1);
  const maxY = Math.min(h - 1, y1);
  const r2 = radius * radius;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (!mask[y * w + x]) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < minY || ny > maxY) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const nx = x + dx;
          if (nx >= minX && nx <= maxX) {
            out[ny * w + nx] = 1;
          }
        }
      }
    }
  }
  return out;
}

// Anatomical outer silhouette on anime_study_room_main_1796480431613.jpg (1376x768)
const FULL_BOY_POLY_NORM: Poly = [
  [0.464, 0.560],
  [0.484, 0.490],
  [0.526, 0.470],
  [0.580, 0.492],
  [0.594, 0.565],
  [0.614, 0.625],
  [0.664, 0.675],
  [0.688, 0.822],
  [0.688, 1.000],
  [0.568, 1.000],
  [0.556, 0.892],
  [0.440, 0.880],
  [0.444, 0.772],
  [0.496, 0.742],
  [0.532, 0.682],
  [0.514, 0.650],
  [0.476, 0.620],
];

// Guaranteed-solid inner cores (prevent ANY internal skin/highlight pixel from ever punching a hole)
const INNER_HEAD_CORE_POLY: Poly = [
  [0.488, 0.548],
  [0.512, 0.502],
  [0.564, 0.506],
  [0.578, 0.575],
  [0.566, 0.645],
  [0.524, 0.635],
  [0.498, 0.596],
];

const INNER_TORSO_CORE_POLY: Poly = [
  [0.554, 0.675],
  [0.612, 0.675],
  [0.662, 0.720],
  [0.676, 0.855],
  [0.676, 0.992],
  [0.586, 0.992],
  [0.552, 0.855],
];

const MUG_BOUNDS_NORM = { left: 0.720, right: 0.770, top: 0.737, bottom: 0.818 };

/**
 * Extracts ONE unified, unbroken, halo-free full-body anime character sprite inside
 * BOY_MESH_ROI_NORM + 6px-dilated clean room background plate + interactive coffee mug.
 */
export function buildSegmentedStudyRoomAssets(
  staticRoomCanvas: HTMLCanvasElement
): SegmentedStudyRoomAssets {
  const w = staticRoomCanvas.width || 1376;
  const h = staticRoomCanvas.height || 768;

  const srcCtx = staticRoomCanvas.getContext('2d', { willReadFrequently: true })!;
  const srcImg = srcCtx.getImageData(0, 0, w, h);
  const srcData = srcImg.data;

  // ---------- 1. BUILD BINARY FULL-BOY MASK ----------
  const rawBoyMask = new Uint8Array(w * h);
  const bx0 = Math.floor(0.436 * w);
  const bx1 = Math.ceil(0.692 * w);
  const by0 = Math.floor(0.468 * h);
  const by1 = h - 1;

  for (let y = by0; y <= by1; y++) {
    const ny = y / h;
    for (let x = bx0; x <= bx1; x++) {
      const nx = x / w;
      if (!pointInPoly(nx, ny, FULL_BOY_POLY_NORM)) continue;
      const idx = (y * w + x) * 4;
      const a = srcData[idx + 3];
      if (a < 22) continue;

      if (
        pointInPoly(nx, ny, INNER_HEAD_CORE_POLY) ||
        pointInPoly(nx, ny, INNER_TORSO_CORE_POLY) ||
        isBoyPixel(srcData[idx], srcData[idx + 1], srcData[idx + 2], a)
      ) {
        rawBoyMask[y * w + x] = 1;
      }
    }
  }

  // Close tiny 1px pinholes inside boy mask cleanly
  const closedBoyMask = new Uint8Array(rawBoyMask);
  for (let y = by0 + 1; y < by1; y++) {
    for (let x = bx0 + 1; x < bx1; x++) {
      const p = y * w + x;
      if (rawBoyMask[p]) continue;
      let count = 0;
      if (rawBoyMask[p - 1]) count++;
      if (rawBoyMask[p + 1]) count++;
      if (rawBoyMask[p - w]) count++;
      if (rawBoyMask[p + w]) count++;
      if (rawBoyMask[p - w - 1]) count++;
      if (rawBoyMask[p - w + 1]) count++;
      if (rawBoyMask[p + w - 1]) count++;
      if (rawBoyMask[p + w + 1]) count++;
      if (count >= 6) closedBoyMask[p] = 1;
    }
  }

  // ---------- 2. EXTRACT UNIFIED UNBROKEN BOY SPRITE FOR LIVE2D MESH DEFORMER ----------
  const roiSx = Math.floor(BOY_MESH_ROI_NORM.left * w);
  const roiSy = Math.floor(BOY_MESH_ROI_NORM.top * h);
  const roiSw = Math.ceil(BOY_MESH_ROI_NORM.right * w) - roiSx;
  const roiSh = Math.ceil(BOY_MESH_ROI_NORM.bottom * h) - roiSy;

  const boySpriteCanvas = document.createElement('canvas');
  boySpriteCanvas.width = roiSw;
  boySpriteCanvas.height = roiSh;
  const boyCtx = boySpriteCanvas.getContext('2d')!;
  const boyImg = boyCtx.createImageData(roiSw, roiSh);
  const bd = boyImg.data;

  for (let py = 0; py < roiSh; py++) {
    const sy = roiSy + py;
    for (let px = 0; px < roiSw; px++) {
      const sx = roiSx + px;
      const p = sy * w + sx;
      if (!closedBoyMask[p]) continue;

      const si = p * 4;
      const r = srcData[si];
      const g = srcData[si + 1];
      const b = srcData[si + 2];
      let a = srcData[si + 3];

      // Subtle 1px edge anti-aliasing ONLY on outer silhouette pixels adjacent to empty space
      if (sy > 0 && sy < h - 1 && sx > 0 && sx < w - 1) {
        let missingNeighbors = 0;
        if (!closedBoyMask[p - 1]) missingNeighbors++;
        if (!closedBoyMask[p + 1]) missingNeighbors++;
        if (!closedBoyMask[p - w]) missingNeighbors++;
        if (!closedBoyMask[p + w]) missingNeighbors++;
        if (missingNeighbors > 0 && missingNeighbors >= 2) {
          a = Math.round(a * (1 - missingNeighbors * 0.14));
        }
      }

      const di = (py * roiSw + px) * 4;
      bd[di] = r;
      bd[di + 1] = g;
      bd[di + 2] = b;
      bd[di + 3] = a;
    }
  }
  boyCtx.putImageData(boyImg, 0, 0);

  // ---------- 3. EXTRACT ORANGE COFFEE MUG ----------
  const mugSx = Math.floor(MUG_BOUNDS_NORM.left * w);
  const mugSy = Math.floor(MUG_BOUNDS_NORM.top * h);
  const mugSw = Math.ceil(MUG_BOUNDS_NORM.right * w) - mugSx;
  const mugSh = Math.ceil(MUG_BOUNDS_NORM.bottom * h) - mugSy;
  const mugCanvas = document.createElement('canvas');
  mugCanvas.width = mugSw;
  mugCanvas.height = mugSh;
  const mugCtx = mugCanvas.getContext('2d')!;
  const mugImg = mugCtx.createImageData(mugSw, mugSh);

  const mugMaskRaw = new Uint8Array(mugSw * mugSh);
  for (let py = 2; py < mugSh - 2; py++) {
    for (let px = 2; px < mugSw - 2; px++) {
      const si = ((mugSy + py) * w + (mugSx + px)) * 4;
      const r = srcData[si];
      const b = srcData[si + 2];
      if (r > b + 20 && r > 72) {
        mugMaskRaw[py * mugSw + px] = 1;
      }
    }
  }
  const mugMaskDilated = dilateMaskRegion(mugMaskRaw, mugSw, mugSh, 1, 1, mugSw - 2, mugSh - 2, 2);
  for (let py = 0; py < mugSh; py++) {
    for (let px = 0; px < mugSw; px++) {
      if (!mugMaskDilated[py * mugSw + px]) continue;
      const si = ((mugSy + py) * w + (mugSx + px)) * 4;
      const di = (py * mugSw + px) * 4;
      mugImg.data[di] = srcData[si];
      mugImg.data[di + 1] = srcData[si + 1];
      mugImg.data[di + 2] = srcData[si + 2];
      mugImg.data[di + 3] = 255;
    }
  }
  mugCtx.putImageData(mugImg, 0, 0);

  const mug: SegmentedSpriteLayer = {
    canvas: mugCanvas,
    sx: mugSx,
    sy: mugSy,
    sw: mugSw,
    sh: mugSh,
    pivotNormX: 0.745,
    pivotNormY: 0.778,
    pivotLocalX: 0.745 * w - mugSx,
    pivotLocalY: 0.778 * h - mugSy,
  };

  // ---------- 4. DILATED CLEAN BACKGROUND PLATE (ZERO OUTLINES BEHIND BOY OR MUG) ----------
  const dilatedBoyMask = dilateMaskRegion(closedBoyMask, w, h, bx0, by0, bx1, by1, 6);

  const cleanRoomCanvas = document.createElement('canvas');
  cleanRoomCanvas.width = w;
  cleanRoomCanvas.height = h;
  const cleanCtx = cleanRoomCanvas.getContext('2d')!;
  cleanCtx.drawImage(staticRoomCanvas, 0, 0);
  const cleanImg = cleanCtx.getImageData(0, 0, w, h);
  const cd = cleanImg.data;

  // 4A. Panoramic window sky + vertical mullion restoration behind head/shoulders (y < 0.700)
  const refSkyStart = Math.floor(0.35 * h);
  const refSkySpan = Math.floor(0.09 * h);
  for (let y = by0; y < Math.floor(0.700 * h); y++) {
    const sampleY = refSkyStart + ((y - refSkyStart) % refSkySpan);
    for (let x = bx0; x <= bx1; x++) {
      if (!dilatedBoyMask[y * w + x]) continue;
      const idx = (y * w + x) * 4;
      const refIdx = (sampleY * w + x) * 4;
      cd[idx] = srcData[refIdx];
      cd[idx + 1] = srcData[refIdx + 1];
      cd[idx + 2] = srcData[refIdx + 2];
      cd[idx + 3] = srcData[refIdx + 3];
    }
  }

  const synthesizeHorizontalSpan = (
    yStart: number,
    yEnd: number,
    leftSampleX: number,
    rightSampleX: number,
    shouldPaint: (x: number, y: number) => boolean
  ) => {
    for (let y = yStart; y < yEnd; y++) {
      const li = (y * w + leftSampleX) * 4;
      const ri = (y * w + rightSampleX) * 4;
      for (let x = leftSampleX; x <= rightSampleX; x++) {
        if (!shouldPaint(x, y)) continue;
        const t = (x - leftSampleX) / Math.max(1, rightSampleX - leftSampleX);
        const idx = (y * w + x) * 4;
        cd[idx] = clamp(Math.round(srcData[li] + (srcData[ri] - srcData[li]) * t), 0, 255);
        cd[idx + 1] = clamp(
          Math.round(srcData[li + 1] + (srcData[ri + 1] - srcData[li + 1]) * t),
          0,
          255
        );
        cd[idx + 2] = clamp(
          Math.round(srcData[li + 2] + (srcData[ri + 2] - srcData[li + 2]) * t),
          0,
          255
        );
        cd[idx + 3] = 255;
      }
    }
  };

  // 4B. Window sill & horizontal dark frame bar (0.700..0.728)
  synthesizeHorizontalSpan(
    Math.floor(0.700 * h),
    Math.floor(0.728 * h),
    Math.floor(0.422 * w),
    Math.floor(0.704 * w),
    (x, y) => dilatedBoyMask[y * w + x] === 1
  );

  // 4C. Back amber shelf cove (0.728..0.802)
  synthesizeHorizontalSpan(
    Math.floor(0.728 * h),
    Math.floor(0.802 * h),
    Math.floor(0.415 * w),
    Math.floor(0.704 * w),
    (x, y) => dilatedBoyMask[y * w + x] === 1
  );

  // 4D. Wooden desk, ruled notebook & dark chair shadow (0.802..1.000)
  const paperSampleIdx = (Math.floor(0.870 * h) * w + Math.floor(0.436 * w)) * 4;
  const paperR = srcData[paperSampleIdx] || 219;
  const paperG = srcData[paperSampleIdx + 1] || 224;
  const paperB = srcData[paperSampleIdx + 2] || 220;

  for (let y = Math.floor(0.802 * h); y < h; y++) {
    const ny = y / h;
    const deskLeftX = Math.floor(0.335 * w);
    const deskMidX = Math.floor(0.395 * w);
    const deskRightEdge = Math.floor(0.586 * w);
    const li = (y * w + deskLeftX) * 4;
    const mi = (y * w + deskMidX) * 4;
    const underDeskX = Math.min(w - 1, Math.floor(0.692 * w));
    const ui = (y * w + underDeskX) * 4;

    for (let x = bx0; x <= bx1; x++) {
      if (!dilatedBoyMask[y * w + x]) continue;
      const nx = x / w;
      const idx = (y * w + x) * 4;

      if (nx >= 0.422 && nx <= 0.526 && ny >= 0.836 && ny <= 0.916) {
        const lineShade = Math.abs(Math.sin(y * 0.42)) > 0.92 ? -7 : 0;
        cd[idx] = clamp(paperR + lineShade, 0, 255);
        cd[idx + 1] = clamp(paperG + lineShade, 0, 255);
        cd[idx + 2] = clamp(paperB + lineShade, 0, 255);
        cd[idx + 3] = 255;
        continue;
      }

      if (x <= deskRightEdge) {
        const t = clamp((x - deskLeftX) / Math.max(1, deskMidX - deskLeftX), 0, 1.4);
        const shade = ny > 0.94 ? 0.45 : 1.0 - Math.max(0, t - 1.0) * 0.14;
        cd[idx] = clamp(
          Math.round((srcData[li] + (srcData[mi] - srcData[li]) * Math.min(1, t)) * shade),
          0,
          255
        );
        cd[idx + 1] = clamp(
          Math.round((srcData[li + 1] + (srcData[mi + 1] - srcData[li + 1]) * Math.min(1, t)) * shade),
          0,
          255
        );
        cd[idx + 2] = clamp(
          Math.round((srcData[li + 2] + (srcData[mi + 2] - srcData[li + 2]) * Math.min(1, t)) * shade),
          0,
          255
        );
        cd[idx + 3] = 255;
      } else {
        cd[idx] = clamp(Math.round(srcData[ui] * 0.85), 14, 90);
        cd[idx + 1] = clamp(Math.round(srcData[ui + 1] * 0.85), 12, 70);
        cd[idx + 2] = clamp(Math.round(srcData[ui + 2] * 0.85), 12, 60);
        cd[idx + 3] = 255;
      }
    }
  }

  // 4E. Clean shelf behind mug
  synthesizeHorizontalSpan(
    Math.max(0, mugSy - 3),
    Math.min(h, mugSy + mugSh + 3),
    Math.max(0, mugSx - 6),
    Math.min(w - 1, mugSx + mugSw + 6),
    () => true
  );

  cleanCtx.putImageData(cleanImg, 0, 0);

  return {
    width: w,
    height: h,
    cleanRoomCanvas,
    staticRoomCanvas,
    boySpriteCanvas,
    mug,
  };
}
