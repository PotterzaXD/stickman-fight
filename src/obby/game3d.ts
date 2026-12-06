import * as THREE from 'three';
import { STAGES, buildCourse, type Block, type Course } from './course';

/*
 * Parkour Obby in 3D: a stickman (like a Roblox character, but a stickman) runs and jumps through the 50 stages.
 * The camera follows behind (3rd person) or sits in the head (1st person); drag to look around.
 */

const GRAV = 55;
const JUMP = 17.5;
const BOUNCE = 30;
const SPEED = 11;
/** Half the stickman's width for walls and floors (about where its feet and arms are). */
const HX = 0.28;
/** Kill bricks only get you when your body really touches them. */
const KILL_HX = 0.2;
const HEIGHT = 2.6;
const STEP = 1 / 120;
const VANISH_AFTER = 0.7;
const VANISH_BACK = 3;
const THIRD = 12;

export interface ObbyInput {
  /** Move: x = right, y = forward, each -1..1. */
  move: { x: number; y: number };
  jump: boolean;
}

export interface ObbyEvents {
  checkpoint(n: number): void;
  fell(): void;
  finish(): void;
}

interface Rt {
  b: Block;
  mesh: THREE.Mesh;
  /** Vanishing blocks: seconds stood on, then seconds gone. */
  stood: number;
  gone: number;
}

export class ObbyGame {
  readonly course: Course = buildCourse();
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
  private sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private rts: Rt[] = [];
  private model = new THREE.Group();
  private parts: { legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D };
  private time = 0;
  private acc = 0;
  private walk = 0;
  private face = Math.PI;
  private onBlock: Rt | null = null;
  private coyote = 0;
  private jumpHeld = false;
  private bursts: { pts: THREE.Points; vel: Float32Array; t: number }[] = [];
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  /** Camera: yaw (around), pitch (up/down) and distance (0 = 1st person). */
  yaw = 0;
  pitch = 0.32;
  dist = THIRD;
  stage = 1;
  done = false;
  paused = false;

