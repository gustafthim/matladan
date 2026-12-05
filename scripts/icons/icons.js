// One builder per recipe kind (the keys of RecipeKind in src/lib/recipes/emoji.ts). Each returns a group in
// world units, y up, resting on y = its lowest point; the studio frames and lights them all the same way.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { C, clay, mesh, rng, displace, gradient, sphere, puffy, lathe, rope, leafShape, place } from "./clay.js";

/** The shared bowl: outside up, a round lip, inside down. */
function bowlShell(color, gloss = 0.7) {
  return mesh(
    lathe([
      [0.001, -0.62],
      [0.5, -0.62],
      [0.56, -0.55],
      [0.95, -0.25],
      [1.18, 0.12],
      [1.24, 0.24],
      [1.18, 0.3],
      [1.1, 0.22],
      [0.86, -0.18],
      [0.4, -0.42],
      [0.001, -0.45],
    ]),
    clay(color, { gloss, rough: 0.4 }),
  );
}

function lip(color, radius = 1.19, y = 0.255) {
  const m = mesh(new THREE.TorusGeometry(radius, 0.055, 24, 128), clay(color, { gloss: 0.7, rough: 0.4 }));
  m.rotation.x = Math.PI / 2;
  m.position.y = y;
  return m;
}

function fisk() {
  const group = new THREE.Group();
  const body = new THREE.SphereGeometry(1, 96, 64);
  const pos = body.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const t = (x + 1) / 2; // 0 at the tail, 1 at the nose
    const taper = 0.5 + 0.5 * Math.pow(t, 0.55);
    const y = pos.getY(i) * taper * (1 + 0.08 * Math.sin(t * Math.PI));
    pos.setXYZ(i, x * 1.5, y * 0.85 + 0.06 * (t - 0.5), pos.getZ(i) * taper * 0.52);
  }
  body.computeVertexNormals();
  gradient(body, "y", -0.35, 0.05, C.cream, C.tomato);
  group.add(mesh(body, clay(null, { vertexColors: true })));

  const fin = clay(C.tomatoDeep, { gloss: 0.1 });
  const tail = new THREE.Shape();
  tail.moveTo(0.2, 0);
  tail.bezierCurveTo(-0.2, 0.25, -0.55, 0.6, -0.75, 0.7);
  tail.quadraticCurveTo(-0.6, 0.25, -0.5, 0);
  tail.quadraticCurveTo(-0.6, -0.25, -0.75, -0.7);
  tail.bezierCurveTo(-0.55, -0.6, -0.2, -0.25, 0.2, 0);
  group.add(place(mesh(puffy(tail, 0.06, 0.07), fin), [-1.3, -0.04, 0]));

  const dorsal = new THREE.Shape();
  dorsal.moveTo(-0.45, 0);
  dorsal.quadraticCurveTo(-0.1, 0.55, 0.35, 0.05);
  dorsal.lineTo(-0.45, 0);
  group.add(place(mesh(puffy(dorsal, 0.04, 0.05), fin), [-0.05, 0.68, 0]));

  // The side fin lies on the flank facing us, its trailing edge lifted off the body.
  const side = new THREE.Shape();
  side.moveTo(0, 0);
  side.quadraticCurveTo(-0.3, 0.3, -0.62, 0.12);
  side.quadraticCurveTo(-0.38, -0.12, 0, 0);
  group.add(place(mesh(puffy(side, 0.02, 0.05), fin), [0.5, -0.1, 0.47], [0, 0.3, -0.35]));

  const eye = place(mesh(new THREE.SphereGeometry(0.15, 48, 32), clay(C.white, { gloss: 0.6 })), [0.88, 0.16, 0.36]);
  const pupil = place(mesh(new THREE.SphereGeometry(0.085, 48, 32), clay(C.ink, { gloss: 1, rough: 0.3 })), [0.93, 0.17, 0.47]);
  group.add(eye, pupil);

  const smile = mesh(new THREE.TorusGeometry(0.14, 0.022, 16, 48, Math.PI * 0.7), clay(C.ink));
  group.add(place(smile, [1.33, -0.1, 0.18], [0, 0.9, Math.PI * 1.15]));

  group.rotation.set(0.1, -0.5, 0.2);
  return { group, float: 0.15 };
}

