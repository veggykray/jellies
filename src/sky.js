// Golden-hour sky dome (gradient, low sun, soft cirrus) and the environment map made from it,
// which gives the iridescent shells something warm to reflect.
import * as THREE from 'three';
import { GLSL_NOISE, GLSL_SKY, SUN_DIR } from './util.js';

function skyMaterial(withWisps = true) {
  return new THREE.ShaderMaterial({
    name: 'sky', side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR }, uTime: { value: 0 }, uDisc: { value: withWisps ? 1 : 0.35 } },
    vertexShader: /* glsl */`
      varying vec3 vD;
      void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform float uTime; uniform float uDisc;
      varying vec3 vD;
      ${GLSL_NOISE}
      ${GLSL_SKY}
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyColor(d, uSun);
        float sd = max(dot(d, uSun), 0.0);
        c += vec3(4.0, 2.8, 1.7) * smoothstep(0.99955, 0.99975, sd) * 5.0 * uDisc;
        if (d.y > 0.0) {
          vec2 q = d.xz / (d.y + 0.14);
          float w = jfbm(vec3(q.x * 0.55 + uTime * 0.003, q.y * 2.0, 3.0));
          float w2 = jfbm(vec3(q * 1.7 + 4.0, 1.0));
          float wisp = smoothstep(0.52, 0.82, w * 0.8 + w2 * 0.35) * smoothstep(0.0, 0.07, d.y) * (1.0 - smoothstep(0.3, 0.75, d.y));
          vec3 wc = mix(vec3(1.05, 0.62, 0.72), vec3(1.9, 1.2, 0.7), pow(sd, 2.5));
          c = mix(c, wc, wisp * 0.6);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function buildSky() {
  const mat = skyMaterial(true);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky';
  return {
    mesh,
    update(t, camera) { mat.uniforms.uTime.value = t; mesh.position.copy(camera.position); },
  };
}

// PMREM environment from the sky (no wisps, softened sun) for reflections and ambient light
export function makeEnvironment(renderer) {
  const scene = new THREE.Scene();
  const m = skyMaterial(false);
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 64, 32), m));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(scene, 0.02, 0.1, 200);
  pm.dispose();
  return rt.texture;
}
