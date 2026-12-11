// Camera controls: orbit/preview (drag to orbit, scroll to zoom, right-drag to pan, preset views)
// and first-person walking (WASD + mouse look, collision, stays on the platform).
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

export class Controls {
  constructor(camera, dom, nav) {
    this.camera = camera; this.dom = dom; this.nav = nav;
    this.mode = 'orbit';
    const orbit = this.orbit = new OrbitControls(camera, dom);
    orbit.enableDamping = true; orbit.dampingFactor = 0.08;
    orbit.minDistance = 0.4; orbit.maxDistance = 700; orbit.maxPolarAngle = Math.PI * 0.95;
    orbit.zoomSpeed = 1.2; orbit.panSpeed = 0.8; orbit.rotateSpeed = 0.6;
    orbit.screenSpacePanning = true;
    this.tween = null;
    // walking state
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.eyeY = EYE; this.footY = 0;
    this.keys = new Set();
    this.dragging = false;
    this.onChange = () => {};
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      const k = e.key.toLowerCase();
      if (k === 'tab' || k === 'f') { e.preventDefault(); this.toggle(); return; }
      this.keys.add(k);
      if (this.mode === 'walk' && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('click', () => { if (this.mode === 'walk' && document.pointerLockElement !== dom) dom.requestPointerLock?.()?.catch?.(() => {}); });
    dom.addEventListener('pointerdown', (e) => { if (this.mode === 'walk') { this.dragging = true; this.lx = e.clientX; this.ly = e.clientY; } });
    addEventListener('pointerup', () => { this.dragging = false; });
    addEventListener('mousemove', (e) => {
      if (this.mode !== 'walk') return;
      let dx = 0, dy = 0;
      if (document.pointerLockElement === dom) { dx = e.movementX; dy = e.movementY; }
      else if (this.dragging) { dx = e.clientX - this.lx; dy = e.clientY - this.ly; this.lx = e.clientX; this.ly = e.clientY; }
      this.yaw -= dx * 0.0022; this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.0022, -1.45, 1.45);
    });
    document.addEventListener('pointerlockchange', () => this.onChange());
  }

  setView(name, instant = false) {
    const v = VIEWS[name]; if (!v) return;
    if (this.mode === 'walk') this.setMode('orbit');
    const to = { pos: new THREE.Vector3(...v.pos), target: new THREE.Vector3(...v.target) };
    if (instant) { this.camera.position.copy(to.pos); this.orbit.target.copy(to.target); this.orbit.update(); this.tween = null; return; }
    this.tween = { t: 0, from: { pos: this.camera.position.clone(), target: this.orbit.target.clone() }, to };
  }

  setMode(mode) {
    if (mode === this.mode) return;
    if (mode === 'walk') {
      const c = this.camera.position, foot = c.y - EYE, g = this.nav.groundAt(c.x, c.z, foot + 1);
      if (Math.abs(foot - g) < 2.5 && this.nav.canStand(c.x, c.z, g)) {
        this.pos.set(c.x, 0, c.z); this.footY = g;
        const d = new THREE.Vector3(); this.camera.getWorldDirection(d);
        this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
      } else {
        this.pos.set(2.6, 0, 12.5); this.footY = this.nav.groundAt(2.6, 12.5);
        this.yaw = Math.atan2(-(0 - 2.6), -(-3 - 12.5)); this.pitch = 0.04;
      }
      this.eyeY = this.footY + EYE;
      this.orbit.enabled = false; this.tween = null;
      this.mode = 'walk';
    } else {
      document.exitPointerLock?.();
      const f = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
      this.orbit.target.copy(this.camera.position).addScaledVector(f, 4);
      this.orbit.enabled = true; this.mode = 'orbit';
      this.orbit.update();
    }
    this.onChange();
  }
  toggle() { this.setMode(this.mode === 'walk' ? 'orbit' : 'walk'); }

  update(dt) {
    if (this.mode === 'orbit') {
      if (this.tween) {
        const w = this.tween; w.t = Math.min(1, w.t + dt / 1.4);
        const e = w.t < 0.5 ? 4 * w.t ** 3 : 1 - (-2 * w.t + 2) ** 3 / 2;
        this.camera.position.lerpVectors(w.from.pos, w.to.pos, e); this.orbit.target.lerpVectors(w.from.target, w.to.target, e);
        if (w.t >= 1) this.tween = null;
      }
      this.orbit.update();
      return;
    }
    // walking
    const k = this.keys, run = k.has('shift') ? 2.0 : 1;
    const f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const s = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    // arrows left/right turn
    this.yaw += ((k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0)) * dt * 1.8;
    if (f || s) {
      const sp = 3.0 * run * dt, l = Math.hypot(f, s);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const dx = (fx * f + rx * s) / l * sp, dz = (fz * f + rz * s) / l * sp;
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
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }
}
