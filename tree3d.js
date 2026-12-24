import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const sceneElement = document.querySelector(".scene");
const viewer = document.querySelector("#tree3d-viewer");
const status = document.querySelector("#tree3d-status");
const rotateButton = document.querySelector("#tree3d-rotate");
const giftButtons = document.querySelector("#gift-stage");
const colors = [0xbd574c, 0xd4ad61, 0x476c55, 0xa96f43, 0x74845a, 0xbd795c, 0x597a70];
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 1000);
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
const turntable = new THREE.Group();
const treeAnchor = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const giftGroups = [];
let controls;
let giftDrag = null;
let treeHeight = 4;
let treeFootprint = 0;
let assetDimensions = null;
let modelDimensions = null;
let ground = null;
let groundRadius = 0;
let fitDistance = 0;
let rotation = null;
let frameTime = 0;

renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute("aria-label", "Mô hình cây thông 3D, kéo hộp quà để di chuyển hoặc kéo nền để xoay");
viewer.append(renderer.domElement);
scene.add(turntable);
scene.add(new THREE.HemisphereLight(0xfff8e9, 0x42534a, 2.2));

const keyLight = new THREE.DirectionalLight(0xfff1d8, 3.2);
keyLight.position.set(-5, 9, 7);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xd8e8ff, 1.1);
fillLight.position.set(6, 4, -7);
scene.add(fillLight);

try {
  controls = new OrbitControls(camera, renderer.domElement);
} catch (error) {
  showFallback("Trình duyệt này không thể mở chế độ xoay 3D.", error);
}

if (controls) {
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = false;
  controls.minPolarAngle = 0.24;
  controls.maxPolarAngle = Math.PI / 2.02;
  controls.addEventListener("start", stopRotation);
}

function showFallback(message, error) {
  console.error("Không thể khởi tạo cây thông 3D:", error);
  sceneElement.classList.add("tree3d-error");
  status.textContent = `${message} Bạn vẫn có thể mở quà từ danh sách.`;
  rotateButton.disabled = true;
}

function resizeViewer() {
  const { width, height } = viewer.getBoundingClientRect();
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  if (modelDimensions && controls) fitCamera();
}

function fitCamera() {
  const halfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
  const verticalDistance = Math.max(modelDimensions.y, treeHeight) / (2 * Math.tan(halfFov));
  const horizontalDistance = modelDimensions.x / (2 * Math.tan(halfFov) * camera.aspect);
  const distance = Math.max(verticalDistance, horizontalDistance) * 1.18;
  fitDistance = distance;
  const target = controls.target;
  const azimuth = controls.getAzimuthalAngle();
  camera.position.set(
    target.x + Math.sin(azimuth) * distance * 0.815,
    target.y + distance * 0.58,
    target.z + Math.cos(azimuth) * distance * 0.815,
  );
  controls.minDistance = distance * 0.25;
  controls.maxDistance = distance * 2.4;
  controls.update();
}

function setGroundRadius(radius) {
  if (!ground) return;
  ground.geometry.dispose();
  ground.geometry = new THREE.CircleGeometry(radius, 64);
}

function makeGift(size, color, index, wish) {
  const gift = new THREE.Group();
  const bodyHeight = size * 0.66;
  const lidHeight = size * 0.13;
  const totalHeight = bodyHeight + lidHeight;
  const bodyMaterial = new THREE.MeshStandardMaterial({ color, roughness: 0.44, metalness: 0.02 });
  const ribbonMaterial = new THREE.MeshStandardMaterial({ color: 0xffedb5, roughness: 0.38, metalness: 0.12 });
  const lidMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(1.17), roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(size, bodyHeight, size), bodyMaterial);
  body.position.y = bodyHeight / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  gift.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(size * 1.08, lidHeight, size * 1.08), lidMaterial);
  lid.position.y = bodyHeight + lidHeight / 2;
  lid.castShadow = true;
  gift.add(lid);

  const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(size * 0.13, totalHeight, size * 1.015), ribbonMaterial);
  ribbonX.position.y = totalHeight / 2;
  const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(size * 1.015, totalHeight, size * 0.13), ribbonMaterial);
  ribbonZ.position.y = totalHeight / 2;
  gift.add(ribbonX, ribbonZ);

  for (const direction of [-1, 1]) {
    const bowLoop = new THREE.Mesh(
      new THREE.TorusGeometry(size * 0.105, size * 0.027, 7, 14),
      ribbonMaterial,
    );
    bowLoop.position.set(direction * size * 0.09, totalHeight + size * 0.035, 0);
    bowLoop.scale.set(1.2, 0.72, 0.7);
    bowLoop.rotation.z = direction * 0.45;
    gift.add(bowLoop);
  }

  gift.userData.wishIndex = index;
  gift.userData.wishId = wish.id;
  gift.userData.hitSize = size;
  gift.userData.hitHeight = totalHeight;
  gift.userData.stackLevel = 0;
  return gift;
}

