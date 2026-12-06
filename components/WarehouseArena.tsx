import {useFrame} from '@react-three/fiber';
import {
  CuboidCollider,
  CylinderCollider,
  type RapierRigidBody,
  RigidBody,
} from '@react-three/rapier';
import React, {useEffect, useMemo, useRef} from 'react';
import * as THREE from 'three';
import type {ArenaBox, BundleId, MapId, SkinId, WeaponId} from '../types';
import {OperativeModel} from './OperativeModel';

// ============================================================================
// Arena Dimensions & Multi-Map Collision Single Source of Truth
// ============================================================================

export const ARENA_HALF_W = 21; // X: -21..+21 (42m wide)
export const ARENA_HALF_L = 32; // Z: -32..+32 (64m long)
export const ARENA_WALL_H = 12;

export const BLUE_SPAWN_POINTS: readonly [number, number, number][] = [
  [0, 0, 27],
  [-7.5, 0, 26.5],
  [7.5, 0, 26.5],
  [-3.5, 0, 23.5],
];

export const RED_SPAWN_POINTS: readonly [number, number, number][] = [
  [0, 0, -27],
  [-7.5, 0, -26.5],
  [7.5, 0, -26.5],
  [3.5, 0, -23.5],
];

export interface ContainerDef {
  id: string;
  pos: [number, number, number];
  size: [number, number, number];
  color: string;
}

export interface CrateDef {
  id: string;
  pos: [number, number, number];
  size: [number, number, number];
}

export interface DynamicPropDef {
  id: string;
  kind: 'barrel' | 'crate';
  pos: [number, number, number];
  color: string;
}

// ============================================================================
// MAP 1: TACTICAL WAREHOUSE
// ============================================================================

const WAREHOUSE_CONTAINERS: readonly ContainerDef[] = [
  {id: 'w_blue_l', pos: [-7.5, 1.5, 17.5], size: [6.4, 3.0, 2.8], color: '#1d4ed8'},
  {id: 'w_blue_r', pos: [7.5, 1.5, 17.5], size: [6.4, 3.0, 2.8], color: '#1d4ed8'},
  {id: 'w_red_l', pos: [-7.5, 1.5, -17.5], size: [6.4, 3.0, 2.8], color: '#be123c'},
  {id: 'w_red_r', pos: [7.5, 1.5, -17.5], size: [6.4, 3.0, 2.8], color: '#be123c'},
  {id: 'w_mid_nw', pos: [-9.2, 1.5, -6.2], size: [2.8, 3.0, 7.2], color: '#b45309'},
  {id: 'w_mid_se', pos: [9.2, 1.5, 6.2], size: [2.8, 3.0, 7.2], color: '#b45309'},
  {id: 'w_mid_sw', pos: [-9.2, 1.5, 6.2], size: [2.8, 3.0, 6.0], color: '#334155'},
  {id: 'w_mid_ne', pos: [9.2, 1.5, -6.2], size: [2.8, 3.0, 6.0], color: '#334155'},
  {id: 'w_center_w', pos: [-2.6, 0.85, 0], size: [2.4, 1.7, 2.8], color: '#475569'},
  {id: 'w_center_e', pos: [2.6, 0.85, 0], size: [2.4, 1.7, 2.8], color: '#475569'},
];

const WAREHOUSE_CRATES: readonly CrateDef[] = [
  {id: 'w_cr_b1', pos: [0, 0.75, 19.5], size: [3.0, 1.5, 1.6]},
  {id: 'w_cr_r1', pos: [0, 0.75, -19.5], size: [3.0, 1.5, 1.6]},
  {id: 'w_cr_b2', pos: [-3.8, 0.65, 11.5], size: [1.8, 1.3, 1.8]},
  {id: 'w_cr_b3', pos: [3.8, 0.65, 11.5], size: [1.8, 1.3, 1.8]},
  {id: 'w_cr_r2', pos: [-3.8, 0.65, -11.5], size: [1.8, 1.3, 1.8]},
  {id: 'w_cr_r3', pos: [3.8, 0.65, -11.5], size: [1.8, 1.3, 1.8]},
  {id: 'w_cr_mw', pos: [-13.5, 0.75, 0], size: [2.0, 1.5, 2.2]},
  {id: 'w_cr_me', pos: [13.5, 0.75, 0], size: [2.0, 1.5, 2.2]},
];

const WAREHOUSE_DECKS: readonly ArenaBox[] = [
  {id: 'w_cat_w', minX: -20.8, maxX: -15.6, minY: 2.7, maxY: 3.0, minZ: -12, maxZ: 12},
  {id: 'w_cat_e', minX: 15.6, maxX: 20.8, minY: 2.7, maxY: 3.0, minZ: -12, maxZ: 12},
];

const WAREHOUSE_RAMPS: readonly ArenaBox[] = [
  {id: 'w_r_wb', minX: -20.5, maxX: -16.0, minY: 0, maxY: 3.0, minZ: 12, maxZ: 21, isRamp: true, rampAxis: 'z', rampHighZ: 12, rampLowZ: 21},
  {id: 'w_r_wr', minX: -20.5, maxX: -16.0, minY: 0, maxY: 3.0, minZ: -21, maxZ: -12, isRamp: true, rampAxis: 'z', rampHighZ: -12, rampLowZ: -21},
  {id: 'w_r_eb', minX: 16.0, maxX: 20.5, minY: 0, maxY: 3.0, minZ: 12, maxZ: 21, isRamp: true, rampAxis: 'z', rampHighZ: 12, rampLowZ: 21},
  {id: 'w_r_er', minX: 16.0, maxX: 20.5, minY: 0, maxY: 3.0, minZ: -21, maxZ: -12, isRamp: true, rampAxis: 'z', rampHighZ: -12, rampLowZ: -21},
];

