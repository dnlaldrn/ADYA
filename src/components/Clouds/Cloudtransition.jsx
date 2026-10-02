import { useEffect, useRef } from "react";
import * as THREE from "three";

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Raymarched volumetric clouds. The camera flies forward (uFly) through a
// cloud layer; uCover grows the layer until it fills the screen, then fades
// to the page background colour so the next page appears seamlessly.
const frag = /* glsl */ `
  uniform vec2 uRes;
  uniform float uFly;
  uniform float uCover;
  varying vec2 vUv;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p, int oct) {
    float a = 0.5, s = 0.0;
    for (int i = 0; i < 4; i++) {
      if (i >= oct) break;
      s += a * noise(p);
      p = p * 2.03 + 11.7;
      a *= 0.5;
    }
    return s;
  }

  float dens(vec3 p, int oct) {
    float h = 1.1 + uCover * 3.5;
    float mask = smoothstep(h, h * 0.35, abs(p.y));
    if (mask <= 0.0) return 0.0;
    float n = fbm(p * 0.75, oct);
    float th = 0.60 - uCover * 0.22;
    return smoothstep(th, th + 0.28, n) * mask * 1.6;
  }

  void main() {
    vec2 uv = (vUv - 0.5) * 2.0;
    uv.x *= uRes.x / uRes.y;
    vec3 ro = vec3(0.0, 0.0, uFly);
    vec3 rd = normalize(vec3(uv, 1.1));
    vec3 sun = normalize(vec3(0.5, 0.8, 0.3));

    vec3 col = vec3(0.0);
    float T = 1.0;
    float t = 0.2 + hash(vec3(gl_FragCoord.xy, uFly)) * 0.15;

    for (int i = 0; i < 36; i++) {
      vec3 p = ro + rd * t;
      float d = dens(p, 4);
      float dt = 0.14 + t * 0.07;
      if (d > 0.005) {
        float ls = dens(p + sun * 0.45, 2);
        float shade = exp(-ls * 1.8);
        vec3 c = mix(vec3(0.48, 0.56, 0.72), vec3(1.0, 0.97, 0.92), shade);
        c += vec3(1.0, 0.9, 0.75) * pow(shade, 6.0) * 0.25;   // sunlit edges
        float a = 1.0 - exp(-d * dt * 3.2);
        col += T * a * c;
        T *= 1.0 - a;
        if (T < 0.02) break;
      }
      t += dt;
      if (t > 16.0) break;
    }

    vec3 bg = vec3(0.933, 0.953, 0.984);            // #eef3fb
    float w = smoothstep(0.82, 1.0, uCover);
    gl_FragColor = vec4(col * (1.0 - w) + bg * w, mix(1.0 - T, 1.0, w));
  }
`;

export default function CloudTransition({ active, delay = 1800, duration = 4200, onDone }) {
  const mountRef = useRef(null);
  const doneRef = useRef(onDone);

  // keep the latest callback without touching the ref during render
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    if (!active) return;
    const mount = mountRef.current;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false });
    } catch {
      const t = setTimeout(() => doneRef.current?.(), delay + duration);
      return () => clearTimeout(t);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 0.65)); // keep the raymarch cheap
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";

    const uniforms = {
      uRes: { value: new THREE.Vector2(mount.clientWidth, mount.clientHeight) },
      uFly: { value: 0 },
      uCover: { value: 0 },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: vert,
      fragmentShader: frag,
      uniforms,
      transparent: true,
      depthTest: false,
      blending: THREE.CustomBlending,       // output is premultiplied
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const scene = new THREE.Scene();
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    scene.add(quad);

    const onResize = () => {
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      uniforms.uRes.value.set(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener("resize", onResize);

    const start = performance.now();
    let raf;
    let finished = false;
    const tick = () => {
      const el = (performance.now() - start - delay) / 1000;
      const k = THREE.MathUtils.clamp(el / (duration / 1000), 0, 1);
      uniforms.uCover.value = k * k * (3 - 2 * k);
      uniforms.uFly.value = Math.max(el, 0) * 1.4 + k * k * 12;
      renderer.render(scene, cam);
      if (k >= 1 && !finished) {
        finished = true;
        doneRef.current?.();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      quad.geometry.dispose();
      mat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [active, delay, duration]);

  if (!active) return null;
  return <div ref={mountRef} style={{ position: "fixed", inset: 0, zIndex: 50 }} />;
}