function skaldjur() {
  const group = new THREE.Group();
  const shell = [clay(C.tomato, { gloss: 0.5, rough: 0.4 }), clay("#E8784A", { gloss: 0.5, rough: 0.4 })];
  const along = (s) => {
    const a = Math.PI * 0.95 - s * Math.PI * 1.25;
    const r = 0.9 - 0.3 * s;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, a };
  };
  const SEGMENTS = 7;
  for (let i = 0; i < SEGMENTS; i++) {
    const s = 0.08 + (i / (SEGMENTS - 1)) * 0.82;
    const { x, y, a } = along(s);
    const r = 0.4 * (1 - 0.55 * s);
    const seg = mesh(sphere(r, 0.85, 1.15, 0.95), shell[i % 2]);
    group.add(place(seg, [x, y, 0], [0, 0, a]));
  }
  // The head: a bigger shell at the start, with a pointed rostrum, an eye and two long feelers.
  const head = along(0);
  group.add(place(mesh(sphere(0.46, 1.25, 0.95, 0.95), shell[0]), [head.x + 0.05, head.y - 0.05, 0], [0, 0, 0.35]));
  const rostrum = mesh(new THREE.ConeGeometry(0.1, 0.5, 24), shell[0]);
  group.add(place(rostrum, [head.x - 0.42, head.y + 0.12, 0], [0, 0, 1.2]));
  group.add(place(mesh(new THREE.SphereGeometry(0.09, 32, 24), clay(C.ink, { gloss: 1, rough: 0.3 })), [head.x - 0.15, head.y + 0.1, 0.38]));
  const feeler = clay(C.tomatoDeep);
  group.add(rope([[head.x - 0.3, head.y + 0.2, 0.1], [head.x - 0.6, head.y + 0.75, 0.15], [head.x - 0.2, head.y + 1.25, 0.1], [head.x + 0.5, head.y + 1.35, 0]], 0.025, feeler));
  group.add(rope([[head.x - 0.3, head.y + 0.15, 0.2], [head.x - 0.85, head.y + 0.55, 0.3], [head.x - 0.95, head.y + 1.05, 0.25]], 0.022, feeler));
  // Small legs along the inside of the curl.
  for (let i = 0; i < 5; i++) {
    const s = 0.15 + i * 0.13;
    const { a } = along(s);
    const r = 0.9 - 0.3 * s - 0.4 * (1 - 0.55 * s) * 0.9;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    group.add(rope([[x, y, 0.15], [x * 0.7, y * 0.7, 0.2], [x * 0.55, y * 0.55 - 0.05, 0.15]], 0.03, feeler));
  }
  // The tail fan: three petals spread from the end of the curl.
  const end = along(0.97);
  const petal = leafShape(0.55, 0.2);
  for (const da of [-0.55, 0, 0.55]) {
    group.add(place(mesh(puffy(petal, 0.02, 0.04), clay(C.tomatoDeep, { gloss: 0.3 })), [end.x, end.y, 0], [0, 0, end.a - Math.PI / 2 - 0.4 + da]));
  }
  group.rotation.set(0.15, -0.35, 0);
  return { group, float: 0.12 };
}

function kyckling() {
  const group = new THREE.Group();
  const meat = lathe([
    [0.001, -1.0],
    [0.45, -0.92],
    [0.72, -0.58],
    [0.8, -0.18],
    [0.62, 0.24],
    [0.33, 0.55],
    [0.2, 0.74],
    [0.17, 0.85],
    [0.001, 0.87],
  ]);
  displace(meat, 0.035, 3.2, 2);
  gradient(meat, "y", -0.9, 0.5, C.roast, C.golden);
  group.add(mesh(meat, clay(null, { vertexColors: true, gloss: 0.45, rough: 0.45 })));
  const bone = clay(C.cream, { gloss: 0.3 });
  group.add(place(mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.7, 32), bone), [0, 1.1, 0]));
  for (const dx of [-0.13, 0.13]) group.add(place(mesh(new THREE.SphereGeometry(0.2, 32, 24), bone), [dx, 1.48, 0]));
  group.rotation.set(0.25, 0.3, -1.0);
  return { group, float: 0 };
}

