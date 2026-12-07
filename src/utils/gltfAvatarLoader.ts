/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RealisticBoyBones, RealisticBoyRig } from './realisticBoyRig';

const BONE_ALIASES: Record<keyof RealisticBoyBones, string[]> = {
  hips: ['hips', 'mixamorig:hips', 'pelvis', 'root_hips'],
  spine: ['spine', 'mixamorig:spine', 'spine1'],
  chest: ['chest', 'spine2', 'upperchest', 'mixamorig:spine2', 'mixamorig:spine1'],
  neck: ['neck', 'mixamorig:neck'],
  head: ['head', 'mixamorig:head'],
  leftShoulder: ['leftshoulder', 'mixamorig:leftshoulder', 'clavicle_l', 'l_clavicle'],
  leftUpperArm: ['leftupperarm', 'leftarm', 'mixamorig:leftarm', 'upperarm_l', 'l_upperarm'],
  leftForearm: ['leftforearm', 'leftlowerarm', 'mixamorig:leftforearm', 'lowerarm_l', 'l_forearm'],
  leftHand: ['lefthand', 'mixamorig:lefthand', 'hand_l', 'l_hand'],
  rightShoulder: ['rightshoulder', 'mixamorig:rightshoulder', 'clavicle_r', 'r_clavicle'],
  rightUpperArm: ['rightupperarm', 'rightarm', 'mixamorig:rightarm', 'upperarm_r', 'r_upperarm'],
  rightForearm: ['rightforearm', 'rightlowerarm', 'mixamorig:rightforearm', 'lowerarm_r', 'r_forearm'],
  rightHand: ['righthand', 'mixamorig:righthand', 'hand_r', 'r_hand'],
  leftThigh: ['leftupleg', 'leftthigh', 'mixamorig:leftupleg', 'thigh_l', 'l_thigh'],
  leftShin: ['leftleg', 'leftshin', 'leftlowerleg', 'mixamorig:leftleg', 'calf_l', 'l_shin'],
  leftFoot: ['leftfoot', 'mixamorig:leftfoot', 'foot_l', 'l_foot'],
  rightThigh: ['rightupleg', 'rightthigh', 'mixamorig:rightupleg', 'thigh_r', 'r_thigh'],
  rightShin: ['rightleg', 'rightshin', 'rightlowerleg', 'mixamorig:rightleg', 'calf_r', 'r_shin'],
  rightFoot: ['rightfoot', 'mixamorig:rightfoot', 'foot_r', 'r_foot'],
};

function findMatchingBone(
  allBones: THREE.Bone[],
  aliases: string[],
  fallback?: THREE.Bone
): THREE.Bone {
  const lowerMap = allBones.map((b) => ({ bone: b, name: b.name.toLowerCase().replace(/[^a-z0-9:]/g, '') }));
  for (const alias of aliases) {
    const exact = lowerMap.find((entry) => entry.name === alias);
    if (exact) return exact.bone;
  }
  for (const alias of aliases) {
    const partial = lowerMap.find((entry) => entry.name.includes(alias));
    if (partial) return partial.bone;
  }
  return fallback ?? new THREE.Bone();
}

