import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { COLOR_HEX, moveRotation } from "./cube-model.js";

const AXIS_VEC = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
};

const STICKER_POSE = {
  0: { pos: [0.47, 0, 0], rot: [0, Math.PI / 2, 0] },
  1: { pos: [-0.47, 0, 0], rot: [0, -Math.PI / 2, 0] },
  2: { pos: [0, 0.47, 0], rot: [-Math.PI / 2, 0, 0] },
  3: { pos: [0, -0.47, 0], rot: [Math.PI / 2, 0, 0] },
  4: { pos: [0, 0, 0.47], rot: [0, 0, 0] },
  5: { pos: [0, 0, -0.47], rot: [0, Math.PI, 0] },
};

export function createView(container, { onSticker, onFrame }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a3036);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
  camera.position.set(4.15, 3.55, 5.35);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0xffffff, 0.62));
  scene.add(new THREE.HemisphereLight(0xf7f8f4, 0x1e242a, 0.38));
  const key = new THREE.DirectionalLight(0xffffff, 1.15);
  key.position.set(5, 8, 6);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xc5d4e4, 0.45);
  fill.position.set(-6, 2, -4);
  scene.add(fill);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.85;
  controls.minDistance = 3.1;
  controls.maxDistance = 12;
  controls.target.set(0, 0, 0);

  const cubeGroup = new THREE.Group();
  scene.add(cubeGroup);

  const bodyGeo = new THREE.BoxGeometry(0.92, 0.92, 0.92);
  const stickerGeo = new THREE.PlaneGeometry(0.76, 0.76);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x121417,
    roughness: 0.62,
    metalness: 0.08,
  });

  const meshes = new Map();
  const stickers = [];
  let pivot = null;
  let pivotMove = null;
  let hover = null;

  function spacing(size) {
    return size === 2 ? 0.54 : 1.04;
  }

  function piecePosition(piece, size) {
    const gap = spacing(size);
    return new THREE.Vector3(piece.x * gap, piece.y * gap, piece.z * gap);
  }

  function applySticker(sticker, color) {
    sticker.visible = Boolean(color);
    if (!color) return;
    sticker.material.color.set(COLOR_HEX[color]);
    sticker.material.emissive.setHex(0x000000);
  }

  function disposeMeshes() {
    clearTurn();
    for (const mesh of meshes.values()) {
      mesh.traverse((child) => {
        if (child.material && child.material !== bodyMat) child.material.dispose();
      });
      cubeGroup.remove(mesh);
    }
    meshes.clear();
    stickers.length = 0;
  }

  function build(state) {
    disposeMeshes();
    cubeGroup.scale.setScalar(state.size === 2 ? 1.72 : 1);
    for (const piece of state.pieces) {
      const group = new THREE.Group();
      group.add(new THREE.Mesh(bodyGeo, bodyMat));
      for (let axis = 0; axis < 6; axis++) {
        const pose = STICKER_POSE[axis];
        const material = new THREE.MeshStandardMaterial({
          color: COLOR_HEX[piece.colors[axis]] || 0x000000,
          roughness: 0.38,
          metalness: 0.02,
        });
        const sticker = new THREE.Mesh(stickerGeo, material);
        sticker.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
        sticker.rotation.set(pose.rot[0], pose.rot[1], pose.rot[2]);
        sticker.userData = { pieceId: piece.id, axis };
        applySticker(sticker, piece.colors[axis]);
        group.add(sticker);
        stickers.push(sticker);
      }
      group.position.copy(piecePosition(piece, state.size));
      group.userData = { pieceId: piece.id };
      cubeGroup.add(group);
      meshes.set(piece.id, group);
    }
  }

  function sync(state) {
    clearTurn();
    const samePieces =
      meshes.size === state.pieces.length &&
      state.pieces.every((piece) => meshes.has(piece.id));
    if (!samePieces || cubeGroup.userData.size !== state.size) {
      cubeGroup.userData.size = state.size;
      build(state);
      return;
    }
    for (const piece of state.pieces) {
      const group = meshes.get(piece.id);
      group.position.copy(piecePosition(piece, state.size));
      group.quaternion.identity();
      if (group.parent !== cubeGroup) cubeGroup.add(group);
      for (const child of group.children) {
        const axis = child.userData.axis;
        if (axis == null) continue;
        applySticker(child, piece.colors[axis]);
      }
    }
  }

  function clearTurn() {
    if (!pivot) return;
    const children = [...pivot.children];
    for (const mesh of children) cubeGroup.attach(mesh);
    cubeGroup.remove(pivot);
    pivot = null;
    pivotMove = null;
  }

  function setTurn(state, move, t) {
    const { axis, layer, angle } = moveRotation(move);
    if (!pivot || pivotMove !== move) {
      clearTurn();
      pivot = new THREE.Group();
      cubeGroup.add(pivot);
      pivotMove = move;
      for (const piece of state.pieces) {
        if (piece[axis] !== layer) continue;
        const mesh = meshes.get(piece.id);
        if (mesh) pivot.attach(mesh);
      }
    }
    pivot.setRotationFromAxisAngle(AXIS_VEC[axis], angle * t);
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function pointerNdc(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  function hitSticker(event) {
    pointerNdc(event);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(stickers.filter((sticker) => sticker.visible), false);
    return hits[0]?.object ?? null;
  }

  function paintHover(sticker) {
    if (hover === sticker) return;
    if (hover) hover.material.emissive.setHex(0x000000);
    hover = sticker;
    if (hover) hover.material.emissive.setHex(0x2a2a2a);
  }

  let down = null;
  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", (event) => {
    const sticker = hitSticker(event);
    down = { x: event.clientX, y: event.clientY, sticker };
    controls.enabled = !sticker;
  }, true);

  canvas.addEventListener("pointermove", (event) => {
    if (down) return;
    paintHover(hitSticker(event));
  });

  canvas.addEventListener("pointerleave", () => paintHover(null));

  window.addEventListener("pointerup", (event) => {
    if (!down) return;
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    const sticker = down.sticker;
    down = null;
    controls.enabled = true;
    if (!sticker || dx * dx + dy * dy > 16) return;
    onSticker(sticker.userData);
  });

  function resize() {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(48, now - last);
    last = now;
    onFrame(dt);
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  const observer = new ResizeObserver(() => resize());
  observer.observe(container);
  resize();
  requestAnimationFrame(frame);

  return { sync, setTurn, clearTurn, resize };
}