function kott() {
  const group = new THREE.Group();
  // The steak, drawn flat in x/y and laid down; its fat runs along one long edge.
  const steak = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-1.1, 0.1);
  s.bezierCurveTo(-1.15, 0.7, -0.3, 0.85, 0.2, 0.65);
  s.bezierCurveTo(0.7, 0.45, 1.15, 0.6, 1.15, 0.1);
  s.bezierCurveTo(1.15, -0.5, 0.5, -0.75, -0.1, -0.7);
  s.bezierCurveTo(-0.7, -0.65, -1.05, -0.45, -1.1, 0.1);
  steak.add(mesh(puffy(s, 0.2, 0.13), clay(C.seared, { gloss: 0.35, rough: 0.5 })));
  steak.add(rope([[-1.17, 0.05, 0], [-1.12, 0.6, 0], [-0.65, 0.86, 0], [-0.1, 0.8, 0], [0.25, 0.7, 0]], 0.14, clay("#F3DFC0", { gloss: 0.3 })));
  const grill = clay("#4A2616", { rough: 0.7 });
  for (const [x, y, len] of [[-0.55, 0.05, 0.8], [-0.1, 0.0, 1.1], [0.35, -0.05, 1.0], [0.75, 0.0, 0.6]]) {
    const bar = new RoundedBoxGeometry(0.09, len, 0.04, 2, 0.02);
    steak.add(place(mesh(bar, grill), [x, y, 0.23], [0, 0, 0.7]));
  }
  steak.rotation.x = -Math.PI / 2;
  group.add(steak);
  // A sausage curled in front.
  const sausage = clay("#D07A45", { gloss: 0.55, rough: 0.4 });
  const arc = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (0.15 + 0.7 * (i / 8));
    arc.push([Math.cos(a) * 1.25, 0.1, 1.55 - Math.sin(a) * 0.75]);
  }
  group.add(rope(arc, 0.2, sausage));
  group.rotation.set(0.25, 0.25, 0);
  return { group, float: 0 };
}

function agg() {
  const group = new THREE.Group();
  const pan = lathe([
    [0.001, 0],
    [1.0, 0],
    [1.1, 0.05],
    [1.17, 0.27],
    [1.13, 0.31],
    [1.05, 0.12],
    [0.95, 0.07],
    [0.001, 0.07],
  ]);
  group.add(mesh(pan, clay(C.espresso, { gloss: 0.6, rough: 0.35 })));
  const handle = new THREE.CapsuleGeometry(0.1, 1.0, 8, 24);
  group.add(place(mesh(handle, clay(C.woodLight, { gloss: 0.2 })), [1.7, 0.28, 0], [0, 0, Math.PI / 2 - 0.15]));
  // The white: a wobbly round, and the yolk a glossy dome.
  const white = new THREE.Shape();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const r = 0.72 + 0.07 * Math.sin(a * 3) + 0.04 * Math.sin(a * 5 + 1);
    const p = [Math.cos(a) * r, Math.sin(a) * r];
    if (i === 0) white.moveTo(...p);
    else white.lineTo(...p);
  }
  group.add(place(mesh(puffy(white, 0.02, 0.06), clay(C.white, { gloss: 0.4 })), [-0.05, 0.13, 0], [-Math.PI / 2, 0, 0]));
  group.add(place(mesh(sphere(0.28, 1, 0.62, 1), clay(C.saffron, { gloss: 0.8, rough: 0.3 })), [0.02, 0.2, 0.08]));
  group.rotation.set(0.2, 0.55, 0);
  return { group, float: 0 };
}

