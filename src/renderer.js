// Renderer + post-processing, adapted from Hebbleford's main.js setup:
// half-float composer, N8AO ambient occlusion, mipmap bloom, ACES filmic tone mapping, SMAA.
import * as THREE from 'three';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode, SMAAEffect } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';

export function createRenderer(container, { shot = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: shot });
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer; this.scene = scene; this.camera = camera;
    const composer = this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 });
    composer.addPass(new RenderPass(scene, camera));
    this.ao = new N8AOPostPass(scene, camera, innerWidth, innerHeight);
    Object.assign(this.ao.configuration, {
      aoRadius: 1.4, distanceFalloff: 1.0, intensity: 2.2, aoSamples: 10, denoiseSamples: 6, denoiseRadius: 8,
      color: new THREE.Color(0.05, 0.03, 0.03), gammaCorrection: false, halfRes: false,
    });
    composer.addPass(this.ao);
    this.bloom = new BloomEffect({ intensity: 0.75, luminanceThreshold: 0.82, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.72 });
    composer.addPass(new EffectPass(camera, this.bloom));
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    composer.addPass(new EffectPass(camera, this.tone, new SMAAEffect()));
    this.enabled = true;
  }
  // 'off' = plain render with ACES on the renderer, 'bloom' = no AO, 'full' = everything
  setLevel(level) {
    this.enabled = level !== 'off';
    this.renderer.toneMapping = this.enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.ao.enabled = level === 'full';
    this.ao.configuration.halfRes = level !== 'full';
  }
  setSize(w, h) { this.composer.setSize(w, h); this.ao.setSize?.(w, h); }
  render(dt) {
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