export async function loadCustomGlbBoyRig(file: File): Promise<RealisticBoyRig> {
  const loader = new GLTFLoader();
  const objectUrl = URL.createObjectURL(file);

  try {
    const gltf = await loader.loadAsync(objectUrl);
    const root = new THREE.Group();
    root.name = 'CustomGlbAvatarRoot';
    const sceneObj = gltf.scene;

    // Normalize character scale to ~1.75m height standing on y = 0
    sceneObj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(sceneObj);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.05) {
      const scale = 1.75 / size.y;
      sceneObj.scale.multiplyScalar(scale);
    }
    sceneObj.updateMatrixWorld(true);
    const normBox = new THREE.Box3().setFromObject(sceneObj);
    sceneObj.position.y -= normBox.min.y;
    root.add(sceneObj);

    const allBones: THREE.Bone[] = [];
    let primarySkeleton: THREE.Skeleton | null = null;
    sceneObj.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh && !primarySkeleton) {
        primarySkeleton = (obj as THREE.SkinnedMesh).skeleton;
      }
      if ((obj as THREE.Bone).isBone) {
        allBones.push(obj as THREE.Bone);
      }
    });

    if (allBones.length < 6) {
      throw new Error('Uploaded GLB model does not contain a humanoid bone skeleton.');
    }

    const fallbackHips = findMatchingBone(allBones, BONE_ALIASES.hips, allBones[0]);
    const bones: RealisticBoyBones = {
      hips: fallbackHips,
      spine: findMatchingBone(allBones, BONE_ALIASES.spine, fallbackHips),
      chest: findMatchingBone(allBones, BONE_ALIASES.chest, fallbackHips),
      neck: findMatchingBone(allBones, BONE_ALIASES.neck, fallbackHips),
      head: findMatchingBone(allBones, BONE_ALIASES.head, fallbackHips),
      leftShoulder: findMatchingBone(allBones, BONE_ALIASES.leftShoulder),
      leftUpperArm: findMatchingBone(allBones, BONE_ALIASES.leftUpperArm),
      leftForearm: findMatchingBone(allBones, BONE_ALIASES.leftForearm),
      leftHand: findMatchingBone(allBones, BONE_ALIASES.leftHand),
      rightShoulder: findMatchingBone(allBones, BONE_ALIASES.rightShoulder),
      rightUpperArm: findMatchingBone(allBones, BONE_ALIASES.rightUpperArm),
      rightForearm: findMatchingBone(allBones, BONE_ALIASES.rightForearm),
      rightHand: findMatchingBone(allBones, BONE_ALIASES.rightHand),
      leftThigh: findMatchingBone(allBones, BONE_ALIASES.leftThigh),
      leftShin: findMatchingBone(allBones, BONE_ALIASES.leftShin),
      leftFoot: findMatchingBone(allBones, BONE_ALIASES.leftFoot),
      rightThigh: findMatchingBone(allBones, BONE_ALIASES.rightThigh),
      rightShin: findMatchingBone(allBones, BONE_ALIASES.rightShin),
      rightFoot: findMatchingBone(allBones, BONE_ALIASES.rightFoot),
    };

    root.updateMatrixWorld(true);
    const computeChildDir = (parentBone: THREE.Bone, childBone: THREE.Bone, fallbackDir: THREE.Vector3) => {
      const pPos = new THREE.Vector3();
      const cPos = new THREE.Vector3();
      parentBone.getWorldPosition(pPos);
      childBone.getWorldPosition(cPos);
      const d = cPos.sub(pPos);
      if (d.lengthSq() < 1e-4) return fallbackDir.clone();
      return d.normalize();
    };

    const restLocalQuaternions = {} as Record<keyof RealisticBoyBones, THREE.Quaternion>;
    for (const k of Object.keys(bones) as (keyof RealisticBoyBones)[]) {
      restLocalQuaternions[k] = bones[k].quaternion.clone();
    }

    const restBoneDirs: Partial<Record<keyof RealisticBoyBones, THREE.Vector3>> = {
      spine: new THREE.Vector3(0, 1, 0),
      chest: new THREE.Vector3(0, 1, 0),
      neck: new THREE.Vector3(0, 1, 0),
      head: new THREE.Vector3(0, 1, 0),
      leftUpperArm: computeChildDir(bones.leftUpperArm, bones.leftForearm, new THREE.Vector3(1, 0, 0)),
      leftForearm: computeChildDir(bones.leftForearm, bones.leftHand, new THREE.Vector3(1, 0, 0)),
      leftHand: new THREE.Vector3(1, 0, 0),
      rightUpperArm: computeChildDir(bones.rightUpperArm, bones.rightForearm, new THREE.Vector3(-1, 0, 0)),
      rightForearm: computeChildDir(bones.rightForearm, bones.rightHand, new THREE.Vector3(-1, 0, 0)),
      rightHand: new THREE.Vector3(-1, 0, 0),
      leftThigh: computeChildDir(bones.leftThigh, bones.leftShin, new THREE.Vector3(0, -1, 0)),
      leftShin: computeChildDir(bones.leftShin, bones.leftFoot, new THREE.Vector3(0, -1, 0)),
      rightThigh: computeChildDir(bones.rightThigh, bones.rightShin, new THREE.Vector3(0, -1, 0)),
      rightShin: computeChildDir(bones.rightShin, bones.rightFoot, new THREE.Vector3(0, -1, 0)),
    };

    return {
      root,
      skeleton: primarySkeleton ?? new THREE.Skeleton(allBones),
      bones,
      restLocalQuaternions,
      restBoneDirs,
      eyelids: { left: null, right: null },
      sunglasses: null,
      jaw: null,
      setSunglassesVisible: () => {},
      updateProceduralIdle: (elapsedTime: number) => {
        bones.spine.rotation.x = Math.sin(elapsedTime * 1.4) * 0.015;
      },
      dispose: () => {
        sceneObj.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            if (!mat) continue;
            mat.dispose();
          }
        });
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
