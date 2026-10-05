import { useEffect, useRef } from "react";
import * as THREE from "three";

// ---------- toon (cel) shader ----------
const toonVert = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;
const toonFrag = /* glsl */ `
  uniform vec3 uColor;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(vV);
    vec3 L = normalize(vec3(0.5, 0.8, 0.6));
    float nl = dot(N, L);
    // two hard light bands with a cool tinted shadow
    float band = smoothstep(0.05, 0.12, nl) * 0.55 + smoothstep(0.5, 0.56, nl) * 0.45;
    vec3 col = mix(uColor * vec3(0.62, 0.58, 0.8), uColor, band);
    // soft rim + stylised specular dot
    col += vec3(1.0, 0.95, 0.8) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.22;
    float spec = pow(max(dot(N, normalize(L + V)), 0.0), 60.0);
    col += vec3(1.0) * step(0.5, spec) * 0.35;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

// ---------- screen-space outline (inverted hull) ----------
const outVert = /* glsl */ `
  uniform float uWidth;
  uniform float uAspect;
  void main() {
    vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * normal);
    vec2 d = normalize(n.xy + 1e-5);
    clip.xy += vec2(d.x / uAspect, d.y) * uWidth * clip.w;
    gl_Position = clip;
  }
`;
const outFrag = /* glsl */ `
  uniform vec3 uColor;
  void main() {
    gl_FragColor = vec4(uColor, 1.0);
    #include <colorspace_fragment>
  }
