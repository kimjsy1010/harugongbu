'use strict';

const AVATAR_ROOT = '../assets/avatar/';
const ROOM_ROOT = '../assets/miniroom/';
const host = window.parent.haruStudyRoom?.connect(window);
if (!host) {
  document.querySelector('#workspace').hidden = true;
  document.querySelector('#save-status').textContent = '하루공부에서 미니룸을 열어 주세요.';
  throw new Error('The studio must be opened from a study room.');
}
const SPRITE_WIDTH = 1086;
const SPRITE_HEIGHT = 1448;
const MAX_ROOM_SCALE = 4;
const WHEEL_ZOOM_SPEED = .003;
const viewCenter = { x: .5, y: .5 };
const arrowDirections = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};

const roomItemCategories = roomData.objectCategories;
const identityCategories = ['hair', 'face'];
const clothingCategories = ['top', 'bottom', 'shoes'];
const avatarItemCategories = [...identityCategories, ...clothingCategories];
const avatarCategories = [...avatarItemCategories, 'special'];
const faceShapes = labCatalog.faceShape.items;
const faceShapeImages = new Map();
const roomCategories = roomData.roomCategories;
const categoriesByMode = {
  avatar: avatarCategories,
  room: roomCategories,
  avatarShop: avatarCategories,
  roomShop: roomCategories,
};
const defaultLook = host.initial.defaults;

const modeButtons = [...document.querySelectorAll('[data-mode]')];
const workspace = document.querySelector('#workspace');
const screenSwitch = document.querySelector('#screen-switch');
const previewTitle = document.querySelector('#preview-title');
const roomMoveHelp = document.querySelector('#room-move-help');
const roomToolbar = document.querySelector('#room-toolbar');
const closetTitle = document.querySelector('#closet-title');
const modeGroup = document.querySelector('#modes');
const categories = document.querySelector('#categories');
const choices = document.querySelector('#choices');
const choiceTitle = document.querySelector('#choice-title');
const choiceCount = document.querySelector('#choice-count');
const choiceHelp = document.querySelector('#choice-help');
const shopWallet = document.querySelector('#shop-wallet');
const shopStars = document.querySelector('#shop-stars');
const shopFeedback = document.querySelector('#shop-feedback');
const shopPreviewActions = document.querySelector('#shop-preview-actions');
const shopPreviewName = document.querySelector('#shop-preview-name');
const shopClosePreview = document.querySelector('#shop-close-preview');
const shopBuy = document.querySelector('#shop-buy');
const shuffleButton = document.querySelector('#shuffle');
const resetButton = document.querySelector('#reset');
const faceShapeControl = document.querySelector('#face-shape-control');
const faceShapeRange = document.querySelector('#face-shape-range');
const faceShapeValue = document.querySelector('#face-shape-value');
const saveStatus = document.querySelector('#save-status');
const retrySave = document.querySelector('#retry-save');
const announcement = document.querySelector('#announcement');
const scene = document.querySelector('#scene');
const sceneWorld = document.querySelector('#scene-world');
const avatar = document.querySelector('#avatar');
const speechLayer = roomView.speechLayer();
scene.append(speechLayer);
const speechDialog = document.querySelector('#speech-dialog');
const speechInput = document.querySelector('#speech-input');
const speechSwitch = document.querySelector('#toggle-speech');
const speechSave = document.querySelector('#speech-save');
let speechSize = 24;
const roomLabel = document.querySelector('#room-label');
const petLabel = document.querySelector('#pet-label');
const roomLighting = document.createElement('canvas');
roomLighting.className = 'room-projection-art';
roomLighting.setAttribute('aria-hidden', 'true');
sceneWorld.prepend(roomLighting);
let previewRoom;

const avatarObject = { element: avatar, id: 'avatar', footprint: { width: .11, depth: .022 } };
avatar.style.setProperty('--object-ground', roomView.avatarGround);

const placeableObjects = roomItemCategories.flatMap(category =>
  labCatalog[category].items.map(item => createRoomObject(category, item))
);
const roomObjects = new Map([avatarObject, ...placeableObjects].map(object => [object.id, object]));
const petObjects = placeableObjects.filter(object => object.model.pet);
const perchObjects = placeableObjects.filter(object => object.model.perch);
const lampObjects = placeableObjects.filter(object => object.model.lamp);

let mode = 'avatar';
let roomMode = 'avatar';
let shopMode = 'avatarShop';
const categoryByMode = { avatar: 'hair', room: 'background', avatarShop: 'hair', roomShop: 'background' };
let shopPreview = null;
let shop = host.initial;
let look = shop.look;
let faceShapeDraft = null;
let submittedLook = look;
let queuedPatch = {};
let saveInFlight = null;
let purchaseInFlight = false;
let activeDrag = null;
let camera = { x: 0, y: 0, scale: 1 };
let roomCamera = camera;
const roomTouches = new Map();
let pinch = null;

function findItem(category, id) {
  return roomData.item(category, id);
}

function selectionKey(category, current = look) {
  return category === 'hair' && current.special !== 'none' ? 'specialHair' : category;
}

function isShopping(current = mode) {
  return current === 'avatarShop' || current === 'roomShop';
}

function ownsItem(category, id) {
  return shop.owned.includes(roomData.key(category, id));
}

function ownedItems(category) {
  return labCatalog[category].items.filter(item => ownsItem(category, item.id));
}