function updateModelDimensions(refitCamera = false) {
  if (!assetDimensions) return;
  let horizontalExtent = assetDimensions.x / 2;
  let depthExtent = assetDimensions.z / 2;
  let heightExtent = assetDimensions.y;
  for (const gift of giftGroups) {
    const halfSize = gift.userData.hitSize * 0.55;
    horizontalExtent = Math.max(horizontalExtent, Math.abs(gift.position.x) + halfSize);
    depthExtent = Math.max(depthExtent, Math.abs(gift.position.z) + halfSize);
    heightExtent = Math.max(heightExtent, gift.position.y + gift.userData.hitHeight);
  }
  const nextDimensions = new THREE.Vector3(
    Math.max(assetDimensions.x, horizontalExtent * 2),
    heightExtent,
    Math.max(assetDimensions.z, depthExtent * 2),
  );
  const expanded = !modelDimensions
    || nextDimensions.x > modelDimensions.x + 0.001
    || nextDimensions.y > modelDimensions.y + 0.001
    || nextDimensions.z > modelDimensions.z + 0.001;
  modelDimensions = nextDimensions;
  setGroundRadius(Math.max(groundRadius, horizontalExtent, depthExtent));
  if (controls && (refitCamera || expanded)) fitCamera();
}

function updateInteractionHint() {
  if (giftButtons.dataset.canArrange !== "true") {
    status.textContent = "Chạm hộp quà để mở, kéo nền để xoay cây.";
  } else if (giftButtons.dataset.personalOnly === "true") {
    status.textContent = Number(giftButtons.dataset.ownGiftCount) > 0
      ? "Quà của bạn được đánh dấu; giữ và kéo để di chuyển hoặc xếp chồng."
      : "Gửi lời chúc để có hộp quà của riêng bạn.";
  } else {
    status.textContent = "Giữ và kéo hộp quà để di chuyển hoặc xếp chồng.";
  }
}

function setWishes(wishes) {
  for (const gift of giftGroups) {
    turntable.remove(gift);
    gift.traverse((part) => {
      if (part.geometry) part.geometry.dispose();
      if (part.material) {
        for (const material of Array.isArray(part.material) ? part.material : [part.material]) {
          material.dispose();
        }
      }
    });
  }
  giftGroups.length = 0;

  if (!assetDimensions) return;
  updateInteractionHint();
  if (!wishes.length) {
    modelDimensions = assetDimensions.clone();
    setGroundRadius(groundRadius);
    fitCamera();
    return;
  }
  const giftSize = Math.max(treeHeight * 0.032, Math.min(treeHeight * 0.09, treeHeight * 0.24 / Math.sqrt(wishes.length)));
  const firstRadius = Math.max(treeFootprint * 1.05, giftSize * 2.35, treeHeight * 0.15);
  const ringGap = Math.max(giftSize * 2.35, treeHeight * 0.13);
  const occupiedSectors = [];
  const placements = wishes.map((wish, index) => {
    const position = wish.gift_position;
    const preferredSector = Number.isInteger(position) && position >= 0 && position < 8
      ? position
      : index % 8;
    for (let ring = 0; ; ring++) {
      const sectors = occupiedSectors[ring] || (occupiedSectors[ring] = new Set());
      if (sectors.size === 8) continue;
      for (let offset = 0; offset < 8; offset++) {
        const candidates = offset === 0
          ? [preferredSector]
          : [(preferredSector + offset) % 8, (preferredSector - offset + 8) % 8];
        const sector = candidates.find((candidate) => !sectors.has(candidate));
        if (sector === undefined) continue;
        sectors.add(sector);
        return { sector, ring };
      }
    }
  });
  wishes.forEach((wish, index) => {
    const { sector, ring } = placements[index];
    const angle = sector * Math.PI * 2 / 8;
    const radius = firstRadius + ring * ringGap;
    const gift = makeGift(giftSize, colors[index % colors.length], index, wish);
    const x = Number.isFinite(wish.gift_x) ? wish.gift_x : treeAnchor.x + Math.sin(angle) * radius;
    const z = Number.isFinite(wish.gift_z) ? wish.gift_z : treeAnchor.z + Math.cos(angle) * radius;
    const stack = Number.isInteger(wish.gift_stack) && wish.gift_stack >= 0 && wish.gift_stack <= 12
      ? wish.gift_stack
      : 0;
    gift.userData.stackLevel = stack;
    gift.position.set(x, 0.015 + stack * gift.userData.hitHeight, z);
    giftGroups.push(gift);
    turntable.add(gift);
  });
  updateModelDimensions(true);
}

