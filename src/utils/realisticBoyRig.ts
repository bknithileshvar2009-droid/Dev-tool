/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface RealisticBoyBones {
  hips: THREE.Bone;
  spine: THREE.Bone;
  chest: THREE.Bone;
  neck: THREE.Bone;
  head: THREE.Bone;
  leftShoulder: THREE.Bone;
  leftUpperArm: THREE.Bone;
  leftForearm: THREE.Bone;
  leftHand: THREE.Bone;
  rightShoulder: THREE.Bone;
  rightUpperArm: THREE.Bone;
  rightForearm: THREE.Bone;
  rightHand: THREE.Bone;
  leftThigh: THREE.Bone;
  leftShin: THREE.Bone;
  leftFoot: THREE.Bone;
  rightThigh: THREE.Bone;
  rightShin: THREE.Bone;
  rightFoot: THREE.Bone;
}

export interface RealisticBoyRig {
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: RealisticBoyBones;
  restLocalQuaternions: Record<keyof RealisticBoyBones, THREE.Quaternion>;
  restBoneDirs: Partial<Record<keyof RealisticBoyBones, THREE.Vector3>>;
  eyelids: {
    left: THREE.Object3D | null;
    right: THREE.Object3D | null;
  };
  sunglasses: THREE.Object3D | null;
  jaw: THREE.Object3D | null;
  setSunglassesVisible: (visible: boolean) => void;
  updateProceduralIdle: (elapsedTime: number, posture: 'standing' | 'sitting') => void;
  dispose: () => void;
}

// ---------- PROCEDURAL PBR CANVAS TEXTURES (ZERO EXTERNAL ASSETS) ----------

function createSkinTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d')!;

  // Rich natural dark-brown complexion base (#5a3522 -> #4a2a19 depth)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#623a25');
  grad.addColorStop(0.5, '#58331f');
  grad.addColorStop(1, '#4c2b1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic skin micro-variation & pore grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.6 + Math.random() * 1.8;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(130, 82, 54, 0.06)' : 'rgba(38, 18, 10, 0.06)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Roughness map (mid-soft skin sheen)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 256;
  roughCanvas.height = 256;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#9e9e9e'; // ~0.62 base roughness
  rctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 135 + Math.floor(Math.random() * 45);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, roughnessMap };
}

function createIrisTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Sclera warm off-white background
  ctx.fillStyle = '#f2ede8';
  ctx.fillRect(0, 0, size, size);

  // Subtle scleral warmth near edges
  const scleraGrad = ctx.createRadialGradient(size / 2, size / 2, 34, size / 2, size / 2, 128);
  scleraGrad.addColorStop(0, 'rgba(244,240,236,0)');
  scleraGrad.addColorStop(0.85, 'rgba(218,195,188,0.18)');
  scleraGrad.addColorStop(1, 'rgba(185,140,132,0.38)');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const irisR = 40;

  // Dark limbal ring + deep dark-brown iris
  const irisGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, irisR);
  irisGrad.addColorStop(0, '#120905');
  irisGrad.addColorStop(0.35, '#2d180e');
  irisGrad.addColorStop(0.78, '#462616');
  irisGrad.addColorStop(0.95, '#190c06');
  irisGrad.addColorStop(1, '#0e0704');
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Radial iris fibers
  for (let a = 0; a < 90; a++) {
    const angle = (a / 90) * Math.PI * 2;
    ctx.strokeStyle = a % 2 === 0 ? 'rgba(98, 58, 32, 0.35)' : 'rgba(20, 10, 5, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * 14, cy + Math.sin(angle) * 14);
    ctx.lineTo(cx + Math.cos(angle) * (irisR - 3), cy + Math.sin(angle) * (irisR - 3));
    ctx.stroke();
  }

  // Crisp black pupil
  ctx.fillStyle = '#050507';
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.fill();

  // Natural corneal catchlight highlight
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(cx + 11, cy - 11, 5.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFabricTexture(
  baseHex: string,
  weaveHex: string,
  scale = 4,
  isDenim = false
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  const step = isDenim ? 4 : 3;
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const diag = isDenim ? ((x + y) % 8 === 0) : ((x + y) % 6 === 0);
      if (diag) {
        ctx.fillStyle = weaveHex;
        ctx.globalAlpha = 0.16;
        ctx.fillRect(x, y, step - 1, step - 1);
        bctx.fillStyle = '#a4a4a4';
        bctx.fillRect(x, y, step - 1, step - 1);
      } else {
        bctx.fillStyle = '#6c6c6c';
        bctx.fillRect(x, y, 1, 1);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Subtle organic fabric mottling
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(Math.random() * size, Math.random() * size, 8, 8);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(scale, scale);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(scale, scale);

  return { map, bumpMap };
}

function createHairTexture(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#141214';
  ctx.fillRect(0, 0, size, size);

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1800; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 10 + Math.random() * 24;
    const tilt = (Math.random() - 0.5) * 6;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(46,42,45,0.45)' : 'rgba(10,9,11,0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tilt, y + len);
    ctx.stroke();

    bctx.strokeStyle = i % 2 === 0 ? '#a8a8a8' : '#3a3a3a';
    bctx.lineWidth = 1.2;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x + tilt, y + len);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 3);

  return { map, bumpMap };
}

// ---------- ANATOMICAL SKINNED MESH LOFTING HELPERS ----------

interface RingSpec {
  y: number;
  rx: number;
  rz: number;
  offsetZ?: number;
  offsetX?: number;
  /** Optional subtle pectoral/shoulder/fold modulation */
  foldAmp?: number;
  boneIndices: [number, number, number, number];
  boneWeights: [number, number, number, number];
}

