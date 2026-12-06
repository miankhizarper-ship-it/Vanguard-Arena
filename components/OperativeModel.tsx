import {useFrame} from '@react-three/fiber';
import React, {forwardRef, useMemo, useRef} from 'react';
import * as THREE from 'three';
import {BUNDLE_MAP, SKIN_MAP} from '../constants';
import type {BundleId, SkinId, TeamSide, WeaponId} from '../types';

const skinTextureCache = new Map<SkinId, THREE.CanvasTexture>();

/** Creates and caches a procedural canvas texture for a 3D gun skin. */
function getGunSkinTexture(skinId: SkinId): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cached = skinTextureCache.get(skinId);
  if (cached) return cached;

  const skin = SKIN_MAP[skinId];
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = skin.primaryColor;
  ctx.fillRect(0, 0, size, size);

  if (skin.pattern === 'matte') {
    for (let i = 0; i < 1600; i++) {
      const x = (i * 53) % size;
      const y = (i * 97) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(x, y, 2, 2);
    }
  } else if (skin.pattern === 'gold_trim') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.accentColor;
    ctx.fillRect(0, 28, size, 18);
    ctx.fillRect(0, 186, size, 14);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    for (let i = -size; i < size * 2; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 64);
      ctx.lineTo(i + 48, 168);
      ctx.stroke();
    }
  } else if (skin.pattern === 'viper') {
    ctx.fillStyle = skin.secondaryColor;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = skin.primaryColor;
    for (let y = 0; y < size; y += 22) {
      for (let x = 0; x < size; x += 22) {
        const ox = (y / 22) % 2 === 0 ? 0 : 11;
        ctx.beginPath();
        ctx.moveTo(x + ox + 11, y);
        ctx.lineTo(x + ox + 21, y + 11);
        ctx.lineTo(x + ox + 11, y + 21);
        ctx.lineTo(x + ox + 1, y + 11);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = skin.accentColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(size, 128);
    ctx.stroke();
  } else if (skin.pattern === 'arctic_camo') {
    const rects = [
      [0, 0, 110, 80, '#f8fafc'],
      [90, 20, 120, 70, '#94a3b8'],
      [170, 0, 90, 90, '#38bdf8'],
      [20, 85, 130, 75, '#64748b'],
      [130, 95, 126, 85, '#f1f5f9'],
      [0, 160, 115, 96, '#cbd5e1'],
      [110, 175, 146, 81, '#0ea5e9'],
    ] as const;
    for (const [rx, ry, rw, rh, col] of rects) {
      ctx.fillStyle = col;
      ctx.fillRect(rx, ry, rw, rh);
    }
  } else if (skin.pattern === 'neon_grid') {
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#1e1b4b');
    grad.addColorStop(1, '#3b0764');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 4;
    for (let i = 0; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 3;
    for (let i = 0; i < size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 24, size);
      ctx.stroke();
    }
  } else if (skin.pattern === 'dragon_flame') {
    const grad = ctx.createLinearGradient(0, size, size, 0);
    grad.addColorStop(0, '#450a0a');
    grad.addColorStop(0.4, '#b91c1c');
    grad.addColorStop(0.72, '#ea580c');
    grad.addColorStop(1, '#fde047');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.ellipse(
        (i * 41) % size,
        (i * 67) % size,
        28,
        8,
        -0.5,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  skinTextureCache.set(skinId, tex);
  return tex;
}

export interface Weapon3DProps {
  weaponId: WeaponId;
  skinId: SkinId;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  muzzleFlash?: boolean;
}

/**
 * Detailed procedural 3D weapon authored facing -Z (muzzle towards -Z, stock towards +Z).
 */
export const Weapon3D = React.memo(function Weapon3D({
  weaponId,
  skinId,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  muzzleFlash = false,
}: Weapon3DProps) {
  const skin = SKIN_MAP[skinId] ?? SKIN_MAP.standard_matte;
  const skinTex = useMemo(() => getGunSkinTexture(skinId), [skinId]);

  const bodyMatProps = {
    color: skinTex ? '#ffffff' : skin.primaryColor,
    map: skinTex ?? undefined,
    metalness: skin.metalness,
    roughness: skin.roughness,
    emissive: skin.emissiveColor,
    emissiveIntensity: skin.emissiveIntensity * 0.45,
  };

  const accentMatProps = {
    color: skin.accentColor,
    metalness: Math.min(0.95, skin.metalness + 0.15),
    roughness: Math.max(0.15, skin.roughness - 0.15),
    emissive: skin.emissiveColor,
    emissiveIntensity: skin.emissiveIntensity * 0.85,
  };

  const darkMetalProps = {
    color: '#181c24',
    metalness: 0.78,
    roughness: 0.32,
  };

  const muzzleZ =
    weaponId === 'awm_apex' ? -0.95 : weaponId === 'vector_x9' ? -0.48 : -0.68;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      {weaponId === 'm4_vanguard' && (
        <>
          {/* Receiver */}
          <mesh position={[0, 0, 0]} castShadow>
            <boxGeometry args={[0.075, 0.11, 0.44]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
          {/* Handguard & Top Rail */}
          <mesh position={[0, 0.015, -0.32]} castShadow>
            <boxGeometry args={[0.068, 0.08, 0.28]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
          <mesh position={[0, 0.062, -0.14]}>
            <boxGeometry args={[0.032, 0.016, 0.56]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Barrel + Flash Hider */}
          <mesh position={[0, 0.018, -0.54]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.016, 0.018, 0.24, 10]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          <mesh position={[0, 0.018, -0.66]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.023, 0.02, 0.06, 8]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Tactical Stock */}
          <mesh position={[0, -0.01, 0.34]} castShadow>
            <boxGeometry args={[0.06, 0.12, 0.26]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* Curved Magazine */}
          <mesh position={[0, -0.14, -0.07]} rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.052, 0.2, 0.085]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Pistol Grip */}
          <mesh position={[0, -0.11, 0.14]} rotation={[-0.28, 0, 0]}>
            <boxGeometry args={[0.05, 0.14, 0.065]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* 2.5x ACOG Optic */}
          <mesh position={[0, 0.105, -0.04]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.024, 0.17, 12]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          <mesh position={[0, 0.105, -0.125]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.022, 0.022, 0.01, 10]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0ea5e9"
              emissiveIntensity={1.2}
            />
          </mesh>
        </>
      )}

      {weaponId === 'vector_x9' && (
        <>
          {/* Compact SMG Chassis */}
          <mesh position={[0, -0.01, -0.04]} castShadow>
            <boxGeometry args={[0.078, 0.135, 0.36]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
          {/* Side Accent Strips */}
          <mesh position={[0, 0.03, -0.05]}>
            <boxGeometry args={[0.084, 0.025, 0.32]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Integrated Suppressor Barrel */}
          <mesh position={[0, 0.02, -0.34]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.026, 0.026, 0.26, 12]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* Folding Skeleton Stock */}
          <mesh position={[0, 0.01, 0.25]}>
            <boxGeometry args={[0.045, 0.08, 0.22]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* High-Cap Angled SMG Magazine */}
          <mesh position={[0, -0.16, -0.12]} rotation={[0.24, 0, 0]} castShadow>
            <boxGeometry args={[0.042, 0.24, 0.06]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Grip */}
          <mesh position={[0, -0.11, 0.09]} rotation={[-0.25, 0, 0]}>
            <boxGeometry args={[0.048, 0.13, 0.06]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* 1.5x Reflex Holo Sight */}
          <mesh position={[0, 0.09, -0.04]}>
            <boxGeometry args={[0.056, 0.055, 0.08]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          <mesh position={[0, 0.095, -0.04]}>
            <boxGeometry args={[0.032, 0.028, 0.01]} />
            <meshStandardMaterial
              color="#fb7185"
              emissive="#f43f5e"
              emissiveIntensity={1.5}
              transparent
              opacity={0.85}
            />
          </mesh>
        </>
      )}

      {weaponId === 'awm_apex' && (
        <>
          {/* Long Sniper Chassis */}
          <mesh position={[0, -0.005, 0.02]} castShadow>
            <boxGeometry args={[0.072, 0.105, 0.62]} />
            <meshStandardMaterial {...bodyMatProps} />
          </mesh>
          {/* Accent Cheek Riser & Side Chassis */}
          <mesh position={[0, 0.052, 0.26]}>
            <boxGeometry args={[0.056, 0.036, 0.18]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Heavy Fluted Sniper Barrel */}
          <mesh position={[0, 0.022, -0.6]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.019, 0.024, 0.64, 12]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* Muzzle Brake */}
          <mesh position={[0, 0.022, -0.94]}>
            <boxGeometry args={[0.054, 0.042, 0.085]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Bolt Handle */}
          <mesh position={[0.058, 0.015, 0.08]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.01, 0.01, 0.07, 8]} />
            <meshStandardMaterial {...accentMatProps} />
          </mesh>
          {/* Sniper Box Mag */}
          <mesh position={[0, -0.1, -0.05]}>
            <boxGeometry args={[0.05, 0.12, 0.11]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* Grip */}
          <mesh position={[0, -0.1, 0.16]} rotation={[-0.25, 0, 0]}>
            <boxGeometry args={[0.048, 0.13, 0.06]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          {/* 6x Long-Range Ballistic Scope */}
          <mesh position={[0, 0.115, -0.06]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.032, 0.024, 0.36, 14]} />
            <meshStandardMaterial {...darkMetalProps} />
          </mesh>
          <mesh position={[0, 0.115, -0.24]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.028, 0.028, 0.012, 12]} />
            <meshStandardMaterial
              color="#facc15"
              emissive="#f59e0b"
              emissiveIntensity={1.4}
            />
          </mesh>
        </>
      )}

      {/* Muzzle Flash Star */}
      {muzzleFlash && (
        <group position={[0, 0.02, muzzleZ - 0.06]}>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <octahedronGeometry args={[0.09, 0]} />
            <meshBasicMaterial color="#fef08a" />
          </mesh>
          <mesh scale={[1.8, 0.45, 1.8]}>
            <octahedronGeometry args={[0.08, 0]} />
            <meshBasicMaterial color="#fb923c" />
          </mesh>
        </group>
      )}
    </group>
  );
});