window.addEventListener("birthday-wishes-changed", (event) => {
  setWishes(event.detail);
});

function getGroundPosition(event) {
  const bounds = renderer.domElement.getBoundingClientRect();
  pointer.set(
    ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const worldPosition = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(dragPlane, worldPosition)) return null;
  return turntable.worldToLocal(worldPosition);
}

function clampGiftPosition(position) {
  const maxRadius = Math.min(7.5, Math.max(3.2, treeFootprint * 2.8));
  const offsetX = position.x - treeAnchor.x;
  const offsetZ = position.z - treeAnchor.z;
  const radius = Math.hypot(offsetX, offsetZ);
  if (radius > maxRadius) {
    position.x = treeAnchor.x + offsetX / radius * maxRadius;
    position.z = treeAnchor.z + offsetZ / radius * maxRadius;
  }
  position.x = THREE.MathUtils.clamp(position.x, -8, 8);
  position.z = THREE.MathUtils.clamp(position.z, -8, 8);
  return position;
}

function getStackPlacement(gift, x, z) {
  const snapDistance = gift.userData.hitSize * 0.72;
  const snapTarget = giftGroups.find((other) => other !== gift
    && Math.abs(other.position.x - x) <= snapDistance
    && Math.abs(other.position.z - z) <= snapDistance);
  if (snapTarget) {
    x = snapTarget.position.x;
    z = snapTarget.position.z;
  }

  let stack = 0;
  while (stack <= 12) {
    const bottom = 0.015 + stack * gift.userData.hitHeight;
    const collision = giftGroups.some((other) => {
      if (other === gift) return false;
      const overlapsX = Math.abs(other.position.x - x) < (other.userData.hitSize + gift.userData.hitSize) / 2;
      const overlapsZ = Math.abs(other.position.z - z) < (other.userData.hitSize + gift.userData.hitSize) / 2;
      const otherBottom = other.position.y;
      const overlapsY = bottom < otherBottom + other.userData.hitHeight
        && bottom + gift.userData.hitHeight > otherBottom;
      return overlapsX && overlapsZ && overlapsY;
    });
    if (!collision) return { x, z, stack };
    stack++;
  }
  return null;
}

function finishGiftDrag(event, cancelled = false) {
  if (!giftDrag || event.pointerId !== giftDrag.pointerId) return;
  const drag = giftDrag;
  giftDrag = null;
  if (drag.button.hasPointerCapture(event.pointerId)) drag.button.releasePointerCapture(event.pointerId);
  sceneElement.classList.remove("gift-dragging");
  if (controls) controls.enabled = true;

  if (cancelled) {
    drag.gift.position.copy(drag.startPosition);
    drag.gift.userData.stackLevel = drag.startStack;
    return;
  }
  if (!drag.moved) return;

  const placement = getStackPlacement(drag.gift, drag.gift.position.x, drag.gift.position.z);
  if (!placement) {
    drag.gift.position.copy(drag.startPosition);
    drag.gift.userData.stackLevel = drag.startStack;
    status.textContent = "Chồng quà đã đủ cao, hãy chọn vị trí khác.";
    return;
  }
  drag.gift.userData.stackLevel = placement.stack;
  drag.gift.position.set(
    placement.x,
    0.015 + placement.stack * drag.gift.userData.hitHeight,
    placement.z,
  );
  const suppressClickUntil = String(Date.now() + 700);
  drag.button.dataset.suppressClickUntil = suppressClickUntil;
  setTimeout(() => {
    if (drag.button.dataset.suppressClickUntil === suppressClickUntil) {
      delete drag.button.dataset.suppressClickUntil;
    }
  }, 700);
  updateModelDimensions();
  window.dispatchEvent(new CustomEvent("birthday-gift-moved", {
    detail: {
      id: drag.gift.userData.wishId,
      x: placement.x,
      z: placement.z,
      stack: placement.stack,
    },
  }));
}

