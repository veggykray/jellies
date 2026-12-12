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
  // nothing that casts shadows moves (except doors, which ask for an update while they swing, and
  // the shown interior changing),
  // so the shadow map is drawn once instead of every frame
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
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
      aoRadius: 0.6, distanceFalloff: 0.5, intensity: 2.0, aoSamples: 10, denoiseSamples: 6, denoiseRadius: 8,
      color: new THREE.Color(0.05, 0.03, 0.03), gammaCorrection: false, halfRes: false,
    });
    // Round 7 moving-shadow fix: N8AO's "transparency aware" mode (switched on by itself whenever the scene
    // has anything see-through) re-draws every transparent object twice more each frame and fades the AO
    // under them by their alpha. Our glow halos, membranes and tentacles are additive or nearly clear, so
    // this cut hard squares and soft blobs out of the AO that slid across floors as the camera moved.
    // AO from solid things only is what we want; it is also two fewer scene renders a frame on High.
    this.ao.configuration.transparencyAware = false;
    this.ao.autoDetectTransparency = false;
    composer.addPass(this.ao);
    // only genuinely bright things bloom (lamp cores just touch it, fire blooms properly; see GLOW in
    // src/materials/library.js); a tighter radius keeps it a glow round the lamp, not a haze over the room
    this.bloom = new BloomEffect({ intensity: 0.42, luminanceThreshold: 1.05, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.55, resolutionScale: 0.5 });
    composer.addPass(new EffectPass(camera, this.bloom));
    this.tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    composer.addPass(new EffectPass(camera, this.tone, new SMAAEffect()));
    this.enabled = true;
  }
  // 'off' = plain render with ACES on the renderer, 'bloom' = no AO, 'full' = everything
  // (ambient occlusion always at half resolution: it is soft anyway and costs a quarter as much)
  setLevel(level) {
    this.enabled = level !== 'off';
    this.renderer.toneMapping = this.enabled ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.ao.enabled = level === 'full';
    this.ao.configuration.halfRes = true;
    this.ao.configuration.aoSamples = 8; this.ao.configuration.denoiseSamples = 4;
  }
  setSize(w, h) { this.composer.setSize(w, h); this.ao.setSize?.(w, h); }
  render(dt) {
    if (this.enabled) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