function setSaveStatus(message = '자동 저장됨', failed = false) {
  saveStatus.textContent = message;
  saveStatus.classList.toggle('failed', failed);
  retrySave.hidden = !failed;
}

function saveLook() {
  const edits = roomData.diff(submittedLook, look);
  if (!Object.keys(edits).length) return;
  submittedLook = look;
  queuedPatch = roomData.mergePatch(queuedPatch, edits);
  void savePending();
}

function savePending() {
  if (saveInFlight) return saveInFlight;
  if (!Object.keys(queuedPatch).length) return Promise.resolve(true);
  setSaveStatus('저장 중…');
  saveInFlight = (async () => {
    while (Object.keys(queuedPatch).length) {
      const patch = queuedPatch;
      queuedPatch = {};
      try {
        const latest = await host.save(patch);
        shop = latest;
        look = roomData.applyPatch(latest.look, queuedPatch);
        submittedLook = look;
      } catch (error) {
        queuedPatch = roomData.mergePatch(patch, queuedPatch);
        setSaveStatus('꾸미기를 저장하지 못했어요.', true);
        return false;
      }
    }
    if (!activeDrag) renderPreview();
    updateChoiceSelection();
    setSaveStatus();
    return true;
  })().finally(() => { saveInFlight = null; });
  return saveInFlight;
}

retrySave.addEventListener('click', savePending);

function roomArt(background, density) {
  const canvas = roomPerspective.drawRoom(background.id, roomView.backgroundSource(background, '../'), density);
  canvas.dataset.background = background.id;
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

function createRoomObject(category, item) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'room-object room-object-projected';
  element.dataset.object = item.id;
  element.setAttribute('aria-label', `${item.label} 이동`);
  element.setAttribute('aria-describedby', 'room-move-help');
  element.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
  element.hidden = true;

  const model = roomModels[item.id];
  const footprint = model.footprint ?? model;
  const canvas = document.createElement('canvas');
  canvas.className = 'room-object-art';
  canvas.setAttribute('aria-hidden', 'true');
  element.append(canvas);
  sceneWorld.append(element);

  const home = roomData.position(item.home, model, item.home);
  return { id: item.id, category, item, element, model, footprint, home, canvas };
}

function ensureRoomImage(object) {
  if (!object.model.usesImage || object.image) return;
  object.image = roomView.imageFor(object.category, object.item, '../');
  if (object.image.complete) return;
  object.image.addEventListener('load', () => {
    if (object.element.hidden) return;
    const view = sceneLook();
    const position = activeDrag?.object === object ? activeDrag.position : objectPosition(object, view);
    if (position) renderObjectPosition(object, position, view);
  }, { once: true });
}

function mountPet(pet, host, position, offset) {
  return roomData.mountPet(pet.model, host.model, position, { ...offset, id: host.id });
}

function petPlacementOnSurface(pet, { x, y }) {
  let closest;
  let closestDepth = -Infinity;
  for (const host of perchObjects) {
    const position = look.roomItems[host.id];
    if (!position || position.depth < closestDepth) continue;
    const { elevation, depthOffset, radiusX, radiusDepth, ellipse } = host.model.perch;
    const point = roomPerspective.planePoint(x, y, elevation);
    const offset = { x: point.x - position.x, depth: point.depth - (position.depth - depthOffset) };
    const u = offset.x / radiusX;
    const v = offset.depth / radiusDepth;
    const distance = ellipse ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
    if (distance <= 1) {
      closestDepth = position.depth;
      closest = mountPet(pet, host, position, offset);
    }
  }
  return closest;
}

function objectAnchor(object, position) {
  if (object.model?.lamp) return roomPerspective.screenPoint({ ...position, x: object.model.lamp.side });
  return roomPerspective.screenPoint(object.model?.pet
    ? { ...position, depth: position.depth - object.model.depth / 2 }
    : position);
}

function positionFromView(object, x, y, pointer) {
  if (object.model?.frame) {
    return roomPerspective.fitWall(roomPerspective.wallPoint(x, y), object.model, look.background);
  }
  if (object.model?.lamp) {
    return roomPerspective.sideWallPlacement(x, y, object.model);
  }
  const floor = roomPerspective.floorPoint(x, y);
  if (object.model?.pet) {
    const mounted = petPlacementOnSurface(object, { x, y }) ?? (pointer && petPlacementOnSurface(object, pointer));
    if (mounted) return mounted;
    floor.depth += object.model.depth / 2;
  }
  return roomPerspective.fit(floor, object.footprint);
}

function objectPosition(object, view = look) {
  if (object === avatarObject) return view.avatarPosition;
  const position = view.roomItems[object.id];
  if (position && object.model.frame) return roomPerspective.fitWall(position, object.model, view.background);
  if (position?.support) {
    const host = roomObjects.get(position.support.id);
    return mountPet(object, host, furniturePosition(host.id, view), position.support);
  }
  return position;
}

function furniturePosition(id, view = look) {
  return activeDrag?.object.id === id ? activeDrag.position : view.roomItems[id];
}