// ============================================================================
// MAP 2: NEON INDUSTRIAL YARD (Central Steel Bridge, Flank Tunnels & Sniper Lanes)
// ============================================================================

const NEON_CONTAINERS: readonly ContainerDef[] = [
  // Spawn base flanking barriers
  {id: 'n_blue_w', pos: [-9.0, 1.5, 19.0], size: [5.6, 3.0, 2.8], color: '#0369a1'},
  {id: 'n_blue_e', pos: [9.0, 1.5, 19.0], size: [5.6, 3.0, 2.8], color: '#0369a1'},
  {id: 'n_red_w', pos: [-9.0, 1.5, -19.0], size: [5.6, 3.0, 2.8], color: '#9f1239'},
  {id: 'n_red_e', pos: [9.0, 1.5, -19.0], size: [5.6, 3.0, 2.8], color: '#9f1239'},

  // Flank tunnel outer walls (creating covered West & East tactical corridors with open entries)
  {id: 'n_tun_w1', pos: [-13.4, 1.7, 7.8], size: [2.6, 3.4, 7.2], color: '#1e1b4b'},
  {id: 'n_tun_w2', pos: [-13.4, 1.7, -7.8], size: [2.6, 3.4, 7.2], color: '#1e1b4b'},
  {id: 'n_tun_e1', pos: [13.4, 1.7, 7.8], size: [2.6, 3.4, 7.2], color: '#1e1b4b'},
  {id: 'n_tun_e2', pos: [13.4, 1.7, -7.8], size: [2.6, 3.4, 7.2], color: '#1e1b4b'},

  // Low mid sniper cover blocks flanking the central bridge
  {id: 'n_mid_b', pos: [0, 0.85, 10.5], size: [5.2, 1.7, 2.2], color: '#312e81'},
  {id: 'n_mid_r', pos: [0, 0.85, -10.5], size: [5.2, 1.7, 2.2], color: '#312e81'},
];

const NEON_CRATES: readonly CrateDef[] = [
  {id: 'n_cr_1', pos: [-5.5, 0.7, 13.5], size: [2.0, 1.4, 2.0]},
  {id: 'n_cr_2', pos: [5.5, 0.7, 13.5], size: [2.0, 1.4, 2.0]},
  {id: 'n_cr_3', pos: [-5.5, 0.7, -13.5], size: [2.0, 1.4, 2.0]},
  {id: 'n_cr_4', pos: [5.5, 0.7, -13.5], size: [2.0, 1.4, 2.0]},
  {id: 'n_cr_w', pos: [-17.6, 0.75, 0], size: [2.2, 1.5, 2.0]},
  {id: 'n_cr_e', pos: [17.6, 0.75, 0], size: [2.2, 1.5, 2.0]},
];

// Central Bridge Deck spanning X: -10.5..+10.5 at Y=3.2 + side flank tunnel roofs
const NEON_DECKS: readonly ArenaBox[] = [
  {id: 'n_bridge_deck', minX: -10.5, maxX: 10.5, minY: 2.9, maxY: 3.2, minZ: -3.2, maxZ: 3.2},
];

// Ramps leading up onto Central Bridge from West and East sides
const NEON_RAMPS: readonly ArenaBox[] = [
  {
    id: 'n_ramp_w',
    minX: -17.5,
    maxX: -10.5,
    minY: 0,
    maxY: 3.2,
    minZ: -2.8,
    maxZ: 2.8,
    isRamp: true,
    rampAxis: 'x',
    rampHighX: -10.5,
    rampLowX: -17.5,
  },
  {
    id: 'n_ramp_e',
    minX: 10.5,
    maxX: 17.5,
    minY: 0,
    maxY: 3.2,
    minZ: -2.8,
    maxZ: 2.8,
    isRamp: true,
    rampAxis: 'x',
    rampHighX: 10.5,
    rampLowX: 17.5,
  },
];

export const DYNAMIC_PROPS: readonly DynamicPropDef[] = [
  {id: 'dyn_b1', kind: 'barrel', pos: [-4.4, 0.6, 5.2], color: '#dc2626'},
  {id: 'dyn_b2', kind: 'barrel', pos: [4.4, 0.6, -5.2], color: '#dc2626'},
  {id: 'dyn_b3', kind: 'barrel', pos: [4.8, 0.6, 6.2], color: '#ea580c'},
  {id: 'dyn_b4', kind: 'barrel', pos: [-4.8, 0.6, -6.2], color: '#ea580c'},
  {id: 'dyn_b5', kind: 'barrel', pos: [-11.4, 0.6, 13.0], color: '#0284c7'},
  {id: 'dyn_b6', kind: 'barrel', pos: [11.4, 0.6, -13.0], color: '#e11d48'},
  {id: 'dyn_c1', kind: 'crate', pos: [0, 0.45, 7.4], color: '#a16207'},
  {id: 'dyn_c2', kind: 'crate', pos: [0, 0.45, -7.4], color: '#a16207'},
  {id: 'dyn_c3', kind: 'crate', pos: [-16.0, 0.45, -10.0], color: '#92400e'},
  {id: 'dyn_c4', kind: 'crate', pos: [16.0, 0.45, 10.0], color: '#92400e'},
];