function baljvaxter() {
  const group = new THREE.Group();
  // An open pea pod: a bent lens of sage with peas along its top.
  const pod = sphere(1, 1.3, 0.3, 0.42);
  const p = pod.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.18 * p.getX(i) ** 2);
  pod.computeVertexNormals();
  group.add(place(mesh(pod, clay(C.sageDeep, { gloss: 0.3 })), [0, 0, -0.35]));
  for (let i = 0; i < 5; i++) {
    const x = -0.76 + i * 0.38;
    group.add(place(mesh(new THREE.SphereGeometry(0.21, 32, 24), clay(C.sageLight, { gloss: 0.5 })), [x, 0.2 - 0.18 * x ** 2, -0.35]));
  }
  const chickpea = clay(C.chickpea, { gloss: 0.2 });
  for (const [x, z] of [[-0.75, 0.45], [-0.35, 0.6], [0.05, 0.42], [0.95, 0.35]]) {
    const pea = new THREE.Group();
    pea.add(mesh(new THREE.SphereGeometry(0.19, 32, 24), chickpea));
    pea.add(place(mesh(new THREE.SphereGeometry(0.07, 16, 12), chickpea), [0.08, 0.14, 0.08]));
    group.add(place(pea, [x, -0.1, z], [0, x * 3, 0]));
  }
  const bean = clay(C.bean, { gloss: 0.6, rough: 0.35 });
  for (const [x, z, ry] of [[0.5, 0.7, 0.4], [0.45, 0.25, -0.6], [-0.1, 0.95, 1.2]]) {
    group.add(place(mesh(sphere(0.3, 1, 0.5, 0.55), bean), [x, -0.13, z], [0, ry, 0]));
  }
  group.rotation.set(0.1, 0.2, 0);
  return { group, float: 0 };
}

