// ------------------------------------------------------------
// Drake3D — a real-time, procedurally-built 3D drake model.
//
// No external model files: each drake is assembled in code from a
// smooth tapered body (a tube skinned along an S-curve spine), a
// sculpted head with snout/jaw/horns/glowing eyes, scalloped membrane
// wings with finger-struts, a back frill of sails, a tail fluke and
// clawed legs. Everything is tinted from the drake's signature colour
// and given a unique silhouette from a hash of its id, so no two look
// the same. Cinematic lighting, filmic tone-mapping and a soft contact
// shadow ground it; it auto-spins, flaps and breathes, and you can
// drag to rotate.
//
// Pure three.js (no react-three-fiber) to keep the dependency tree
// tiny. The scene is torn down and GPU memory freed on unmount.
// ------------------------------------------------------------
import { useEffect, useRef } from "react";
import * as THREE from "three";

// Deterministic 0..1 pseudo-random from a string + salt.
function hashNoise(str, salt) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}
const lighten = (hex, a) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), a);
const darken = (hex, a) => new THREE.Color(hex).lerp(new THREE.Color(0x000000), a);
const saturate = (hex, a) => {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s + a), hsl.l);
  return c;
};

export default function Drake3D({
  color = "#7a9cc6",
  rarity = "Common",
  seed = "drake",
  size = 300,
  glow = "#ffd27a",
}) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const W = size, H = size;

    // ── renderer ──
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "grab";

    // ── scene + camera ──
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(3.1, 1.7, 6.6);
    camera.lookAt(0, 0.35, 0);

    // ── lighting ──
    const hemi = new THREE.HemisphereLight(saturate(glow, 0.1), 0x1a1016, 0.75);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(glow), 1.1);
    rim.position.set(-5, 2.5, -4);
    scene.add(rim);
    const fill = new THREE.PointLight(new THREE.Color(color), 0.6, 24);
    fill.position.set(-1, -2.5, 3);
    scene.add(fill);

    // rarity tier → drives emissive self-glow + aura particle effects
    const TIERS = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Titanwing"];
    const tier = Math.max(0, TIERS.indexOf(rarity));
    const emissIntensity = [0.05, 0.08, 0.13, 0.2, 0.3, 0.42][tier] || 0.05;
    const particleCount = [5, 9, 16, 28, 46, 70][tier] || 5;

    // shape-variation noise
    const n = (s) => hashNoise(seed, s);
    const vLen = 0.85 + n(1) * 0.5;      // body length
    const vGirth = 0.9 + n(2) * 0.35;    // body girth
    const vWing = 0.9 + n(3) * 0.45;     // wing span
    const vHorn = 0.6 + n(5) * 0.7;      // horn length
    const vNeck = 0.85 + n(6) * 0.3;     // neck rise

    // ── materials ──
    const scaleMat = new THREE.MeshStandardMaterial({
      color: saturate(color, 0.08), roughness: 0.52, metalness: 0.22,
      emissive: new THREE.Color(glow), emissiveIntensity: emissIntensity, // rarity self-glow
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: lighten(color, 0.5), roughness: 0.7, metalness: 0.05,
    });
    const membraneMat = new THREE.MeshStandardMaterial({
      color: darken(saturate(color, 0.12), 0.18), roughness: 0.45, metalness: 0.1,
      side: THREE.DoubleSide, transparent: true, opacity: 0.95,
    });
    const boneMat = new THREE.MeshStandardMaterial({
      color: lighten(color, 0.38), roughness: 0.55, metalness: 0.12, flatShading: true,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: lighten(saturate(color, 0.08), 0.18), roughness: 0.4, metalness: 0.2, flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(glow), emissive: new THREE.Color(glow), emissiveIntensity: 1.8, roughness: 0.2,
    });
    const clawMat = new THREE.MeshStandardMaterial({ color: 0x15100e, roughness: 0.5, metalness: 0.3 });

    const drake = new THREE.Group();

    // ── BODY: tapered tube skinned along an S-curve spine ──
    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-3.3 * vLen, -0.15, 0),   // tail tip
      new THREE.Vector3(-2.3 * vLen, -0.05, 0),   // tail
      new THREE.Vector3(-1.2 * vLen, 0.05, 0),    // hips
      new THREE.Vector3(0.0, 0.12, 0),            // mid body
      new THREE.Vector3(1.0, 0.30, 0),            // chest
      new THREE.Vector3(1.6, 0.62 * vNeck, 0),    // neck base
      new THREE.Vector3(1.95, 1.02 * vNeck, 0),   // neck
      new THREE.Vector3(2.2, 1.3 * vNeck, 0),     // head base
    ]);
    const SEG = 120, RAD = 18;
    const baseR = 0.66 * vGirth;
    const bodyGeo = new THREE.TubeGeometry(spine, SEG, baseR, RAD, false);
    // taper: swell at the body, keep a real neck, slim to the tail
    const profile = (u) => {
      const bump = Math.exp(-Math.pow((u - 0.4) / 0.28, 2)); // gaussian belly
      let r = 0.17 + 0.9 * bump;
      if (u > 0.58) r = Math.max(r, 0.4 - (u - 0.58) * 0.18); // thick, muscular neck
      return Math.max(r, 0.12);
    };
    const pos = bodyGeo.attributes.position;
    const ringV = RAD + 1;
    const c = new THREE.Vector3();
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      spine.getPointAt(u, c);
      const f = profile(u);
      const bellyFlat = u < 0.7 ? 1 : 1; // (kept simple)
      for (let j = 0; j < ringV; j++) {
        const idx = i * ringV + j;
        const vx = pos.getX(idx), vy = pos.getY(idx), vz = pos.getZ(idx);
        let ny = c.y + (vy - c.y) * f;
        // flatten the underside a touch so the belly reads
        if (vy < c.y) ny = c.y + (vy - c.y) * f * 0.82 * bellyFlat;
        pos.setXYZ(idx, c.x + (vx - c.x) * f, ny, c.z + (vz - c.z) * f);
      }
    }
    bodyGeo.computeVertexNormals();
    const body = new THREE.Mesh(bodyGeo, scaleMat);
    drake.add(body);

    // belly stripe (lighter, along the underside of the torso)
    const bellyGeo = new THREE.CapsuleGeometry(0.34 * vGirth, 2.4 * vLen, 6, 12);
    const belly = new THREE.Mesh(bellyGeo, bellyMat);
    belly.rotation.z = Math.PI / 2;
    belly.scale.set(1, 1, 0.6);
    belly.position.set(-0.4 * vLen, -0.28, 0);
    drake.add(belly);

    // ── BACK FRILL: a low rounded crest running head→tail along the spine ──
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.quadraticCurveTo(0.3, 0.42, 0.62, 0.05); // rounded sail top
    sailShape.lineTo(0.62, 0); sailShape.lineTo(0, 0);
    const sailGeo = new THREE.ShapeGeometry(sailShape);
    const frillMat = new THREE.MeshStandardMaterial({
      color: darken(saturate(color, 0.18), 0.1), roughness: 0.5, metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const tan = new THREE.Vector3();
    for (let k = 0; k < 18; k++) {
      const u = 0.12 + (k / 17) * 0.62;
      spine.getPointAt(u, c);
      spine.getTangentAt(u, tan);
      const f = profile(u);
      const sail = new THREE.Mesh(sailGeo, frillMat);
      const h = (0.35 + f * 0.55) * (u < 0.28 ? 0.6 : 1); // shorter near tail
      sail.scale.set(0.95, h, 1);
      sail.position.set(c.x - 0.3, c.y + f * baseR * 0.82, 0);
      sail.rotation.y = Math.PI / 2; // face sideways (membrane in x-y)
      sail.rotation.z = Math.atan2(tan.y, tan.x);
      drake.add(sail);
    }

    // ── TAIL FLUKE ──
    spine.getPointAt(0.02, c);
    const flukeShape = new THREE.Shape();
    flukeShape.moveTo(0, 0); flukeShape.lineTo(-0.5, 0.75); flukeShape.lineTo(-0.1, 0.1);
    flukeShape.lineTo(-0.5, -0.65); flukeShape.lineTo(0, 0);
    const fluke = new THREE.Mesh(new THREE.ShapeGeometry(flukeShape), membraneMat);
    fluke.position.copy(c);
    fluke.rotation.y = Math.PI / 2;
    drake.add(fluke);

    // ── HEAD ──
    spine.getPointAt(1, c);
    const headGroup = new THREE.Group();
    headGroup.position.set(c.x + 0.12, c.y + 0.08, 0);
    headGroup.rotation.z = -0.35;
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 2), scaleMat);
    head.scale.set(1.2, 1.05, 0.95);
    headGroup.add(head);
    // snout
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.38, 0.86, 10), scaleMat);
    snout.rotation.z = -Math.PI / 2; snout.position.set(0.66, -0.07, 0);
    headGroup.add(snout);
    const snoutCap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), scaleMat);
    snoutCap.position.set(1.08, -0.07, 0); headGroup.add(snoutCap);
    // lower jaw
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 0.66, 8), bellyMat);
    jaw.rotation.z = -Math.PI / 2; jaw.position.set(0.6, -0.3, 0);
    headGroup.add(jaw);
    // nostrils
    for (const s of [-1, 1]) {
      const nos = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), clawMat);
      nos.position.set(1.12, 0.02, s * 0.12); headGroup.add(nos);
    }
    // brow ridges
    for (const s of [-1, 1]) {
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.16), scaleMat);
      brow.position.set(0.34, 0.3, s * 0.26); brow.rotation.z = -0.25;
      headGroup.add(brow);
    }
    // horns (swept back, paired)
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.75 + vHorn * 0.75, 6), hornMat);
      horn.position.set(-0.34, 0.6, s * 0.3);
      horn.rotation.set(0, 0, 1.2);
      horn.rotation.x = s * 0.3;
      headGroup.add(horn);
      // small cheek spike
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.36, 5), hornMat);
      spike.position.set(0.14, -0.02, s * 0.46); spike.rotation.set(0, 0, -0.6); spike.rotation.x = s * 0.9;
      headGroup.add(spike);
    }
    // eyes (glowing) + sockets
    for (const s of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 12), scaleMat);
      socket.position.set(0.36, 0.17, s * 0.34); socket.scale.set(1, 1, 0.7);
      headGroup.add(socket);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), eyeMat);
      eye.position.set(0.44, 0.18, s * 0.36);
      headGroup.add(eye);
    }
    drake.add(headGroup);

    // ── WINGS ──
    // Membrane built in local XY: +x = leading edge out to the tip,
    // -y = trailing edge. Solid outline with finger scallops that the
    // struts sit inside, and a leading-edge bone matched to the span.
    function makeWing(sgn) {
      const g = new THREE.Group();
      const span = 3.4 * vWing;
      const w = new THREE.Shape();
      w.moveTo(0, 0);
      w.lineTo(span, -0.05);              // leading edge to tip
      w.lineTo(span * 0.80, -0.70);       // scallop 1
      w.lineTo(span * 0.72, -0.48);
      w.lineTo(span * 0.56, -1.05);       // scallop 2
      w.lineTo(span * 0.48, -0.74);
      w.lineTo(span * 0.34, -1.30);       // scallop 3
      w.lineTo(span * 0.26, -0.92);
      w.lineTo(span * 0.14, -1.35);       // scallop 4
      w.lineTo(span * 0.08, -0.80);
      w.lineTo(0, -0.30);                 // back to root
      w.lineTo(0, 0);
      const membrane = new THREE.Mesh(new THREE.ShapeGeometry(w), membraneMat);
      g.add(membrane);
      // leading-edge arm bone, exactly the span (no overhang)
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, span, 6), boneMat);
      arm.rotation.z = -Math.PI / 2; arm.position.set(span * 0.5, -0.02, 0.015);
      g.add(arm);
      // finger struts from the leading edge down into the scallop valleys
      const fingers = [[0.80, -0.70], [0.56, -1.05], [0.34, -1.30], [0.14, -1.35]];
      for (const [fx, fy] of fingers) {
        const ex = span * fx, len = Math.hypot(ex, fy);
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.05, len, 5), boneMat);
        strut.position.set(ex * 0.5, fy * 0.5, 0.012);
        strut.rotation.z = Math.atan2(fy, ex) - Math.PI / 2;
        g.add(strut);
      }
      // mount at the shoulder; raise + sweep so the membrane faces up/out.
      // No negative scale (keeps normals + handedness correct).
      g.position.set(0.5, 0.62, sgn * 0.2);
      g.rotation.y = -sgn * 1.0;  // sweep the tip out to this side and back
      g.rotation.x = sgn * 0.15;  // tilt the membrane to face up
      return g;
    }
    const wingL = makeWing(1), wingR = makeWing(-1);
    wingL.rotation.z = 0.65; wingR.rotation.z = 0.65; // raised rest pose
    drake.add(wingL); drake.add(wingR);

    // ── LEGS ──
    function makeLeg(x, z, sgn, thigh) {
      const leg = new THREE.Group();
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, thigh, 7), scaleMat);
      upper.position.y = -thigh / 2; leg.add(upper);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.45, 6), scaleMat);
      shin.position.set(0.1, -thigh - 0.2, 0); leg.add(shin);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), scaleMat);
      foot.position.set(0.22, -thigh - 0.42, 0); foot.scale.set(1.3, 0.7, 1); leg.add(foot);
      for (const cz of [-0.12, 0, 0.12]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 5), clawMat);
        claw.position.set(0.37, -thigh - 0.46, cz); claw.rotation.z = -1.3; leg.add(claw);
      }
      leg.position.set(x, -0.2, z * sgn);
      return leg;
    }
    drake.add(makeLeg(1.0, 0.55, 1, 0.8));
    drake.add(makeLeg(1.0, 0.55, -1, 0.8));
    drake.add(makeLeg(-0.7 * vLen, 0.6, 1, 0.95));
    drake.add(makeLeg(-0.7 * vLen, 0.6, -1, 0.95));

    drake.position.y = 0.35;
    drake.rotation.y = -0.6;
    scene.add(drake);

    // ── soft contact shadow ──
    const shTex = (() => {
      const cv = document.createElement("canvas"); cv.width = cv.height = 128;
      const g = cv.getContext("2d");
      const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      grad.addColorStop(0, "rgba(0,0,0,0.55)"); grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.25;
    shadow.scale.set(1.1 * vLen, 0.8, 1);
    scene.add(shadow);

    // ── RARITY AURA: floating motes that rise + swirl, richer by rarity ──
    const motes = [];
    const pGeo = new THREE.BufferGeometry();
    const pArr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.4 + Math.random() * 2.3;
      motes.push({ a, r, speed: 0.3 + Math.random() * 0.9, rise: 0.25 + Math.random() * 0.7, phase: Math.random() * 3.6 });
      pArr[i * 3] = Math.cos(a) * r; pArr[i * 3 + 1] = -1 + Math.random() * 3; pArr[i * 3 + 2] = Math.sin(a) * r;
    }
    pGeo.setAttribute("position", new THREE.BufferAttribute(pArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: new THREE.Color(glow), size: 0.11 + tier * 0.018, transparent: true,
      opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const aura = new THREE.Points(pGeo, pMat);
    scene.add(aura);

    // ── drag to spin ──
    let dragging = false, lastX = 0, spinVel = 0, autoSpin = true;
    const gx = (e) => (e.touches ? e.touches[0].clientX : e.clientX);
    const onDown = (e) => { dragging = true; autoSpin = false; lastX = gx(e); renderer.domElement.style.cursor = "grabbing"; };
    const onMove = (e) => { if (!dragging) return; const x = gx(e); const dx = x - lastX; lastX = x; drake.rotation.y += dx * 0.01; spinVel = dx * 0.01; };
    const onUp = () => { dragging = false; renderer.domElement.style.cursor = "grab"; };
    renderer.domElement.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    renderer.domElement.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);

    // ── animation ──
    let raf = 0;
    const clock = new THREE.Clock();
    function tick() {
      const t = clock.getElapsedTime();
      if (autoSpin) drake.rotation.y += 0.006;
      else if (!dragging) { drake.rotation.y += spinVel; spinVel *= 0.95; if (Math.abs(spinVel) < 0.0004) autoSpin = true; }
      const flap = Math.sin(t * 2.2) * 0.3;
      wingL.rotation.z = 0.65 + flap;
      wingR.rotation.z = 0.65 + flap;
      drake.position.y = 0.35 + Math.sin(t * 1.3) * 0.1;
      headGroup.rotation.z = -0.35 + Math.sin(t * 1.1) * 0.05;
      // pulsing eyes
      eyeMat.emissiveIntensity = 1.5 + Math.sin(t * 3) * 0.6;
      // aura motes rise, swirl and twinkle (hue-cycles for Titanwing)
      const pp = aura.geometry.attributes.position;
      for (let i = 0; i < particleCount; i++) {
        const m = motes[i];
        const ang = m.a + t * m.speed * 0.5;
        const yy = ((m.phase + t * m.rise) % 3) - 1;
        pp.setXYZ(i, Math.cos(ang) * m.r, yy, Math.sin(ang) * m.r);
      }
      pp.needsUpdate = true;
      pMat.opacity = 0.55 + Math.sin(t * 2.2) * 0.25;
      if (tier >= 5) pMat.color.setHSL((t * 0.12) % 1, 0.85, 0.65); // Titanwing shimmer
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    }
    tick();

    // ── cleanup ──
    return () => {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      renderer.domElement.removeEventListener("touchstart", onDown);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onUp);
      shTex.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [color, rarity, seed, size, glow]);

  return <div ref={mountRef} style={{ width: size, height: size, margin: "0 auto" }} />;
}
