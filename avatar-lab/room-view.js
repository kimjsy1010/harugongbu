'use strict';

const roomView = (() => {
  const avatarRoot = 'assets/avatar/';
  const roomRoot = 'assets/miniroom/';
  const spriteWidth = 1086;
  const spriteHeight = 1448;
  const avatarGround = .972;
  const referenceY = roomPerspective.screenPoint(roomData.defaults().avatarPosition).y;
  const avatarHeightSlope = .28 / (referenceY - roomPerspective.horizon);
  const images = new Map();

  function avatarMarkup(look, prefix = '') {
    const source = prefix + avatarRoot;
    const special = roomData.item('special', look.special);
    const hair = roomData.item('hair', look.specialHair ?? look.hair);
    const face = roomData.item('face', look.face);
    const body = roomData.item('faceShape', look.faceShape);
    const lift = hair.offsetY ? ` style="transform:translateY(${100 * hair.offsetY / spriteHeight}%)"` : '';
    const layer = (part, file, attrs = '') => file
      ? `<img src="${source + file}" data-avatar-layer="${part}" alt="" draggable="false"${attrs}>` : '';
    let outfit = '';
    if (special.image) {
      const [x, y, width, height] = special.placement;
      outfit = `<span class="studio-neck-outline" aria-hidden="true"></span>` + layer('special', special.image,
        ` style="left:${100 * x / spriteWidth}%;top:${100 * y / spriteHeight}%;width:${100 * width / spriteWidth}%;height:${100 * height / spriteHeight}%"`);
    }
    const clothing = category => {
      const piece = roomData.item(category, look[category]);
      return special.image ? '' : layer(category, piece.image, ` data-color="${piece.id}"`);
    };
    return layer('hair-back', hair.backImage, lift) + outfit +
      layer('body', body.image, special.image ? ' class="studio-special-head"' : '') +
      clothing('bottom') + clothing('top') + layer('face', face.image) + layer('hair-front', hair.image, lift) + clothing('shoes');
  }

  function avatarBounds(point) {
    const anchor = roomPerspective.screenPoint(point);
    return { ...anchor, height: avatarHeight(anchor.y) };
  }

  function avatarHeight(y) {
    return avatarHeightSlope * (y - roomPerspective.horizon);
  }

  function depthOrder(model, point, host) {
    if (model?.frame || model?.lamp) return 1;
    const floorSteps = 10000;
    const floorY = roomPerspective.screenPoint(host ?? point).y;
    const depth = Math.round(floorY * floorSteps) * 128;
    const perch = host ? 1 + Math.round(point.depth * 100) : 0;
    return 2 + depth + perch + (model?.rug ? 0 : floorSteps * 128);
  }

  function imageFor(category, item, prefix = '') {
    const source = prefix + roomRoot + (item.imagePath ?? `${category}/${item.image}`);
    if (!images.has(source)) {
      const image = new Image();
      image.src = source;
      images.set(source, image);
    }
    return images.get(source);
  }

  function backgroundSource(background, prefix = '') {
    return background.image ? prefix + roomRoot + 'background/' + background.image : undefined;
  }

  function summary(look) {
    const world = document.createElement('span');
    world.className = 'room-summary-world';
    const background = roomData.item('background', look.background);
    const backdrop = roomPerspective.drawRoom(background.id, backgroundSource(background), .65);
    world.append(backdrop);

    const lights = [];
    for (const [id, point] of Object.entries(look.roomItems)) {
      const model = roomModels[id];
      const { category, item } = roomData.objects.get(id);
      const image = model.usesImage ? imageFor(category, item) : null;
      const art = document.createElement('canvas');
      const draw = () => {
        const bounds = roomPerspective.drawModel(art, model, point, image, 1);
        Object.assign(art.style, { left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
          width: `${bounds.width * 100}%`, height: `${bounds.height * 100}%` });
      };
      art.className = 'room-summary-prop';
      art.dataset.roomItem = id;
      art.style.zIndex = depthOrder(model, point, look.roomItems[point.support?.id]);
      draw();
      if (image && !image.complete) image.addEventListener('load', draw, { once: true });
      world.append(art);
      if (model.lamp) lights.push({ ...point, ...model.lamp });
    }
    if (lights.length) {
      const lighting = document.createElement('canvas');
      lighting.className = 'room-projection-art';
      roomPerspective.drawWallLighting(lighting, lights);
      world.insertBefore(lighting, backdrop.nextSibling);
    }

    const person = document.createElement('span');
    person.className = 'studio-avatar-art room-summary-avatar';
    person.innerHTML = avatarMarkup(look);
    const bounds = avatarBounds(look.avatarPosition);
    Object.assign(person.style, { left: `${bounds.x * 100}%`, top: `${bounds.y * 100}%`,
      height: `${bounds.height * 100}%`, transform: `translate(-50%, ${-100 * avatarGround}%)`,
      zIndex: depthOrder(null, look.avatarPosition) });
    world.append(person);
    return world;
  }

  return { avatarMarkup, avatarGround, avatarBounds, avatarHeight, avatarHeightSlope, depthOrder, imageFor, backgroundSource, summary };
})();
