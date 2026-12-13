// Camera controls, three modes (F or Tab cycles them; the on-screen buttons pick one):
//  - Orbit:  drag to orbit, scroll to zoom, right- or middle-drag to pan, arrow keys move the target. The
//            target can go anywhere (any jelly, any tunnel); zoom out far enough to see every jellyfish.
//  - Fly:    WASD + mouse look, Space / E up, Q / Ctrl down, Shift for faster. Smooth acceleration. A floor
//            above the clouds and a ceiling, and you can't fly through a bell wall into a jellyfish whose town
//            isn't the detailed one (the iris doors and tunnels always let you through).
//  - Walk:   first person on the walkable surfaces (WASD + mouse look, collision), riding the swaying
//            tunnel floors (the `ride` hook adds the tunnel's sway to the eye).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export const VIEWS = {
  front: { label: 'Front', pos: [6.5, 3.1, 15.5], target: [0, 3.3, -2.5] },
  roof: { label: 'Roof', pos: [8.5, 11.8, 6.5], target: [0, 6.2, -3] },
  door: { label: 'Doorway', pos: [2.4, 1.9, 7.6], target: [0, 1.9, -1] },
  interior: { label: 'Interior', pos: [0.9, 2.2, 0.4], target: [-0.6, 1.7, -5.8] },
  bridge: { label: 'Bridge', pos: [24.5, 3.4, 15.5], target: [1, 3.5, -2] },
  sky: { label: 'Jellyfish', pos: [29.5, 2.4, 9.5], target: [300, 25, -470] },
  town: { label: 'Town', pos: [-12, 4, 8], target: [-28, -7, -14] },
  streets: { label: 'Streets', pos: [-8, -6, 13], target: [-23, -8, 25] },
  ramp: { label: 'Ramp', pos: [-30, 3, 16], target: [-16, -5, 0] },
  above: { label: 'Above', pos: [0, 30, 60], target: [0, -8, 0] },
  wide: { label: 'Wide', pos: [62, 20, 92], target: [2, -2, 0] },
  below: { label: 'Below', pos: [95, -95, 130], target: [0, -40, 0] },
};

const EYE = 1.62;
export const MODES = ['orbit', 'fly', 'walk'];
const FLY_SPEED = 14, FLY_FAST = 5; // m/s, and the Shift multiplier
export const FLY_FLOOR = -150, FLY_CEIL = 320; // metres (the cloud tops are lower still)