function buildSkinnedTubeFromRings(
  rings: RingSpec[],
  radialSegments: number,
  capBottom = false,
  capTop = false
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];

  const cols = radialSegments + 1;

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const v = r / Math.max(1, rings.length - 1);
    const ox = ring.offsetX ?? 0;
    const oz = ring.offsetZ ?? 0;
    const fold = ring.foldAmp ?? 0;

    for (let s = 0; s <= radialSegments; s++) {
      const u = s / radialSegments;
      const theta = u * Math.PI * 2;
      const crease = fold !== 0 ? 1 + fold * Math.sin(theta * 5 + r * 0.85) : 1;
      const x = ox + Math.cos(theta) * ring.rx * crease;
      const z = oz + Math.sin(theta) * ring.rz * crease;

      positions.push(x, ring.y, z);
      uvs.push(u, v);
      skinIndices.push(
        ring.boneIndices[0],
        ring.boneIndices[1],
        ring.boneIndices[2],
        ring.boneIndices[3]
      );
      skinWeights.push(
        ring.boneWeights[0],
        ring.boneWeights[1],
        ring.boneWeights[2],
        ring.boneWeights[3]
      );
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capBottom && rings.length > 0) {
    const r0 = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(r0.offsetX ?? 0, r0.y, r0.offsetZ ?? 0);
    uvs.push(0.5, 0);
    skinIndices.push(...r0.boneIndices);
    skinWeights.push(...r0.boneWeights);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capTop && rings.length > 0) {
    const rN = rings[rings.length - 1];
    const baseIdx = (rings.length - 1) * cols;
    const centerIdx = positions.length / 3;
    positions.push(rN.offsetX ?? 0, rN.y, rN.offsetZ ?? 0);
    uvs.push(0.5, 1);
    skinIndices.push(...rN.boneIndices);
    skinWeights.push(...rN.boneWeights);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(centerIdx, baseIdx + s + 1, baseIdx + s);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSkinnedArmSleeve(
  side: 1 | -1, // +1 = left (+X), -1 = right (-X)
  shoulderPos: THREE.Vector3,
  elbowPos: THREE.Vector3,
  wristPos: THREE.Vector3,
  upperBoneIdx: number,
  forearmBoneIdx: number,
  shoulderBoneIdx: number,
  upperRadius: number,
  elbowRadius: number,
  cuffRadius: number,
  sleeveStopRatio = 0.78
): THREE.BufferGeometry {
  // Build rings along X from shoulderPos -> elbowPos -> forearm stop
  const steps = 16;
  const rings: RingSpec[] = [];
  const radial = 20;

  const positions: number[] = [];
  const uvs: number[] = [];
  const skinIndices: number[] = [];
  const skinWeights: number[] = [];
  const indices: number[] = [];
  const cols = radial + 1;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let center: THREE.Vector3;
    let radius: number;
    let b0 = upperBoneIdx;
    let b1 = forearmBoneIdx;
    let w0 = 1;
    let w1 = 0;

    if (t <= 0.52) {
      const lt = t / 0.52;
      center = new THREE.Vector3().lerpVectors(shoulderPos, elbowPos, lt);
      // Deltoid cap at shoulder -> bicep swell -> elbow taper
      const deltoid = Math.sin(lt * Math.PI) * 0.008;
      radius = THREE.MathUtils.lerp(upperRadius, elbowRadius, lt) + deltoid;
      if (lt < 0.25) {
        const blend = lt / 0.25;
        b0 = shoulderBoneIdx;
        b1 = upperBoneIdx;
        w0 = 1 - blend * 0.85;
        w1 = blend * 0.85;
      } else if (lt > 0.72) {
        const blend = ((lt - 0.72) / 0.28) * 0.5;
        b0 = upperBoneIdx;
        b1 = forearmBoneIdx;
        w0 = 1 - blend;
        w1 = blend;
      }
    } else {
      const lt = ((t - 0.52) / 0.48) * sleeveStopRatio;
      center = new THREE.Vector3().lerpVectors(elbowPos, wristPos, lt);
      radius = THREE.MathUtils.lerp(elbowRadius, cuffRadius, lt / sleeveStopRatio);
      if (lt < 0.28) {
        const blend = lt / 0.28;
        b0 = upperBoneIdx;
        b1 = forearmBoneIdx;
        w0 = 0.5 * (1 - blend);
        w1 = 1 - w0;
      } else {
        b0 = forearmBoneIdx;
        b1 = forearmBoneIdx;
        w0 = 1;
        w1 = 0;
      }
    }

    // Subtle fabric fold around elbow crease
    const fold = Math.exp(-Math.pow((t - 0.52) / 0.14, 2)) * 0.045;
    for (let s = 0; s <= radial; s++) {
      const u = s / radial;
      const theta = u * Math.PI * 2;
      const crease = 1 + fold * Math.cos(theta * 3);
      const y = center.y + Math.cos(theta) * radius * crease;
      const z = center.z + Math.sin(theta) * radius * crease;
      const x = center.x + side * (Math.sin(theta * 2) * 0.002);

      positions.push(x, y, z);
      uvs.push(u, t);
      skinIndices.push(b0, b1, 0, 0);
      skinWeights.push(w0, w1, 0, 0);
    }
  }

  for (let r = 0; r < steps; r++) {
    for (let s = 0; s < radial; s++) {
      const a = r * cols + s;
      const b = a + 1;
      const c = (r + 1) * cols + s;
      const d = c + 1;
      indices.push(a, side > 0 ? b : c, side > 0 ? c : b);
      indices.push(b, side > 0 ? d : c, side > 0 ? c : d);
    }
  }

  void rings; // unused local helper ref guard
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildSkinnedTrouserLeg(
  side: 1 | -1, // +1 left, -1 right
  hipX: number,
  hipY: number,
  kneeY: number,
  ankleY: number,
  hipsIdx: number,
  thighIdx: number,
  shinIdx: number
): THREE.BufferGeometry {
  const rings: RingSpec[] = [];
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = THREE.MathUtils.lerp(hipY + 0.04, ankleY + 0.04, t);
    // Natural thigh -> knee -> calf -> tapered cuff silhouette
    let rx = 0.095;
    let rz = 0.1;
    if (y >= kneeY) {
      const lt = (hipY + 0.04 - y) / Math.max(0.05, hipY + 0.04 - kneeY);
      rx = THREE.MathUtils.lerp(0.102, 0.072, lt);
      rz = THREE.MathUtils.lerp(0.108, 0.075, lt);
    } else {
      const lt = (kneeY - y) / Math.max(0.05, kneeY - (ankleY + 0.04));
      const calf = Math.sin(Math.min(1, lt * 1.4) * Math.PI) * 0.011;
      rx = THREE.MathUtils.lerp(0.072, 0.058, lt) + calf * 0.6;
      rz = THREE.MathUtils.lerp(0.075, 0.06, lt) + calf;
    }

    let b0 = thighIdx;
    let b1 = shinIdx;
    let w0 = 1;
    let w1 = 0;

    if (y > hipY - 0.05) {
      const hb = (y - (hipY - 0.05)) / 0.09;
      b0 = hipsIdx;
      b1 = thighIdx;
      w0 = THREE.MathUtils.clamp(hb * 0.6, 0, 0.65);
      w1 = 1 - w0;
    } else if (Math.abs(y - kneeY) < 0.065) {
      const kb = (kneeY + 0.065 - y) / 0.13;
      b0 = thighIdx;
      b1 = shinIdx;
      w1 = THREE.MathUtils.clamp(kb, 0, 1);
      w0 = 1 - w1;
    } else if (y < kneeY) {
      b0 = shinIdx;
      b1 = shinIdx;
      w0 = 1;
      w1 = 0;
    }

    rings.push({
      y,
      rx,
      rz,
      offsetX: hipX * THREE.MathUtils.lerp(0.95, 1.0, t) + side * 0.002,
      offsetZ: y < kneeY ? -0.008 * ((kneeY - y) / 0.42) : 0.005,
      foldAmp: Math.exp(-Math.pow((y - kneeY) / 0.07, 2)) * 0.035,
      boneIndices: [b0, b1, 0, 0],
      boneWeights: [w0, w1, 0, 0],
    });
  }

  return buildSkinnedTubeFromRings(rings, 22, false, false);
}

