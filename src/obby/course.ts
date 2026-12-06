/*
 * Parkour Obby (December 6): the 50 stages. Every stage starts on a checkpoint pad and is a run of obstacles that gets
 * harder as you go: hops, thin beams, stairs, kill bricks to jump over, moving platforms, bounce pads, zigzags,
 * blocks that vanish when you stand on them, and tiny pillars over lava. The course runs away from the start (-z).
 * It is made from a fixed seed, so it's the same course every time.
 */

export const STAGES = 50;

export type BlockKind = 'solid' | 'kill' | 'bounce' | 'check' | 'finish' | 'vanish';

export interface Block {
  /** Centre. */
  x: number;
  y: number;
  z: number;
  /** Half sizes. */
  hx: number;
  hy: number;
  hz: number;
  kind: BlockKind;
  color: string;
  /** Which stage it belongs to (1-50). */
  stage: number;
  /** A checkpoint's number (1-50). */
  n?: number;
  /** Moving platforms slide back and forth. */
  move?: { ax: 'x' | 'y' | 'z'; amp: number; speed: number; phase: number };
  /** Where it started (moving platforms move around this). */
  ox: number;
  oy: number;
  oz: number;
}

/** The top of the stage's checkpoint pad: where you come back after a fall. */
export interface Spawn {
  x: number;
  y: number;
  z: number;
}