function buildBoxes(
  containers: readonly ContainerDef[],
  crates: readonly CrateDef[],
  decks: readonly ArenaBox[],
): ArenaBox[] {
  return [
    ...containers.map((c) => ({
      id: c.id,
      minX: c.pos[0] - c.size[0] / 2,
      maxX: c.pos[0] + c.size[0] / 2,
      minY: c.pos[1] - c.size[1] / 2,
      maxY: c.pos[1] + c.size[1] / 2,
      minZ: c.pos[2] - c.size[2] / 2,
      maxZ: c.pos[2] + c.size[2] / 2,
    })),
    ...crates.map((c) => ({
      id: c.id,
      minX: c.pos[0] - c.size[0] / 2,
      maxX: c.pos[0] + c.size[0] / 2,
      minY: c.pos[1] - c.size[1] / 2,
      maxY: c.pos[1] + c.size[1] / 2,
      minZ: c.pos[2] - c.size[2] / 2,
      maxZ: c.pos[2] + c.size[2] / 2,
    })),
    ...decks,
  ];
}

const SOLID_BOXES_BY_MAP: Record<MapId, ArenaBox[]> = {
  warehouse: buildBoxes(WAREHOUSE_CONTAINERS, WAREHOUSE_CRATES, WAREHOUSE_DECKS),
  neon_yard: buildBoxes(NEON_CONTAINERS, NEON_CRATES, NEON_DECKS),
};

const RAMPS_BY_MAP: Record<MapId, readonly ArenaBox[]> = {
  warehouse: WAREHOUSE_RAMPS,
  neon_yard: NEON_RAMPS,
};

export const WAYPOINTS_BY_MAP: Record<MapId, readonly [number, number][]> = {
  warehouse: [
    [0, 12],
    [-6.5, 11],
    [6.5, 11],
    [-17.8, 7],
    [17.8, 7],
    [-17.8, -7],
    [17.8, -7],
    [-5.5, 0],
    [5.5, 0],
    [0, -12],
    [-6.5, -11],
    [6.5, -11],
    [-13.5, 4],
    [13.5, -4],
  ],
  neon_yard: [
    [0, 14],
    [0, -14],
    [-7.5, 6],
    [7.5, 6],
    [-7.5, -6],
    [7.5, -6],
    [-17.5, 12],
    [17.5, 12],
    [-17.5, -12],
    [17.5, -12],
    [-4.5, 0],
    [4.5, 0],
    [-14.5, 0],
    [14.5, 0],
  ],
};

export const FLANK_WAYPOINTS_BY_MAP: Record<MapId, readonly [number, number][]> = {
  warehouse: [
    [-17.8, 10],
    [-17.8, -10],
    [17.8, 10],
    [17.8, -10],
  ],
  neon_yard: [
    [-17.8, 10],
    [-17.8, -10],
    [17.8, 10],
    [17.8, -10],
    [-7.0, 0],
    [7.0, 0],
  ],
};

/** Computes floor / catwalk / bridge / ramp support height under (x, z) for current footY. */
export function sampleArenaGroundY(
  x: number,
  z: number,
  footY: number,
  mapId: MapId = 'warehouse',
): number {
  let supportY = 0;

  const ramps = RAMPS_BY_MAP[mapId];
  for (const r of ramps) {
    if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) {
      let t = 0;
      if (r.rampAxis === 'x') {
        const highX = r.rampHighX ?? r.maxX;
        const lowX = r.rampLowX ?? r.minX;
        t = Math.max(0, Math.min(1, (x - lowX) / (highX - lowX)));
      } else {
        const highZ = r.rampHighZ ?? r.minZ;
        const lowZ = r.rampLowZ ?? r.maxZ;
        t = Math.max(0, Math.min(1, (z - lowZ) / (highZ - lowZ)));
      }
      const rampY = r.minY + t * (r.maxY - r.minY);
      if (footY + 0.7 >= rampY && rampY > supportY) {
        supportY = rampY;
      }
    }
  }

  const boxes = SOLID_BOXES_BY_MAP[mapId];
  for (const b of boxes) {
    if (
      x >= b.minX - 0.25 &&
      x <= b.maxX + 0.25 &&
      z >= b.minZ - 0.25 &&
      z <= b.maxZ + 0.25
    ) {
      if (footY + 0.55 >= b.maxY && b.maxY > supportY) {
        supportY = b.maxY;
      }
    }
  }

  return supportY;
}