function renderObjectPosition(object, position, view = look) {
  const { style } = object.element;
  if (object.model) ensureRoomImage(object);
  const showPerch = object.model?.perch && activeDrag?.object.model?.pet;
  const highlight = showPerch && (activeDrag.position.support?.id === object.id ? 'selected' : 'available');
  const bounds = object.model
    ? roomPerspective.drawModel(object.canvas, object.model, position, object.image, undefined, highlight)
    : roomView.avatarBounds(position);
  if (object.model) style.setProperty('--object-width', `${bounds.width * 100}%`);
  style.setProperty('--object-x', `${bounds.x * 100}%`);
  style.setProperty('--object-y', `${bounds.y * 100}%`);
  style.setProperty('--object-height', `${bounds.height * 100}%`);
  const host = position.support && furniturePosition(position.support.id, view);
  style.zIndex = roomView.depthOrder(object.model, position, host);
}

function roomLights(view = look) {
  return lampObjects.flatMap(lamp => {
    const position = activeDrag?.object === lamp ? activeDrag.position : view.roomItems[lamp.id];
    return position ? [{ ...position, ...lamp.model.lamp }] : [];
  });
}

function renderRoomLighting(view = look) {
  const lights = roomLights(view);
  roomLighting.hidden = lights.length === 0;
  if (lights.length) roomPerspective.drawWallLighting(roomLighting, lights);
}

function renderPerchIndicators() {
  for (const host of perchObjects) {
    const position = look.roomItems[host.id];
    if (position) renderObjectPosition(host, position);
  }
}

function renderMovedObject(object, position) {
  renderObjectPosition(object, position);
  if (object === avatarObject) renderSpeech();
  if (object.model?.lamp) renderRoomLighting();
  if (!object.model?.perch) return;
  for (const pet of petObjects) {
    if (look.roomItems[pet.id]?.support?.id === object.id) renderObjectPosition(pet, objectPosition(pet));
  }
}

function saveObjectPosition(object, position) {
  const previous = objectPosition(object);
  if (object.element.hidden || !previous ||
      (previous.x === position.x && previous.depth === position.depth && previous.elevation === position.elevation &&
       previous.support?.id === position.support?.id)) return;
  if (object === avatarObject) look = { ...look, avatarPosition: position };
  else {
    const roomItems = { ...look.roomItems, [object.id]: position };
    if (object.model.perch) {
      for (const pet of petObjects) {
        const support = roomItems[pet.id]?.support;
        if (support?.id === object.id) roomItems[pet.id] = mountPet(pet, object, position, support);
      }
    }
    look = { ...look, roomItems };
  }
  renderMovedObject(object, position);
  saveLook();
}

function viewPoint(clientX, clientY) {
  const bounds = scene.getBoundingClientRect();
  return { x: (clientX - bounds.left) / bounds.width, y: (clientY - bounds.top) / bounds.height };
}

function roomPoint({ x, y }) {
  return { x: (x - camera.x) / camera.scale, y: (y - camera.y) / camera.scale };
}

function setCamera(requestedScale, target = viewCenter, anchor = roomPoint(target)) {
  const scale = Math.max(1, Math.min(MAX_ROOM_SCALE, requestedScale));
  const offset = (targetAxis, anchorAxis) => Math.max(1 - scale, Math.min(0, targetAxis - anchorAxis * scale));
  camera = { x: offset(target.x, anchor.x), y: offset(target.y, anchor.y), scale };
  renderCamera();
}

function renderCamera() {
  const { x, y, scale } = camera;
  sceneWorld.style.transform = `translate(${x * 100}%, ${y * 100}%) scale(${scale})`;
  renderSpeech();
}

function pinchGeometry() {
  const [first, second] = roomTouches.values();
  return {
    center: viewPoint((first.x + second.x) / 2, (first.y + second.y) / 2),
    distance: Math.max(1, Math.hypot(first.x - second.x, first.y - second.y))
  };
}

function pointerInRoom(event) {
  return roomPoint(viewPoint(event.clientX, event.clientY));
}

function updateRoomDrag(event) {
  const pointer = pointerInRoom(event);
  const { object, original, start, pointerAtStart, grabX, grabY } = activeDrag;
  const dx = pointer.x - pointerAtStart.x;
  const dy = pointer.y - pointerAtStart.y;
  // Keep the part being held under the pointer as depth changes the sprite's size.
  const y = start.y + dy / (1 - grabY * roomView.avatarHeightSlope);
  const x = start.x + dx + grabX * (roomView.avatarHeight(y) - roomView.avatarHeight(start.y));
  const oldSupport = activeDrag.position.support?.id;
  activeDrag.position = dx || dy ? positionFromView(object, x, y, pointer) : original;
  if (object.model?.pet && oldSupport !== activeDrag.position.support?.id) renderPerchIndicators();
  renderMovedObject(object, activeDrag.position);
}

function stopRoomDrag(commit) {
  const { object, pointerId, position } = activeDrag;
  activeDrag = null;
  object.element.classList.remove('is-dragging');
  if (object.element.hasPointerCapture(pointerId)) object.element.releasePointerCapture(pointerId);
  if (commit) saveObjectPosition(object, position);
  else {
    const current = objectPosition(object);
    if (current) renderMovedObject(object, current);
  }
  if (object.model?.pet) renderPerchIndicators();
}

function preloadFaceShapes() {
  for (const shape of faceShapes) {
    if (faceShapeImages.has(shape.id)) continue;
    const image = new Image();
    image.src = AVATAR_ROOT + shape.image;
    faceShapeImages.set(shape.id, image);
    void image.decode().catch(() => {});
  }
}

