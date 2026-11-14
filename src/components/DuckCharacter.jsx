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

// ---------- weather outfits ----------
const INK = "#1b1230";
const basic = (color, opacity = 1) =>
  new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });

// Falling drops or streaks; hidden in the still pose. `skip(x, y)` hides a drop (e.g. under the umbrella).
function particles(scene, count, { color, opacity, scale, speed, spawn, step, skip = () => false }) {
  const geometry = new THREE.SphereGeometry(1, 8, 6);
  const items = Array.from({ length: count }, (_, i) => {
    const m = new THREE.Mesh(geometry, basic(color, opacity));
    m.scale.set(...scale);
    spawn(m.position, i / count);
    scene.add(m);
    return m;
  });
  return (dt, animate) =>
    items.forEach((m) => {
      m.visible = animate;
      if (!animate) return;
      if (step(m.position, dt * speed)) spawn(m.position, Math.random());
      m.visible = !skip(m.position.x, m.position.y);
    });
}
const falling = (top, bottom, xRange) => ({
  spawn: (p, phase) => p.set((Math.random() * 2 - 1) * xRange, bottom + (top - bottom) * phase, 0.9 + Math.random() * 0.6),
  step: (p, d) => (p.y -= d) < bottom && (p.y = top, true),
});

// Adds the weather group's props and returns its per-frame pose. null = plain duck.
function dress(weather, { scene, root, head, belly, wingR, wingL, part, toon, outlineMat, shouldAnimate }) {
  const plain = { update() {} };
  if (weather === "clear") {
    // sunglasses: two lenses over the eyes, a bridge, arms and a glint on each lens
    [-1, 1].forEach((side) => {
      part(head, INK, [0.31 * side, 0.5, 0.76], [0.25, 0.21, 0.07], [0, 0.4 * side, 0]);
      part(head, INK, [0.62 * side, 0.54, 0.44], [0.03, 0.03, 0.26], [0, 0.5 * side, 0], false);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), basic(0xffffff));
      glint.position.set(0.31 * side - 0.08, 0.58, 0.84 - 0.03 * side);
      head.add(glint);
    });
    part(head, INK, [0, 0.55, 0.8], [0.1, 0.03, 0.03]);
    return plain;
  }
  if (weather === "drizzle") {
    // wings lifted over the head like a little roof, a small shiver, light drops
    const drops = particles(scene, 7, { color: "#7ec3f0", opacity: 0.85, scale: [0.05, 0.09, 0.05], speed: 2.2, ...falling(2.7, -1, 1.8) });
    return {
      update(t, dt) {
        [wingR, wingL].forEach((wing, i) => {
          const side = i === 0 ? 1 : -1;
          wing.position.set(0.08 * side, 2.02, 0.12);
          wing.scale.set(1.25, 1.9, 1.3);
          wing.rotation.set(0.12, 0, 0.8 * side);
        });
        root.rotation.x = 0.08;
        root.position.x = shouldAnimate ? Math.sin(t * 40) * 0.006 : 0;
        drops(dt, shouldAnimate);
      },
    };
  }
  if (weather === "heavyRain") {
    // umbrella held up by the right wing; rain falls everywhere except under the canopy
    const umbrella = new THREE.Group();
    umbrella.position.set(0.95, 0.62, 0.35);
    root.add(umbrella);
    const canopy = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const dome = new THREE.Mesh(canopy, toon("#3d7bd9"));
    dome.position.y = 1.55;
    dome.scale.set(1.25, 0.55, 1.25);
    dome.add(new THREE.Mesh(canopy, outlineMat));
    umbrella.add(dome);
    part(umbrella, "#e6edf7", [0, 2.12, 0], [0.06, 0.08, 0.06]); // tip
    part(umbrella, "#6b4a2b", [0, 0.78, 0], [0.035, 0.78, 0.035], [0, 0, 0], false); // shaft
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.035, 8, 16, Math.PI), toon("#6b4a2b"));
    hook.position.set(0.12, 0, 0);
    hook.rotation.z = Math.PI;
    umbrella.add(hook);
    // canopy footprint in duck space: centre x about 0.5, half-width 1.25, rim about y 2.1
    const rain = particles(scene, 14, {
      color: "#5aa9e6", opacity: 0.7, scale: [0.018, 0.16, 0.018], speed: 4.5,
      ...falling(2.9, -1, 2.2),
      skip: (x, y) => Math.abs(x - 0.5) < 1.25 && y < 2.1,
    });
    return {
      frame: { z: 10, lookY: 0.75 },
      update(t, dt) {
        wingR.rotation.z = 2.75;
        umbrella.rotation.z = 0.3 + (shouldAnimate ? Math.sin(t * 1.5) * 0.05 : 0);
        rain(dt, shouldAnimate);
      },
    };
  }
  if (weather === "thunderstorm") {
    // red raincoat with hood and sleeves; leans and sways into the wind, hem flaps, wind streaks
    const COAT = "#e5484d";
    belly.visible = false;
    part(root, COAT, [0, -0.04, 0], [1.06, 0.92, 1.0]);
    [0.12, -0.24].forEach((y) => part(root, "#ffffff", [0, y, 1.0], [0.05, 0.05, 0.03], [0, 0, 0], false));
    [wingR, wingL].forEach((wing) => wing.children[0].material.uniforms.uColor.value.set(COAT));
    part(head, COAT, [0, 0.5, -0.1], [0.86, 0.82, 0.8]);
    const hem = new THREE.Group();
    hem.position.set(0, -0.55, -0.78);
    part(hem, COAT, [0, -0.12, -0.05], [0.55, 0.22, 0.1]);
    root.add(hem);
    const wind = particles(scene, 5, {
      color: "#8fa6bf", opacity: 0.75, scale: [0.38, 0.014, 0.014], speed: 5,
      spawn: (p, phase) => p.set(2.6 - phase * 5.2, -0.6 + Math.random() * 2.8, 1.3),
      step: (p, d) => (p.x -= d) < -2.6 && (p.x = 2.6, true),
    });
    return {
      update(t, dt) {
        root.rotation.z = -0.12 + (shouldAnimate ? Math.sin(t * 1.7) * 0.05 : 0);
        hem.rotation.x = shouldAnimate ? Math.sin(t * 9) * 0.25 : 0.1;
        wind(dt, shouldAnimate);
      },
    };
  }
  if (weather === "phone") {
    // red telephone handset at the right ear, held by the right wing, with a curly cord
    const RED = "#e5484d";
    // head-local points: earpiece beside the right eye, mouthpiece by the cheek
    const ear = new THREE.Vector3(0.84, 0.5, 0.02), mouth = new THREE.Vector3(0.62, 0, 0.52);
    const half = ear.distanceTo(mouth) / 2;
    const y = ear.clone().sub(mouth).normalize();
    const mid = ear.clone().add(mouth).multiplyScalar(0.5);
    const out = mid.clone().sub(new THREE.Vector3(0, 0.38, 0)).normalize();
    const x = out.sub(y.clone().multiplyScalar(out.dot(y))).normalize();
    const handset = new THREE.Group();
    handset.position.copy(mid);
    handset.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
    handset.scale.setScalar(1.25); // still reads as a phone at the 220px Scout size
    head.add(handset);
    [half, -half].forEach((h) => part(handset, RED, [0.03, h, 0], [0.09, 0.15, 0.15])); // ear and mouth cups
    part(handset, RED, [0.13, 0, 0], [0.07, half + 0.02, 0.08]); // handle
    // curly cord hanging straight down from the mouthpiece
    const start = mouth.clone().addScaledVector(y, -0.12);
    const coil = Array.from({ length: 90 }, (_, i) => {
      const a = i * 0.55, f = i / 89;
      return start.clone().add(new THREE.Vector3(0.05 * Math.cos(a), -f * 0.9, 0.05 * Math.sin(a) + f * 0.3));
    });
    head.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 240, 0.014, 6), toon(RED)));
    return {
      update() {
        // wing up and forward to the handle; the head mostly stays put so the handset stays in the wing
        wingR.rotation.set(0.38, 0, Math.PI);
        head.rotation.y *= 0.2;
        head.rotation.x *= 0.3;
      },
    };
  }
  return plain;
}

export default function DuckCharacter({ size = 260, animated = true, weather = null }) {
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
    const belly = part(root, CREAM, [0, -0.12, 0.6], [0.64, 0.7, 0.4], [0, 0, 0], false);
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

    const outfit = dress(weather, { scene, root, head, belly, wingR, wingL, part, toon, outlineMat, shouldAnimate });
    // props that reach above the head need a wider shot
    if (outfit.frame) {
      camera.position.z = outfit.frame.z;
      camera.lookAt(0, outfit.frame.lookY, 0);
    }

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
      outfit.update(t, dt);

      const s = 1.5 - hopY * 0.25;
      shadow.scale.set(s, s, s);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    if (shouldAnimate) tick();
    else {
      outfit.update(0, 0);
      renderer.render(scene, camera);
    }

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
  }, [animated, weather]);

  return <div ref={mountRef} style={{ width: size, height: size }} aria-label="Cute duck" data-weather={weather ?? "plain"} />;
}