/** Resolves solid XZ wall-sliding collision against arena perimeter and obstacle boxes. */
export function resolveArenaHorizontalCollision(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  mapId: MapId = 'warehouse',
): {x: number; z: number} {
  let nx = Math.max(-ARENA_HALF_W + radius, Math.min(ARENA_HALF_W - radius, x));
  let nz = Math.max(-ARENA_HALF_L + radius, Math.min(ARENA_HALF_L - radius, z));
  const boxes = SOLID_BOXES_BY_MAP[mapId];

  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (y + 0.28 >= b.maxY || y + height <= b.minY) continue;

      const closestX = Math.max(b.minX, Math.min(nx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(nz, b.maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          const penLeft = Math.abs(nx - b.minX);
          const penRight = Math.abs(b.maxX - nx);
          const penFront = Math.abs(nz - b.minZ);
          const penBack = Math.abs(b.maxZ - nz);
          const m = Math.min(penLeft, penRight, penFront, penBack);
          if (m === penLeft) nx = b.minX - radius;
          else if (m === penRight) nx = b.maxX + radius;
          else if (m === penFront) nz = b.minZ - radius;
          else nz = b.maxZ + radius;
        }
      }
    }
  }

  nx = Math.max(-ARENA_HALF_W + radius, Math.min(ARENA_HALF_W - radius, nx));
  nz = Math.max(-ARENA_HALF_L + radius, Math.min(ARENA_HALF_L - radius, nz));
  return {x: nx, z: nz};
}

export function segmentIntersectsBox(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  box: ArenaBox,
): number | null {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  let tmin = 0;
  let tmax = 1;

  const checkAxis = (p: number, d: number, min: number, max: number): boolean => {
    if (Math.abs(d) < 1e-8) {
      return p >= min && p <= max;
    }
    let t1 = (min - p) / d;
    let t2 = (max - p) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };

  if (!checkAxis(ax, dx, box.minX, box.maxX)) return null;
  if (!checkAxis(ay, dy, box.minY, box.maxY)) return null;
  if (!checkAxis(az, dz, box.minZ, box.maxZ)) return null;
  return tmin;
}

/** Checks if a line segment hits any arena wall/floor/container/crate/bridge. */
export function raycastArenaStatic(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  mapId: MapId = 'warehouse',
): {t: number; x: number; y: number; z: number} | null {
  let bestT = 2;

  if (by < 0 && ay >= 0 && Math.abs(by - ay) > 1e-6) {
    const tFloor = (0 - ay) / (by - ay);
    if (tFloor >= 0 && tFloor <= 1 && tFloor < bestT) bestT = tFloor;
  }
  const dx = bx - ax;
  const dz = bz - az;
  if (Math.abs(dx) > 1e-6) {
    const tW1 = (-ARENA_HALF_W - ax) / dx;
    const tW2 = (ARENA_HALF_W - ax) / dx;
    if (tW1 >= 0 && tW1 <= 1 && tW1 < bestT) bestT = tW1;
    if (tW2 >= 0 && tW2 <= 1 && tW2 < bestT) bestT = tW2;
  }
  if (Math.abs(dz) > 1e-6) {
    const tZ1 = (-ARENA_HALF_L - az) / dz;
    const tZ2 = (ARENA_HALF_L - az) / dz;
    if (tZ1 >= 0 && tZ1 <= 1 && tZ1 < bestT) bestT = tZ1;
    if (tZ2 >= 0 && tZ2 <= 1 && tZ2 < bestT) bestT = tZ2;
  }

  const boxes = SOLID_BOXES_BY_MAP[mapId];
  for (const box of boxes) {
    const t = segmentIntersectsBox(ax, ay, az, bx, by, bz, box);
    if (t !== null && t < bestT) {
      bestT = t;
    }
  }

  if (bestT <= 1) {
    return {
      t: bestT,
      x: ax + (bx - ax) * bestT,
      y: ay + (by - ay) * bestT,
      z: az + (bz - az) * bestT,
    };
  }
  return null;
}

// ============================================================================
// Procedural Canvas Textures
// ============================================================================

function makeCanvasTex(
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  size = 512,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  draw(ctx, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function useWarehouseTextures() {
  return useMemo(() => {
    const floorTex = makeCanvasTex(
      (ctx, w, h) => {
        ctx.fillStyle = '#4a525d';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 6000; i++) {
          const x = (i * 73) % w;
          const y = (i * 139) % h;
          ctx.fillStyle =
            i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.07)';
          ctx.fillRect(x, y, 3, 3);
        }
        ctx.strokeStyle = '#333b46';
        ctx.lineWidth = 4;
        for (let i = 0; i <= w; i += 128) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
        ctx.fillRect(10, 10, 20, 4);
      },
      512,
      8,
      12,
    );

    const neonFloorTex = makeCanvasTex(
      (ctx, w, h) => {
        ctx.fillStyle = '#242b3d';
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 4000; i++) {
          const x = (i * 61) % w;
          const y = (i * 107) % h;
          ctx.fillStyle =
            i % 2 === 0 ? 'rgba(56,189,248,0.04)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(x, y, 3, 3);
        }
        ctx.strokeStyle = '#182032';
        ctx.lineWidth = 5;
        for (let i = 0; i <= w; i += 128) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(34, 211, 238, 0.35)';
        ctx.fillRect(12, 12, 26, 4);
      },
      512,
      8,
      12,
    );

    const containerTex = makeCanvasTex(
      (ctx, w, h) => {
        ctx.fillStyle = '#d4d8de';
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 24) {
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(x, 0, 8, h);
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.fillRect(x + 8, 0, 6, h);
        }
        ctx.fillStyle = 'rgba(15,23,42,0.45)';
        ctx.fillRect(0, 0, w, 24);
        ctx.fillRect(0, h - 24, w, 24);
      },
      256,
      2,
      1,
    );

    const crateTex = makeCanvasTex(
      (ctx, w, h) => {
        ctx.fillStyle = '#9c7144';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#5c3f21';
        ctx.lineWidth = 6;
        for (let y = 0; y < h; y += 36) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        ctx.lineWidth = 14;
        ctx.strokeRect(8, 8, w - 16, h - 16);
        ctx.beginPath();
        ctx.moveTo(12, 12);
        ctx.lineTo(w - 12, h - 12);
        ctx.stroke();
      },
      256,
      1,
      1,
    );

    const wallTex = makeCanvasTex(
      (ctx, w, h) => {
        ctx.fillStyle = '#3c4553';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#2d3542';
        ctx.fillRect(0, h * 0.68, w, h * 0.32);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(0, h * 0.67, w, 10);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 3;
        for (let x = 0; x < w; x += 64) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
      },
      256,
      6,
      1,
    );

    return {floorTex, neonFloorTex, containerTex, crateTex, wallTex};
  }, []);
}