function renderFaceShape(view = look) {
  const index = faceShapes.findIndex(shape => shape.id === (faceShapeDraft ?? view.faceShape));
  const shape = faceShapes[index];
  const body = avatar.querySelector('[data-avatar-layer="body"]');
  const source = AVATAR_ROOT + shape.image;
  if (body.getAttribute('src') !== source) body.src = source;
  if (faceShapeRange.valueAsNumber !== index) faceShapeRange.valueAsNumber = index;
  faceShapeRange.setAttribute('aria-valuetext', shape.label);
  if (faceShapeValue.value !== shape.label) faceShapeValue.value = shape.label;
}

function sceneLook() {
  if (!isShopping()) return look;
  const view = { ...look, background: defaultLook.background, roomItems: {}, avatarPosition: defaultLook.avatarPosition };
  return shopPreview ? lookWithItem(view, shopPreview.category, shopPreview.id, true) : view;
}

function renderSpeech() {
  const text = !isShopping() && look.speechOn ? look.speechText : '';
  const position = activeDrag?.object === avatarObject ? activeDrag.position : look.avatarPosition;
  roomView.renderSpeech(speechLayer, text, position, speechSize, camera);
}

function renderPreview() {
  const view = sceneLook();
  speechSwitch.setAttribute('aria-checked', String(look.speechOn));
  renderSpeech();
  const outfit = findItem('special', view.special);
  // The face slider updates the existing body image independently.
  const avatarArt = roomView.avatarMarkup({ ...view, faceShape: defaultLook.faceShape }, '../');
  if (avatar.dataset.renderedArt !== avatarArt) {
    avatar.innerHTML = avatarArt;
    avatar.dataset.renderedArt = avatarArt;
  }
  renderFaceShape(view);

  const background = findItem('background', view.background);
  if (previewRoom?.dataset.background !== background.id) {
    previewRoom?.remove();
    previewRoom = roomArt(background, 2.5);
    sceneWorld.prepend(previewRoom);
  }
  renderRoomLighting(view);
  roomLabel.textContent = background.label;
  const pets = labCatalog.pet.items.filter(item => Object.hasOwn(view.roomItems, item.id));
  const petSummary = pets.length > 1 ? `펫 ${pets.length}마리` : pets[0]?.label ?? '펫 없음';
  petLabel.textContent = petSummary;
  const avatarLabels = (outfit.image ? identityCategories : avatarItemCategories)
    .map(category => findItem(category, view[selectionKey(category, view)]).label);
  if (outfit.image) avatarLabels.push(outfit.label);
  const product = shopPreview && findItem(shopPreview.category, shopPreview.id);
  scene.setAttribute('aria-label', isShopping() ? (product ? `상품 미리보기. ${product.label}` : '상품 미리보기')
    : `벽 세 면과 바닥이 보이는 내 방. ${[background.label, ...avatarLabels, petSummary].join(', ')}`);
  for (const object of roomObjects.values()) {
    const position = mode === 'roomShop' && object === avatarObject ? undefined : objectPosition(object, view);
    object.element.hidden = !position;
    if (object === activeDrag?.object && object.element.hidden) stopRoomDrag(false);
    if (!object.element.hidden) {
      renderObjectPosition(object, object === activeDrag?.object ? activeDrag.position : position, view);
    }
  }
}

function renderScreen() {
  const shopping = isShopping();
  workspace.dataset.screen = shopping ? 'shop' : 'room';
  screenSwitch.textContent = shopping ? '내 방으로' : '상점';
  previewTitle.textContent = shopping ? '상품 미리보기' : '내 방';
  closetTitle.textContent = shopping ? '상점' : '보유 아이템';
  modeGroup.setAttribute('aria-label', shopping ? '상점 구분' : '보유 아이템 분류');
  roomMoveHelp.hidden = shopping;
  roomToolbar.hidden = shopping;
  resetButton.hidden = shopping;
  for (const button of modeButtons) {
    const active = button.dataset.mode === mode;
    button.setAttribute('aria-pressed', active);
    button.hidden = isShopping(button.dataset.mode) !== shopping;
  }
}

function fitShopCamera() {
  const object = mode === 'avatarShop' ? avatarObject : roomObjects.get(shopPreview?.id);
  if (!object || object.element.hidden) {
    setCamera(1);
    return;
  }
  const bounds = object.element.getBoundingClientRect();
  const stage = scene.getBoundingClientRect();
  const size = Math.max(bounds.width / stage.width, bounds.height / stage.height) / camera.scale;
  const center = viewPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
  setCamera(Math.min(2.8, .69 / size), viewCenter, roomPoint(center));
}

function renderCategories() {
  const buttons = categoriesByMode[mode].map(category => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.category = category;
    button.textContent = labCatalog[category].label;
    return button;
  });

  const modeLabel = modeButtons.find(button => button.dataset.mode === mode).textContent;
  categories.setAttribute('aria-label', `${modeLabel} 아이템 분류`);
  categories.replaceChildren(...buttons);
}

function thumbnail(source) {
  const image = new Image();
  image.alt = '';
  image.decoding = 'async';
  image.loading = 'lazy';
  image.draggable = false;
  image.src = source;
  return image;
}