  constructor(
    canvas: HTMLCanvasElement,
    startStage: number,
    private input: ObbyInput,
    private ev: ObbyEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.background = skyTexture();
    this.scene.fog = new THREE.Fog(0xbfe3ff, 60, 210);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8899cc, 1.4));
    this.sun.position.set(30, 60, 20);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -40;
    sc.right = 40;
    sc.top = 40;
    sc.bottom = -40;
    sc.near = 1;
    sc.far = 160;
    this.scene.add(this.sun, this.sun.target);
    this.buildBlocks();
    this.buildClouds();
    this.parts = this.buildStickman();
    this.scene.add(this.model);
    this.stage = Math.max(1, Math.min(STAGES, startStage));
    this.respawn();
  }

  private buildBlocks() {
    const mats = new Map<string, THREE.Material>();
    const mat = (b: Block) => {
      const key = b.kind + b.color;
      let m = mats.get(key);
      if (!m) {
        const glow = b.kind === 'kill' || b.kind === 'bounce' || b.kind === 'finish';
        m = new THREE.MeshStandardMaterial({
          color: b.color,
          roughness: 0.55,
          metalness: b.kind === 'finish' ? 0.4 : 0.05,
          emissive: glow ? b.color : '#000000',
          emissiveIntensity: glow ? 0.55 : 0,
          transparent: b.kind === 'vanish',
          opacity: b.kind === 'vanish' ? 0.85 : 1,
        });
        mats.set(key, m);
      }
      return b.kind === 'vanish' ? m.clone() : m;
    };
    for (const b of this.course.blocks) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2), mat(b));
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = b.kind !== 'kill';
      mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.rts.push({ b, mesh, stood: 0, gone: 0 });
      // Edges, so blocks stand out from each other.
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25 }));
      mesh.add(edges);
      if (b.kind === 'check' && b.n) {
        const sign = numberSprite(String(b.n));
        sign.position.set(-b.hx + 0.4, b.hy + 3.2, 0);
        mesh.add(sign);
        // A flag pole with a flag in the stage's colour.
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 4), new THREE.MeshStandardMaterial({ color: 0xeeeeee }));
        pole.position.set(b.hx - 0.5, b.hy + 2, b.hz - 0.5);
        mesh.add(pole);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshStandardMaterial({ color: `hsl(${(b.n * 37) % 360}, 85%, 55%)`, side: THREE.DoubleSide }));
        flag.position.set(b.hx - 0.5 - 0.7, b.hy + 3.5, b.hz - 0.5);
        mesh.add(flag);
      }
      if (b.kind === 'finish') {
        const sign = numberSprite('🏆', '#ffd600');
        sign.position.set(0, b.hy + 4, 0);
        sign.scale.multiplyScalar(1.6);
        mesh.add(sign);
      }
    }
  }

  private buildClouds() {
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
    const geo = new THREE.SphereGeometry(1, 12, 8);
    const end = this.course.spawns[STAGES + 1];
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 140; i++) {
      const g = new THREE.Group();
      const z = 40 + r() * (end.z - 80);
      const x = (r() - 0.5) * 260;
      const y = -30 - r() * 30 + (r() < 0.3 ? 70 + r() * 40 : 0);
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(k * 4 - 6 + r() * 2, r() * 2, r() * 3);
        m.scale.set(4 + r() * 3, 2 + r() * 1.5, 3 + r() * 2);
        g.add(m);
      }
      g.position.set(x, y, z);
      this.scene.add(g);
    }
  }

  /** The stickman: black limbs, a round head with eyes. Pivots at the hips and shoulders for walking. */
  private buildStickman() {
    const black = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 });
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const limb = (len: number, r: number) => {
      const pivot = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), black);
      m.position.y = -len / 2 - r;
      m.castShadow = true;
      pivot.add(m);
      return pivot;
    };
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.9, 4, 8), black);
    body.position.y = 1.5;
    body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), black);
    head.position.y = 2.2;
    head.castShadow = true;
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), white);
      eye.position.set(s * 0.15, 0.06, 0.37);
      head.add(eye);
    }
    const legL = limb(0.75, 0.12);
    const legR = limb(0.75, 0.12);
    legL.position.set(-0.17, 1.0, 0);
    legR.position.set(0.17, 1.0, 0);
    const armL = limb(0.65, 0.1);
    const armR = limb(0.65, 0.1);
    armL.position.set(-0.3, 1.85, 0);
    armR.position.set(0.3, 1.85, 0);
    this.model.add(body, head, legL, legR, armL, armR);
    return { legL, legR, armL, armR };
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  get firstPerson() {
    return this.dist < 0.5;
  }

  /** Back to the checkpoint of the stage you're on. */
  respawn() {
    const s = this.course.spawns[this.stage];
    this.pos.set(s.x, s.y + 0.01, s.z);
    this.vel.set(0, 0, 0);
    this.onBlock = null;
    this.yaw = 0;
    this.face = Math.PI;
  }

  /** Start over from stage 1 (after clearing them all). */
  restart() {
    this.stage = 1;
    this.done = false;
    this.respawn();
  }

  frame(dt: number) {
    dt = Math.min(0.05, dt);
    if (!this.paused) {
      this.acc += dt;
      while (this.acc >= STEP) {
        this.step(STEP);
        this.acc -= STEP;
      }
    }
    this.animate(dt);
    this.render();
  }

  private blockPos(rt: Rt, t: number) {
    const b = rt.b;
    if (!b.move) return { x: b.ox, y: b.oy, z: b.oz };
    const o = Math.sin(t * b.move.speed + b.move.phase) * b.move.amp;
    return { x: b.ox + (b.move.ax === 'x' ? o : 0), y: b.oy + (b.move.ax === 'y' ? o : 0), z: b.oz + (b.move.ax === 'z' ? o : 0) };
  }

  private step(dt: number) {
    this.time += dt;
    // Moving platforms move (and carry whoever stands on them).
    for (const rt of this.rts) {
      if (rt.b.move) {
        const p = this.blockPos(rt, this.time);
        const dx = p.x - rt.b.x;
        const dy = p.y - rt.b.y;
        const dz = p.z - rt.b.z;
        rt.b.x = p.x;
        rt.b.y = p.y;
        rt.b.z = p.z;
        if (this.onBlock === rt) {
          this.pos.x += dx;
          this.pos.z += dz;
          if (dy > 0) this.pos.y += dy;
        }
      }
      if (rt.b.kind === 'vanish') {
        if (rt.gone > 0) {
          rt.gone -= dt;
          if (rt.gone <= 0) rt.stood = 0;
        } else if (this.onBlock === rt) {
          rt.stood += dt;
          if (rt.stood > VANISH_AFTER) rt.gone = VANISH_BACK;
        }
      }
    }
    // Walk the way the camera faces.
    const { x: ix, y: iy } = this.input.move;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wx = (ix * cos - iy * sin) * SPEED;
    const wz = (-ix * sin - iy * cos) * SPEED;
    const grounded = this.onBlock !== null;
    const a = grounded ? 18 : 7;
    this.vel.x += (wx - this.vel.x) * Math.min(1, a * dt);
    this.vel.z += (wz - this.vel.z) * Math.min(1, a * dt);
    if (Math.hypot(wx, wz) > 0.5) this.face = Math.atan2(wx, wz);
    // Jump
    this.coyote = grounded ? 0.1 : this.coyote - dt;
    if (this.input.jump && !this.jumpHeld && this.coyote > 0) {
      this.vel.y = JUMP;
      this.coyote = 0;
      this.onBlock = null;
    }
    this.jumpHeld = this.input.jump;
    this.vel.y -= GRAV * dt;
    if (this.vel.y < -60) this.vel.y = -60;
    // Move one axis at a time.
    this.moveAxis('x', this.vel.x * dt);
    this.moveAxis('z', this.vel.z * dt);
    this.onBlock = null;
    this.moveAxis('y', this.vel.y * dt);
    // Touching a kill brick, or falling far below: back to the checkpoint.
    for (const rt of this.rts) {
      if (rt.b.kind !== 'kill') continue;
      if (this.overlaps(rt.b, KILL_HX, -0.05)) return this.die();
    }
    const low = Math.min(this.course.low[this.stage] ?? 0, this.course.low[this.stage + 1] ?? 0);
    if (this.pos.y < low - 25) return this.die();
    // Standing on a checkpoint or the finish.
    const on = (this.onBlock as Rt | null)?.b;
    if (on?.kind === 'check' && on.n && on.n > this.stage) {
      this.stage = on.n;
      this.ev.checkpoint(on.n);
      this.burst(this.pos.x, this.pos.y + 1, 0xffffff);
    }
    if (on?.kind === 'bounce') {
      this.vel.y = BOUNCE;
      this.onBlock = null;
      this.burst(this.pos.x, this.pos.y, 0x76ff03);
    }
    if (on?.kind === 'finish' && !this.done) {
      this.done = true;
      this.burst(this.pos.x, this.pos.y + 2, 0xffd600);
      this.ev.finish();
    }
  }

  private die() {
    this.burst(this.pos.x, this.pos.y + 1.2, 0x212121);
    this.ev.fell();
    this.respawn();
  }

  private solid(rt: Rt) {
    return rt.b.kind !== 'kill' && !(rt.b.kind === 'vanish' && rt.gone > 0);
  }

  private overlaps(b: Block, hx = HX, pad = 0) {
    const p = this.pos;
    return p.x + hx + pad > b.x - b.hx && p.x - hx - pad < b.x + b.hx && p.z + hx + pad > b.z - b.hz && p.z - hx - pad < b.z + b.hz && p.y + HEIGHT + pad > b.y - b.hy && p.y - pad < b.y + b.hy;
  }

  private moveAxis(ax: 'x' | 'y' | 'z', d: number) {
    if (!d) return;
    this.pos[ax] += d;
    for (const rt of this.rts) {
      if (!this.solid(rt) || !this.overlaps(rt.b)) continue;
      const b = rt.b;
      if (ax === 'y') {
        if (d < 0) {
          this.pos.y = b.y + b.hy;
          this.vel.y = 0;
          this.onBlock = rt;
        } else {
          this.pos.y = b.y - b.hy - HEIGHT - 0.001;
          this.vel.y = Math.min(0, this.vel.y);
        }
      } else {
        // Step up onto low ledges instead of bumping into them.
        const top = b.y + b.hy;
        if (top - this.pos.y < 0.45 && top - this.pos.y > 0) {
          this.pos.y = top;
          continue;
        }
        const c = ax === 'x' ? b.x : b.z;
        const h = ax === 'x' ? b.hx : b.hz;
        this.pos[ax] = d > 0 ? c - h - HX - 0.001 : c + h + HX + 0.001;
        this.vel[ax] = 0;
      }
    }
  }

  private burst(x: number, y: number, color: number) {
    const n = 26;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr.set([x, y, this.pos.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      vel.set([Math.cos(a) * 6 * (1 - up), 4 + up * 8, Math.sin(a) * 6 * (1 - up)], i * 3);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.35, transparent: true }));
    this.scene.add(pts);
    this.bursts.push({ pts, vel, t: 0 });
  }

  private animate(dt: number) {
    // Vanishing blocks fade while you stand on them, and are gone for a moment.
    for (const rt of this.rts) {
      // Only draw what's near (the fog hides the rest anyway).
      const near = Math.abs(rt.b.z - this.pos.z) < 230;
      rt.mesh.visible = near;
      if (!near) continue;
      if (rt.b.kind === 'vanish') {
        const m = rt.mesh.material as THREE.MeshStandardMaterial;
        rt.mesh.visible = rt.gone <= 0;
        m.opacity = 0.85 * (1 - (rt.stood / VANISH_AFTER) * 0.7);
      }
      if (rt.b.move) rt.mesh.position.set(rt.b.x, rt.b.y, rt.b.z);
      if (rt.b.kind === 'bounce' || rt.b.kind === 'kill') {
        const m = rt.mesh.material as THREE.MeshStandardMaterial;
        m.emissiveIntensity = 0.45 + Math.sin(this.time * 6) * 0.2;
      }
    }
    // The stickman
    this.model.position.copy(this.pos);
    let dr = this.face - this.model.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    this.model.rotation.y += dr * Math.min(1, dt * 14);
    const sp = Math.hypot(this.vel.x, this.vel.z);
    const air = this.onBlock === null;
    if (!air && sp > 0.5) this.walk += dt * sp * 1.2;
    const sw = air ? 0 : Math.sin(this.walk) * Math.min(1, sp / SPEED) * 0.9;
    const { legL, legR, armL, armR } = this.parts;
    legL.rotation.x = air ? -0.5 : sw;
    legR.rotation.x = air ? 0.3 : -sw;
    armL.rotation.x = air ? -2.6 : -sw;
    armR.rotation.x = air ? -2.6 : sw;
    armL.rotation.z = air ? -0.3 : -0.12;
    armR.rotation.z = air ? 0.3 : 0.12;
    this.model.visible = !this.firstPerson;
    // Bursts
    for (const b of this.bursts) {
      b.t += dt;
      const arr = b.pts.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < arr.count; i++) {
        b.vel[i * 3 + 1] -= 20 * dt;
        arr.setXYZ(i, arr.getX(i) + b.vel[i * 3] * dt, arr.getY(i) + b.vel[i * 3 + 1] * dt, arr.getZ(i) + b.vel[i * 3 + 2] * dt);
      }
      arr.needsUpdate = true;
      (b.pts.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - b.t);
    }
    for (const b of this.bursts.filter((b) => b.t >= 1)) {
      this.scene.remove(b.pts);
      b.pts.geometry.dispose();
    }
    this.bursts = this.bursts.filter((b) => b.t < 1);
  }

  private render() {
    const head = new THREE.Vector3(this.pos.x, this.pos.y + 2.25, this.pos.z);
    const cp = Math.cos(this.pitch);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
    if (this.firstPerson) {
      this.camera.position.copy(head);
      this.camera.lookAt(head.clone().sub(dir));
    } else {
      const target = new THREE.Vector3(this.pos.x, this.pos.y + 2, this.pos.z);
      this.camera.position.copy(target).addScaledVector(dir, this.dist);
      this.camera.lookAt(target);
    }
    this.sun.position.set(this.pos.x + 30, this.pos.y + 60, this.pos.z + 20);
    this.sun.target.position.copy(this.pos);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
    this.renderer.dispose();
  }
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#4fc3f7');
  g.addColorStop(0.55, '#b3e5fc');
  g.addColorStop(1, '#fce4ec');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A big number (the stage) on a round sign that always faces you. */
function numberSprite(text: string, bg = '#212121') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 130px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 136);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex }));
  s.scale.set(2.2, 2.2, 1);
  return s;
}