function DynamicPropMesh({
  prop,
  crateTex,
  registerBody,
}: {
  prop: DynamicPropDef;
  crateTex: THREE.CanvasTexture | null;
  registerBody: (id: string, body: RapierRigidBody | null) => void;
}) {
  const bodyRef = useRef<RapierRigidBody>(null);

  useEffect(() => {
    registerBody(prop.id, bodyRef.current);
    return () => registerBody(prop.id, null);
  }, [prop.id, registerBody]);

  return (
    <RigidBody
      ref={bodyRef}
      position={prop.pos}
      type="dynamic"
      colliders={false}
      mass={prop.kind === 'barrel' ? 1.4 : 1.1}
      linearDamping={0.45}
      angularDamping={0.45}
      restitution={0.25}>
      {prop.kind === 'barrel' ? (
        <>
          <CylinderCollider args={[0.55, 0.38]} />
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.38, 0.38, 1.1, 14]} />
            <meshStandardMaterial color={prop.color} metalness={0.45} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.22, 0]}>
            <cylinderGeometry args={[0.4, 0.4, 0.08, 14]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.22, 0]}>
            <cylinderGeometry args={[0.4, 0.4, 0.08, 14]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
        </>
      ) : (
        <>
          <CuboidCollider args={[0.45, 0.45, 0.45]} />
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.9, 0.9, 0.9]} />
            <meshStandardMaterial
              color={crateTex ? '#ffffff' : prop.color}
              map={crateTex ?? undefined}
              roughness={0.85}
            />
          </mesh>
        </>
      )}
    </RigidBody>
  );
}