function cropSprite(images, [sourceWidth, sourceHeight], [left, top, right, bottom]) {
  const width = right - left;
  const height = bottom - top;
  const crop = document.createElement('span');
  crop.className = 'sprite-crop';
  crop.style.setProperty('--ratio', width / height);
  crop.style.setProperty('--source-width', `${100 * sourceWidth / width}%`);
  crop.style.setProperty('--source-left', `${-100 * left / width}%`);
  crop.style.setProperty('--source-top', `${-100 * top / height}%`);
  crop.append(...images);
  return crop;
}

function choiceArt(item, category) {
  if (category === 'background') {
    const viewport = document.createElement('span');
    viewport.className = 'room-thumb';
    viewport.append(roomArt(item, .55));
    return viewport;
  }

  if (category === 'special' && !item.image) {
    const clothing = ['bottom', 'top', 'shoes'].map(part => findItem(part, look[part]));
    const layers = [findItem('faceShape', look.faceShape), ...clothing];
    const images = layers.map(layer => {
      const image = thumbnail(AVATAR_ROOT + layer.image);
      image.dataset.color = layer.id;
      return image;
    });
    return cropSprite(images, [SPRITE_WIDTH, SPRITE_HEIGHT], [273, 605, 815, 1418]);
  }

  if (item.crop) {
    const front = thumbnail(AVATAR_ROOT + item.image);
    front.dataset.color = item.id;
    const images = item.backImage ? [thumbnail(AVATAR_ROOT + item.backImage), front] : [front];
    return cropSprite(images, item.sourceSize ?? [SPRITE_WIDTH, SPRITE_HEIGHT], item.crop);
  }

  const object = roomObjects.get(item.id);
  ensureRoomImage(object);
  const art = document.createElement('canvas');
  art.className = 'room-item-thumb';
  const point = object.model.frame || object.model.lamp ? object.home : { x: 0.73, depth: 0.67 };
  const draw = () => roomPerspective.drawModel(art, object.model, point, object.image, 1.25);
  draw();
  if (object.image && !object.image.complete) object.image.addEventListener('load', draw, { once: true });
  return art;
}

function renderChoices() {
  const category = categoryByMode[mode];
  const shopping = isShopping();
  const { label } = labCatalog[category];
  let items = shopping ? labCatalog[category].items.filter(item => roomData.price(category, item.id) > 0 && !ownsItem(category, item.id)) : ownedItems(category);
  if (!shopping && category === 'special' && items.length === 1) items = [];
  choiceTitle.textContent = label;
  choiceCount.textContent = category === 'special' ? `${items.filter(item => item.id !== 'none').length}벌` : `${items.length}개`;
  faceShapeControl.hidden = shopping || category !== 'face';
  if (!faceShapeControl.hidden) preloadFaceShapes();
  choices.dataset.category = category;

  const buttons = items.map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = shopping ? 'choice shop-choice' : 'choice';
    button.dataset.item = item.id;

    const art = document.createElement('span');
    art.className = 'choice-art';
    art.setAttribute('aria-hidden', 'true');
    art.append(choiceArt(item, category));

    const title = document.createElement('span');
    title.className = 'choice-label';
    title.textContent = item.label;
    const detail = document.createElement('span');
    detail.className = shopping ? 'choice-price' : 'choice-mark';
    if (!shopping) {
      detail.setAttribute('aria-hidden', 'true');
      detail.textContent = '✓';
    }
    button.append(art, title, detail);
    return button;
  });

  if (buttons.length) choices.replaceChildren(...buttons);
  else {
    const empty = document.createElement('div');
    empty.className = 'empty-closet';
    const message = document.createElement('p');
    message.textContent = shopping ? '구매할 수 있는 아이템이 없어요.' : '보유한 아이템이 없어요.';
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'text-button';
    link.textContent = '상점에서 보기';
    link.addEventListener('click', () => setMode(roomCategories.includes(category) ? 'roomShop' : 'avatarShop', category));
    empty.append(message);
    if (!shopping) empty.append(link);
    choices.replaceChildren(empty);
  }
  for (const button of categories.children) {
    button.setAttribute('aria-pressed', button.dataset.category === category);
  }
  updateChoiceSelection();
}

function updateChoiceSelection() {
  const category = categoryByMode[mode];
  const shopping = isShopping();
  shopWallet.hidden = !shopping;
  renderShopPreviewActions();
  if (shopping) {
    shopStars.textContent = starAmount(shop.stars);
    shopStars.setAttribute('aria-label', `별 ${shop.stars}개`);
    choiceHelp.hidden = false;
    choiceHelp.textContent = '아이템을 눌러 미리 보고, 마음에 들면 구매하세요.';
    for (const button of choices.children) {
      if (!button.dataset.item) continue;
      const { item: id } = button.dataset;
      const price = roomData.price(category, id);
      const owned = ownsItem(category, id);
      button.toggleAttribute('data-owned', owned);
      button.setAttribute('aria-pressed', shopPreview?.category === category && shopPreview.id === id);
      button.setAttribute('aria-label', `${findItem(category, id).label} 미리보기, ${owned ? '보유 중' : `별 ${price}개`}`);
      button.querySelector('.choice-price').textContent = owned ? '보유 중' : starAmount(price);
    }
    return;
  }
  const isRoomItem = roomItemCategories.includes(category);
  const specialClothing = look.special !== 'none' && clothingCategories.includes(category);
  const help = {
    pet: '펫을 끌어서 표시된 침대, 협탁, 스툴 위에 올릴 수 있어요.',
    frame: '액자를 선택해 뒷벽에 걸거나 뗄 수 있어요.',
    rug: '러그를 골라 바닥에 깔고, 그 위에 아바타와 가구를 올려 보세요.',
    light: '왼쪽과 오른쪽 벽에 하나씩 달 수 있어요. 같은 벽에서 다른 디자인을 고르면 자리에서 바뀌어요.',
    special: '복장과 포즈를 함께 바꿀 수 있어요. 머리와 얼굴도 골라 보세요.',
  }[category] ?? (isRoomItem ? '아이템을 선택해 방에 놓거나 치울 수 있어요.' :
    specialClothing ? '이 아이템을 고르면 기본 코디로 돌아가요.' : '');
  choiceHelp.hidden = !help || choices.firstElementChild?.classList.contains('empty-closet');
  if (choiceHelp.textContent !== help) choiceHelp.textContent = help;
  for (const button of choices.children) {
    if (!button.dataset.item) continue;
    const id = button.dataset.item;
    const selected = isRoomItem ? Object.hasOwn(look.roomItems, id) : !specialClothing && id === look[selectionKey(category)];
    button.setAttribute('aria-pressed', selected);
  }
}