export interface Course {
  blocks: Block[];
  /** spawns[n] = checkpoint n (1-50). */
  spawns: Spawn[];
  /** The lowest block of each stage (falling far under it sends you back). */
  low: number[];
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A bright colour for a stage (the hue walks around the rainbow), a little lighter or darker per block. */
export function stageColor(stage: number, k: number, light = 58) {
  const hue = (stage * 37 + k * 23) % 360;
  return `hsl(${hue}, 85%, ${light + ((k * 7) % 3) * 6 - 6}%)`;
}

type Kind = 'hop' | 'beam' | 'stairs' | 'killrun' | 'mover' | 'bounce' | 'zigzag' | 'vanish' | 'pillars' | 'lift';

/** Which obstacles a stage can use (new ones come in as you go). */
function pool(stage: number): Kind[] {
  const out: Kind[] = ['hop', 'hop', 'beam'];
  if (stage >= 3) out.push('stairs');
  if (stage >= 4) out.push('killrun');
  if (stage >= 6) out.push('mover');
  if (stage >= 8) out.push('bounce');
  if (stage >= 10) out.push('zigzag');
  if (stage >= 14) out.push('vanish');
  if (stage >= 18) out.push('pillars', 'killrun');
  if (stage >= 24) out.push('lift', 'mover');
  if (stage >= 32) out.push('vanish', 'pillars');
  return out;
}

export function buildCourse(): Course {
  const blocks: Block[] = [];
  const spawns: Spawn[] = [{ x: 0, y: 0, z: 0 }];
  const low: number[] = [0];
  const r = rng(20261206);
  // The cursor: the middle of the far edge of the last thing you stand on (its top).
  let cx = 0;
  let cy = 0;
  let cz = 0;
  let stage = 1;
  let k = 0;
  const add = (b: Omit<Block, 'ox' | 'oy' | 'oz' | 'stage' | 'color'> & { color?: string }) => {
    const block: Block = { ...b, color: b.color ?? stageColor(stage, k++), stage, ox: b.x, oy: b.y, oz: b.z };
    blocks.push(block);
    return block;
  };
  /** A box whose top is at `top`, centred at (x, z), going away from the start. Moves the cursor to its far edge. */
  const slab = (x: number, top: number, zNear: number, w: number, d: number, kind: BlockKind = 'solid', thick = 0.6) => {
    const b = add({ x, y: top - thick, z: zNear - d / 2, hx: w / 2, hy: thick, hz: d / 2, kind });
    cx = x;
    cy = top;
    cz = zNear - d;
    return b;
  };

  for (stage = 1; stage <= STAGES; stage++) {
    const d = (stage - 1) / (STAGES - 1);
    // The checkpoint pad (stage 1's is the start).
    const padTop = cy;
    const pad = add({ x: cx, y: padTop - 0.6, z: cz - 3, hx: 3, hy: 0.6, hz: 3, kind: 'check', n: stage, color: '#f5f5f5' });
    spawns[stage] = { x: pad.x, y: padTop, z: pad.z };
    cz -= 6;
    let minY = padTop;
    const steps = 5 + Math.floor(stage / 9);
    const kinds = pool(stage);
    let last: Kind | null = null;
    for (let i = 0; i < steps; i++) {
      let kind = kinds[Math.floor(r() * kinds.length)];
      if (kind === last && kind !== 'hop') kind = 'hop';
      last = kind;
      const gap = 2 + 2.2 * d + r() * 0.8;
      const size = 3.2 - 1.5 * d;
      switch (kind) {
        case 'hop': {
          const dy = (r() - 0.35) * 2;
          const dx = (r() - 0.5) * 3;
          slab(cx + dx, cy + dy, cz - gap, size, size);
          break;
        }
        case 'beam': {
          const w = Math.max(0.6, 1.2 - 0.5 * d);
          slab(cx, cy, cz - gap * 0.7, w, 8 + r() * 4);
          break;
        }
        case 'stairs': {
          for (let s = 0; s < 4; s++) slab(cx + (s % 2 ? 1 : -1) * 0.8, cy + 1.4, cz - 1.6 - d * 1.2, size * 0.9, size * 0.9);
          break;
        }
        case 'killrun': {
          // A long floor with kill-brick strips across it to jump over.
          // Thin strips with plenty of floor between them.
          const strips = 2 + Math.floor(d * 1.5);
          const len = 5 + strips * 5.5;
          const z0 = cz - gap * 0.6;
          slab(cx, cy, z0, 4, len);
          for (let s = 0; s < strips; s++) {
            const zz = z0 - 4 - s * 5.5;
            add({ x: cx, y: cy + 0.1, z: zz, hx: 2.05, hy: 0.2, hz: 0.35 + d * 0.2, kind: 'kill', color: '#ff1744' });
          }
          break;
        }
        case 'mover': {
          // A platform sliding side to side over a wide gap.
          const far = 3.5 + d * 1.5;
          const mz = cz - far;
          add({ x: cx, y: cy - 0.5, z: mz - 1.6, hx: 1.6, hy: 0.5, hz: 1.6, kind: 'solid', color: '#b388ff', move: { ax: 'x', amp: 3 + d * 2, speed: 1 + d * 0.8, phase: r() * 6 } });
          slab(cx, cy, mz - 3.2 - far, size, size);
          break;
        }
        case 'lift': {
          // A platform going up and down: ride it to the high ledge.
          const lz = cz - gap;
          add({ x: cx, y: cy - 0.5, z: lz - 1.6, hx: 1.6, hy: 0.5, hz: 1.6, kind: 'solid', color: '#7c4dff', move: { ax: 'y', amp: 2.6, speed: 0.9, phase: r() * 6 } });
          slab(cx, cy + 4.5, lz - 3.2 - 2, size, size);
          break;
        }
        case 'bounce': {
          slab(cx, cy, cz - gap, 2.6, 2.6, 'bounce');
          slab(cx + (r() - 0.5) * 2, cy + 6, cz - 2.5, size + 0.5, size + 0.5);
          break;
        }
        case 'zigzag': {
          for (let s = 0; s < 4; s++) slab((s % 2 ? 1 : -1) * (2 + 0.6 * d) + cx * 0.3, cy + (r() - 0.5), cz - gap * 0.8, size * 0.85, size * 0.85);
          break;
        }
        case 'vanish': {
          for (let s = 0; s < 3; s++) slab(cx + (r() - 0.5) * 2, cy, cz - gap * 0.8, size, size, 'vanish');
          break;
        }
        case 'pillars': {
          // Tiny pillars over a lava floor.
          const n = 4;
          const z0 = cz;
          const span = n * (gap * 0.7 + 1.2) + 2;
          add({ x: cx, y: cy - 3, z: z0 - span / 2, hx: 4.5, hy: 0.4, hz: span / 2, kind: 'kill', color: '#ff6d00' });
          const pw = Math.max(1, 1.6 - 0.5 * d);
          const lavaX = cx;
          for (let s = 0; s < n; s++) {
            const top = cy;
            const px = lavaX + (r() - 0.5) * 3;
            const pz = cz - gap * 0.7 - pw / 2;
            add({ x: px, y: top - 1.6, z: pz, hx: pw / 2, hy: 1.6, hz: pw / 2, kind: 'solid' });
            cx = px;
            cz = pz - pw / 2;
          }
          break;
        }
      }
      minY = Math.min(minY, cy);
    }
    cz -= 2.5;
    low[stage] = minY;
  }
  // The finish: a big golden pad.
  add({ x: cx, y: cy - 0.6, z: cz - 5, hx: 5, hy: 0.6, hz: 5, kind: 'finish', color: '#ffd600' });
  spawns[STAGES + 1] = { x: cx, y: cy, z: cz - 5 };
  low[STAGES + 1] = cy;
  // Moving platforms keep their colour; everything else got the stage colour.
  return { blocks, spawns, low };
}