// ---------- REALISTIC HUMAN HEAD & FACE BUILDER ----------

function buildRealisticHeadGroup(
  skinMat: THREE.MeshPhysicalMaterial,
  hairMat: THREE.MeshStandardMaterial,
  irisTex: THREE.CanvasTexture,
  trackDisposable: <T extends { dispose: () => void }>(res: T) => T
): {
  headGroup: THREE.Group;
  leftEyelid: THREE.Group;
  rightEyelid: THREE.Group;
  sunglasses: THREE.Group;
  jawGroup: THREE.Group;
} {
  const headGroup = new THREE.Group();
  headGroup.name = 'RealisticHeadGroup';

  // 1. Cranium + Sculpted Face Mesh (custom deformed sphere for natural human jawline, cheekbones, brow)
  const headGeo = trackDisposable(new THREE.SphereGeometry(0.104, 42, 34));
  const posAttr = headGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    let x = posAttr.getX(i);
    let y = posAttr.getY(i);
    let z = posAttr.getZ(i);

    // Elongate skull vertically & front-to-back like real adult male proportions
    y *= 1.19;
    z *= 1.09;
    x *= 0.90;

    // Slight taper below cheekbones toward defined chin & jawline
    if (y < 0.0) {
      const jawFactor = THREE.MathUtils.clamp(-y / 0.125, 0, 1);
      const taper = 1 - jawFactor * 0.34;
      x *= taper;
      // Bring chin slightly forward, keep under-jaw tucked back
      if (z > 0) {
        z += jawFactor * 0.014 - jawFactor * jawFactor * 0.012;
      } else {
        z *= 1 - jawFactor * 0.25;
      }
    }

    // Cheekbone fullness (subtle zygomatic arch)
    if (y > -0.025 && y < 0.028 && z > 0.03) {
      const cheekBell = Math.exp(-Math.pow((y - 0.002) / 0.025, 2));
      x *= 1 + cheekBell * 0.055;
      z += cheekBell * 0.006;
    }

    // Brow ridge & subtle orbital recess
    if (y > 0.008 && y < 0.048 && z > 0.05) {
      const brow = Math.exp(-Math.pow((y - 0.036) / 0.013, 2));
      z += brow * 0.006;
      const eyeSocket = Math.exp(-Math.pow((y - 0.017) / 0.012, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.033) / 0.018, 2));
      z -= eyeSocket * 0.008;
    }

    posAttr.setXYZ(i, x, y + 0.095, z + 0.006);
  }
  headGeo.computeVertexNormals();

  const craniumMesh = new THREE.Mesh(headGeo, skinMat);
  craniumMesh.castShadow = true;
  craniumMesh.receiveShadow = true;
  headGroup.add(craniumMesh);

  // 2. Sculpted Jaw / Chin accent
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, 0.042, 0.018);
  headGroup.add(jawGroup);

  const chinGeo = trackDisposable(new THREE.SphereGeometry(0.034, 24, 18));
  chinGeo.scale(1.18, 0.85, 1.05);
  const chinMesh = new THREE.Mesh(chinGeo, skinMat);
  chinMesh.position.set(0, -0.026, 0.058);
  chinMesh.castShadow = true;
  jawGroup.add(chinMesh);

  // 3. Natural Nose Bridge, Tip & Nostrils
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, 0.092, 0.098);
  headGroup.add(noseGroup);

  const bridgeGeo = trackDisposable(new THREE.CapsuleGeometry(0.0095, 0.032, 8, 14));
  const bridge = new THREE.Mesh(bridgeGeo, skinMat);
  bridge.rotation.x = -0.26;
  bridge.position.set(0, 0.002, 0.004);
  bridge.castShadow = true;
  noseGroup.add(bridge);

  const tipGeo = trackDisposable(new THREE.SphereGeometry(0.0125, 18, 14));
  tipGeo.scale(1.05, 0.88, 1.05);
  const tip = new THREE.Mesh(tipGeo, skinMat);
  tip.position.set(0, -0.014, 0.012);
  noseGroup.add(tip);

  const wingGeo = trackDisposable(new THREE.SphereGeometry(0.0085, 14, 12));
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(wingGeo, skinMat);
    wing.position.set(s * 0.011, -0.016, 0.004);
    noseGroup.add(wing);
  }

  // 4. Natural Lips (warmer darker tone matching natural complexion)
  const lipMat = trackDisposable(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#4d2720'),
      roughness: 0.42,
      metalness: 0.0,
      sheen: 0.25,
      sheenColor: new THREE.Color('#6f3a2e'),
    })
  );
  const upperLipGeo = trackDisposable(new THREE.CapsuleGeometry(0.0052, 0.028, 8, 12));
  upperLipGeo.rotateZ(Math.PI / 2);
  const upperLip = new THREE.Mesh(upperLipGeo, lipMat);
  upperLip.position.set(0, 0.050, 0.097);
  upperLip.scale.set(1, 0.85, 0.85);
  headGroup.add(upperLip);

  const lowerLipGeo = trackDisposable(new THREE.CapsuleGeometry(0.0058, 0.025, 8, 12));
  lowerLipGeo.rotateZ(Math.PI / 2);
  const lowerLip = new THREE.Mesh(lowerLipGeo, lipMat);
  lowerLip.position.set(0, 0.001, 0.077);
  lowerLip.scale.set(1, 0.92, 0.9);
  jawGroup.add(lowerLip);

  // 5. Realistic Eyes + Cornea Sheen + Eyelids
  const eyeMat = trackDisposable(
    new THREE.MeshPhysicalMaterial({
      map: irisTex,
      roughness: 0.08,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
    })
  );
  const eyeGeo = trackDisposable(new THREE.SphereGeometry(0.0135, 24, 20));
  // Rotate so front pole UVs center iris cleanly along +Z
  eyeGeo.rotateY(-Math.PI / 2);

  const createEyeAssembly = (side: -1 | 1): THREE.Group => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.033, 0.106, 0.085);

    const eyeball = new THREE.Mesh(eyeGeo, eyeMat);
    eyeball.rotation.y = side * -0.05;
    socket.add(eyeball);

    // Upper & lower eyelid shell for natural blinking
    const lidPivot = new THREE.Group();
    const lidGeo = trackDisposable(
      new THREE.SphereGeometry(0.0148, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.44)
    );
    const lidMesh = new THREE.Mesh(lidGeo, skinMat);
    lidMesh.rotation.x = -0.35; // Resting open upper lid
    lidPivot.add(lidMesh);
    socket.add(lidPivot);

    // Eyebrow ridge hairs
    const browGeo = trackDisposable(new THREE.CapsuleGeometry(0.0038, 0.029, 6, 10));
    browGeo.rotateZ(Math.PI / 2 + side * -0.09);
    const brow = new THREE.Mesh(browGeo, hairMat);
    brow.position.set(side * 0.002, 0.020, 0.011);
    brow.scale.set(1, 0.72, 0.85);
    socket.add(brow);

    headGroup.add(socket);
    return lidPivot;
  };

  const leftEyelid = createEyeAssembly(1);
  const rightEyelid = createEyeAssembly(-1);

  // 6. Sculpted Realistic Ears
  const earGeo = trackDisposable(new THREE.SphereGeometry(0.018, 16, 14));
  earGeo.scale(0.36, 1.25, 0.72);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(s * 0.091, 0.094, -0.003);
    ear.rotation.y = s * -0.22;
    ear.rotation.z = s * -0.08;
    headGroup.add(ear);
  }

  // 7. Natural Textured Short-Sides / Cropped Crown Dark Hairstyle
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  // Fitted back/side fade base cap
  const baseHairGeo = trackDisposable(
    new THREE.SphereGeometry(0.108, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.62)
  );
  baseHairGeo.scale(0.93, 1.18, 1.11);
  const baseHair = new THREE.Mesh(baseHairGeo, hairMat);
  baseHair.position.set(0, 0.105, -0.002);
  baseHair.rotation.x = -0.32;
  baseHair.castShadow = true;
  hairGroup.add(baseHair);

  // Crown & natural textured tousled volume (soft organic hair locks, non-cartoon)
  const lockSpecs: [number, number, number, number, number, number, number][] = [
    [0, 0.214, 0.022, 0.056, 0.036, 0.072, 0.1],
    [-0.032, 0.208, 0.034, 0.044, 0.03, 0.058, -0.22],
    [0.032, 0.208, 0.034, 0.044, 0.03, 0.058, 0.22],
    [-0.052, 0.194, 0.012, 0.036, 0.028, 0.062, -0.34],
    [0.052, 0.194, 0.012, 0.036, 0.028, 0.062, 0.34],
    [0, 0.198, -0.032, 0.064, 0.036, 0.064, 0],
    [-0.018, 0.194, 0.066, 0.036, 0.022, 0.042, -0.15],
    [0.022, 0.193, 0.064, 0.034, 0.021, 0.04, 0.18],
    [-0.046, 0.178, 0.048, 0.026, 0.019, 0.034, -0.3],
    [0.046, 0.178, 0.048, 0.026, 0.019, 0.034, 0.3],
  ];

  for (const [lx, ly, lz, sx, sy, sz, rotZ] of lockSpecs) {
    const lockGeo = trackDisposable(new THREE.SphereGeometry(1, 18, 14));
    lockGeo.scale(sx, sy, sz);
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(lx, ly, lz);
    lock.rotation.z = rotZ;
    lock.rotation.x = 0.22;
    lock.castShadow = true;
    hairGroup.add(lock);
  }

  // Sideburns fade
  const sbGeo = trackDisposable(new THREE.BoxGeometry(0.008, 0.038, 0.018));
  for (const s of [-1, 1]) {
    const sb = new THREE.Mesh(sbGeo, hairMat);
    sb.position.set(s * 0.085, 0.118, 0.022);
    sb.rotation.y = s * -0.15;
    hairGroup.add(sb);
  }

  // 8. Optional Signature Sleek Sunglasses (toggleable)
  const sunglasses = new THREE.Group();
  sunglasses.position.set(0, 0.106, 0.098);
  sunglasses.visible = false;

  const frameMat = trackDisposable(
    new THREE.MeshStandardMaterial({
      color: '#d4d8df',
      metalness: 0.85,
      roughness: 0.22,
    })
  );
  const lensMat = trackDisposable(
    new THREE.MeshPhysicalMaterial({
      color: '#11151d',
      roughness: 0.06,
      metalness: 0.2,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.86,
    })
  );

  const lensGeo = trackDisposable(new THREE.BoxGeometry(0.038, 0.026, 0.003));
  const rimGeo = trackDisposable(new THREE.BoxGeometry(0.042, 0.030, 0.0035));
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(rimGeo, frameMat);
    rim.position.set(s * 0.033, 0, 0.008);
    sunglasses.add(rim);

    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(s * 0.033, 0, 0.009);
    sunglasses.add(lens);

    const templeGeo = trackDisposable(new THREE.BoxGeometry(0.003, 0.0035, 0.095));
    const temple = new THREE.Mesh(templeGeo, frameMat);
    temple.position.set(s * 0.062, 0.004, -0.036);
    temple.rotation.y = s * 0.18;
    sunglasses.add(temple);
  }
  const noseBridge = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.024, 0.0035, 0.003)),
    frameMat
  );
  noseBridge.position.set(0, 0.006, 0.009);
  sunglasses.add(noseBridge);
  headGroup.add(sunglasses);

  return { headGroup, leftEyelid, rightEyelid, sunglasses, jawGroup };
}