function starAmount(value) {
  return `★ ${value.toLocaleString('ko-KR')}`;
}

function renderShopPreviewActions() {
  shopPreviewActions.hidden = !shopPreview;
  if (!shopPreview) return;
  const { category, id } = shopPreview;
  const price = roomData.price(category, id);
  const owned = ownsItem(category, id);
  const affordable = shop.stars >= price;
  shopPreviewName.textContent = findItem(category, id).label;
  shopBuy.disabled = purchaseInFlight || owned || !affordable;
  shopBuy.textContent = purchaseInFlight ? '구매 중…' : owned ? '보유 중' : affordable ? `${starAmount(price)} 구매` : '별 부족';
  shopBuy.setAttribute('aria-label', shopBuy.disabled ? shopBuy.textContent : `별 ${price}개로 구매`);
}

function startShopPreview(category, id) {
  if (!(roomData.price(category, id) > 0) || ownsItem(category, id)) return;
  if (activeDrag) stopRoomDrag(false);
  shopPreview = { category, id };
  showShopFeedback();
  renderPreview();
  fitShopCamera();
  updateChoiceSelection();
}

function clearShopPreview() {
  if (!shopPreview) return;
  shopPreview = null;
  renderPreview();
  if (isShopping()) fitShopCamera();
}

function showShopFeedback(message = '') {
  shopFeedback.textContent = message;
  shopFeedback.hidden = !isShopping() || !message;
}

async function buyShopItem(category, id) {
  if (purchaseInFlight || ownsItem(category, id) || !(roomData.price(category, id) > 0)) return;
  purchaseInFlight = true;
  renderShopPreviewActions();
  try {
    const result = await host.purchase(category, id);
    shop = result.data;
    if (result.status === 'purchased' && shopPreview?.category === category && shopPreview.id === id) clearShopPreview();
    renderChoices();
    const status = {
      purchased: `${findItem(category, id).label} 구매 완료`,
      owned: '이미 보유한 아이템이에요.',
      insufficient: '보유한 별이 부족해요.'
    };
    showShopFeedback(status[result.status]);
  } catch {
    showShopFeedback('구매를 저장하지 못했어요.');
  } finally {
    purchaseInFlight = false;
    renderShopPreviewActions();
  }
}

function changeLook(next, message = '') {
  if (activeDrag && next.background !== look.background) stopRoomDrag(false);
  look = next;
  renderPreview();
  updateChoiceSelection();
  saveLook();
  announcement.textContent = message;
}

scene.addEventListener('wheel', event => {
  if (!event.deltaY) return;
  event.preventDefault();
  if (activeDrag || pinch) return;
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scene.clientHeight : 1;
  const scale = camera.scale * Math.exp(-event.deltaY * unit * WHEEL_ZOOM_SPEED);
  setCamera(scale, viewPoint(event.clientX, event.clientY));
}, { passive: false });

scene.addEventListener('focusin', event => {
  const focused = event.target;
  if (camera.scale === 1 || activeDrag || pinch || !focused.matches('.room-object:focus-visible')) return;
  const stage = scene.getBoundingClientRect();
  const bounds = focused.getBoundingClientRect();
  if (bounds.left < stage.left || bounds.right > stage.right || bounds.top < stage.top || bounds.bottom > stage.bottom) {
    const center = viewPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    setCamera(camera.scale, viewCenter, roomPoint(center));
  }
});

scene.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') {
    roomTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (roomTouches.size >= 2) {
      // A second finger turns the gesture into a pinch and discards any unfinished item drag.
      if (activeDrag) stopRoomDrag(false);
      if (roomTouches.size === 2) pinch = pinchGeometry();
      return;
    }
  }
  if (pinch || isShopping()) return;
  if (!event.isPrimary || event.button !== 0 || activeDrag) return;
  const object = roomObjects.get(event.target.closest('[data-object]')?.dataset.object);
  if (!object) return;
  const position = objectPosition(object);
  const pointer = pointerInRoom(event);
  const start = objectAnchor(object, position);
  const height = roomView.avatarHeight(start.y);
  activeDrag = {
    object,
    pointerId: event.pointerId,
    original: position,
    start,
    pointerAtStart: pointer,
    grabX: object.model ? 0 : (start.x - pointer.x) / height,
    grabY: object.model ? 0 : (start.y - pointer.y) / height,
    position
  };
  object.element.setPointerCapture(event.pointerId);
  object.element.classList.add('is-dragging');
  if (object.model?.pet) renderPerchIndicators();
});

