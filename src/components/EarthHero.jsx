import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { ArrowRight, LocateFixed } from "lucide-react";
import "./EarthHero.css";
import adyaLogo from "../assets/adya-logo.svg";

// Textures: by default loaded from the three.js examples server.
// For production, download them into /public/textures and set TEX = "/textures/".
const TEX = "https://threejs.org/examples/textures/planets/";

const earthVert = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const earthFrag = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform sampler2D specMap;
  uniform vec3 sunDir;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 N = normalize(vWorldNormal);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndl = dot(N, normalize(sunDir));

    // soft terminator between day and night
    float dayAmt = smoothstep(-0.12, 0.28, ndl);

    vec3 day = texture2D(dayMap, vUv).rgb;
    vec3 night = texture2D(nightMap, vUv).rgb;

    // diffuse day side, slightly warm
    vec3 lit = day * (0.12 + 1.15 * max(ndl, 0.0)) * vec3(1.0, 0.96, 0.9);

    // ocean specular
    float spec = texture2D(specMap, vUv).r;
    vec3 H = normalize(normalize(sunDir) + V);
    float s = pow(max(dot(N, H), 0.0), 60.0) * spec * 0.9;
    lit += vec3(0.85, 0.92, 1.0) * s * dayAmt;

    // dark side: faint ambient + city lights (warm orange)
    vec3 dark = day * 0.025 + night * vec3(1.6, 1.0, 0.55) * 1.4;

    vec3 col = mix(dark, lit, dayAmt);

    // thin rim light at the edge of the planet
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += vec3(0.15, 0.4, 1.0) * rim * (0.25 + 0.9 * dayAmt);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

const atmoVert = /* glsl */ `
  varying vec3 vN;
  varying vec3 vWorldNormal;
  void main() {
    vN = normalize(normalMatrix * normal);
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const atmoFrag = /* glsl */ `
  uniform vec3 sunDir;
  varying vec3 vN;
  varying vec3 vWorldNormal;
  void main() {
    float i = pow(max(0.68 - dot(vN, vec3(0.0, 0.0, 1.0)), 0.0), 3.5);
    float sun = smoothstep(-0.4, 0.6, dot(normalize(vWorldNormal), normalize(sunDir)));
    vec3 col = mix(vec3(0.05, 0.12, 0.45), vec3(0.25, 0.55, 1.0), sun);
    gl_FragColor = vec4(col, 1.0) * i * 2.2;
  }