// ---------- ANATOMICAL HAND & SNEAKER BUILDERS ----------

function buildArticulatedHand(
  side: 1 | -1,
  skinMat: THREE.MeshPhysicalMaterial,
  trackDisposable: <T extends { dispose: () => void }>(res: T) => T
): THREE.Group {
  const hand = new THREE.Group();
  const palmGeo = trackDisposable(new THREE.BoxGeometry(0.064, 0.022, 0.072));
  const palm = new THREE.Mesh(palmGeo, skinMat);
  palm.position.set(side * 0.036, 0, 0);
  palm.castShadow = true;
  hand.add(palm);

  // Thumb
  const thumbGeo = trackDisposable(new THREE.CapsuleGeometry(0.0085, 0.034, 6, 10));
  const thumb = new THREE.Mesh(thumbGeo, skinMat);
  thumb.position.set(side * 0.032, -0.004, 0.042);
  thumb.rotation.x = 0.65;
  thumb.rotation.z = side * -0.45;
  hand.add(thumb);

  // Four natural fingers (slight relaxed curve)
  const fingerLengths = [0.056, 0.062, 0.057, 0.044];
  const fingerZ = [0.022, 0.007, -0.008, -0.023];
  for (let f = 0; f < 4; f++) {
    const fGeo = trackDisposable(new THREE.CapsuleGeometry(0.0068, fingerLengths[f], 6, 10));
    fGeo.rotateZ(Math.PI / 2);
    const finger = new THREE.Mesh(fGeo, skinMat);
    finger.position.set(side * (0.072 + fingerLengths[f] * 0.45), -0.004, fingerZ[f]);
    finger.rotation.z = side * -0.14;
    finger.castShadow = true;
    hand.add(finger);
  }

  return hand;
}