function pasta() {
  const group = new THREE.Group();
  const plate = lathe([
    [0.001, -0.1],
    [0.7, -0.1],
    [0.8, -0.06],
    [1.25, 0.06],
    [1.4, 0.13],
    [1.42, 0.17],
    [1.36, 0.18],
    [1.2, 0.1],
    [0.8, 0.0],
    [0.001, 0.0],
  ]);
  group.add(mesh(plate, clay(C.cream, { gloss: 0.7, rough: 0.35 })));
  group.add(lip(C.tomato, 1.39, 0.16));
  // A nest of spaghetti: strands spiralling round a low dome.
  const noodle = clay(C.pasta, { gloss: 0.35, rough: 0.45 });
  const random = rng(7);
  for (let k = 0; k < 18; k++) {
    const phase = random() * Math.PI * 2;
    const turns = 1.1 + random() * 0.6;
    const inner = 0.08 + random() * 0.2;
    const outer = 0.7 + random() * 0.22;
    const pts = [];
    for (let j = 0; j <= 36; j++) {
      const u = j / 36;
      const a = phase + u * Math.PI * 2 * turns;
      const r = inner + (outer - inner) * (0.5 - 0.5 * Math.cos(u * Math.PI * 2 * 0.75));
      const y = 0.06 + 0.42 * (1 - (r / 1.0) ** 2) + 0.03 * Math.sin(u * 17 + k);
      pts.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    group.add(rope(pts, 0.04, noodle));
  }
  const sauce = displace(sphere(0.42, 1, 0.42, 1), 0.04, 4, 3);
  group.add(place(mesh(sauce, clay(C.tomato, { gloss: 0.7, rough: 0.35 })), [0.05, 0.5, 0.05]));
  const basil = clay(C.sageDeep, { gloss: 0.3 });
  for (const [x, z, ry] of [[0.15, -0.05, 0.4], [-0.05, 0.12, 2.6]]) {
    group.add(place(mesh(puffy(leafShape(0.42, 0.17), 0.01, 0.03), basil), [x, 0.68, z], [-Math.PI / 2 + 0.3, 0, ry]));
  }
  group.rotation.set(0.35, 0, 0);
  return { group, float: 0 };
}

function gryta() {
  const group = new THREE.Group();
  const pot = lathe([
    [0.001, -0.75],
    [0.95, -0.75],
    [1.05, -0.68],
    [1.1, -0.4],
    [1.1, 0.3],
    [1.15, 0.38],
    [1.09, 0.43],
    [1.01, 0.36],
    [1.0, -0.6],
    [0.001, -0.62],
  ]);
  group.add(mesh(pot, clay(C.espresso, { gloss: 0.6, rough: 0.35 })));
  group.add(lip(C.cream, 1.11, 0.4));
  for (const side of [-1, 1]) {
    const handle = mesh(new THREE.TorusGeometry(0.17, 0.055, 16, 48, Math.PI), clay(C.espresso, { gloss: 0.6, rough: 0.35 }));
    group.add(place(handle, [side * 1.1, 0.12, 0], [0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]));
  }
  const surface = displace(new THREE.CylinderGeometry(1.01, 1.01, 0.08, 96, 1), 0.015, 5, 1);
  group.add(place(mesh(surface, clay(C.stew, { gloss: 0.7, rough: 0.35 })), [0, 0.24, 0]));
  const random = rng(3);
  for (let i = 0; i < 7; i++) {
    const a = random() * Math.PI * 2;
    const r = 0.2 + random() * 0.6;
    const carrot = i % 2 === 0;
    const g = carrot ? new THREE.CylinderGeometry(0.13, 0.13, 0.07, 32) : new RoundedBoxGeometry(0.22, 0.18, 0.22, 3, 0.06);
    const m = clay(carrot ? "#E2843A" : "#EAD3A0", { gloss: 0.4 });
    group.add(place(mesh(g, m), [Math.cos(a) * r, 0.3, Math.sin(a) * r], [random() * 0.4, random() * 3, random() * 0.4]));
  }
  for (const [x, z, ry] of [[-0.35, 0.3, 0.5], [0.3, -0.2, 2.2]]) {
    group.add(place(mesh(puffy(leafShape(0.35, 0.13), 0.01, 0.03), clay(C.sageDeep)), [x, 0.33, z], [-Math.PI / 2, 0, ry]));
  }
  // Three wisps of steam, cream, casting no shadow.
  const steam = clay(C.cream, { gloss: 0, rough: 0.9 });
  for (const [x, z, h] of [[-0.4, 0.1, 0.75], [0.05, -0.1, 0.95], [0.45, 0.15, 0.7]]) {
    group.add(rope([[x, 0.5, z], [x + 0.12, 0.5 + h * 0.35, z], [x - 0.1, 0.5 + h * 0.7, z], [x + 0.05, 0.5 + h, z]], 0.055, steam, { cast: false }));
  }
  group.rotation.set(0, 0.2, 0);
  return { group, float: 0 };
}

function sallad() {
  const group = new THREE.Group();
  group.add(bowlShell(C.woodLight, 0.25));
  group.add(lip("#C48B57"));
  const random = rng(11);
  const greens = [clay(C.sageDeep, { gloss: 0.3 }), clay(C.sageLight, { gloss: 0.3 }), clay(C.sage, { gloss: 0.3 })];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + random() * 0.3;
    const r = 0.25 + random() * 0.7;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 0.15 + 0.4 * (1 - r * r * 0.6);
    const leaf = mesh(puffy(leafShape(0.65, 0.28), 0.02, 0.04), greens[i % 3]);
    group.add(place(leaf, [x, y, z], [-Math.PI / 2 + 0.6 + random() * 0.5, 0, -a + Math.PI + random() * 0.6]));
  }
  for (const [x, z] of [[-0.35, 0.45], [0.4, 0.3], [0.05, -0.35]]) {
    group.add(place(mesh(new THREE.SphereGeometry(0.21, 48, 32), clay(C.tomato, { gloss: 0.8, rough: 0.3 })), [x, 0.6, z]));
  }
  const cucumber = new THREE.Group();
  cucumber.add(mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 48), clay(C.sageDeep)));
  cucumber.add(place(mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 48), clay("#DCE3B5")), [0, 0.001, 0]));
  for (const [x, z, rx] of [[-0.05, 0.62, 0.5], [0.55, -0.15, -0.4]]) {
    const c = cucumber.clone();
    group.add(place(c, [x, 0.62, z], [rx, 0, 0.3]));
  }
  group.rotation.set(0, 0.3, 0);
  return { group, float: 0 };
}