`;

export default function EarthHero({ title = "ADYA", onLocated }) {
  const mountRef = useRef(null);
  const locateRef = useRef(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    let w = mount.clientWidth;
    let h = mount.clientHeight;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch (e) {
      console.warn("WebGL unavailable, showing fallback background.", e);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x02030a);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 0, 4.2);

    const sunDir = new THREE.Vector3(-1.0, 0.25, 0.6).normalize();

    // ----- textures -----
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const load = (file, srgb = true) => {
      const t = loader.load(TEX + file);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      return t;
    };
    const dayMap = load("earth_atmos_2048.jpg");
    const nightMap = load("earth_lights_2048.png");
    const specMap = load("earth_specular_2048.jpg", false);
    const cloudMap = load("earth_clouds_1024.png");

    // ----- earth group (tilted) -----
    const globe = new THREE.Group();
    globe.position.set(0, -0.55, 0);
    globe.rotation.z = THREE.MathUtils.degToRad(-12);
    scene.add(globe);

    const earth = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 128, 128),
      new THREE.ShaderMaterial({
        vertexShader: earthVert,
        fragmentShader: earthFrag,
        uniforms: {
          dayMap: { value: dayMap },
          nightMap: { value: nightMap },
          specMap: { value: specMap },
          sunDir: { value: sunDir },
        },
      })
    );
    earth.rotation.y = 1.9; // start facing Europe / Africa / Asia
    globe.add(earth);

    // clouds
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.copy(sunDir).multiplyScalar(10);
    scene.add(sun, new THREE.AmbientLight(0x112244, 0.15));

    const clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.615, 96, 96),
      new THREE.MeshLambertMaterial({
        map: cloudMap,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    clouds.rotation.y = 1.9;
    globe.add(clouds);

    // atmosphere
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(1.6 * 1.14, 96, 96),
      new THREE.ShaderMaterial({
        vertexShader: atmoVert,
        fragmentShader: atmoFrag,
        uniforms: { sunDir: { value: sunDir } },
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      })
    );
    globe.add(atmo);

    // ----- location marker (child of earth, so it rotates with it) -----
    const marker = new THREE.Group();
    marker.visible = false;
    marker.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 24, 24),
        new THREE.MeshBasicMaterial({ color: 0xffd23f })
      )
    );
    const rings = [0, 1].map(() => {
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.095, 64),
        new THREE.MeshBasicMaterial({
          color: 0xffd23f,
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      r.position.z = 0.002;
      marker.add(r);
      return r;
    });
    // glowing beam rising from the surface
    const beamGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.4, 12);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 0.2);
    marker.add(
      new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffe08a,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    earth.add(marker);

    let target = null; // { rotY, tilt }
    let tilt = 0;
    let cloudOffset = 0;
    let zoomAt = null;
    // zoom state: the camera orbits from its start pose to a point straight above the marker
    const V = {
      c: new THREE.Vector3(),
      m: new THREE.Vector3(),
      n: new THREE.Vector3(),
      d: new THREE.Vector3(),
      look: new THREE.Vector3(),
      full: new THREE.Quaternion(),
      q: new THREE.Quaternion(),
      id: new THREE.Quaternion(),
    };
    let zoomFrom = null;

    locateRef.current = (lat, lon) => {
      const la = THREE.MathUtils.degToRad(lat);
      const lo = THREE.MathUtils.degToRad(lon);
      // matches three.js SphereGeometry UV layout
      const n = new THREE.Vector3(
        Math.cos(la) * Math.cos(lo),
        Math.sin(la),
        -Math.cos(la) * Math.sin(lo)
      );
      marker.position.copy(n).multiplyScalar(1.605);
      marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
      marker.visible = true;
      target = { rotY: -Math.PI / 2 - lo, tilt: la * 0.6 };
      zoomAt = clock.elapsedTime + 1.1; // start zooming once the globe has turned
    };

    // ----- stars -----
    const N = 1800;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const r = 30 + Math.random() * 30;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      pos[i * 3 + 2] = r * Math.cos(ph);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xaac4ff,
        size: 0.12,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      })
    );
    scene.add(stars);

    // ----- interaction -----
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      mouse.tx = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.ty = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove);

    const onResize = () => {
      w = mount.clientWidth;
      h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    // ----- loop -----
    const clock = new THREE.Clock();
    let raf;
    const tick = () => {
      const dt = clock.getDelta();
      if (target) {
        let d = target.rotY - earth.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d)); // shortest way round
        earth.rotation.y += d * Math.min(1, dt * 2.5);
        tilt += (target.tilt - tilt) * Math.min(1, dt * 2.5);
      } else {
        earth.rotation.y += dt * 0.04;
      }
      cloudOffset += dt * 0.012;
      clouds.rotation.y = earth.rotation.y + cloudOffset;

      const t = clock.elapsedTime;
      rings.forEach((r, i) => {
        const p = (t * 0.6 + i * 0.5) % 1;
        r.scale.setScalar(1 + p * 4);
        r.material.opacity = (1 - p) * 0.8;
      });
      stars.rotation.y += dt * 0.004;

      mouse.x += (mouse.tx - mouse.x) * 0.04;
      mouse.y += (mouse.ty - mouse.y) * 0.04;
      // ---- zoom progress (0..1, eased) ----
      const zp = zoomAt === null ? 0 : THREE.MathUtils.clamp((t - zoomAt) / 3.2, 0, 1);
      const e = zp < 0.5 ? 4 * zp * zp * zp : 1 - Math.pow(-2 * zp + 2, 3) / 2;

      // mouse parallax fades out so the marker ends up exactly centred
      globe.rotation.x = tilt + mouse.y * 0.12 * (1 - e);
      globe.position.x = mouse.x * 0.15 * (1 - e);

      if (zp > 0) {
        earth.getWorldPosition(V.c);
        marker.getWorldPosition(V.m);
        V.n.copy(V.m).sub(V.c).normalize(); // outward normal at the location

        if (!zoomFrom) {
          const off = camera.position.clone().sub(V.c);
          zoomFrom = { dir: off.clone().normalize(), dist: off.length() };
        }
        // swing the camera direction from its start to the marker's normal, never entering the globe
        V.full.setFromUnitVectors(zoomFrom.dir, V.n);
        V.q.copy(V.id).slerp(V.full, e);
        V.d.copy(zoomFrom.dir).applyQuaternion(V.q);
        const dist = THREE.MathUtils.lerp(zoomFrom.dist, 1.6 + 0.75, e);
        camera.position.copy(V.c).addScaledVector(V.d, dist);

        V.look.set(0, -0.2, 0).lerp(V.m, e); // end looking exactly at the marker
        camera.lookAt(V.look);
      } else {
        camera.position.set(mouse.x * 0.1, 0, 4.2);
        camera.lookAt(0, -0.2, 0);
      }

      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      [dayMap, nightMap, specMap, cloudMap].forEach((t) => t.dispose());
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  const search = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setStatus("Searching…");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ph&q=${encodeURIComponent(q)}`
      );
      if (!res.ok) throw new Error('Location search unavailable');
      const data = await res.json();
      if (!data.length) return setStatus("Location not found");
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error('Invalid location');
      locateRef.current?.(lat, lon);
      setStatus(data[0].display_name);
      setLeaving(true);
      onLocated?.({ lat, lon, label: data[0].display_name });
    } catch {
      setStatus("Search failed. Check your connection.");
    }
  };

  const useMyLocation = () => {
    if (!navigator.geolocation) return setStatus("Geolocation not supported");
    setStatus("Locating…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locateRef.current?.(coords.latitude, coords.longitude);
        setStatus("Your current location");
        setLeaving(true);
        onLocated?.({ lat: coords.latitude, lon: coords.longitude, label: "Your current location" });
      },
      () => setStatus("Location permission denied")
    );
  };

  return (
    <section className="earth-hero">
      <div className="earth-canvas" ref={mountRef} />
      <div className={`earth-content${leaving ? " leaving" : ""}`}>
      <h1 className="earth-title">
        <img src={adyaLogo} alt={title} />
      </h1>
      <form className="earth-search" onSubmit={search}>
        <div className="earth-search-row">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter your location (e.g. Naga, Philippines)"
            aria-label="Your location"
          />
          <button type="submit">
            Go
            <ArrowRight size={18} aria-hidden="true" />
          </button>
          <button type="button" className="ghost" onClick={useMyLocation} title="Use my location" aria-label="Use my location">
            <LocateFixed size={20} aria-hidden="true" />
          </button>
        </div>
        {status && <p className="earth-status">{status}</p>}
      </form>
      </div>
      <div className="earth-vignette" />

    </section>
  );
}
