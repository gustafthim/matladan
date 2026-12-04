// The shared material language and the small modelling helpers every icon is built from.
import * as THREE from "three";

/** The app's palette plus warm, muted food tones. */
export const C = {
  cream: "#FFF1DE",
  ink: "#1A120B",
  tomato: "#D9531E",
  tomatoDeep: "#B9431A",
  oat: "#B9A68C",
  wood: "#6B4429",
  woodLight: "#B07A4A",
  espresso: "#3E2A1E",
  sage: "#8C9A6A",
  sageDeep: "#6E8650",
  sageLight: "#AEBB7E",
  saffron: "#E9A23B",
  white: "#FFF8EE",
  pasta: "#EBC57A",
  bun: "#C98541",
  roast: "#946426",
  golden: "#DDB05A",
  seared: "#83432C",
  patty: "#5B3622",
  bean: "#8E3524",
  chickpea: "#E3BE84",
  potato: "#C9A06A",
  stew: "#A8482A",
};

/** Matte clay with a soft sheen; `gloss` adds a glaze (clearcoat) for juicy or ceramic parts. */
export function clay(color, { gloss = 0.15, rough = 0.55, vertexColors = false } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: vertexColors ? "#ffffff" : color,
    vertexColors,
    roughness: rough,
    metalness: 0,
    // A sheen tinted by the clay's own colour: white sheen bleaches dark foods to pastel.
    sheen: 0.4,
    sheenRoughness: 0.7,
    sheenColor: new THREE.Color(vertexColors ? C.cream : color).lerp(new THREE.Color("#ffffff"), 0.3),
    clearcoat: gloss,
    clearcoatRoughness: 0.45,
  });
}

export function mesh(geometry, material, { cast = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = true;
  return m;
}

/** A seeded random, so every run places sesame seeds and leaves in the same spots. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth pseudo-noise from a few sines: enough for lumpy potatoes and crispy skin. */
export function noise(x, y, z, seed = 0) {
  return (
    Math.sin(x * 1.7 + seed) * Math.cos(y * 2.3 - seed * 0.7) * 0.5 +
    Math.sin(y * 3.1 + z * 1.3 + seed * 1.3) * 0.3 +
    Math.cos(z * 2.9 - x * 1.1 + seed * 2.1) * 0.2
  );
}

/** Pushes each vertex along its normal. Depends on position only, so seams stay closed. */
export function displace(geometry, amp, freq, seed = 0) {
  geometry.computeVertexNormals();
  const p = geometry.attributes.position;
  const n = geometry.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const d = amp * noise(p.getX(i) * freq, p.getY(i) * freq, p.getZ(i) * freq, seed);
    p.setXYZ(i, p.getX(i) + n.getX(i) * d, p.getY(i) + n.getY(i) * d, p.getZ(i) + n.getZ(i) * d);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Vertex colours from `from` to `to` along one axis, between `lo` and `hi`. */
export function gradient(geometry, axis, lo, hi, from, to) {
  const p = geometry.attributes.position;
  const a = new THREE.Color(from);
  const b = new THREE.Color(to);
  const colors = [];
  for (let i = 0; i < p.count; i++) {
    const k = THREE.MathUtils.smoothstep(p[`get${axis.toUpperCase()}`](i), lo, hi);
    colors.push(...a.clone().lerp(b, k).toArray());
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

export function sphere(r, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(r, 64, 48);
  g.scale(sx, sy, sz);
  return g;
}

/** An extruded flat shape with a fat bevel, so it looks pinched from clay. Centred on z. */
export function puffy(shape, depth = 0.1, bevel = 0.08) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 8,
    curveSegments: 48,
  });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

/** A body of revolution from a smooth profile of [radius, y] points. */
export function lathe(points, segments = 128) {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  const g = new THREE.LatheGeometry(curve.getPoints(points.length * 16), segments);
  g.computeVertexNormals();
  return g;
}

/** A soft rope through points, with round ends. */
export function rope(points, radius, material, { cast = true } = {}) {
  const group = new THREE.Group();
  const vs = points.map((p) => new THREE.Vector3(...p));
  const curve = new THREE.CatmullRomCurve3(vs);
  group.add(mesh(new THREE.TubeGeometry(curve, Math.max(64, points.length * 24), radius, 16), material, { cast }));
  for (const end of [vs[0], vs[vs.length - 1]]) {
    const cap = mesh(new THREE.SphereGeometry(radius, 16, 12), material, { cast });
    cap.position.copy(end);
    group.add(cap);
  }
  return group;
}

/** A leaf: a lens with a slight point, as a flat puffy shape. */
export function leafShape(length = 0.5, width = 0.2) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(length * 0.45, width, length, 0);
  s.quadraticCurveTo(length * 0.45, -width, 0, 0);
  return s;
}

export function place(object, [x, y, z], [rx = 0, ry = 0, rz = 0] = []) {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  return object;
}