window.addEventListener('pointermove', event => {
  if (roomTouches.has(event.pointerId)) {
    roomTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch) {
      const next = pinchGeometry();
      const scale = camera.scale * next.distance / pinch.distance;
      setCamera(scale, next.center, roomPoint(pinch.center));
      pinch = next;
      return;
    }
  }
  if (event.pointerId !== activeDrag?.pointerId) return;
  if (event.pointerType === 'touch' || (event.buttons & 1)) updateRoomDrag(event);
  else stopRoomDrag(false);
});

function endRoomTouch(event) {
  if (roomTouches.delete(event.pointerId) && pinch) {
    pinch = roomTouches.size >= 2 ? pinchGeometry() : null;
  }
}

window.addEventListener('pointerup', event => {
  endRoomTouch(event);
  if (event.pointerId !== activeDrag?.pointerId) return;
  updateRoomDrag(event);
  stopRoomDrag(true);
});

function cancelRoomDrag(event) {
  if (event.pointerId === activeDrag?.pointerId) stopRoomDrag(false);
}

window.addEventListener('pointercancel', event => {
  endRoomTouch(event);
  cancelRoomDrag(event);
});
scene.addEventListener('lostpointercapture', event => {
  if (!(event.buttons & 1)) cancelRoomDrag(event);
});
window.addEventListener('blur', () => {
  roomTouches.clear();
  pinch = null;
  if (activeDrag) stopRoomDrag(false);
});

scene.addEventListener('keydown', event => {
  if (event.key === 'Escape' && activeDrag) stopRoomDrag(false);
  const object = roomObjects.get(event.target.dataset.object);
  if (!object || !Object.hasOwn(arrowDirections, event.key)) return;
  event.preventDefault();
  if (activeDrag || pinch || isShopping()) return;
  const [dx, dy] = arrowDirections[event.key];
  const { x, y } = objectAnchor(object, objectPosition(object));
  saveObjectPosition(object, positionFromView(object, x + dx * 0.025, y + dy * 0.025));
});

function setMode(nextMode, category = categoryByMode[nextMode]) {
  if (mode === nextMode && categoryByMode[mode] === category) return;
  const wasShopping = isShopping();
  const shopping = isShopping(nextMode);
  if (activeDrag) stopRoomDrag(false);
  if (wasShopping !== shopping) {
    roomTouches.clear();
    pinch = null;
    if (shopping) roomCamera = camera;
    else {
      camera = roomCamera;
      renderCamera();
    }
  }
  shopPreview = null;
  mode = nextMode;
  categoryByMode[mode] = category;
  if (shopping) shopMode = mode;
  else roomMode = mode;
  renderScreen();
  renderPreview();
  if (shopping) fitShopCamera();
  showShopFeedback();
  renderCategories();
  renderChoices();
  if (wasShopping !== shopping) window.scrollTo(0, 0);
}

for (const button of modeButtons) button.addEventListener('click', () => setMode(button.dataset.mode));
screenSwitch.addEventListener('click', () => setMode(isShopping() ? roomMode : shopMode));

function closeShopPreview() {
  clearShopPreview();
  updateChoiceSelection();
}

shopClosePreview.addEventListener('click', closeShopPreview);
shopBuy.addEventListener('click', () => {
  if (shopPreview) buyShopItem(shopPreview.category, shopPreview.id);
});
window.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  if (shopPreview) closeShopPreview();
  else void host.close();
});

function updateSpeechDraft(event) {
  const letters = roomData.speechLetters(speechInput.value);
  const limit = roomData.speechLimit;
  // Do not interrupt Korean input while a syllable is still being composed.
  if (!event?.isComposing && letters.length > limit) {
    speechInput.value = letters.slice(0, limit).join('');
  }
  const text = roomData.speechText(speechInput.value);
  document.querySelector('#speech-preview').textContent = text || speechInput.placeholder;
  document.querySelector('#speech-count').textContent = `${Math.min(letters.length, limit)} / ${limit}자`;
  speechSave.disabled = !text && !look.speechText;
  speechSave.textContent = !text && look.speechText ? '지우고 끄기' : look.speechOn ? '저장' : '저장하고 켜기';
}

function editSpeech() {
  document.querySelector('#speech-person').innerHTML = roomView.avatarMarkup(look, '../');
  speechInput.value = look.speechText;
  updateSpeechDraft();
  speechDialog.showModal();
  speechInput.focus();
}

document.querySelector('#edit-speech').addEventListener('click', editSpeech);
speechSwitch.addEventListener('click', () => {
  if (!look.speechText) return editSpeech();
  changeLook({ ...look, speechOn: !look.speechOn }, look.speechOn ? '말풍선을 껐어요.' : '말풍선을 켰어요.');
});
speechInput.addEventListener('input', updateSpeechDraft);
speechInput.addEventListener('compositionend', updateSpeechDraft);
document.querySelector('#speech-cancel').addEventListener('click', () => speechDialog.close());
document.querySelector('#speech-form').addEventListener('submit', event => {
  event.preventDefault();
  const speechText = roomData.speechText(speechInput.value);
  speechDialog.close();
  changeLook({ ...look, speechText, speechOn: Boolean(speechText) },
    speechText ? '말풍선을 바꿨어요.' : '말풍선을 지웠어요.');
});