export interface OperativeModelProps {
  bundleId: BundleId;
  weaponId: WeaponId;
  skinId: SkinId;
  team?: TeamSide;
  animState?: 'idle' | 'walk' | 'run' | 'crouch' | 'dead';
  spawnProtected?: boolean;
  muzzleFlash?: boolean;
  lobbyInspect?: boolean;
  radarHighlighted?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
}

/**
 * Modular 3D Tactical Operative authored facing -Z with boots resting strictly at Y = 0.
 * Total height ~1.92m (head center at ~1.68m, torso 0.85..1.45m, legs 0..0.82m).
 */
export const OperativeModel = forwardRef<THREE.Group, OperativeModelProps>(
  function OperativeModel(
    {
      bundleId,
      weaponId,
      skinId,
      team,
      animState = 'idle',
      spawnProtected = false,
      muzzleFlash = false,
      lobbyInspect = false,
      radarHighlighted = false,
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      castShadow = true,
    },
    ref,
  ) {
    const bundle = BUNDLE_MAP[bundleId] ?? BUNDLE_MAP.recruit_slate;
    const upperBodyRef = useRef<THREE.Group>(null);
    const leftLegRef = useRef<THREE.Group>(null);
    const rightLegRef = useRef<THREE.Group>(null);
    const weaponRigRef = useRef<THREE.Group>(null);
    const shieldRef = useRef<THREE.Mesh>(null);
    const radarRingRef = useRef<THREE.Mesh>(null);

    const teamTint =
      team === 'blue' ? '#38bdf8' : team === 'red' ? '#f43f5e' : bundle.accentColor;

    useFrame(({clock}) => {
      const t = clock.getElapsedTime();
      const upper = upperBodyRef.current;
      const lLeg = leftLegRef.current;
      const rLeg = rightLegRef.current;
      const wRig = weaponRigRef.current;

      if (shieldRef.current) {
        shieldRef.current.rotation.y = t * 1.4;
      }
      if (radarRingRef.current) {
        radarRingRef.current.rotation.z = t * 2.4;
        const pulse = 1 + Math.sin(t * 7) * 0.12;
        radarRingRef.current.scale.set(pulse, pulse, 1);
      }
      if (!upper || !lLeg || !rLeg || !wRig) return;

      if (animState === 'dead') {
        lLeg.rotation.x = 0.25;
        rLeg.rotation.x = -0.2;
        upper.position.y = 0.85;
        return;
      }

      const isMoving = animState === 'walk' || animState === 'run';
      const speed = animState === 'run' ? 12 : 8;
      const amp = animState === 'run' ? 0.65 : animState === 'walk' ? 0.42 : 0;

      if (isMoving) {
        lLeg.rotation.x = Math.sin(t * speed) * amp;
        rLeg.rotation.x = Math.sin(t * speed + Math.PI) * amp;
        upper.position.y = 0.85 + Math.abs(Math.sin(t * speed)) * 0.04;
        wRig.position.y = 0.36 + Math.sin(t * speed * 2) * 0.015;
      } else if (animState === 'crouch') {
        lLeg.rotation.x = -0.55;
        rLeg.rotation.x = 0.35;
        upper.position.y = 0.62;
        wRig.position.y = 0.34;
      } else {
        lLeg.rotation.x = 0;
        rLeg.rotation.x = 0;
        // Idle breathing + periodic weapon-inspect tilt in 3D Lobby
        const breath = Math.sin(t * 2.1);
        upper.position.y = 0.85 + breath * 0.018;
        upper.rotation.y = lobbyInspect ? Math.sin(t * 0.65) * 0.08 : 0;
        wRig.position.y = 0.36 + breath * 0.012;
        if (lobbyInspect) {
          const inspectWave = Math.max(0, Math.sin(t * 0.75 - 0.5));
          wRig.rotation.y = inspectWave * 0.24;
          wRig.rotation.x = inspectWave * 0.12;
          wRig.rotation.z = -inspectWave * 0.14;
        } else {
          wRig.rotation.set(0, 0, 0);
        }
      }
    });

    return (
      <group ref={ref} position={position} rotation={rotation}>
        {/* 3-Kill Streak Radar / Enemy Outline Pulse Beacon */}
        {radarHighlighted && animState !== 'dead' && (
          <group>
            <mesh ref={radarRingRef} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.62, 0.78, 24]} />
              <meshBasicMaterial color="#ff2a55" side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 1.02, 0]}>
              <boxGeometry args={[0.88, 1.98, 0.62]} />
              <meshBasicMaterial color="#ff2a55" wireframe transparent opacity={0.55} />
            </mesh>
          </group>
        )}

        {/* Spawn Protection Translucent Hex Shield */}
        {spawnProtected && (
          <mesh ref={shieldRef} position={[0, 1.0, 0]}>
            <icosahedronGeometry args={[1.08, 1]} />
            <meshStandardMaterial
              color={team === 'red' ? '#fb7185' : '#38bdf8'}
              emissive={team === 'red' ? '#e11d48' : '#0284c7'}
              emissiveIntensity={0.85}
              wireframe
              transparent
              opacity={0.45}
            />
          </mesh>
        )}

        {/* Legs anchored at hip Y = 0.82 so boot soles sit strictly at Y = 0 */}
        <group ref={leftLegRef} position={[-0.17, 0.82, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.2, 0.44, 0.22]} />
            <meshStandardMaterial color={bundle.pantsColor} roughness={0.78} />
          </mesh>
          {/* Knee Pad */}
          <mesh position={[0, -0.4, -0.11]} castShadow={castShadow}>
            <boxGeometry args={[0.16, 0.14, 0.06]} />
            <meshStandardMaterial color={bundle.armorPlateColor} roughness={0.5} />
          </mesh>
          {/* Shin + Boot (bottom at local -0.82 => world Y = 0) */}
          <mesh position={[0, -0.58, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.18, 0.32, 0.2]} />
            <meshStandardMaterial color={bundle.bootsColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.76, -0.05]} castShadow={castShadow}>
            <boxGeometry args={[0.2, 0.12, 0.32]} />
            <meshStandardMaterial color={bundle.bootsColor} roughness={0.6} />
          </mesh>
        </group>

        <group ref={rightLegRef} position={[0.17, 0.82, 0]}>
          <mesh position={[0, -0.22, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.2, 0.44, 0.22]} />
            <meshStandardMaterial color={bundle.pantsColor} roughness={0.78} />
          </mesh>
          <mesh position={[0, -0.4, -0.11]} castShadow={castShadow}>
            <boxGeometry args={[0.16, 0.14, 0.06]} />
            <meshStandardMaterial color={bundle.armorPlateColor} roughness={0.5} />
          </mesh>
          <mesh position={[0, -0.58, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.18, 0.32, 0.2]} />
            <meshStandardMaterial color={bundle.bootsColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, -0.76, -0.05]} castShadow={castShadow}>
            <boxGeometry args={[0.2, 0.12, 0.32]} />
            <meshStandardMaterial color={bundle.bootsColor} roughness={0.6} />
          </mesh>
        </group>

        {/* Upper Body (origin at waist Y = 0.85) */}
        <group ref={upperBodyRef} position={[0, 0.85, 0]}>
          {/* Tactical Belt */}
          <mesh position={[0, 0.04, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.56, 0.1, 0.34]} />
            <meshStandardMaterial color={bundle.bootsColor} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.04, -0.175]}>
            <boxGeometry args={[0.14, 0.07, 0.03]} />
            <meshStandardMaterial color={bundle.accentColor} metalness={0.7} roughness={0.3} />
          </mesh>

          {/* Torso Suit */}
          <mesh position={[0, 0.36, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.52, 0.56, 0.3]} />
            <meshStandardMaterial color={bundle.torsoColor} roughness={0.7} />
          </mesh>

          {/* Modular Chest Ballistic Armor Plate */}
          <mesh position={[0, 0.38, -0.15]} castShadow={castShadow}>
            <boxGeometry args={[0.42, 0.42, 0.08]} />
            <meshStandardMaterial
              color={bundle.armorPlateColor}
              metalness={0.45}
              roughness={0.38}
            />
          </mesh>
          {/* Chest Team / Bundle Emissive Strip */}
          <mesh position={[0, 0.49, -0.195]}>
            <boxGeometry args={[0.3, 0.045, 0.02]} />
            <meshStandardMaterial
              color={teamTint}
              emissive={teamTint}
              emissiveIntensity={1.1}
            />
          </mesh>

          {/* Shoulder Armor Pads */}
          <mesh position={[-0.36, 0.54, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.22, 0.18, 0.28]} />
            <meshStandardMaterial
              color={bundle.armorPlateColor}
              metalness={0.45}
              roughness={0.4}
            />
          </mesh>
          <mesh position={[0.36, 0.54, 0]} castShadow={castShadow}>
            <boxGeometry args={[0.22, 0.18, 0.28]} />
            <meshStandardMaterial
              color={bundle.armorPlateColor}
              metalness={0.45}
              roughness={0.4}
            />
          </mesh>
          {/* Shoulder Team Accent Stripes */}
          <mesh position={[-0.475, 0.54, 0]}>
            <boxGeometry args={[0.02, 0.08, 0.22]} />
            <meshStandardMaterial
              color={teamTint}
              emissive={teamTint}
              emissiveIntensity={1.2}
            />
          </mesh>
          <mesh position={[0.475, 0.54, 0]}>
            <boxGeometry args={[0.02, 0.08, 0.22]} />
            <meshStandardMaterial
              color={teamTint}
              emissive={teamTint}
              emissiveIntensity={1.2}
            />
          </mesh>

          {/* Modular Back Gear (positive Z is back) */}
          <group position={[0, 0.38, 0.2]}>
            {bundle.backGear === 'pack' && (
              <mesh castShadow={castShadow}>
                <boxGeometry args={[0.36, 0.42, 0.16]} />
                <meshStandardMaterial color={bundle.armorPlateColor} roughness={0.75} />
              </mesh>
            )}
            {bundle.backGear === 'blades' && (
              <>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.3, 0.34, 0.12]} />
                  <meshStandardMaterial color="#14151a" roughness={0.5} />
                </mesh>
                <mesh position={[0, 0.06, 0.07]} rotation={[0, 0, 0.55]}>
                  <boxGeometry args={[0.06, 0.78, 0.025]} />
                  <meshStandardMaterial
                    color="#ef4444"
                    emissive="#b91c1c"
                    emissiveIntensity={0.8}
                    metalness={0.8}
                  />
                </mesh>
                <mesh position={[0, 0.06, 0.08]} rotation={[0, 0, -0.55]}>
                  <boxGeometry args={[0.06, 0.78, 0.025]} />
                  <meshStandardMaterial
                    color="#ef4444"
                    emissive="#b91c1c"
                    emissiveIntensity={0.8}
                    metalness={0.8}
                  />
                </mesh>
              </>
            )}
            {bundle.backGear === 'holo_core' && (
              <>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.34, 0.38, 0.14]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
                </mesh>
                <mesh position={[0, 0.04, 0.09]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.14, 0.025, 8, 20]} />
                  <meshStandardMaterial
                    color="#22d3ee"
                    emissive="#06b6d4"
                    emissiveIntensity={1.6}
                  />
                </mesh>
              </>
            )}
            {bundle.backGear === 'cloak_pack' && (
              <>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.36, 0.38, 0.14]} />
                  <meshStandardMaterial color="#292524" roughness={0.7} />
                </mesh>
                <mesh position={[0, -0.2, 0.08]} rotation={[0.14, 0, 0]}>
                  <boxGeometry args={[0.42, 0.56, 0.04]} />
                  <meshStandardMaterial color="#b68d54" roughness={0.85} />
                </mesh>
              </>
            )}
            {bundle.backGear === 'frost_rig' && (
              <>
                <mesh position={[-0.1, 0, 0.02]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.07, 0.07, 0.42, 10]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.35} />
                </mesh>
                <mesh position={[0.1, 0, 0.02]} castShadow={castShadow}>
                  <cylinderGeometry args={[0.07, 0.07, 0.42, 10]} />
                  <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.35} />
                </mesh>
                <mesh position={[0, 0.1, 0.08]}>
                  <boxGeometry args={[0.28, 0.06, 0.04]} />
                  <meshStandardMaterial
                    color="#7dd3fc"
                    emissive="#38bdf8"
                    emissiveIntensity={1.2}
                  />
                </mesh>
              </>
            )}
            {bundle.backGear === 'exo_vents' && (
              <>
                <mesh castShadow={castShadow}>
                  <boxGeometry args={[0.34, 0.42, 0.16]} />
                  <meshStandardMaterial color="#09090b" metalness={0.85} roughness={0.22} />
                </mesh>
                <mesh position={[-0.24, 0.14, 0.06]} rotation={[0, 0, 0.48]}>
                  <boxGeometry args={[0.32, 0.12, 0.05]} />
                  <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[0.24, 0.14, 0.06]} rotation={[0, 0, -0.48]}>
                  <boxGeometry args={[0.32, 0.12, 0.05]} />
                  <meshStandardMaterial color="#eab308" metalness={0.9} roughness={0.2} />
                </mesh>
                <mesh position={[-0.26, 0.14, 0.095]} rotation={[0, 0, 0.48]}>
                  <boxGeometry args={[0.24, 0.035, 0.02]} />
                  <meshStandardMaterial
                    color="#fef08a"
                    emissive="#f59e0b"
                    emissiveIntensity={1.9}
                  />
                </mesh>
                <mesh position={[0.26, 0.14, 0.095]} rotation={[0, 0, -0.48]}>
                  <boxGeometry args={[0.24, 0.035, 0.02]} />
                  <meshStandardMaterial
                    color="#fef08a"
                    emissive="#f59e0b"
                    emissiveIntensity={1.9}
                  />
                </mesh>
              </>
            )}
          </group>

          {/* Head + Helmet / Hood + Glowing Visor (world center Y ~ 1.69) */}
          <group position={[0, 0.84, 0]}>
            {/* Neck */}
            <mesh position={[0, -0.15, 0]}>
              <cylinderGeometry args={[0.09, 0.1, 0.12, 10]} />
              <meshStandardMaterial color={bundle.skinTone} roughness={0.8} />
            </mesh>
            {/* Helmet Dome */}
            <mesh castShadow={castShadow}>
              <boxGeometry args={[0.32, 0.34, 0.34]} />
              <meshStandardMaterial
                color={bundle.helmetColor}
                metalness={0.35}
                roughness={0.42}
              />
            </mesh>
            {/* Optional Tactical Hood */}
            {bundle.hasHood && (
              <mesh position={[0, 0.03, 0.02]} castShadow={castShadow}>
                <boxGeometry args={[0.38, 0.38, 0.38]} />
                <meshStandardMaterial color={bundle.helmetColor} roughness={0.88} />
              </mesh>
            )}
            {/* Glowing Visor or Snow Goggles facing -Z */}
            {bundle.hasGoggles ? (
              <>
                <mesh position={[-0.08, 0.02, -0.175]}>
                  <boxGeometry args={[0.11, 0.09, 0.04]} />
                  <meshStandardMaterial
                    color={bundle.visorColor}
                    emissive={bundle.visorEmissive}
                    emissiveIntensity={1.5}
                    metalness={0.8}
                    roughness={0.15}
                  />
                </mesh>
                <mesh position={[0.08, 0.02, -0.175]}>
                  <boxGeometry args={[0.11, 0.09, 0.04]} />
                  <meshStandardMaterial
                    color={bundle.visorColor}
                    emissive={bundle.visorEmissive}
                    emissiveIntensity={1.5}
                    metalness={0.8}
                    roughness={0.15}
                  />
                </mesh>
              </>
            ) : (
              <mesh position={[0, 0.02, -0.175]}>
                <boxGeometry args={[0.26, 0.1, 0.03]} />
                <meshStandardMaterial
                  color={bundle.visorColor}
                  emissive={bundle.visorEmissive}
                  emissiveIntensity={1.6}
                  metalness={0.6}
                  roughness={0.15}
                />
              </mesh>
            )}
            {/* Helmet Crest / Glowing Gold Crown-Visor (Phantom Sovereign) */}
            {bundle.hasCrownVisor ? (
              <group position={[0, 0.185, -0.02]}>
                <mesh position={[0, 0.02, -0.14]}>
                  <boxGeometry args={[0.32, 0.06, 0.05]} />
                  <meshStandardMaterial
                    color="#fde047"
                    emissive="#f59e0b"
                    emissiveIntensity={1.6}
                    metalness={0.9}
                    roughness={0.18}
                  />
                </mesh>
                {[-0.11, 0, 0.11].map((cx, ci) => (
                  <mesh key={ci} position={[cx, 0.075, -0.14]}>
                    <coneGeometry args={[0.038, 0.09, 4]} />
                    <meshStandardMaterial
                      color="#fef08a"
                      emissive="#f59e0b"
                      emissiveIntensity={1.9}
                    />
                  </mesh>
                ))}
              </group>
            ) : (
              <mesh position={[0, 0.175, 0]}>
                <boxGeometry args={[0.07, 0.035, 0.32]} />
                <meshStandardMaterial
                  color={team ? teamTint : bundle.accentColor}
                  emissive={team ? teamTint : bundle.visorEmissive}
                  emissiveIntensity={0.75}
                />
              </mesh>
            )}
          </group>

          {/* Tactical Arms + Gauntlets holding Weapon facing -Z */}
          <group ref={weaponRigRef} position={[0, 0.36, -0.04]}>
            {/* Right Arm */}
            <mesh position={[0.34, 0.02, -0.12]} rotation={[1.15, 0, -0.15]} castShadow={castShadow}>
              <boxGeometry args={[0.14, 0.38, 0.14]} />
              <meshStandardMaterial color={bundle.torsoColor} roughness={0.7} />
            </mesh>
            <mesh position={[0.24, -0.05, -0.28]} rotation={[1.35, 0.25, 0]} castShadow={castShadow}>
              <boxGeometry args={[0.13, 0.24, 0.13]} />
              <meshStandardMaterial
                color={bundle.accentColor}
                metalness={0.65}
                roughness={0.3}
              />
            </mesh>

            {/* Left Support Arm */}
            <mesh position={[-0.32, 0.02, -0.16]} rotation={[1.05, 0, 0.22]} castShadow={castShadow}>
              <boxGeometry args={[0.14, 0.38, 0.14]} />
              <meshStandardMaterial color={bundle.torsoColor} roughness={0.7} />
            </mesh>
            <mesh position={[-0.12, -0.05, -0.38]} rotation={[1.3, -0.55, 0]} castShadow={castShadow}>
              <boxGeometry args={[0.13, 0.26, 0.13]} />
              <meshStandardMaterial
                color={bundle.accentColor}
                metalness={0.65}
                roughness={0.3}
              />
            </mesh>

            {/* Equipped 3D Weapon with Equipped Skin */}
            <Weapon3D
              weaponId={weaponId}
              skinId={skinId}
              position={[0.18, -0.02, -0.34]}
              rotation={[0.02, 0.06, 0]}
              scale={1.08}
              muzzleFlash={muzzleFlash}
            />
          </group>
        </group>
      </group>
    );
  },
);