/** Complete 3D Symmetric TDM Arena supporting Tactical Warehouse and Neon Industrial Yard. */
export const WarehouseArena = React.memo(function WarehouseArena({
  mapId,
  registerDynamicProp,
}: {
  mapId: MapId;
  registerDynamicProp: (id: string, body: RapierRigidBody | null) => void;
}) {
  const {floorTex, neonFloorTex, containerTex, crateTex, wallTex} =
    useWarehouseTextures();

  const isNeon = mapId === 'neon_yard';
  const containers = isNeon ? NEON_CONTAINERS : WAREHOUSE_CONTAINERS;
  const crates = isNeon ? NEON_CRATES : WAREHOUSE_CRATES;
  const activeFloorTex = isNeon ? neonFloorTex : floorTex;

  return (
    <group>
      {/* Solid Floor (thick box collider prevents tunneling) */}
      <RigidBody type="fixed" colliders={false} friction={1}>
        <CuboidCollider
          args={[ARENA_HALF_W + 2, 0.5, ARENA_HALF_L + 2]}
          position={[0, -0.5, 0]}
        />
        <mesh position={[0, -0.5, 0]} receiveShadow>
          <boxGeometry args={[ARENA_HALF_W * 2 + 4, 1, ARENA_HALF_L * 2 + 4]} />
          <meshStandardMaterial
            color={activeFloorTex ? '#ffffff' : isNeon ? '#262f44' : '#4a525d'}
            map={activeFloorTex ?? undefined}
            roughness={isNeon ? 0.65 : 0.88}
            metalness={isNeon ? 0.25 : 0.08}
          />
        </mesh>
      </RigidBody>

      {/* Painted Team Base Zones & Center Divider */}
      <mesh position={[0, 0.015, 25.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 11]} />
        <meshStandardMaterial color="#1d4ed8" transparent opacity={0.28} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.015, -25.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[28, 11]} />
        <meshStandardMaterial color="#be123c" transparent opacity={0.28} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[38, 0.45]} />
        <meshStandardMaterial
          color={isNeon ? '#22d3ee' : '#f59e0b'}
          emissive={isNeon ? '#06b6d4' : '#d97706'}
          emissiveIntensity={isNeon ? 1.0 : 0.4}
        />
      </mesh>

      {/* Translucent Spawn Protection Base Archways */}
      {[21.5, -21.5].map((archZ) => {
        const isBlue = archZ > 0;
        const col = isBlue ? '#38bdf8' : '#f43f5e';
        const em = isBlue ? '#0284c7' : '#e11d48';
        return (
          <group key={`arch-${archZ}`} position={[0, 0, archZ]}>
            <mesh position={[-11, 2.2, 0]}>
              <boxGeometry args={[0.5, 4.4, 0.5]} />
              <meshStandardMaterial color={col} emissive={em} emissiveIntensity={0.95} />
            </mesh>
            <mesh position={[11, 2.2, 0]}>
              <boxGeometry args={[0.5, 4.4, 0.5]} />
              <meshStandardMaterial color={col} emissive={em} emissiveIntensity={0.95} />
            </mesh>
            <mesh position={[0, 4.2, 0]}>
              <boxGeometry args={[22.5, 0.4, 0.5]} />
              <meshStandardMaterial color={col} emissive={em} emissiveIntensity={1.15} />
            </mesh>
            <mesh position={[0, 2.1, 0]}>
              <planeGeometry args={[21.5, 4.0]} />
              <meshStandardMaterial
                color={col}
                emissive={em}
                emissiveIntensity={0.5}
                transparent
                opacity={0.1}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}

      {/* Perimeter Walls (Tall concrete warehouse walls vs open-air twilight industrial perimeter) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider
          args={[ARENA_HALF_W + 1, ARENA_WALL_H / 2, 0.6]}
          position={[0, ARENA_WALL_H / 2, -ARENA_HALF_L - 0.6]}
        />
        <mesh
          position={[0, isNeon ? 3.5 : ARENA_WALL_H / 2, -ARENA_HALF_L - 0.5]}
          receiveShadow>
          <boxGeometry args={[ARENA_HALF_W * 2 + 2, isNeon ? 7 : ARENA_WALL_H, 1]} />
          <meshStandardMaterial
            color={isNeon ? '#1e293b' : '#ffffff'}
            map={isNeon ? undefined : wallTex ?? undefined}
            roughness={0.85}
          />
        </mesh>

        <CuboidCollider
          args={[ARENA_HALF_W + 1, ARENA_WALL_H / 2, 0.6]}
          position={[0, ARENA_WALL_H / 2, ARENA_HALF_L + 0.6]}
        />
        <mesh
          position={[0, isNeon ? 3.5 : ARENA_WALL_H / 2, ARENA_HALF_L + 0.5]}
          receiveShadow>
          <boxGeometry args={[ARENA_HALF_W * 2 + 2, isNeon ? 7 : ARENA_WALL_H, 1]} />
          <meshStandardMaterial
            color={isNeon ? '#1e293b' : '#ffffff'}
            map={isNeon ? undefined : wallTex ?? undefined}
            roughness={0.85}
          />
        </mesh>

        <CuboidCollider
          args={[0.6, ARENA_WALL_H / 2, ARENA_HALF_L + 1]}
          position={[-ARENA_HALF_W - 0.6, ARENA_WALL_H / 2, 0]}
        />
        <mesh
          position={[-ARENA_HALF_W - 0.5, isNeon ? 3.5 : ARENA_WALL_H / 2, 0]}
          receiveShadow>
          <boxGeometry args={[1, isNeon ? 7 : ARENA_WALL_H, ARENA_HALF_L * 2 + 2]} />
          <meshStandardMaterial
            color={isNeon ? '#1e293b' : '#ffffff'}
            map={isNeon ? undefined : wallTex ?? undefined}
            roughness={0.85}
          />
        </mesh>

        <CuboidCollider
          args={[0.6, ARENA_WALL_H / 2, ARENA_HALF_L + 1]}
          position={[ARENA_HALF_W + 0.6, ARENA_WALL_H / 2, 0]}
        />
        <mesh
          position={[ARENA_HALF_W + 0.5, isNeon ? 3.5 : ARENA_WALL_H / 2, 0]}
          receiveShadow>
          <boxGeometry args={[1, isNeon ? 7 : ARENA_WALL_H, ARENA_HALF_L * 2 + 2]} />
          <meshStandardMaterial
            color={isNeon ? '#1e293b' : '#ffffff'}
            map={isNeon ? undefined : wallTex ?? undefined}
            roughness={0.85}
          />
        </mesh>
      </RigidBody>

      {/* Shipping Containers */}
      {containers.map((c) => (
        <RigidBody key={c.id} type="fixed" position={c.pos} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={c.size} />
            <meshStandardMaterial
              color={c.color}
              map={containerTex ?? undefined}
              metalness={0.42}
              roughness={0.52}
            />
          </mesh>
        </RigidBody>
      ))}

      {/* Wooden Tactical Cover Crates */}
      {crates.map((cr) => (
        <RigidBody key={cr.id} type="fixed" position={cr.pos} colliders="cuboid">
          <mesh castShadow receiveShadow>
            <boxGeometry args={cr.size} />
            <meshStandardMaterial
              color={crateTex ? '#ffffff' : '#9c7144'}
              map={crateTex ?? undefined}
              roughness={0.86}
            />
          </mesh>
        </RigidBody>
      ))}

      {/* MAP-SPECIFIC ARCHITECTURE */}
      {!isNeon ? (
        <>
          {/* Tactical Warehouse: Roof Trusses + Skylights + Side Catwalks & Ramps */}
          {[-22, -11, 0, 11, 22].map((zPos) => (
            <group key={`truss-${zPos}`} position={[0, 11.2, zPos]}>
              <mesh>
                <boxGeometry args={[ARENA_HALF_W * 2, 0.55, 0.55]} />
                <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[-9, -0.32, 0]}>
                <boxGeometry args={[5.5, 0.14, 0.6]} />
                <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={1.6} />
              </mesh>
              <mesh position={[9, -0.32, 0]}>
                <boxGeometry args={[5.5, 0.14, 0.6]} />
                <meshStandardMaterial color="#f8fafc" emissive="#bae6fd" emissiveIntensity={1.6} />
              </mesh>
            </group>
          ))}

          {[-18.2, 18.2].map((sideX) => {
            const isWest = sideX < 0;
            const railX = isWest ? sideX + 2.45 : sideX - 2.45;
            return (
              <group key={`catwalk-${sideX}`}>
                <RigidBody type="fixed" colliders="cuboid" position={[sideX, 2.85, 0]}>
                  <mesh castShadow receiveShadow>
                    <boxGeometry args={[5.2, 0.3, 24]} />
                    <meshStandardMaterial color="#475569" metalness={0.65} roughness={0.38} />
                  </mesh>
                </RigidBody>
                <mesh position={[railX, 3.6, 0]} castShadow>
                  <boxGeometry args={[0.14, 0.14, 24]} />
                  <meshStandardMaterial color="#f59e0b" metalness={0.5} roughness={0.4} />
                </mesh>
                {[-10, -5, 0, 5, 10].map((pz) => (
                  <React.Fragment key={`post-${sideX}-${pz}`}>
                    <mesh position={[railX, 3.3, pz]}>
                      <boxGeometry args={[0.12, 0.7, 0.12]} />
                      <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.4} />
                    </mesh>
                    <mesh position={[railX, 1.4, pz]} castShadow>
                      <cylinderGeometry args={[0.16, 0.18, 2.8, 8]} />
                      <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
                    </mesh>
                  </React.Fragment>
                ))}
                <mesh
                  position={[sideX, 1.5, 16.5]}
                  rotation={[Math.atan2(3.0, 9.0), 0, 0]}
                  castShadow
                  receiveShadow>
                  <boxGeometry args={[4.5, 0.25, 9.5]} />
                  <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.45} />
                </mesh>
                <mesh
                  position={[sideX, 1.5, -16.5]}
                  rotation={[-Math.atan2(3.0, 9.0), 0, 0]}
                  castShadow
                  receiveShadow>
                  <boxGeometry args={[4.5, 0.25, 9.5]} />
                  <meshStandardMaterial color="#64748b" metalness={0.55} roughness={0.45} />
                </mesh>
              </group>
            );
          })}
        </>
      ) : (
        <>
          {/* Neon Industrial Yard: Central Steel Bridge + West/East Ramps + Overhead Gantry Crane + Neon Beams */}
          <RigidBody type="fixed" colliders="cuboid" position={[0, 3.05, 0]}>
            <mesh castShadow receiveShadow>
              <boxGeometry args={[21, 0.3, 6.4]} />
              <meshStandardMaterial color="#334155" metalness={0.72} roughness={0.34} />
            </mesh>
          </RigidBody>
          {/* Bridge Neon Side Railings */}
          {[-3.05, 3.05].map((rz) => (
            <group key={`bridge-rail-${rz}`}>
              <mesh position={[0, 3.72, rz]}>
                <boxGeometry args={[20.8, 0.12, 0.12]} />
                <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.5} />
              </mesh>
              {[-8, 0, 8].map((px) => (
                <mesh key={`bp-${px}-${rz}`} position={[px, 1.5, rz]} castShadow>
                  <cylinderGeometry args={[0.22, 0.24, 3.0, 8]} />
                  <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
                </mesh>
              ))}
            </group>
          ))}

          {/* Bridge West & East Access Ramps */}
          <mesh
            position={[-14.0, 1.6, 0]}
            rotation={[0, 0, Math.atan2(3.2, 7.0)]}
            castShadow
            receiveShadow>
            <boxGeometry args={[7.7, 0.25, 5.6]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.42} />
          </mesh>
          <mesh
            position={[14.0, 1.6, 0]}
            rotation={[0, 0, -Math.atan2(3.2, 7.0)]}
            castShadow
            receiveShadow>
            <boxGeometry args={[7.7, 0.25, 5.6]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.42} />
          </mesh>

          {/* Covered Flank Tunnel Neon Roof Beams */}
          {[-17.2, 17.2].map((tx) => (
            <group key={`tunnel-roof-${tx}`}>
              <mesh position={[tx, 3.55, 7.8]}>
                <boxGeometry args={[6.8, 0.22, 7.2]} />
                <meshStandardMaterial color="#1e1b4b" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[tx, 3.55, -7.8]}>
                <boxGeometry args={[6.8, 0.22, 7.2]} />
                <meshStandardMaterial color="#1e1b4b" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[tx, 3.4, 7.8]}>
                <boxGeometry args={[0.2, 0.12, 6.8]} />
                <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={1.6} />
              </mesh>
              <mesh position={[tx, 3.4, -7.8]}>
                <boxGeometry args={[0.2, 0.12, 6.8]} />
                <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={1.6} />
              </mesh>
            </group>
          ))}

          {/* Overhead Industrial Gantry Crane + Flood Towers */}
          <group position={[0, 13.5, 0]}>
            <mesh>
              <boxGeometry args={[42, 0.9, 1.8]} />
              <meshStandardMaterial color="#eab308" metalness={0.55} roughness={0.4} />
            </mesh>
            <mesh position={[0, -0.7, 0]}>
              <boxGeometry args={[3.4, 0.9, 2.2]} />
              <meshStandardMaterial color="#0f172a" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[-20.4, -6.7, 0]}>
              <boxGeometry args={[0.8, 13.5, 1.2]} />
              <meshStandardMaterial color="#ca8a04" metalness={0.55} roughness={0.4} />
            </mesh>
            <mesh position={[20.4, -6.7, 0]}>
              <boxGeometry args={[0.8, 13.5, 1.2]} />
              <meshStandardMaterial color="#ca8a04" metalness={0.55} roughness={0.4} />
            </mesh>
            {/* Glowing Twilight Crane Strip */}
            <mesh position={[0, -0.5, 0.95]}>
              <boxGeometry args={[36, 0.16, 0.12]} />
              <meshStandardMaterial color="#22d3ee" emissive="#06b6d4" emissiveIntensity={1.8} />
            </mesh>
          </group>

          {/* Neon Perimeter Accent Bars */}
          {[-20.9, 20.9].map((wx) => (
            <mesh key={`neon-wall-${wx}`} position={[wx, 6.6, 0]}>
              <boxGeometry args={[0.18, 0.18, 60]} />
              <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={1.5} />
            </mesh>
          ))}
        </>
      )}

      {/* Physics-Reactive Dynamic Barrels & Crates */}
      {DYNAMIC_PROPS.map((prop) => (
        <DynamicPropMesh
          key={`${mapId}-${prop.id}`}
          prop={prop}
          crateTex={crateTex}
          registerBody={registerDynamicProp}
        />
      ))}
    </group>
  );
});