categories.addEventListener('click', event => {
  const button = event.target.closest('button[data-category]');
  if (!button || button.dataset.category === categoryByMode[mode]) return;
  clearShopPreview();
  categoryByMode[mode] = button.dataset.category;
  showShopFeedback();
  renderChoices();
});

faceShapeRange.addEventListener('input', () => {
  const shape = faceShapes[faceShapeRange.valueAsNumber];
  if (!shape) return;
  faceShapeDraft = shape.id;
  renderFaceShape();
});

function commitFaceShape() {
  if (faceShapeDraft === null) return;
  look = { ...look, faceShape: faceShapeDraft };
  faceShapeDraft = null;
  saveLook();
}

faceShapeRange.addEventListener('change', commitFaceShape);
faceShapeRange.addEventListener('blur', commitFaceShape);

function lookWithItem(current, category, id, preview = false) {
  if (roomItemCategories.includes(category)) {
    const isPlaced = Object.hasOwn(current.roomItems, id);
    if (isPlaced && preview) return current;
    const object = roomObjects.get(id);
    const roomItems = { ...current.roomItems };
    if (isPlaced) {
      if (object.model.perch) {
        for (const pet of petObjects) {
          const position = roomItems[pet.id];
          if (position?.support?.id === id) roomItems[pet.id] = roomPerspective.fit(position, pet.footprint);
        }
      }
      delete roomItems[id];
    } else {
      const lamp = object.model.lamp;
      const previous = lamp && lampObjects.find(candidate => candidate.model.lamp.side === lamp.side && roomItems[candidate.id]);
      roomItems[id] = previous ? roomPerspective.fitSideWall(roomItems[previous.id], object.model) : object.home;
      if (previous) delete roomItems[previous.id];
    }
    return { ...current, roomItems };
  }
  if (category === 'special') {
    if (id === current.special) return current;
    const specialHair = id === 'none' ? null : current[selectionKey('hair', current)];
    return { ...current, special: id, specialHair };
  }
  const leavesSpecial = current.special !== 'none' && clothingCategories.includes(category);
  const key = selectionKey(category, current);
  if (id === current[key] && !leavesSpecial) return current;
  const next = { ...current, [key]: id };
  if (leavesSpecial) {
    next.special = 'none';
    next.specialHair = null;
  }
  return next;
}

choices.addEventListener('click', event => {
  const button = event.target.closest('button[data-item]');
  if (!button || button.disabled) return;
  const category = categoryByMode[mode];
  const id = button.dataset.item;
  if (isShopping()) {
    startShopPreview(category, id);
    if (event.detail === 0) (shopBuy.disabled ? shopClosePreview : shopBuy).focus();
    else {
      const bounds = previewPanel.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) previewPanel.scrollIntoView({ block: 'start' });
    }
    return;
  }
  if (!ownsItem(category, id)) return;
  const next = lookWithItem(look, category, id);
  if (next === look) return;
  if (activeDrag && roomItemCategories.includes(category)) stopRoomDrag(false);
  changeLook(next);
});

shuffleButton.addEventListener('click', () => {
  const next = { ...look };
  let changed = false;
  for (const category of look.special === 'none' ? avatarItemCategories : identityCategories) {
    const key = selectionKey(category);
    const options = ownedItems(category).filter(item => item.id !== look[key]);
    if (!options.length) continue;
    next[key] = options[Math.floor(Math.random() * options.length)].id;
    changed = true;
  }
  changeLook(next, changed ? '새로운 코디를 골랐어요.' : '바꿀 수 있는 보유 코디가 없어요.');
});

resetButton.addEventListener('click', () => {
  if (!window.confirm('코디와 미니룸 배치를 기본으로 되돌릴까요?')) return;
  if (activeDrag) stopRoomDrag(false);
  setCamera(1);
  changeLook({ ...structuredClone(defaultLook), speechText: look.speechText, speechOn: look.speechOn },
    '코디와 미니룸을 기본으로 되돌렸어요.');
  renderChoices();
});

host.listen({
  update(next) {
    const inventoryChanged = JSON.stringify(shop.owned) !== JSON.stringify(next.owned);
    shop = next;
    if (!saveInFlight && !activeDrag && !Object.keys(queuedPatch).length &&
        Object.keys(roomData.diff(look, next.look)).length) {
      look = next.look;
      submittedLook = look;
      renderPreview();
    }
    if (inventoryChanged) {
      if (shopPreview && ownsItem(shopPreview.category, shopPreview.id)) clearShopPreview();
      renderChoices();
    } else updateChoiceSelection();
  },
  close: async () => {
    if (purchaseInFlight) return false;
    if (activeDrag) stopRoomDrag(true);
    commitFaceShape();
    return savePending();
  }
});

const previewPanel = scene.closest('.preview');
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--preview-panel-height', `${previewPanel.offsetHeight}px`);
  speechSize = Math.max(24, Math.min(38, Math.round(12500 / scene.clientWidth)));
  renderSpeech();
}).observe(previewPanel);

renderScreen();
renderPreview();
renderCategories();
renderChoices();