function streetfood() {
  const group = new THREE.Group();
  const bun = clay(C.bun, { gloss: 0.4, rough: 0.45 });
  group.add(mesh(lathe([[0.001, -0.5], [0.85, -0.5], [0.97, -0.42], [1.0, -0.28], [0.92, -0.2], [0.001, -0.2]]), bun));
  const patty = displace(lathe([[0.001, -0.2], [0.95, -0.2], [1.04, -0.1], [1.04, 0.02], [0.95, 0.1], [0.001, 0.1]]), 0.025, 6, 4);
  group.add(mesh(patty, clay(C.patty, { gloss: 0.3, rough: 0.6 })));
  const cheese = new RoundedBoxGeometry(1.6, 0.05, 1.6, 2, 0.02);
  group.add(place(mesh(cheese, clay(C.saffron, { gloss: 0.5 })), [0, 0.13, 0], [0, Math.PI / 4, 0]));
  const lettuce = new THREE.CylinderGeometry(1.08, 1.08, 0.05, 128, 1);
  const lp = lettuce.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const a = Math.atan2(lp.getZ(i), lp.getX(i));
    const r = Math.hypot(lp.getX(i), lp.getZ(i));
    lp.setY(i, lp.getY(i) + Math.sin(a * 9) * 0.05 * r);
  }
  lettuce.computeVertexNormals();
  group.add(place(mesh(lettuce, clay(C.sageLight, { gloss: 0.3 })), [0, 0.2, 0]));
  group.add(place(mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.09, 96), clay(C.tomato, { gloss: 0.6 })), [0, 0.27, 0]));
  const top = new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2);
  top.scale(1, 0.62, 1);
  gradient(top, "y", 0.0, 0.6, C.bun, "#DE9F5A");
  const dome = new THREE.Mesh(top, clay(null, { vertexColors: true, gloss: 0.5, rough: 0.4 }));
  dome.castShadow = true;
  group.add(place(dome, [0, 0.3, 0]));
  const random = rng(5);
  const seed = clay(C.white, { gloss: 0.3 });
  for (let i = 0; i < 16; i++) {
    const a = random() * Math.PI * 2;
    const r = 0.2 + random() * 0.6;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = 0.3 + 0.62 * Math.sqrt(Math.max(0, 1 - r * r));
    group.add(place(mesh(sphere(0.05, 1.6, 0.6, 1), seed), [x, y + 0.01, z], [0, random() * 3, 0]));
  }
  group.rotation.set(0.1, 0.3, 0);
  return { group, float: 0 };
}

function ris() {
  const group = new THREE.Group();
  group.add(bowlShell(C.tomato));
  group.add(lip(C.cream));
  const rice = displace(sphere(1, 1.03, 0.26, 1.03), 0.012, 22, 6);
  group.add(place(mesh(rice, clay(C.white, { rough: 0.8, gloss: 0 })), [0, 0.12, 0]));
  const on = (x, z, lift) => 0.12 + 0.26 * Math.sqrt(Math.max(0, 1 - x * x - z * z)) + lift;
  const onion = clay(C.sageDeep, { gloss: 0.3 });
  for (const [x, z] of [[0.15, 0.25], [0.35, 0.05], [-0.1, 0.45], [0.45, 0.4], [-0.3, 0.15]]) {
    group.add(place(mesh(new THREE.TorusGeometry(0.07, 0.025, 12, 24), onion), [x, on(x, z, 0.02), z], [Math.PI / 2, 0, 0]));
  }
  const sesame = clay(C.ink);
  const random = rng(9);
  for (let i = 0; i < 12; i++) {
    const x = (random() - 0.5) * 1.2;
    const z = (random() - 0.3) * 1.0;
    group.add(place(mesh(sphere(0.025, 1.6, 0.6, 1), sesame), [x, on(x, z, 0.01), z], [0, random() * 3, 0]));
  }
  const stick = clay(C.wood, { gloss: 0.3 });
  for (const dz of [0, 0.14]) {
    group.add(place(mesh(new THREE.CapsuleGeometry(0.04, 2.5, 8, 24), stick), [0.1, 0.37, -0.5 + dz], [0, 0.18 + dz * 0.4, Math.PI / 2]));
  }
  group.rotation.set(0, 0.35, 0);
  return { group, float: 0 };
}