// ============================================================================
// 3D Tactical Lobby Hangar Showcase (360-degree character rotation + weapon inspect)
// ============================================================================

export function LobbyHangarScene({
  bundleId,
  weaponId,
  skinId,
  turntableYawRef,
}: {
  bundleId: BundleId;
  weaponId: WeaponId;
  skinId: SkinId;
  turntableYawRef: React.MutableRefObject<number>;
}) {
  const platformGroupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const {floorTex, containerTex, crateTex} = useWarehouseTextures();

  useFrame(({clock}, delta) => {
    const dt = Math.min(delta, 0.08);
    if (platformGroupRef.current) {
      platformGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        platformGroupRef.current.rotation.y,
        turntableYawRef.current,
        Math.min(1, dt * 10),
      );
    }
    if (ringRef.current) {
      const pulse = 0.9 + Math.sin(clock.getElapsedTime() * 2.4) * 0.3;
      const mat = ringRef.current.material as THREE.MeshStandardMaterial;
      if (mat) mat.emissiveIntensity = pulse;
    }
  });

  return (
    <group>
      {/* Illuminated Concrete & Steel Hangar Floor */}
      <mesh position={[0, -0.25, 0]} receiveShadow>
        <boxGeometry args={[36, 0.5, 36]} />
        <meshStandardMaterial
          color="#334155"
          map={floorTex ?? undefined}
          roughness={0.82}
          metalness={0.2}
        />
      </mesh>

      {/* Rotating Tactical Turntable Platform + Player Operative */}
      <group ref={platformGroupRef} position={[0, 0, 0]}>
        <mesh position={[0, 0.14, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[1.45, 1.65, 0.28, 32]} />
          <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh ref={ringRef} position={[0, 0.285, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.34, 1.46, 36]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={1.1}
            side={THREE.DoubleSide}
          />
        </mesh>

        <group position={[0, 0.28, 0]} rotation={[0, Math.PI - 0.18, 0]}>
          <OperativeModel
            bundleId={bundleId}
            weaponId={weaponId}
            skinId={skinId}
            animState="idle"
            lobbyInspect
          />
        </group>
      </group>

      {/* Background Tactical Hangar Props */}
      <mesh position={[-5.2, 1.5, -5.8]} rotation={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.4, 3.0, 2.4]} />
        <meshStandardMaterial
          color="#1d4ed8"
          map={containerTex ?? undefined}
          metalness={0.4}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[5.6, 1.5, -6.2]} rotation={[0, -0.4, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.4, 3.0, 2.4]} />
        <meshStandardMaterial
          color="#b45309"
          map={containerTex ?? undefined}
          metalness={0.4}
          roughness={0.55}
        />
      </mesh>
      <mesh position={[-3.2, 0.6, -3.4]} rotation={[0, 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.2, 1.2, 1.2]} />
        <meshStandardMaterial color="#ffffff" map={crateTex ?? undefined} roughness={0.85} />
      </mesh>
      <mesh position={[3.3, 0.5, -3.6]} rotation={[0, -0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.0, 1.0, 1.0]} />
        <meshStandardMaterial color="#ffffff" map={crateTex ?? undefined} roughness={0.85} />
      </mesh>

      <mesh position={[0, 4.5, -10.5]} receiveShadow>
        <boxGeometry args={[28, 10, 0.8]} />
        <meshStandardMaterial color="#1e293b" roughness={0.85} />
      </mesh>
      <mesh position={[-3.5, 4.0, -10.0]}>
        <boxGeometry args={[0.16, 6.5, 0.16]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.6} />
      </mesh>
      <mesh position={[3.5, 4.0, -10.0]}>
        <boxGeometry args={[0.16, 6.5, 0.16]} />
        <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={1.6} />
      </mesh>

      <pointLight position={[2.8, 3.2, 3.4]} intensity={24} distance={14} decay={1.4} color="#fff7ed" />
      <pointLight position={[-3.2, 2.6, -2.2]} intensity={22} distance={14} decay={1.4} color="#38bdf8" />
    </group>
  );
}