`;

// ---------- soft ground shadow ----------
const shadowFrag = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float a = smoothstep(1.0, 0.0, length(vUv - 0.5) * 2.0) * 0.3;
    gl_FragColor = vec4(0.12, 0.17, 0.35, a);
  }
`;
const shadowVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export default function DuckCharacter({ size = 260, animated = true }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    const shouldAnimate = animated && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return; // no WebGL: render nothing
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, mount.clientWidth / mount.clientHeight, 0.1, 50);
    camera.position.set(0, 0.7, 8.5);
    camera.lookAt(0, 0.45, 0);

    // ---------- materials & helpers ----------
    const toon = (hex) =>
      new THREE.ShaderMaterial({
        vertexShader: toonVert,
        fragmentShader: toonFrag,
        uniforms: { uColor: { value: new THREE.Color(hex) } },
      });
    const outlineMat = new THREE.ShaderMaterial({
      vertexShader: outVert,
      fragmentShader: outFrag,
      uniforms: {
        uWidth: { value: 0.012 },
        uAspect: { value: mount.clientWidth / mount.clientHeight },
        uColor: { value: new THREE.Color("#5a3414") },
      },
      side: THREE.BackSide,
    });
    const sphere = new THREE.SphereGeometry(1, 48, 32);
    const part = (parent, color, pos, scale, rot = [0, 0, 0], outline = true) => {
      const m = new THREE.Mesh(sphere, toon(color));
      m.position.set(...pos);
      m.scale.set(...scale);
      m.rotation.set(...rot);
      if (outline) m.add(new THREE.Mesh(sphere, outlineMat));
      parent.add(m);
      return m;
    };

    const YELLOW = "#ffd23f";
    const CREAM = "#fff1a8";
    const ORANGE = "#ff8a1f";

    // ---------- duck ----------
    const root = new THREE.Group();
    scene.add(root);

    part(root, YELLOW, [0, 0, 0], [1.0, 0.88, 0.95]); // body
    part(root, CREAM, [0, -0.12, 0.6], [0.64, 0.7, 0.4], [0, 0, 0], false); // belly
    part(root, ORANGE, [-0.38, -0.86, 0.28], [0.28, 0.07, 0.38]); // feet
    part(root, ORANGE, [0.38, -0.86, 0.28], [0.28, 0.07, 0.38]);
    const tail = part(root, YELLOW, [0, 0.05, -0.95], [0.2, 0.16, 0.26], [-0.5, 0, 0]);

    // wings pivot at the shoulder
    const mkWing = (side) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.88 * side, 0.3, 0);
      part(pivot, YELLOW, [0.06 * side, -0.35, 0], [0.17, 0.45, 0.35]);
      root.add(pivot);
      return pivot;
    };
    const wingR = mkWing(1);
    const wingL = mkWing(-1);

    // head
    const head = new THREE.Group();
    head.position.set(0, 0.8, 0.05);
    root.add(head);
    part(head, YELLOW, [0, 0.38, 0], [0.8, 0.74, 0.76]);
    // tuft
    part(head, YELLOW, [0, 1.12, 0.08], [0.05, 0.2, 0.05], [0, 0, 0]);
    part(head, YELLOW, [-0.08, 1.1, 0.06], [0.045, 0.17, 0.045], [0, 0, 0.5]);
    part(head, YELLOW, [0.08, 1.1, 0.06], [0.045, 0.17, 0.045], [0, 0, -0.5]);
    // beak
    part(head, ORANGE, [0, 0.27, 0.74], [0.34, 0.13, 0.3]);
    part(head, "#ff7a14", [0, 0.17, 0.7], [0.27, 0.09, 0.24]);
    // cheeks
    part(head, "#ff9fb2", [-0.5, 0.24, 0.5], [0.13, 0.08, 0.05], [0, -0.75, 0], false);
    part(head, "#ff9fb2", [0.5, 0.24, 0.5], [0.13, 0.08, 0.05], [0, 0.75, 0], false);

    // eyes: white ball -> pivot rotates the pupil around it
    const eyePivots = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      pivot.position.set(0.31 * side, 0.5, 0.58);
      part(pivot, "#ffffff", [0, 0, 0], [0.2, 0.2, 0.2]);
      part(pivot, "#1b1230", [0, 0, 0.115], [0.095, 0.095, 0.095], [0, 0, 0], false);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
      hl.position.set(0.035, 0.045, 0.185);
      pivot.add(hl);
      head.add(pivot);
      return pivot;
    });

    // shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 48),
      new THREE.ShaderMaterial({ vertexShader: shadowVert, fragmentShader: shadowFrag, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.95;
    shadow.scale.set(1.5, 1.5, 1.5);
    scene.add(shadow);

    // ---------- cursor tracking ----------
    const tgt = { x: 0, y: 0 };
    const head_ = { x: 0, y: 0 };
    const eye_ = { x: 0, y: 0 };
    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const onMove = (e) => {
      const r = mount.getBoundingClientRect();
      tgt.x = clamp((e.clientX - (r.left + r.width / 2)) / (window.innerWidth * 0.45));
      tgt.y = clamp((e.clientY - (r.top + r.height / 2)) / (window.innerHeight * 0.45));
    };
    if (shouldAnimate) window.addEventListener("pointermove", onMove);

    let hopY = 0;
    let hopV = 0;
    let flap = 0;
    const onClick = () => {
      if (hopY === 0) {
        hopV = 4.2;
        flap = 1;
      }
    };
    renderer.domElement.style.cursor = shouldAnimate ? "pointer" : "inherit";
    if (shouldAnimate) renderer.domElement.addEventListener("pointerdown", onClick);

    const onResize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      outlineMat.uniforms.uAspect.value = w / h;
      if (!shouldAnimate) renderer.render(scene, camera);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    // ---------- loop ----------
    const clock = shouldAnimate ? new THREE.Clock() : null;
    let blinkStart = -10;
    let nextBlink = 1.5;
    let raf;
    const tick = () => {
      if (!mount.clientWidth || !mount.clientHeight) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      head_.x += (tgt.x - head_.x) * Math.min(1, dt * 5);
      head_.y += (tgt.y - head_.y) * Math.min(1, dt * 5);
      eye_.x += (tgt.x - eye_.x) * Math.min(1, dt * 12);
      eye_.y += (tgt.y - eye_.y) * Math.min(1, dt * 12);

      // body / head / eyes all turn toward the cursor, each by a different amount
      root.rotation.y = head_.x * 0.25;
      root.rotation.z = -head_.x * 0.04;
      head.rotation.y = head_.x * 0.55 + Math.sin(t * 0.8) * 0.04;
      head.rotation.x = head_.y * 0.4 + Math.sin(t * 1.3) * 0.02;
      eyePivots.forEach((p) => {
        p.rotation.y = eye_.x * 0.55;
        p.rotation.x = eye_.y * 0.45;
      });

      // blink
      if (t > nextBlink) {
        blinkStart = t;
        nextBlink = t + 2.5 + Math.random() * 3;
      }
      const b = t - blinkStart;
      const blink = b < 0.16 ? Math.sin((b / 0.16) * Math.PI) : 0;
      eyePivots.forEach((p) => (p.scale.y = 1 - 0.9 * blink));

      // hop on click
      hopY += hopV * dt;
      hopV -= 14 * dt;
      if (hopY < 0) {
        hopY = 0;
        hopV = 0;
      }
      flap = Math.max(0, flap - dt * 1.4);

      // idle bob + wings + tail
      const bob = Math.sin(t * 2.2) * 0.04;
      root.position.y = bob + hopY;
      root.scale.set(1 + Math.sin(t * 4.4) * 0.008, 1 - Math.sin(t * 4.4) * 0.012, 1);
      const w = 0.18 + Math.sin(t * 2.2) * 0.03 + flap * (0.7 + Math.sin(t * 30) * 0.5);
      wingR.rotation.z = w;
      wingL.rotation.z = -w;
      tail.rotation.y = Math.sin(t * 3) * 0.3;

      const s = 1.5 - hopY * 0.25;
      shadow.scale.set(s, s, s);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    if (shouldAnimate) tick();
    else renderer.render(scene, camera);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onClick);
      scene.traverse((o) => {
        if (o.material) o.material.dispose();
        if (o.geometry && o.geometry !== sphere) o.geometry.dispose();
      });
      sphere.dispose();
      outlineMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [animated]);

  return <div ref={mountRef} style={{ width: size, height: size }} aria-label="Cute duck" />;
}
