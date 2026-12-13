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

  function speechLayer() {
    const canvas = document.createElement('canvas');
    canvas.className = 'room-projection-art room-speech';
    canvas.style.zIndex = 3000000; // Above the frontmost row of furniture.
    canvas.setAttribute('role', 'img');
    canvas.hidden = true;
    return canvas;
  }

  // Unlike DOM text, canvas text needs repainting when the webfont arrives.
  // Remember only the latest position per visible bubble during a drag.
  const pendingBubbles = new Map();
  let speechFontRequest;
  let fontSettled = false;
  function loadSpeechFont() {
    return speechFontRequest ??= document.fonts.load('22px Jua').catch(() => []).then(faces => {
      fontSettled = true;
      if (faces.length) {
        for (const repaint of pendingBubbles.values()) repaint();
      }
      pendingBubbles.clear();
    });
  }

  // Balance long sentences over two lines, preferring a break between words.
  function speechLines(ctx, text, maxWidth) {
    const measure = line => ctx.measureText(line).width;
    if (measure(text) <= maxWidth) return [text];
    const letters = roomData.speechLetters(text);
    let best = Infinity, lines;
    for (let i = 1; i < letters.length; i++) {
      const first = letters.slice(0, i).join('').trim();
      const last = letters.slice(i).join('').trim();
      const a = measure(first), b = measure(last);
      const wordBreak = letters[i] === ' ' || letters[i - 1] === ' ';
      const score = Math.abs(a - b) + (wordBreak ? 0 : maxWidth * .35)
        + 10 * Math.max(0, a - maxWidth, b - maxWidth);
      if (score < best) { lines = [first, last]; best = score; }
    }
    return lines ?? [text];
  }

  // A drag moves the bubble each frame without changing its line breaks.
  const speechLayouts = new WeakMap();
  function speechLayout(ctx, text, size) {
    const cached = speechLayouts.get(ctx);
    if (cached?.text === text && cached.size === size) return cached;
    const maxWidth = size * 13;
    const lines = speechLines(ctx, text, maxWidth);
    const lineHeight = size * 1.26;
    const textWidth = Math.min(maxWidth, Math.max(...lines.map(line => ctx.measureText(line).width)));
    const w = Math.max(3.4 * size, textWidth + 1.85 * size);
    const h = lines.length * lineHeight + size * .72;
    const layout = { text, size, lines, lineHeight, maxWidth, w, h };
    speechLayouts.set(ctx, layout);
    return layout;
  }

  function speechSparkle(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.quadraticCurveTo(.12, -.18, .86, 0);
    ctx.quadraticCurveTo(.12, .18, 0, 1);
    ctx.quadraticCurveTo(-.12, .18, -.86, 0);
    ctx.quadraticCurveTo(-.12, -.18, 0, -1);
    ctx.lineWidth = .56;
    ctx.strokeStyle = '#fffdf9';
    ctx.stroke();
    ctx.fillStyle = '#ffd260';
    ctx.fill();
    ctx.lineWidth = .115;
    ctx.strokeStyle = '#ea9c42';
    ctx.stroke();
    ctx.restore();
  }

  // All views use the same 1000 × 620 coordinates. Only the anchor follows the camera.
  function drawSpeech(ctx, text, position, size, camera = { x: 0, y: 0, scale: 1 }) {
    const { width, height } = roomPerspective;
    const avatar = avatarBounds(position);
    const x = (camera.x + avatar.x * camera.scale) * width;
    const head = (camera.y + (avatar.y - avatar.height * avatarGround) * camera.scale) * height;
    const chin = head + avatar.height * height * camera.scale * .46;
    if (x < 0 || x > width || chin < 0 || head > height) return;
    ctx.save();
    ctx.font = `${size}px Jua, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`;
    const { lines, lineHeight, maxWidth, w, h } = speechLayout(ctx, text, size);
    const left = Math.max(10, Math.min(width - w - 10, x - w / 2));
    const tail = size * .49;
    // At high zoom the head can touch the upper edge. Keep the face clear.
    const below = head < h + tail + 14;
    const top = below ? chin + tail : head - h - tail - 4;
    const base = below ? top : top + h;
    const tip = below ? base - tail : base + tail;
    const right = left + w;
    const far = below ? top + h : top;
    const radius = size * .94;
    const center = Math.max(left + radius + tail, Math.min(right - radius - tail, x));
    const tipX = Math.max(7, Math.min(width - 7, x));
    // Draw one outline so the curved tail joins the bubble without a seam.
    ctx.beginPath();
    ctx.moveTo(center - tail, base);
    ctx.bezierCurveTo(center - .45 * tail, base, tipX - .42 * tail, tip, tipX, tip);
    ctx.bezierCurveTo(tipX + .36 * tail, tip, center + .55 * tail, base, center + tail, base);
    ctx.arcTo(right, base, right, far, radius);
    ctx.arcTo(right, far, left, far, radius);
    ctx.arcTo(left, far, left, base, radius);
    ctx.arcTo(left, base, right, base, radius);
    ctx.closePath();
    ctx.shadowColor = '#4a315f42';
    ctx.shadowBlur = size * .38;
    ctx.shadowOffsetY = size * .2;
    const milk = ctx.createLinearGradient(0, top, 0, top + h);
    milk.addColorStop(0, '#ffffff');
    milk.addColorStop(1, '#fff6fc');
    ctx.fillStyle = milk;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fffdf9';
    ctx.lineWidth = size * .2;
    ctx.stroke();
    ctx.strokeStyle = '#b699d8';
    ctx.lineWidth = size * .08;
    ctx.stroke();
    speechSparkle(ctx, left + size * .34, top + size * .21, size * .4);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#493556';
    lines.forEach((line, i) => ctx.fillText(line, left + w / 2,
      top + h / 2 + (i - (lines.length - 1) / 2) * lineHeight, maxWidth));
    ctx.restore();
  }

  function renderSpeech(canvas, text, position, size, camera) {
    canvas.hidden = !text;
    if (!text) {
      pendingBubbles.delete(canvas);
      canvas.removeAttribute('aria-label');
      return;
    }
    canvas.setAttribute('aria-label', `말풍선. ${text}`);
    const density = camera ? 2 : 1;
    const { width, height } = roomPerspective;
    if (canvas.width !== width * density) {
      canvas.width = width * density;
      canvas.height = height * density;
    }
    const ctx = canvas.getContext('2d');
    if (!fontSettled) {
      pendingBubbles.set(canvas, () => {
        speechLayouts.delete(ctx);
        renderSpeech(canvas, text, position, size, camera);
      });
      loadSpeechFont();
    }
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    drawSpeech(ctx, text, position, size, camera);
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
    if (look.speechOn) {
      const bubble = speechLayer();
      renderSpeech(bubble, look.speechText, look.avatarPosition, 36);
      world.append(bubble);
    }
    return world;
  }

  return { avatarMarkup, avatarGround, avatarBounds, avatarHeight, avatarHeightSlope, depthOrder, imageFor, backgroundSource,
    speechLayer, loadSpeechFont, drawSpeech, renderSpeech, summary };
})();