giftButtons.addEventListener("pointerdown", (event) => {
  const button = event.target.closest(".gift-accessibility-button");
  if (
    !button
    || giftButtons.dataset.canArrange !== "true"
    || button.dataset.canMove !== "true"
    || giftButtons.classList.contains("accessibility-menu")
    || (event.pointerType === "mouse" && event.button !== 0)
  ) return;
  const wishIndex = Number(button.dataset.wishIndex);
  const gift = giftGroups.find((item) => item.userData.wishIndex === wishIndex);
  if (!gift) return;

  stopRotation();
  const groundPosition = getGroundPosition(event);
  if (!groundPosition) return;
  giftDrag = {
    pointerId: event.pointerId,
    button,
    gift,
    startX: event.clientX,
    startY: event.clientY,
    startPosition: gift.position.clone(),
    startStack: gift.userData.stackLevel,
    offsetX: gift.position.x - groundPosition.x,
    offsetZ: gift.position.z - groundPosition.z,
    moved: false,
  };
  button.setPointerCapture(event.pointerId);
}, true);

giftButtons.addEventListener("pointermove", (event) => {
  if (!giftDrag || event.pointerId !== giftDrag.pointerId) return;
  const deltaX = event.clientX - giftDrag.startX;
  const deltaY = event.clientY - giftDrag.startY;
  if (!giftDrag.moved && deltaX * deltaX + deltaY * deltaY < 36) return;
  giftDrag.moved = true;
  controls.enabled = false;
  sceneElement.classList.add("gift-dragging");
  event.preventDefault();
  const groundPosition = getGroundPosition(event);
  if (!groundPosition) return;
  const position = clampGiftPosition(new THREE.Vector3(
    groundPosition.x + giftDrag.offsetX,
    0.015,
    groundPosition.z + giftDrag.offsetZ,
  ));
  giftDrag.gift.position.set(position.x, 0.015, position.z);
}, true);

giftButtons.addEventListener("pointerup", (event) => finishGiftDrag(event), true);
giftButtons.addEventListener("pointercancel", (event) => finishGiftDrag(event, true), true);

giftButtons.addEventListener("focusin", (event) => {
  if (!event.target.matches(":focus-visible")) return;
  giftButtons.classList.add("accessibility-menu");
  giftButtons.querySelectorAll("button").forEach((button) => {
    button.style.removeProperty("left");
    button.style.removeProperty("top");
    button.style.removeProperty("width");
    button.style.removeProperty("height");
  });
});

giftButtons.addEventListener("focusout", () => {
  requestAnimationFrame(() => {
    if (!giftButtons.contains(document.activeElement)) giftButtons.classList.remove("accessibility-menu");
  });
});

function stopRotation() {
  if (!rotation) return;
  rotation = null;
  rotateButton.textContent = "Xoay 360°";
  rotateButton.setAttribute("aria-pressed", "false");
}

rotateButton.addEventListener("click", () => {
  if (rotation) {
    stopRotation();
    return;
  }
  rotation = { start: performance.now(), azimuth: controls.getAzimuthalAngle() };
  rotateButton.textContent = "Dừng xoay";
  rotateButton.setAttribute("aria-pressed", "true");
});

