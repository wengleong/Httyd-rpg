// ------------------------------------------------------------
// Drake3D — a real-time, procedurally-built 3D drake model.
//
// No external model files: each drake is assembled from low-poly
// primitives (body, head, snout, wings, tail, legs, horns, eyes),
// tinted by the drake's signature colour and given a little shape
// variation from a hash of its id so no two look identical. The
// whole rig slowly turns, the wings flap and it bobs — a living
// "trophy" model you can read from any angle.
//
// Pure three.js (no react-three-fiber) to keep the dependency tree
// tiny. The scene is torn down and GPU memory freed on unmount.
// ------------------------------------------------------------
import { useEffect, useRef } from "react";
import * as THREE from "three";

// Deterministic 0..1 pseudo-random from a string + salt — lets each
// drake get a stable, unique silhouette without storing anything.
function hashNoise(str, salt) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  h = (h >>> 0) / 4294967295;
  return h;
}

function lighten(hex, amt) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(0xffffff), amt);
  return c;
}
function darken(hex, amt) {
  const c = new THREE.Color(hex);
  c.lerp(new THREE.Color(0x000000), amt);
  return c;
}

export default function Drake3D({
  color = "#7a9cc6",
  rarity = "Common",
  seed = "drake",
  size = 280,
  glow = "#ffd27a",
}) {
  const mountRef = useRef(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const W = size;
    const H = size;

    // ── renderer ──
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(W, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "grab";

    // ── scene + camera ──
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    camera.position.set(0, 1.1, 7.2);
    camera.lookAt(0, 0.2, 0);

    // ── lights ──
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(new THREE.Color(glow), 0.8);
    rim.position.set(-5, 2, -4);
    scene.add(rim);
    const under = new THREE.PointLight(new THREE.Color(color), 0.5, 20);
    under.position.set(0, -3, 2);
    scene.add(under);

    // ── materials ──
    const bodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color), flatShading: true, roughness: 0.65, metalness: 0.08,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: lighten(color, 0.45), flatShading: true, roughness: 0.7, metalness: 0.05,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: darken(color, 0.28), flatShading: true, roughness: 0.55, metalness: 0.1,
      side: THREE.DoubleSide, transparent: true, opacity: 0.94,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: lighten(color, 0.15), flatShading: true, roughness: 0.4, metalness: 0.25,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(glow), emissive: new THREE.Color(glow), emissiveIntensity: 1.4, roughness: 0.3,
    });

    // shape variation
    const nBody = hashNoise(seed, 1);
    const nWing = hashNoise(seed, 2);
    const nHead = hashNoise(seed, 3);
    const nTail = hashNoise(seed, 4);
    const nHorn = hashNoise(seed, 5);

    const drake = new THREE.Group();

    // ── body ── (stretched low-poly sphere)
    const bodyGeo = new THREE.IcosahedronGeometry(1, 1);
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.scale.set(1.5 + nBody * 0.5, 0.95 + nBody * 0.2, 1.1);
    body.position.y = 0.1;
    drake.add(body);

    // belly
    const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), bellyMat);
    belly.scale.set(1.25, 0.6, 0.85);
    belly.position.set(0.1, -0.35, 0.15);
    drake.add(belly);

    // back spine plates
    const spineMat = hornMat;
    const spines = 4 + Math.floor(nBody * 3);
    for (let i = 0; i < spines; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 4), spineMat);
      sp.position.set(0.9 - (i / spines) * 2.0, 0.75 - i * 0.03, 0);
      sp.rotation.z = -0.15;
      drake.add(sp);
    }

    // ── neck + head ──
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.6, 1.1, 7), bodyMat);
    neck.position.set(1.35, 0.6, 0);
    neck.rotation.z = -0.9;
    drake.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(1.95, 1.0, 0);
    const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62 + nHead * 0.12, 1), bodyMat);
    headGroup.add(head);
    // snout
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 6), bodyMat);
    snout.rotation.z = -Math.PI / 2;
    snout.position.set(0.62, -0.05, 0);
    headGroup.add(snout);
    // jaw
    const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.55, 5), bellyMat);
    jaw.rotation.z = -Math.PI / 2;
    jaw.position.set(0.5, -0.25, 0);
    headGroup.add(jaw);
    // horns (swept back)
    for (const sgn of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.6 + nHorn * 0.5, 5), hornMat);
      horn.position.set(-0.3, 0.45, sgn * 0.28);
      horn.rotation.set(0, 0, 0.9);
      headGroup.add(horn);
    }
    // eyes
    for (const sgn of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), eyeMat);
      eye.position.set(0.28, 0.12, sgn * 0.34);
      headGroup.add(eye);
    }
    drake.add(headGroup);

    // ── wings ──
    function makeWing(sgn) {
      const g = new THREE.Group();
      // membrane (flat triangle fan-ish shape)
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(2.6 + nWing * 0.8, 0.5);
      shape.lineTo(2.3, -0.4);
      shape.lineTo(1.7, -1.0);
      shape.lineTo(1.0, -1.3);
      shape.lineTo(0.3, -0.7);
      shape.lineTo(0, 0);
      const wGeo = new THREE.ShapeGeometry(shape);
      const wing = new THREE.Mesh(wGeo, wingMat);
      // leading-edge bones
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.7 + nWing * 0.8, 5), hornMat);
      bone.rotation.z = -Math.PI / 2 - 0.18;
      bone.position.set(1.35, 0.25, 0.02);
      g.add(wing);
      g.add(bone);
      g.position.set(-0.3, 0.6, sgn * 0.35);
      g.scale.z = sgn;
      g.rotation.x = sgn * 0.3;
      return g;
    }
    const wingL = makeWing(1);
    const wingR = makeWing(-1);
    drake.add(wingL);
    drake.add(wingR);

    // ── tail ──
    const tail = new THREE.Group();
    const segs = 5 + Math.floor(nTail * 3);
    let tx = -1.4, ty = 0.1, r = 0.5;
    for (let i = 0; i < segs; i++) {
      const seg = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), bodyMat);
      seg.position.set(tx, ty, 0);
      tail.add(seg);
      tx -= r * 1.3;
      ty -= 0.04 + nTail * 0.05;
      r *= 0.8;
    }
    // tail fin
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.7, 4), wingMat);
    fin.rotation.z = Math.PI / 2;
    fin.position.set(tx, ty, 0);
    tail.add(fin);
    drake.add(tail);

    // ── legs ──
    for (const [lx, sgn] of [[0.7, 1], [0.7, -1], [-0.3, 1], [-0.3, -1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.1, 0.7, 6), bodyMat);
      leg.position.set(lx, -0.75, sgn * 0.55);
      drake.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), hornMat);
      foot.position.set(lx + 0.1, -1.05, sgn * 0.55);
      drake.add(foot);
    }

    drake.rotation.y = -0.5;
    scene.add(drake);

    // ── interaction: drag to spin ──
    let dragging = false, lastX = 0, spinVel = 0, autoSpin = true;
    const onDown = (e) => { dragging = true; autoSpin = false; lastX = (e.touches ? e.touches[0].clientX : e.clientX); renderer.domElement.style.cursor = "grabbing"; };
    const onMove = (e) => {
      if (!dragging) return;
      const x = (e.touches ? e.touches[0].clientX : e.clientX);
      const dx = x - lastX; lastX = x;
      drake.rotation.y += dx * 0.01;
      spinVel = dx * 0.01;
    };
    const onUp = () => { dragging = false; renderer.domElement.style.cursor = "grab"; };
    renderer.domElement.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    renderer.domElement.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);

    // ── animation loop ──
    let raf = 0;
    const clock = new THREE.Clock();
    function tick() {
      const t = clock.getElapsedTime();
      if (autoSpin) {
        drake.rotation.y += 0.006;
      } else if (!dragging) {
        drake.rotation.y += spinVel;
        spinVel *= 0.95;
        if (Math.abs(spinVel) < 0.0004) autoSpin = true;
      }
      // wing flap
      const flap = Math.sin(t * 2.4) * 0.6;
      wingL.rotation.x = 0.3 + flap;
      wingR.rotation.x = -0.3 - flap;
      // idle bob + breathing
      drake.position.y = Math.sin(t * 1.3) * 0.12;
      body.scale.x = (1.5 + nBody * 0.5) * (1 + Math.sin(t * 1.3) * 0.015);
      // tail sway
      tail.rotation.y = Math.sin(t * 1.1) * 0.25;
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
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
  }, [color, rarity, seed, size, glow]);

  return <div ref={mountRef} style={{ width: size, height: size, margin: "0 auto" }} />;
}
