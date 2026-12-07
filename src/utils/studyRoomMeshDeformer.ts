/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BoyMeshDeformParams {
  torsoLeanRad: number; // + leans back toward sunset/relax, - leans forward toward notes
  torsoShiftX: number; // normalized scene width
  torsoShiftY: number; // normalized scene height
  chestBreath: number; // -1..1 organic breathing expansion
  headNodRad: number; // + lifts chin toward window/screen, - bows toward notebook
  headTiltX: number; // subtle forward/back neck crane
  farArmSwivelRad: number; // pivots far upper/lower arm cleanly from shoulder
  writeSweepX: number; // smooth cursive horizontal stroke across notebook
  writeSweepY: number; // subtle vertical stroke modulation
  nearArmSwivelRad: number; // pivots near shoulder/sleeve smoothly
  nearForearmLiftRad: number; // bends near wrist/forearm gently
  stretchAmount: number; // 0..1 gentle chest/shoulder expansion during breaks
}

export interface BoyMeshRoiNorm {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const BOY_MESH_ROI_NORM: BoyMeshRoiNorm = {
  left: 0.420,
  right: 0.710,
  top: 0.448,
  bottom: 1.000,
};

const GRID_COLS = 30;
const GRID_ROWS = 32;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function capsuleWeight(
  nx: number,
  ny: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
  aspect: number
): number {
  const vx = (bx - ax) * aspect;
  const vy = by - ay;
  const px = (nx - ax) * aspect;
  const py = ny - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq < 1e-8 ? 0 : clamp((px * vx + py * vy) / lenSq, 0, 1);
  const d = Math.hypot(px - vx * t, py - vy * t);
  if (d >= radius) return 0;
  return smoothstep(radius, 0, d);
}

function rotatePoint(
  x: number,
  y: number,
  ox: number,
  oy: number,
  angle: number,
  aspect: number
): { dx: number; dy: number } {
  if (Math.abs(angle) < 1e-6) return { dx: 0, dy: 0 };
  const vx = (x - ox) * aspect;
  const vy = y - oy;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rx = vx * c - vy * s;
  const ry = vx * s + vy * c;
  return {
    dx: (rx - vx) / aspect,
    dy: ry - vy,
  };
}

/**
 * Evaluates C2-continuous skeletal mesh deformation in normalized full-frame room coordinates
 * at any vertex (nx, ny) inside BOY_MESH_ROI_NORM. Zero cutout seams, zero torn outlines.
 */
function deformVertexNorm(
  nx: number,
  ny: number,
  p: BoyMeshDeformParams
): { x: number; y: number } {
  const aspect = 1376 / 768;

  // Seated hip anchor near bottom-back stays locked cleanly to chair/desk edge
  const spineW = smoothstep(0.955, 0.650, ny);
  const upperBodyW = smoothstep(0.910, 0.695, ny);

  // 1. Base lumbar posture lean + breathing lift
  const torsoPivotX = 0.622;
  const torsoPivotY = 0.945;
  const leanRot = rotatePoint(nx, ny, torsoPivotX, torsoPivotY, p.torsoLeanRad * spineW, aspect);

  let dx = leanRot.dx + p.torsoShiftX * spineW;
  let dy = leanRot.dy + p.torsoShiftY * spineW;

  // Organic chest breathing expansion localized around ribcage/upper back (0.585, 0.745)
  const chestDist = Math.hypot((nx - 0.585) * aspect, ny - 0.745);
  const chestEnv = smoothstep(0.14, 0.0, chestDist);
  dx += (nx - 0.605) * p.chestBreath * 0.016 * chestEnv;
  dy -= p.chestBreath * 0.0042 * upperBodyW;

  // Shoulder stretch expansion
  if (Math.abs(p.stretchAmount) > 1e-4) {
    const shDist = Math.hypot((nx - 0.585) * aspect, ny - 0.715);
    const shEnv = smoothstep(0.15, 0.0, shDist);
    dx += (nx - 0.585) * p.stretchAmount * 0.025 * shEnv;
    dy -= p.stretchAmount * 0.012 * shEnv;
  }

  // 2. Smooth Head & Neck Articulation around C7 collar pivot (0.556, 0.654)
  // Smooth spline fade across neck keeps chin, throat, collar & hair unbroken
  const headW = smoothstep(0.684, 0.616, ny) * smoothstep(0.618, 0.515, nx);
  if (headW > 0.001) {
    const headRot = rotatePoint(nx, ny, 0.556, 0.654, p.headNodRad * headW, aspect);
    dx += headRot.dx + p.headTiltX * headW;
    dy += headRot.dy;
  }

  // 3. Far Writing Arm & Pen continuous bend (strictly left of chest seam so zero chest tearing)
  const farZoneClamp = smoothstep(0.562, 0.512, nx);
  if (farZoneClamp > 0.001) {
    const farArmW =
      capsuleWeight(nx, ny, 0.545, 0.728, 0.456, 0.842, 0.068, aspect) * farZoneClamp;
    if (farArmW > 0.001) {
      const shRot = rotatePoint(nx, ny, 0.546, 0.728, p.farArmSwivelRad * farArmW, aspect);
      dx += shRot.dx;
      dy += shRot.dy;

      // Cursive pen wrist & fingers sweep cleanly across open notebook lines
      const handW = capsuleWeight(nx, ny, 0.495, 0.805, 0.454, 0.845, 0.052, aspect);
      dx += p.writeSweepX * handW;
      dy += p.writeSweepY * handW;
    }
  }

  // 4. Near Shoulder Sleeve & Forearm flex (smooth continuous cloth deformation)
  const nearUpperW = capsuleWeight(nx, ny, 0.596, 0.718, 0.592, 0.858, 0.056, aspect);
  const nearForearmW = capsuleWeight(nx, ny, 0.592, 0.854, 0.486, 0.856, 0.048, aspect);

  if (nearUpperW > 0.001) {
    const nRot = rotatePoint(nx, ny, 0.598, 0.716, p.nearArmSwivelRad * nearUpperW, aspect);
    dx += nRot.dx;
    dy += nRot.dy;
  }

  if (nearForearmW > 0.001) {
    const fRot = rotatePoint(nx, ny, 0.592, 0.854, p.nearForearmLiftRad * nearForearmW, aspect);
    dx += fRot.dx;
    dy += fRot.dy;
  }

  return { x: nx + dx, y: ny + dy };
}

interface CachedTextureEntry {
  tex: WebGLTexture;
  width: number;
  height: number;
}

class SharedWebGLBoyDeformer {
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private posBuffer: WebGLBuffer | null = null;
  private uvBuffer: WebGLBuffer | null = null;
  private idxBuffer: WebGLBuffer | null = null;
  private uTexLoc: WebGLUniformLocation | null = null;
  private posAttrLoc = -1;
  private uvAttrLoc = -1;
  private indexCount = 0;
  private positions: Float32Array;
  private uvs: Float32Array;
  private texCache = new WeakMap<HTMLCanvasElement, CachedTextureEntry>();
  private failed = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 560;
    this.canvas.height = 560;