export class Controls {
  constructor(camera, dom, nav) {
    this.camera = camera; this.dom = dom; this.nav = nav;
    this.mode = 'orbit';
    const orbit = this.orbit = new OrbitControls(camera, dom);
    orbit.enableDamping = true; orbit.dampingFactor = 0.08;
    orbit.minDistance = 0.4; orbit.maxDistance = 1800; orbit.maxPolarAngle = Math.PI * 0.95;
    orbit.zoomSpeed = 1.2; orbit.panSpeed = 0.8; orbit.rotateSpeed = 0.6;
    orbit.screenSpacePanning = true;
    orbit.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.tween = null;
    // walking / flying state
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.eyeY = EYE; this.footY = 0;
    this.vel = new THREE.Vector3();
    this.keys = new Set();
    this.dragging = false;
    this.onChange = () => {};
    /** hooks set by main.js */
    this.ride = null;          // (x, z, footY) -> Vector3 offset of a swaying floor, or null
    this.flyBlocked = null;    // (from, to) -> true if that move would go through a bell wall
    this.fallbackSpawn = null; // () -> { x, z, yaw } where walking starts if the camera isn't over ground
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k === 'tab' || k === 'f') { e.preventDefault(); if (!e.repeat) this.cycle(); return; }
      this.keys.add(k);
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    const looking = () => this.mode === 'walk' || this.mode === 'fly';
    dom.addEventListener('click', () => { if (looking() && document.pointerLockElement !== dom) dom.requestPointerLock?.()?.catch?.(() => {}); });
    dom.addEventListener('pointerdown', (e) => { if (looking()) { this.dragging = true; this.lx = e.clientX; this.ly = e.clientY; } });
    addEventListener('pointerup', () => { this.dragging = false; });
    addEventListener('mousemove', (e) => {
      if (!looking()) return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === dom) { dx = e.movementX; dy = e.movementY; }
      else if (this.dragging) { dx = e.clientX - this.lx; dy = e.clientY - this.ly; this.lx = e.clientX; this.ly = e.clientY; }
      this.yaw -= dx * 0.0022; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.5, 1.5);
    });
    document.addEventListener('pointerlockchange', () => this.onChange());
  }

  setView(name, instant = false) {
    const v = VIEWS[name]; if (!v) return;
    if (this.mode !== 'orbit') this.setMode('orbit');
    const to = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
    if (instant) { this.camera.position.copy(to.pos); this.orbit.target.copy(to.target); this.orbit.update(); this.tween = null; return; }
    this.tween = { t: 0, from: { pos: this.camera.position.clone(), target: this.orbit.target.clone() }, to };
  }

  /** look direction from the camera (for leaving orbit) */
  _lookFromCamera() { const d = new THREE.Vector3(); this.camera.getWorldDirection(d); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)); }

  setMode(mode) {
    if (mode === this.mode) return;
    const from = this.mode;
    if (from === 'orbit') this._lookFromCamera();
    if (mode === 'walk') {
      const c = this.camera.position, foot = c.y - EYE, g = this.nav.groundAt(c.x, c.z, foot + 1);
      if (Math.abs(foot - g) < 2.5 && this.nav.canStand(c.x, c.z, g)) {
        this.pos.set(c.x, 0, c.z); this.footY = g;
      } else {
        const sp = this.fallbackSpawn?.() ?? { x: 2.6, z: 12.5, yaw: Math.atan2(2.6, 15.5) };
        this.pos.set(sp.x, 0, sp.z); this.footY = this.nav.groundAt(sp.x, sp.z, sp.y ?? Infinity);
        this.yaw = sp.yaw; this.pitch = 0.04;
      }
      this.eyeY = this.footY + EYE;
      this.orbit.enabled = false; this.tween = null;
    } else if (mode === 'fly') {
      this.pos.copy(this.camera.position); this.vel.set(0, 0, 0);
      this.orbit.enabled = false; this.tween = null;
    } else {
      document.exitPointerLock?.();
      const f = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      this.orbit.target.copy(this.camera.position).addScaledVector(f, from === 'fly' ? 12 : 4);
      this.orbit.enabled = true;
    }
    this.mode = mode;
    if (mode === 'orbit') this.orbit.update();
    this.onChange();
  }
  cycle() { this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]); }
  toggle() { this.cycle(); }

  update(dt, t = 0) {
    const k = this.keys;
    if (this.mode === 'orbit') {
      if (this.tween) {
        const w = this.tween; w.t = Math.min(1, w.t + dt / 1.4);
        const e = w.t < 0.5 ? 4 * w.t ** 3 : 1 - (-2 * w.t + 2) ** 3 / 2;
        this.camera.position.lerpVectors(w.from.pos, w.to.pos, e); this.orbit.target.lerpVectors(w.from.target, w.to.target, e);
        if (w.t >= 1) this.tween = null;
      }
      // arrow keys / WASD slide the orbit target (and the camera with it) across the world
      const f = (k.has('arrowup') || k.has('w') ? 1 : 0) - (k.has('arrowdown') || k.has('s') ? 1 : 0);
      const s = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
      const v = (k.has(' ') || k.has('e') ? 1 : 0) - (k.has('q') || k.has('control') ? 1 : 0);
      if (f || s || v) {
        this.tween = null;
        const dist = this.camera.position.distanceTo(this.orbit.target), sp = Math.max(4, dist * 0.7) * (k.has('shift') ? 3 : 1) * dt;
        const d = new THREE.Vector3(); this.camera.getWorldDirection(d); d.y = 0; d.normalize();
        const r = new THREE.Vector3(-d.z, 0, d.x);
        const move = d.multiplyScalar(f * sp).addScaledVector(r, s * sp).add(new THREE.Vector3(0, v * sp, 0));
        this.orbit.target.add(move); this.camera.position.add(move);
      }
      this.orbit.update();
      return;
    }
    // arrows left/right turn (walk and fly)
    this.yaw += ((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * dt * 1.8;
    const fw = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const st = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    if (this.mode === 'fly') {
      const up = (k.has(' ') || k.has('e') ? 1 : 0) - (k.has('q') || k.has('control') ? 1 : 0);
      const cp = Math.cos(this.pitch);
      const fwd = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const want = fwd.multiplyScalar(fw).addScaledVector(right, st).add(new THREE.Vector3(0, up, 0));
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(FLY_SPEED * (k.has('shift') ? FLY_FAST : 1));
      this.vel.lerp(want, 1 - Math.exp(-dt * 4)); // smooth start and stop
      const next = this.pos.clone().addScaledVector(this.vel, dt);
      next.y = THREE.MathUtils.clamp(next.y, FLY_FLOOR, FLY_CEIL);
      if (Math.hypot(next.x, next.z) > 2600) next.multiplyScalar(2600 / Math.hypot(next.x, next.z)).setY(next.y);
      if (this.flyBlocked?.(this.pos, next)) {
        // slide: try each axis on its own, otherwise stop
        let moved = false;
        for (const ax of ['x', 'y', 'z']) { const q = this.pos.clone(); q[ax] = next[ax]; if (!this.flyBlocked(this.pos, q)) { this.pos.copy(q); moved = true; } }
        if (!moved) this.vel.multiplyScalar(0.5);
      } else this.pos.copy(next);
      this.camera.position.copy(this.pos);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      return;
    }
    // walking
    // round 11: the ground under you moves (the jelly bobs, a tunnel flexes with it): ride it. A small change since
    // last frame is the floor carrying you, so the eye moves with it exactly (no lag, no head-bob); real steps (kerbs,
    // stairs, > 4 cm) still ease in below.
    {
      const g = this.nav.groundAt(this.pos.x, this.pos.z, this.footY + 0.05), d = g - this.footY;
      if (Math.abs(d) < 0.04) { this.footY = g; this.eyeY += d; }
    }
    const run = k.has('shift') ? 2.0 : 1;
    if (fw || st) {
      const sp = 3.0 * run * dt, l = Math.hypot(fw, st);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * fw + rx * st) / l * sp, dz = (fz * fw + rz * st) / l * sp;
      const n = this.nav, p = this.pos;
      // step in small pieces so thin walls can't be skipped, sliding along whatever blocks us
      const steps = Math.ceil(Math.hypot(dx, dz) / 0.08);
      for (let i = 0; i < steps; i++) {
        const sx = dx / steps, sz = dz / steps;
        const y = this.footY;
        if (n.canStand(p.x + sx, p.z + sz, y)) { p.x += sx; p.z += sz; }
        else if (n.canStand(p.x + sx, p.z, y)) p.x += sx;
        else if (n.canStand(p.x, p.z + sz, y)) p.z += sz;
        else continue;
        this.footY = n.groundAt(p.x, p.z, y);
      }
    }
    const target = this.footY + EYE;
    this.eyeY += (target - this.eyeY) * (1 - Math.exp(-dt * 10));
    this.camera.position.set(this.pos.x, this.eyeY, this.pos.z);
    // on a swaying tunnel floor: ride it (same formula and time as the vertex shader, so no jitter)
    const r = this.ride?.(this.pos.x, this.pos.z, this.footY, t);
    if (r) this.camera.position.add(r);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