function buildRealisticSneaker(
  trackDisposable: <T extends { dispose: () => void }>(res: T) => T
): THREE.Group {
  const shoe = new THREE.Group();
  const upperMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.72, metalness: 0.05 })
  );
  const soleMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: '#eceef2', roughness: 0.6, metalness: 0.0 })
  );
  const accentMat = trackDisposable(
    new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.45, metalness: 0.1 })
  );

  // Sole
  const soleGeo = trackDisposable(new THREE.BoxGeometry(0.092, 0.028, 0.238));
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.set(0, -0.052, 0.052);
  sole.castShadow = true;
  sole.receiveShadow = true;
  shoe.add(sole);

  // Upper body
  const bodyGeo = trackDisposable(new THREE.CapsuleGeometry(0.044, 0.14, 10, 14));
  bodyGeo.rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, upperMat);
  body.scale.set(1.0, 0.72, 1.0);
  body.position.set(0, -0.025, 0.055);
  body.castShadow = true;
  shoe.add(body);

  // Heel collar & lace tab
  const collarGeo = trackDisposable(new THREE.CylinderGeometry(0.044, 0.047, 0.058, 16));
  const collar = new THREE.Mesh(collarGeo, upperMat);
  collar.position.set(0, -0.012, -0.004);
  shoe.add(collar);

  const trim = new THREE.Mesh(
    trackDisposable(new THREE.BoxGeometry(0.094, 0.008, 0.07)),
    accentMat
  );
  trim.position.set(0, -0.036, 0.02);
  shoe.add(trim);

  return shoe;
}

// ---------- MAIN REALISTIC 3D BOY CHARACTER FACTORY ----------