    const vCount = (GRID_COLS + 1) * (GRID_ROWS + 1);
    this.positions = new Float32Array(vCount * 2);
    this.uvs = new Float32Array(vCount * 2);

    // Precompute static texture UVs
    let p = 0;
    for (let r = 0; r <= GRID_ROWS; r++) {
      const v = r / GRID_ROWS;
      for (let c = 0; c <= GRID_COLS; c++) {
        const u = c / GRID_COLS;
        this.uvs[p] = u;
        this.uvs[p + 1] = v;
        p += 2;
      }
    }

    this.initGL();
  }

  private initGL() {
    try {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: true,
      });
      if (!gl) {
        this.failed = true;
        return;
      }
      this.gl = gl;

      const vsSrc = `
        attribute vec2 aPos;
        attribute vec2 aUv;
        varying vec2 vUv;
        void main() {
          vUv = aUv;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;
      const fsSrc = `
        precision mediump float;
        uniform sampler2D uTex;
        varying vec2 vUv;
        void main() {
          gl_FragColor = texture2D(uTex, vUv);
        }
      `;

      const compile = (type: number, src: string) => {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) {
        this.failed = true;
        return;
      }

      const prog = gl.createProgram();
      if (!prog) {
        this.failed = true;
        return;
      }
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        this.failed = true;
        return;
      }

      this.program = prog;
      this.posAttrLoc = gl.getAttribLocation(prog, 'aPos');
      this.uvAttrLoc = gl.getAttribLocation(prog, 'aUv');
      this.uTexLoc = gl.getUniformLocation(prog, 'uTex');

      this.posBuffer = gl.createBuffer();
      this.uvBuffer = gl.createBuffer();
      this.idxBuffer = gl.createBuffer();

      gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.uvs, gl.STATIC_DRAW);

      const indices: number[] = [];
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const i0 = r * (GRID_COLS + 1) + c;
          const i1 = i0 + 1;
          const i2 = i0 + (GRID_COLS + 1);
          const i3 = i2 + 1;
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }
      this.indexCount = indices.length;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    } catch {
      this.failed = true;
    }
  }

  private getOrUploadTexture(sourceCanvas: HTMLCanvasElement): WebGLTexture | null {
    const gl = this.gl;
    if (!gl) return null;
    const cached = this.texCache.get(sourceCanvas);
    if (cached) return cached.tex;

    const tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    this.texCache.set(sourceCanvas, {
      tex,
      width: sourceCanvas.width,
      height: sourceCanvas.height,
    });
    return tex;
  }

  drawDeformedBoy(
    targetCtx: CanvasRenderingContext2D,
    boySprite: HTMLCanvasElement,
    cover: { dx: number; dy: number; dw: number; dh: number },
    params: BoyMeshDeformParams
  ): boolean {
    const roiWNorm = BOY_MESH_ROI_NORM.right - BOY_MESH_ROI_NORM.left;
    const roiHNorm = BOY_MESH_ROI_NORM.bottom - BOY_MESH_ROI_NORM.top;

    const destX = cover.dx + BOY_MESH_ROI_NORM.left * cover.dw;
    const destY = cover.dy + BOY_MESH_ROI_NORM.top * cover.dh;
    const destW = roiWNorm * cover.dw;
    const destH = roiHNorm * cover.dh;

    if (this.failed || !this.gl || !this.program) {
      targetCtx.drawImage(boySprite, destX, destY, destW, destH);
      return false;
    }

    const gl = this.gl;
    const tex = this.getOrUploadTexture(boySprite);
    if (!tex) {
      targetCtx.drawImage(boySprite, destX, destY, destW, destH);
      return false;
    }

    // Size offscreen WebGL canvas cleanly to destination pixel resolution (capped for speed)
    const outW = clamp(Math.ceil(destW), 240, 820);
    const outH = clamp(Math.ceil(destH), 240, 860);
    if (this.canvas.width !== outW || this.canvas.height !== outH) {
      this.canvas.width = outW;
      this.canvas.height = outH;
    }

    // Evaluate continuous vertex positions in WebGL clip space [-1, 1]
    let p = 0;
    for (let r = 0; r <= GRID_ROWS; r++) {
      const v = r / GRID_ROWS;
      const ny = BOY_MESH_ROI_NORM.top + v * roiHNorm;
      for (let c = 0; c <= GRID_COLS; c++) {
        const u = c / GRID_COLS;
        const nx = BOY_MESH_ROI_NORM.left + u * roiWNorm;
        const def = deformVertexNorm(nx, ny, params);
        const lu = (def.x - BOY_MESH_ROI_NORM.left) / roiWNorm;
        const lv = (def.y - BOY_MESH_ROI_NORM.top) / roiHNorm;
        this.positions[p] = lu * 2 - 1;
        this.positions[p + 1] = 1 - lv * 2;
        p += 2;
      }
    }

    gl.viewport(0, 0, outW, outH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.uTexLoc, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.posBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(this.posAttrLoc);
    gl.vertexAttribPointer(this.posAttrLoc, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.uvBuffer);
    gl.enableVertexAttribArray(this.uvAttrLoc);
    gl.vertexAttribPointer(this.uvAttrLoc, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.idxBuffer);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);

    targetCtx.drawImage(this.canvas, destX, destY, destW, destH);
    return true;
  }

  /**
   * Computes deformed head anchor position & sunglasses lens coordinates in screen pixels
   * so eye blink & sky/screen lens reflections track head motion with sub-pixel accuracy!
   */
  getTrackedFaceAnchors(
    cover: { dx: number; dy: number; dw: number; dh: number },
    params: BoyMeshDeformParams
  ): {
    sunglassesX: number;
    sunglassesY: number;
    chinX: number;
    chinY: number;
    headAngle: number;
  } {
    const sg = deformVertexNorm(0.511, 0.606, params);
    const chin = deformVertexNorm(0.520, 0.648, params);
    return {
      sunglassesX: cover.dx + sg.x * cover.dw,
      sunglassesY: cover.dy + sg.y * cover.dh,
      chinX: cover.dx + chin.x * cover.dw,
      chinY: cover.dy + chin.y * cover.dh,
      headAngle: params.torsoLeanRad + params.headNodRad,
    };
  }
}

let sharedDeformer: SharedWebGLBoyDeformer | null = null;

export function getSharedBoyMeshDeformer(): SharedWebGLBoyDeformer {
  if (!sharedDeformer) {
    sharedDeformer = new SharedWebGLBoyDeformer();
  }
  return sharedDeformer;
}