function updateGiftTargets() {
  if (giftButtons.classList.contains("accessibility-menu")) return;
  const buttons = giftButtons.querySelectorAll("button");
  const bounds = viewer.getBoundingClientRect();
  const distance = camera.position.distanceTo(controls.target);
  const pixelsPerUnit = bounds.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * distance);
  for (const gift of giftGroups) {
    const button = buttons[gift.userData.wishIndex];
    if (!button) continue;
    const center = gift.getWorldPosition(new THREE.Vector3());
    center.y += gift.userData.hitHeight / 2;
    center.project(camera);
    const minHitSize = Math.min(
      32,
      Math.max(6, 24 - 2 * Math.sqrt(giftGroups.length)) * (fitDistance / distance),
    );
    const hitSize = Math.max(minHitSize, Math.min(44, gift.userData.hitSize * pixelsPerUnit * 1.25));
    button.style.left = `${(center.x * 0.5 + 0.5) * bounds.width}px`;
    button.style.top = `${(-center.y * 0.5 + 0.5) * bounds.height}px`;
    button.style.width = `${hitSize}px`;
    button.style.height = `${hitSize}px`;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const delta = Math.min((now - frameTime) / 1000, 0.05);
  frameTime = now;
  if (rotation && controls) {
    const progress = Math.min((now - rotation.start) / 10000, 1);
    const azimuth = rotation.azimuth + progress * Math.PI * 2;
    const offsetY = camera.position.y - controls.target.y;
    const radius = Math.hypot(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    camera.position.set(
      controls.target.x + Math.sin(azimuth) * radius,
      controls.target.y + offsetY,
      controls.target.z + Math.cos(azimuth) * radius,
    );
    if (progress === 1) stopRotation();
  }
  controls?.update(delta);
  if (controls) {
    camera.updateMatrixWorld();
    turntable.updateMatrixWorld(true);
    updateGiftTargets();
  }
  renderer.render(scene, camera);
}

if (controls) {
  new GLTFLoader().load(
    new URL("assets/models/christmas-tree.glb", import.meta.url).href,
    (gltf) => {
      const modelBounds = new THREE.Box3().setFromObject(gltf.scene);
      const modelSize = modelBounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(modelSize.y) || modelSize.y <= 0) {
        showFallback("Mô hình cây thông không có kích thước hợp lệ.", new Error("GLB has no usable height"));
        return;
      }
      treeHeight = 4.4;
      const scale = treeHeight / modelSize.y;
      const modelCenter = modelBounds.getCenter(new THREE.Vector3());
      gltf.scene.scale.setScalar(scale);
      gltf.scene.position.set(-modelCenter.x * scale, -modelBounds.min.y * scale, -modelCenter.z * scale);
      treeAnchor.set(gltf.scene.position.x, 0, gltf.scene.position.z);
      gltf.scene.traverse((part) => {
        if (part.isMesh) {
          part.castShadow = true;
          part.receiveShadow = true;
        }
      });
      turntable.add(gltf.scene);
      turntable.updateMatrixWorld(true);
      const treeBounds = new THREE.Box3().setFromObject(gltf.scene);
      const dimensions = treeBounds.getSize(new THREE.Vector3());
      assetDimensions = dimensions.clone();
      modelDimensions = dimensions;
      treeFootprint = treeHeight * 0.32;

      groundRadius = Math.hypot(dimensions.x, dimensions.z) * 0.55;
      ground = new THREE.Mesh(
        new THREE.CircleGeometry(groundRadius, 64),
        new THREE.MeshStandardMaterial({ color: 0xf3efe4, roughness: 1 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = 0.006;
      ground.receiveShadow = true;
      turntable.add(ground);

      const target = new THREE.Vector3(0, treeHeight * 0.45, 0);
      controls.target.copy(target);
      fitCamera();
      camera.near = treeHeight * 0.005;
      camera.far = treeHeight * 30;
      camera.updateProjectionMatrix();

      sceneElement.classList.add("tree3d-ready");
      rotateButton.disabled = false;
      updateInteractionHint();
      resizeViewer();
      window.dispatchEvent(new Event("birthday-tree3d-ready"));
    },
    (event) => {
      if (event.total) status.textContent = `Đang tải cây thông 3D... ${Math.round((event.loaded / event.total) * 100)}%`;
    },
    (error) => showFallback("Không tải được mô hình cây thông 3D.", error),
  );
}

const resizeObserver = new ResizeObserver(resizeViewer);
resizeObserver.observe(viewer);
window.addEventListener("resize", resizeViewer);
requestAnimationFrame(animate);