function gront() {
  const group = new THREE.Group();
  const broccoli = new THREE.Group();
  const stalk = clay("#B5BE8C", { gloss: 0.2 });
  broccoli.add(mesh(lathe([[0.001, -0.9], [0.22, -0.9], [0.25, -0.86], [0.2, -0.35], [0.3, -0.05], [0.001, 0.0]]), stalk));
  for (const [x, z, rz] of [[-0.25, 0.05, 0.7], [0.25, -0.05, -0.7], [0, 0.25, 0]]) {
    broccoli.add(place(mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.55, 16), stalk), [x * 0.7, -0.1, z], [z * 2, 0, rz]));
  }
  const floret = clay(C.sageDeep, { gloss: 0.15, rough: 0.7 });
  const crown = [[0, 0.42, 0, 0.42], [-0.42, 0.22, 0.05, 0.33], [0.42, 0.22, -0.05, 0.33], [0.05, 0.22, 0.38, 0.33], [-0.05, 0.25, -0.38, 0.32], [-0.3, 0.3, 0.3, 0.3], [0.32, 0.3, 0.28, 0.3]];
  crown.forEach(([x, y, z, r], i) => {
    const g = displace(new THREE.SphereGeometry(r, 64, 48), 0.035, 11, i);
    broccoli.add(place(mesh(g, floret), [x, y, z]));
  });
  group.add(place(broccoli, [-0.45, 0, -0.2], [0, 0, 0.12]));
  const potato = displace(sphere(0.5, 1.3, 0.82, 0.95), 0.06, 2.6, 8);
  const tuber = place(mesh(potato, clay(C.potato, { gloss: 0.15, rough: 0.65 })), [0.75, -0.9 + 0.4, 0.45], [0, -0.5, 0.15]);
  group.add(tuber);
  const eye = clay("#7A5530");
  for (const [x, y, z] of [[0.35, 0.18, 0.38], [-0.25, 0.25, 0.4], [0.1, -0.05, 0.47]]) {
    tuber.add(place(mesh(sphere(0.04, 1, 0.6, 1), eye), [x, y, z]));
  }
  group.rotation.set(0, 0.25, 0);
  return { group, float: 0 };
}

function ovrigt() {
  const group = new THREE.Group();
  group.add(mesh(new RoundedBoxGeometry(2.2, 0.62, 1.5, 6, 0.18), clay(C.woodLight, { gloss: 0.3 })));
  group.add(place(mesh(new RoundedBoxGeometry(2.26, 0.32, 1.56, 6, 0.15), clay(C.tomato, { gloss: 0.5, rough: 0.4 })), [0, 0.44, 0]));
  const band = clay(C.cream, { gloss: 0.2 });
  group.add(place(mesh(new RoundedBoxGeometry(0.3, 1.02, 1.64, 4, 0.08), band), [0, 0.12, 0]));
  group.add(place(mesh(sphere(0.17, 1.2, 0.7, 1), band), [0, 0.64, 0.05]));
  for (const side of [-1, 1]) {
    group.add(place(mesh(puffy(leafShape(0.4, 0.14), 0.04, 0.04), band), [0, 0.64, 0.05], [-Math.PI / 2, 0, side > 0 ? -0.5 : Math.PI + 0.5]));
  }
  group.rotation.set(0, 0.55, 0);
  return { group, float: 0 };
}

/**
 * Not a kind of dish: the error notice's illustration (ErrorNotice.tsx), for "something went wrong". The stew
 * pot of `gryta` tipped over on its side, the stew spilt out of it in a puddle with a few pieces in it.
 */