export function createRealisticBoyRig(): RealisticBoyRig {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(res: T): T => {
    disposables.push(res);
    return res;
  };

  const root = new THREE.Group();
  root.name = 'RealisticBoyRoot';

  // ---------- 1. HIERARCHICAL HUMAN SKELETON (~1.75m Natural Male Proportions) ----------
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 0.94, 0);

  const spine = new THREE.Bone();
  spine.name = 'Spine';
  spine.position.set(0, 0.14, 0);
  hips.add(spine);

  const chest = new THREE.Bone();
  chest.name = 'Chest';
  chest.position.set(0, 0.21, 0);
  spine.add(chest);

  const neck = new THREE.Bone();
  neck.name = 'Neck';
  neck.position.set(0, 0.20, 0);
  chest.add(neck);

  const head = new THREE.Bone();
  head.name = 'Head';
  head.position.set(0, 0.09, 0.008);
  neck.add(head);

  // Arms (T-pose / natural relaxed A-pose rest reference)
  const leftShoulder = new THREE.Bone();
  leftShoulder.name = 'LeftShoulder';
  leftShoulder.position.set(0.065, 0.155, -0.005);
  chest.add(leftShoulder);

  const leftUpperArm = new THREE.Bone();
  leftUpperArm.name = 'LeftUpperArm';
  leftUpperArm.position.set(0.125, 0.0, 0);
  leftShoulder.add(leftUpperArm);

  const leftForearm = new THREE.Bone();
  leftForearm.name = 'LeftForearm';
  leftForearm.position.set(0.275, 0, 0);
  leftUpperArm.add(leftForearm);

  const leftHand = new THREE.Bone();
  leftHand.name = 'LeftHand';
  leftHand.position.set(0.245, 0, 0);
  leftForearm.add(leftHand);

  const rightShoulder = new THREE.Bone();
  rightShoulder.name = 'RightShoulder';
  rightShoulder.position.set(-0.065, 0.155, -0.005);
  chest.add(rightShoulder);

  const rightUpperArm = new THREE.Bone();
  rightUpperArm.name = 'RightUpperArm';
  rightUpperArm.position.set(-0.125, 0.0, 0);
  rightShoulder.add(rightUpperArm);

  const rightForearm = new THREE.Bone();
  rightForearm.name = 'RightForearm';
  rightForearm.position.set(-0.275, 0, 0);
  rightUpperArm.add(rightForearm);

  const rightHand = new THREE.Bone();
  rightHand.name = 'RightHand';
  rightHand.position.set(-0.245, 0, 0);
  rightForearm.add(rightHand);

  // Legs
  const leftThigh = new THREE.Bone();
  leftThigh.name = 'LeftThigh';
  leftThigh.position.set(0.098, -0.04, 0);
  hips.add(leftThigh);

  const leftShin = new THREE.Bone();
  leftShin.name = 'LeftShin';
  leftShin.position.set(0, -0.43, 0);
  leftThigh.add(leftShin);

  const leftFoot = new THREE.Bone();
  leftFoot.name = 'LeftFoot';
  leftFoot.position.set(0, -0.40, 0);
  leftShin.add(leftFoot);

  const rightThigh = new THREE.Bone();
  rightThigh.name = 'RightThigh';
  rightThigh.position.set(-0.098, -0.04, 0);
  hips.add(rightThigh);

  const rightShin = new THREE.Bone();
  rightShin.name = 'RightShin';
  rightShin.position.set(0, -0.43, 0);
  rightThigh.add(rightShin);

  const rightFoot = new THREE.Bone();
  rightFoot.name = 'RightFoot';
  rightFoot.position.set(0, -0.40, 0);
  rightShin.add(rightFoot);

  const bonesList: THREE.Bone[] = [
    hips, // 0
    spine, // 1
    chest, // 2
    neck, // 3
    head, // 4
    leftShoulder, // 5
    leftUpperArm, // 6
    leftForearm, // 7
    leftHand, // 8
    rightShoulder, // 9
    rightUpperArm, // 10
    rightForearm, // 11
    rightHand, // 12
    leftThigh, // 13
    leftShin, // 14
    leftFoot, // 15
    rightThigh, // 16
    rightShin, // 17
    rightFoot, // 18
  ];

  const bones: RealisticBoyBones = {
    hips,
    spine,
    chest,
    neck,
    head,
    leftShoulder,
    leftUpperArm,
    leftForearm,
    leftHand,
    rightShoulder,
    rightUpperArm,
    rightForearm,
    rightHand,
    leftThigh,
    leftShin,
    leftFoot,
    rightThigh,
    rightShin,
    rightFoot,
  };

  root.add(hips);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(bonesList);

  // ---------- 2. REALISTIC PBR MATERIALS ----------
  const skinTex = createSkinTextures();
  track(skinTex.map);
  track(skinTex.roughnessMap);

  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      map: skinTex.map,
      roughnessMap: skinTex.roughnessMap,
      roughness: 0.62,
      metalness: 0.0,
      sheen: 0.35,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#8f4c2f'),
      reflectivity: 0.28,
    })
  );

  // Realistic tailored stone-slate cotton-oxford overshirt
  const shirtTex = createFabricTexture('#cbd5e1', '#94a3b8', 6, false);
  track(shirtTex.map);
  track(shirtTex.bumpMap);
  const shirtMat = track(
    new THREE.MeshStandardMaterial({
      map: shirtTex.map,
      bumpMap: shirtTex.bumpMap,
      bumpScale: 0.0025,
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  // Dark charcoal tailored chinos/denim
  const pantsTex = createFabricTexture('#1e2430', '#0f172a', 5, true);
  track(pantsTex.map);
  track(pantsTex.bumpMap);
  const pantsMat = track(
    new THREE.MeshStandardMaterial({
      map: pantsTex.map,
      bumpMap: pantsTex.bumpMap,
      bumpScale: 0.0035,
      roughness: 0.88,
      metalness: 0.02,
    })
  );

  const hairTex = createHairTexture();
  track(hairTex.map);
  track(hairTex.bumpMap);
  const hairMat = track(
    new THREE.MeshStandardMaterial({
      map: hairTex.map,
      bumpMap: hairTex.bumpMap,
      bumpScale: 0.004,
      roughness: 0.72,
      metalness: 0.05,
    })
  );

  const irisTex = track(createIrisTexture());

  // ---------- 3. SKINNED MESH BODY SHELLS (SEAMLESS JOINT DEFORMATION) ----------
  // Torso Shirt SkinnedMesh (Hips y=0.94 up to Chest y=1.48 in world T-pose)
  const torsoRings: RingSpec[] = [
    { y: 0.88, rx: 0.155, rz: 0.112, foldAmp: 0.02, boneIndices: [0, 1, 0, 0], boneWeights: [0.85, 0.15, 0, 0] },
    { y: 0.96, rx: 0.148, rz: 0.106, foldAmp: 0.025, boneIndices: [0, 1, 0, 0], boneWeights: [0.65, 0.35, 0, 0] },
    { y: 1.06, rx: 0.142, rz: 0.102, foldAmp: 0.02, boneIndices: [0, 1, 0, 0], boneWeights: [0.25, 0.75, 0, 0] },
    { y: 1.17, rx: 0.156, rz: 0.114, foldAmp: 0.018, boneIndices: [1, 2, 0, 0], boneWeights: [0.65, 0.35, 0, 0] },
    { y: 1.29, rx: 0.178, rz: 0.125, offsetZ: 0.006, foldAmp: 0.015, boneIndices: [1, 2, 0, 0], boneWeights: [0.2, 0.8, 0, 0] },
    { y: 1.40, rx: 0.190, rz: 0.118, offsetZ: 0.004, foldAmp: 0.01, boneIndices: [2, 5, 9, 0], boneWeights: [0.85, 0.075, 0.075, 0] },
    { y: 1.47, rx: 0.132, rz: 0.088, offsetZ: -0.004, boneIndices: [2, 3, 0, 0], boneWeights: [0.75, 0.25, 0, 0] },
    { y: 1.50, rx: 0.068, rz: 0.064, offsetZ: 0.002, boneIndices: [2, 3, 0, 0], boneWeights: [0.4, 0.6, 0, 0] },
  ];
  const torsoGeo = track(buildSkinnedTubeFromRings(torsoRings, 28, true, false));
  const torsoMesh = new THREE.SkinnedMesh(torsoGeo, shirtMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.bind(skeleton);
  root.add(torsoMesh);

  // Seamless Neck Skin SkinnedMesh (Chest top -> Head base)
  const neckRings: RingSpec[] = [
    { y: 1.45, rx: 0.064, rz: 0.062, boneIndices: [2, 3, 0, 0], boneWeights: [0.6, 0.4, 0, 0] },
    { y: 1.51, rx: 0.056, rz: 0.056, boneIndices: [3, 4, 0, 0], boneWeights: [0.85, 0.15, 0, 0] },
    { y: 1.57, rx: 0.054, rz: 0.055, offsetZ: 0.004, boneIndices: [3, 4, 0, 0], boneWeights: [0.35, 0.65, 0, 0] },
    { y: 1.62, rx: 0.056, rz: 0.058, offsetZ: 0.008, boneIndices: [4, 3, 0, 0], boneWeights: [0.9, 0.1, 0, 0] },
  ];
  const neckGeo = track(buildSkinnedTubeFromRings(neckRings, 20, false, false));
  const neckMesh = new THREE.SkinnedMesh(neckGeo, skinMat);
  neckMesh.castShadow = true;
  neckMesh.bind(skeleton);
  root.add(neckMesh);

  // Collar & Shirt Placket Accent attached cleanly to Chest
  const collarMat = track(
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.82 })
  );
  const collarGeo = track(new THREE.TorusGeometry(0.066, 0.011, 10, 24));
  collarGeo.rotateX(Math.PI / 2 - 0.18);
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.set(0, 0.20, 0.006);
  chest.add(collar);

  const placket = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.022, 0.28, 0.012)),
    collarMat
  );
  placket.position.set(0, 0.06, 0.118);
  chest.add(placket);

  // Sculpted Left & Right Arm Shirt Sleeves (continuous SkinnedMesh over shoulder & elbow!)
  const lShoulderW = new THREE.Vector3(0.18, 1.445, -0.005);
  const lElbowW = new THREE.Vector3(0.465, 1.445, -0.005);
  const lWristW = new THREE.Vector3(0.71, 1.445, -0.005);
  const lSleeveGeo = track(
    buildSkinnedArmSleeve(1, lShoulderW, lElbowW, lWristW, 6, 7, 5, 0.066, 0.052, 0.044, 0.86)
  );
  const lSleeve = new THREE.SkinnedMesh(lSleeveGeo, shirtMat);
  lSleeve.castShadow = true;
  lSleeve.bind(skeleton);
  root.add(lSleeve);

  const rShoulderW = new THREE.Vector3(-0.18, 1.445, -0.005);
  const rElbowW = new THREE.Vector3(-0.465, 1.445, -0.005);
  const rWristW = new THREE.Vector3(-0.71, 1.445, -0.005);
  const rSleeveGeo = track(
    buildSkinnedArmSleeve(-1, rShoulderW, rElbowW, rWristW, 10, 11, 9, 0.066, 0.052, 0.044, 0.86)
  );
  const rSleeve = new THREE.SkinnedMesh(rSleeveGeo, shirtMat);
  rSleeve.castShadow = true;
  rSleeve.bind(skeleton);
  root.add(rSleeve);

  // Exposed Forearm Wrists + Smartwatch on Left Wrist + Articulated Hands
  const wristSkinGeo = track(new THREE.CapsuleGeometry(0.031, 0.045, 8, 14));
  wristSkinGeo.rotateZ(Math.PI / 2);

  const lWristSkin = new THREE.Mesh(wristSkinGeo, skinMat);
  lWristSkin.position.set(0.215, 0, 0);
  leftForearm.add(lWristSkin);

  // Subtle dark smartwatch on left wrist
  const watchBand = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.036, 0.036, 0.022, 16)),
    track(new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.3 }))
  );
  watchBand.rotation.z = Math.PI / 2;
  watchBand.position.set(0.222, 0, 0);
  leftForearm.add(watchBand);

  const rWristSkin = new THREE.Mesh(wristSkinGeo, skinMat);
  rWristSkin.position.set(-0.215, 0, 0);
  rightForearm.add(rWristSkin);

  leftHand.add(buildArticulatedHand(1, skinMat, track));
  rightHand.add(buildArticulatedHand(-1, skinMat, track));

  // Pelvis & Tailored Trousers SkinnedMeshes (Hips -> Thigh -> Shin)
  const pelvisRings: RingSpec[] = [
    { y: 0.80, rx: 0.145, rz: 0.105, boneIndices: [0, 13, 16, 0], boneWeights: [0.6, 0.2, 0.2, 0] },
    { y: 0.88, rx: 0.158, rz: 0.114, boneIndices: [0, 1, 0, 0], boneWeights: [0.9, 0.1, 0, 0] },
    { y: 0.94, rx: 0.152, rz: 0.108, boneIndices: [0, 1, 0, 0], boneWeights: [0.85, 0.15, 0, 0] },
  ];
  const pelvisGeo = track(buildSkinnedTubeFromRings(pelvisRings, 24, true, false));
  const pelvisMesh = new THREE.SkinnedMesh(pelvisGeo, pantsMat);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  pelvisMesh.bind(skeleton);
  root.add(pelvisMesh);

  // Subtle Leather Belt attached to Hips
  const beltMat = track(
    new THREE.MeshStandardMaterial({ color: '#17120e', roughness: 0.45, metalness: 0.15 })
  );
  const belt = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.153, 0.155, 0.032, 24)),
    beltMat
  );
  belt.scale.set(1.0, 1.0, 0.72);
  belt.position.set(0, -0.02, 0);
  hips.add(belt);

  const lLegGeo = track(buildSkinnedTrouserLeg(1, 0.098, 0.90, 0.47, 0.07, 0, 13, 14));
  const lLegMesh = new THREE.SkinnedMesh(lLegGeo, pantsMat);
  lLegMesh.castShadow = true;
  lLegMesh.receiveShadow = true;
  lLegMesh.bind(skeleton);
  root.add(lLegMesh);

  const rLegGeo = track(buildSkinnedTrouserLeg(-1, -0.098, 0.90, 0.47, 0.07, 0, 16, 17));
  const rLegMesh = new THREE.SkinnedMesh(rLegGeo, pantsMat);
  rLegMesh.castShadow = true;
  rLegMesh.receiveShadow = true;
  rLegMesh.bind(skeleton);
  root.add(rLegMesh);

  // Sneakers on Feet
  leftFoot.add(buildRealisticSneaker(track));
  rightFoot.add(buildRealisticSneaker(track));

  // Realistic Sculpted Head
  const { headGroup, leftEyelid, rightEyelid, sunglasses, jawGroup } = buildRealisticHeadGroup(
    skinMat,
    hairMat,
    irisTex,
    track
  );
  head.add(headGroup);

  // ---------- 4. SET NATURAL RELAXED STANDING REST POSE & CACHE BIND REST STATES ----------
  // Keep geometry bound in T-pose, and apply natural relaxed arm pose during idle or compute bone dirs in rest T-pose!
  // Note: skeleton.calculateInverses() already happened cleanly when SkinnedMeshes bound in T-pose.
  // Let's cache the exact T-pose bone local quaternions and child offset vectors so the pose solver can drive ANY pose cleanly!
  root.updateMatrixWorld(true);

  const restLocalQuaternions = {} as Record<keyof RealisticBoyBones, THREE.Quaternion>;
  for (const key of Object.keys(bones) as (keyof RealisticBoyBones)[]) {
    restLocalQuaternions[key] = bones[key].quaternion.clone();
  }

  const restBoneDirs: Partial<Record<keyof RealisticBoyBones, THREE.Vector3>> = {
    spine: new THREE.Vector3(0, 1, 0),
    chest: new THREE.Vector3(0, 1, 0),
    neck: new THREE.Vector3(0, 1, 0),
    head: new THREE.Vector3(0, 1, 0),
    leftUpperArm: new THREE.Vector3(1, 0, 0),
    leftForearm: new THREE.Vector3(1, 0, 0),
    leftHand: new THREE.Vector3(1, 0, 0),
    rightUpperArm: new THREE.Vector3(-1, 0, 0),
    rightForearm: new THREE.Vector3(-1, 0, 0),
    rightHand: new THREE.Vector3(-1, 0, 0),
    leftThigh: new THREE.Vector3(0, -1, 0),
    leftShin: new THREE.Vector3(0, -1, 0),
    rightThigh: new THREE.Vector3(0, -1, 0),
    rightShin: new THREE.Vector3(0, -1, 0),
  };

  // Start in a natural relaxed A-pose rather than stiff T-pose
  leftUpperArm.rotation.z = -1.25;
  rightUpperArm.rotation.z = 1.25;
  leftForearm.rotation.y = 0.14;
  rightForearm.rotation.y = -0.14;

  // Natural blinking timer helper
  let nextBlinkAt = 2.4;
  let blinkAmount = 0;

  const updateProceduralIdle = (elapsedTime: number, posture: 'standing' | 'sitting') => {
    // Subtle natural breathing + micro weight-shift + blinking (used ONLY when paused/camera off!)
    const breath = Math.sin(elapsedTime * 1.45);
    const sway = Math.sin(elapsedTime * 0.65);

    const targetHipY = posture === 'sitting' ? 0.57 : 0.94;
    hips.position.y = THREE.MathUtils.lerp(hips.position.y, targetHipY + breath * 0.004, 0.08);
    hips.rotation.y = THREE.MathUtils.lerp(hips.rotation.y, sway * 0.03, 0.08);
    hips.rotation.x = THREE.MathUtils.lerp(hips.rotation.x, 0.0, 0.08);
    hips.rotation.z = THREE.MathUtils.lerp(hips.rotation.z, 0.0, 0.08);

    spine.rotation.set(0.02 + breath * 0.012, 0, sway * 0.015);
    chest.rotation.set(breath * 0.016, 0, -sway * 0.01);
    neck.rotation.set(-0.02, sway * 0.03, 0);
    head.rotation.set(Math.sin(elapsedTime * 0.5) * 0.025, Math.sin(elapsedTime * 0.4) * 0.04, 0);

    if (posture === 'sitting') {
      leftThigh.rotation.set(-1.42, 0.05, 0.04);
      rightThigh.rotation.set(-1.42, -0.05, -0.04);
      leftShin.rotation.set(1.42, 0, 0);
      rightShin.rotation.set(1.42, 0, 0);
      leftUpperArm.rotation.set(0.24, 0.28, -1.08);
      rightUpperArm.rotation.set(0.24, -0.28, 1.08);
      leftForearm.rotation.set(0, 0.62, 0.25);
      rightForearm.rotation.set(0, -0.62, -0.25);
    } else {
      leftThigh.rotation.set(0, 0, 0.02);
      rightThigh.rotation.set(0, 0, -0.02);
      leftShin.rotation.set(0, 0, 0);
      rightShin.rotation.set(0, 0, 0);
      leftUpperArm.rotation.set(0.04 + breath * 0.01, 0.08, -1.24 - breath * 0.015);
      rightUpperArm.rotation.set(0.04 + breath * 0.01, -0.08, 1.24 + breath * 0.015);
      leftForearm.rotation.set(0, 0.22, 0.05);
      rightForearm.rotation.set(0, -0.22, -0.05);
    }
    leftHand.rotation.set(0, 0, 0);
    rightHand.rotation.set(0, 0, 0);

    // Realistic blink
    if (elapsedTime >= nextBlinkAt) {
      blinkAmount = 1.0;
      nextBlinkAt = elapsedTime + 2.6 + Math.random() * 2.8;
    }
    blinkAmount = Math.max(0, blinkAmount - 0.14);
    const lidPitch = THREE.MathUtils.lerp(-0.35, 0.55, Math.sin(blinkAmount * Math.PI));
    leftEyelid.rotation.x = lidPitch;
    rightEyelid.rotation.x = lidPitch;
  };

  return {
    root,
    skeleton,
    bones,
    restLocalQuaternions,
    restBoneDirs,
    eyelids: { left: leftEyelid, right: rightEyelid },
    sunglasses,
    jaw: jawGroup,
    setSunglassesVisible: (visible: boolean) => {
      sunglasses.visible = visible;
    },
    updateProceduralIdle,
    dispose: () => {
      skeleton.dispose();
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
