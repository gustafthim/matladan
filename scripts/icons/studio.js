// The studio every icon is rendered in: one camera, one light rig, one contact shadow. Loaded in a page as
// /studio.js?icon=<kind>&size=<px>&turn=<radians>; sets window.__done once the frame is drawn.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { C } from "./clay.js";
import { ICONS } from "./icons.js";

const params = new URLSearchParams(location.search);
const ICON = params.get("icon") ?? "fisk";
const SIZE = Number(params.get("size") ?? 816);
const TURN = Number(params.get("turn") ?? 0);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; // keeps the palette's hues instead of bleaching them
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

// Key light high and a little to the left and front, so the shadow pools under the object.
const key = new THREE.DirectionalLight("#fff4e6", 2.8);
key.position.set(-1.6, 9, 2.4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 5;
key.shadow.bias = -0.0005;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 0.5, far: 25 });
scene.add(key);
const rim = new THREE.DirectionalLight("#ffe2c4", 1.4);
rim.position.set(4, 3, -5);
scene.add(rim);
scene.add(new THREE.HemisphereLight("#fff1de", "#b9a68c", 0.6));

const { group: subject, float = 0 } = ICONS[ICON]();
subject.rotation.y += TURN;
scene.add(subject);

const box = new THREE.Box3().setFromObject(subject);
const centre = box.getCenter(new THREE.Vector3());
subject.position.sub(centre);
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(box.getSize(new THREE.Vector3()).length(), 96),
  new THREE.ShadowMaterial({ color: C.ink, opacity: 0.3 }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = box.min.y - centre.y - float;
floor.receiveShadow = true;
scene.add(floor);

// One camera for all: a slightly raised three-quarter view and a long lens, so shapes stay calm. The
// renderer crops to what was drawn afterwards, so the distance only has to keep everything in view.
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
const distance = (radius / Math.sin(THREE.MathUtils.degToRad(12))) * 1.05;
camera.position.copy(new THREE.Vector3(0, 0.55, 1).normalize().multiplyScalar(distance));
camera.lookAt(0, -0.1, 0);

renderer.render(scene, camera);
window.__done = true;