function fel() {
  const group = new THREE.Group();
  const potClay = clay(C.espresso, { gloss: 0.6, rough: 0.35 });
  const stew = clay(C.stew, { gloss: 0.8, rough: 0.3 });

  // The pot, built upright as in gryta and then laid on its side, its mouth looking along +x.
  const pot = new THREE.Group();
  pot.add(
    mesh(
      lathe([
        [0.001, -0.75],
        [0.95, -0.75],
        [1.05, -0.68],
        [1.1, -0.4],
        [1.1, 0.3],
        [1.15, 0.38],
        [1.09, 0.43],
        [1.01, 0.36],
        [1.0, -0.6],
        [0.001, -0.62],
      ]),
      potClay,
    ),
  );
  pot.add(lip(C.cream, 1.11, 0.4));
  // gryta's handles, turned a quarter round the pot so they stick out to the sides once it lies down.
  const handles = new THREE.Group();
  for (const side of [-1, 1]) {
    const handle = mesh(new THREE.TorusGeometry(0.17, 0.055, 16, 48, Math.PI), potClay);
    handles.add(place(handle, [side * 1.1, 0.12, 0], [0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2]));
  }
  handles.rotation.y = Math.PI / 2;
  pot.add(handles);
  // What is left inside: a glossy layer along the wall that is now the bottom, near the mouth.
  pot.add(place(mesh(sphere(0.62, 0.3, 0.75, 0.85), stew), [0.82, 0.05, 0]));
  // A little past its side, so the mouth dips and the lip rests on the table as the wall does.
  pot.rotation.z = -Math.PI / 2 - 0.05;
  group.add(pot);

  // The puddle: a wobbly round of stew flowing out of the mouth onto the table, and the tongue that feeds it.
  const floorY = -1.16;
  const puddle = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2;
    const r = 1 + 0.12 * Math.sin(a * 3 + 0.6) + 0.07 * Math.sin(a * 5 + 2) + 0.05 * Math.sin(a * 8);
    const p = [Math.cos(a) * r * 1.15, Math.sin(a) * r * 0.85];
    if (i === 0) puddle.moveTo(...p);
    else puddle.lineTo(...p);
  }
  group.add(place(mesh(puffy(puddle, 0.01, 0.05), stew), [1.35, floorY + 0.03, 0.25], [-Math.PI / 2, 0, 0.15]));
  const tongue = displace(sphere(0.55, 1.1, 0.28, 0.9), 0.02, 4, 2);
  group.add(place(mesh(tongue, stew), [0.6, floorY + 0.1, 0.05], [0, 0, -0.25]));

  // Pieces of the stew in the puddle: carrot coins and potato cubes, and one carrot rolled further off.
  const carrot = clay("#E2843A", { gloss: 0.4 });
  const potato = clay("#EAD3A0", { gloss: 0.4 });
  const pieces = [
    [1.05, 0.55, carrot],
    [1.65, -0.15, potato],
    [1.9, 0.7, carrot],
    [1.25, 0.05, potato],
    [2.75, 0.95, carrot],
  ];
  pieces.forEach(([x, z, material], i) => {
    const coin = material === carrot;
    const g = coin ? new THREE.CylinderGeometry(0.15, 0.15, 0.08, 32) : new RoundedBoxGeometry(0.24, 0.2, 0.24, 3, 0.06);
    const y = floorY + 0.06 + (coin ? 0.06 : 0.1);
    group.add(place(mesh(g, material), [x, y, z], [coin ? 0.15 : 0, i * 0.9, coin ? 0.1 : 0]));
  });
  const leaf = puffy(leafShape(0.35, 0.13), 0.01, 0.03);
  group.add(place(mesh(leaf, clay(C.sageDeep)), [1.5, floorY + 0.12, 0.45], [-Math.PI / 2, 0, 2.4]));

  group.rotation.set(0, -0.55, 0);
  return { group, float: 0 };
}

export const ICONS = { fisk, skaldjur, kyckling, kott, agg, baljvaxter, pasta, gryta, sallad, streetfood, ris, gront, ovrigt, fel };
