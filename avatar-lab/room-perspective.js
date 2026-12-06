'use strict';

const roomPerspective = (() => {
  const width = 1000;
  const height = 620;
  const floorWidth = 950;
  const frontFloor = 602;
  const backFloor = 324;
  const backScale = 0.76;
  const horizon = (backFloor - backScale * frontFloor) / (1 - backScale);
  const cameraHeight = frontFloor - horizon;
  const wallHeight = 356;
  const windowFramePad = 11;
  const linenGlow = ['#fff0b7dd', '#ffdb956e', '#ffc67d00'];

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const scaleAt = depth => backScale / (1 - (1 - backScale) * depth);
  const depthAt = scale => (1 - backScale / scale) / (1 - backScale);

  function project(x, depth, elevation = 0) {
    const scale = scaleAt(depth);
    return [width / 2 + (x - 0.5) * floorWidth * scale, horizon + (cameraHeight - elevation) * scale];
  }

  function screenPoint({ x, depth = 0, elevation = 0 }) {
    const [displayX, displayY] = project(x, depth, elevation);
    return { x: displayX / width, y: displayY / height };
  }

  function planePoint(x, y, elevation = 0) {
    const scale = (y * height - horizon) / (cameraHeight - elevation);
    return { x: 0.5 + (x * width - width / 2) / (floorWidth * scale),
      depth: depthAt(scale) };
  }

  function floorPoint(x, y) {
    return planePoint(x, clamp(y, backFloor / height, frontFloor / height));
  }

  function fit({ x, depth }, footprint) {
    const sideMargin = footprint.width / 2 + 0.018;
    return { x: clamp(x, sideMargin, 1 - sideMargin), depth: clamp(depth, footprint.depth + 0.035, 0.968) };
  }

  function wallPoint(x, y) {
    return { x: .5 + (x * width - width / 2) / (floorWidth * backScale),
      elevation: (backFloor - y * height) / backScale };
  }

  function fitWall(position, model, background) {
    const halfWidth = model.width / 2;
    const halfHeight = model.height / 2;
    const minX = halfWidth + .012;
    const maxX = 1 - minX;
    const minElevation = 22 + halfHeight;
    const maxElevation = wallHeight - 8 - halfHeight;
    const x = clamp(position.x, minX, maxX);
    const elevation = clamp(position.elevation, minElevation, maxElevation);
    const bounded = { x, elevation };
    const window = roomThemes[background]?.window;
    if (!window) return bounded;
    const clearance = (window.frame ? windowFramePad : 0) + 6;
    const wallWidth = floorWidth * backScale;
    const left = window.x - clearance / wallWidth - halfWidth;
    const right = window.x + (window.width + clearance) / wallWidth + halfWidth;
    const bottom = window.top - (windowHeight(window) + clearance) / backScale - halfHeight;
    const top = window.top + clearance / backScale + halfHeight;
    if (x <= left || x >= right || elevation <= bottom || elevation >= top) return bounded;

    // Snap the frame to the nearest part of the wall that clears the window.
    const available = [{ x: left, elevation }, { x: right, elevation },
      { x, elevation: bottom }, { x, elevation: top }]
      .filter(point => point.x >= minX && point.x <= maxX &&
        point.elevation >= minElevation && point.elevation <= maxElevation);
    const distance = point => Math.hypot((point.x - x) * floorWidth, point.elevation - elevation);
    available.sort((a, b) => distance(a) - distance(b));
    return available[0] ?? bounded;
  }

  const sideWallMargin = model => model.depth / 2 + .025;

  function sideWallPlacement(x, y, model) {
    const { side } = model.lamp;
    const margin = sideWallMargin(model);
    const pointerScale = (x * width - width / 2) / ((side - .5) * floorWidth);
    const scale = clamp(pointerScale, scaleAt(margin), scaleAt(1 - margin));
    return fitSideWall({ depth: depthAt(scale), elevation: cameraHeight - (y * height - horizon) / scale }, model);
  }

  function fitSideWall({ depth, elevation }, model) {
    const depthMargin = sideWallMargin(model);
    return {
      depth: clamp(depth, depthMargin, 1 - depthMargin),
      elevation: clamp(elevation, 17 + model.baseOffset, wallHeight - 8 - model.height + model.baseOffset)
    };
  }

  function surface(ctx, points, color, stroke) {
    const [[firstX, firstY], ...rest] = points.map(point => project(...point));
    ctx.beginPath();
    ctx.moveTo(firstX, firstY);
    for (const [x, y] of rest) ctx.lineTo(x, y);
    if (color) {
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function drawFloor(ctx, theme) {
    if (theme.tiles) {
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 12; col++) {
          const left = col / 12;
          const right = (col + 1) / 12;
          const back = row / 7;
          const front = (row + 1) / 7;
          surface(ctx, [[left,back], [right,back], [right,front], [left,front]], theme.floor[(row + col) % theme.floor.length], '#4f393322');
        }
      }
      return;
    }

    for (let row = 0; row < 9; row++) {
      const back = row / 9;
      const front = (row + 1) / 9;
      const firstJoint = (row * 3 % 7 + 2) * 0.025;
      const joints = [0];
      for (let x = firstJoint; x < 0.965; x += 0.223) joints.push(x);
      joints.push(1);
      for (let i = 1; i < joints.length; i++) {
        const left = joints[i - 1];
        const right = joints[i];
        surface(ctx, [[left,back], [right,back], [right,front], [left,front]], theme.floor[(row * 5 + i) % theme.floor.length], '#6f452d29');
        const grain = back + (i % 2 ? 0.038 : 0.061);
        surface(ctx, [[left + (right-left) * .16,grain], [right - (right-left) * .23,grain]], null, '#fff4d84a');
      }
    }
  }

  function windowHeight(window) {
    return window.height ?? Math.round(window.width * window.crop[3] / window.crop[2]);
  }

  function frostedWindowGlass(ctx, x, y, width, height, frame) {
    const glass = ctx.createLinearGradient(x, y, x, y + height);
    glass.addColorStop(0, '#bfdae3');
    glass.addColorStop(.52, '#e3eeee');
    glass.addColorStop(1, '#cfe4de');
    ctx.fillStyle = glass;
    ctx.fillRect(x, y, width, height);

    ctx.fillStyle = '#ffffff26';
    ctx.beginPath();
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + 21, y);
    ctx.lineTo(x + width - 18, y + height);
    ctx.lineTo(x + width - 32, y + height);
    ctx.closePath();
    ctx.fill();

    const center = x + width / 2;
    ctx.fillStyle = frame.inner;
    ctx.fillRect(center - 4, y, 8, height);
    ctx.fillStyle = frame.rim;
    ctx.fillRect(center - 2.5, y, 5, height);
    ctx.fillStyle = '#718e88';
    ctx.fillRect(center + 5, y + height * .53, 2.5, 8);
  }

  function drawWindow(ctx, image, window) {
    const [x, y] = project(window.x, 0, window.top);
    const w = window.width;
    const h = windowHeight(window);
    const { frame, frosted } = window;
    ctx.save();
    if (frame) {
      const layers = [[windowFramePad, frame.outer], [8, frame.rim], [3, frame.inner]];
      for (const [pad, color] of layers) {
        ctx.beginPath();
        ctx.roundRect(x - pad, y - pad, w + pad * 2, h + pad * 2, frame.corner + pad);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
    ctx.beginPath();
    if (frame) {
      ctx.roundRect(x, y, w, h, frame.corner);
    } else if (window.shape === 'mint') {
      ctx.roundRect(x + 2, y + 2, w - 5, h - 8, 24);
    } else if (window.shape === 'circle') {
      ctx.ellipse(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1, 0, 0, Math.PI * 2);
    } else if (window.shape === 'arch') {
      const shoulder = y + h * 0.43;
      ctx.moveTo(x, shoulder);
      ctx.bezierCurveTo(x, y - h * .13, x + w, y - h * .13, x + w, shoulder);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.clip();
    if (frosted) frostedWindowGlass(ctx, x, y, w, h, frame);
    else ctx.drawImage(image, ...window.crop, x, y, w, h);
    ctx.restore();

    if (frosted) {
      ctx.fillStyle = frame.outer;
      ctx.fillRect(x - 13, y + h + 8, w + 26, 7);
      ctx.fillStyle = frame.rim;
      ctx.fillRect(x - 13, y + h + 8, w + 26, 3);
    }
  }

  function wallPattern(ctx, theme, map, sideWall) {
    const { wallPattern: pattern, wallPanel: panel } = theme;
    const rectangle = (left, right, bottom, top, fill) => surface(ctx,
      [map(left,bottom), map(right,bottom), map(right,top), map(left,top)], fill);
    if (panel) {
      rectangle(0, 1, 13, 48, panel.base);
      rectangle(0, 1, 48, 53, panel.edge);
      if (sideWall) {
        for (const [left, right] of [[.16, .49], [.54, .87]]) {
          rectangle(left, right, 73, 301, panel.edge);
          rectangle(left + .025, right - .025, 81, 293, panel.inset);
          rectangle(left + .06, right - .06, 222, 232, panel.light);
        }
      }
    } else if (pattern === 'stripes') {
      for (let i = 1; i < 27; i++) surface(ctx, [map(i / 27,14), map(i / 27,wallHeight)], null, '#314d522a');
    } else if (pattern === 'checks') {
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 16; col++) {
          if ((row + col) % 2 === 0) rectangle(col / 16, (col + 1) / 16, row * 44, (row + 1) * 44, '#d6ac4d27');
        }
      }
    } else if (pattern === 'beams' || pattern === 'panels') {
      const beam = pattern === 'beams';
      const bottom = beam ? wallHeight - 56 : 13;
      const top = beam ? wallHeight : 63;
      rectangle(0, 1, bottom, top, beam ? '#a8633f26' : '#794e3b17');
      rectangle(0, 1, beam ? bottom : top - 4, beam ? bottom + 5 : top, '#784c382d');
      for (let i = 1; i < 8; i++) rectangle(i / 8, i / 8 + .007, bottom, top, '#8d573c36');
    } else if (pattern === 'snow') {
      for (let row = 0; row < 5; row++) {
        const z = 43 + row * 65;
        for (let x = 0.04 + (row % 2) * .035; x < .97; x += .068) {
          surface(ctx, [map(x-.009,z), map(x+.009,z)], null, '#f4f4ff6e');
          surface(ctx, [map(x,z-7), map(x,z+7)], null, '#f4f4ff6e');
        }
      }
    }
  }

  function drawRoom(background, texture, density = 1) {
    const theme = roomThemes[background];
    const canvas = document.createElement('canvas');
    canvas.className = 'room-projection-art';
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.imageSmoothingQuality = 'high';
    const behindRoom = ctx.createLinearGradient(0, 0, 0, height);
    behindRoom.addColorStop(0, theme.outside[0]);
    behindRoom.addColorStop(1, theme.outside[1]);
    ctx.fillStyle = behindRoom;
    ctx.fillRect(0, 0, width, height);
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';

    surface(ctx, [[0,1], [1,1], [1,1,-8], [0,1,-8]], theme.floorEdge);
    drawFloor(ctx, theme);
    const backWall = ctx.createLinearGradient(220, 100, 750, 380);
    backWall.addColorStop(0, theme.walls[0]);
    backWall.addColorStop(1, theme.walls[1]);
    const walls = [
      { map: (x, z) => [x, 0, z], color: backWall },
      { map: (depth, z) => [0, depth, z], color: theme.walls[2] },
      { map: (depth, z) => [1, depth, z], color: theme.walls[3] },
    ];
    walls.forEach(({map, color}, index) => {
      surface(ctx, [map(0,0), map(1,0), map(1,wallHeight), map(0,wallHeight)], color, '#4a3e353d');
      wallPattern(ctx, theme, map, index !== 0);
      surface(ctx, [map(0,0), map(1,0), map(1,13), map(0,13)], theme.trim[index], '#54433134');
      surface(ctx, [map(0,wallHeight), map(1,wallHeight)], null, '#fff7ed80');
    });

    if (!theme.window) return canvas;
    if (theme.window.frosted) drawWindow(ctx, null, theme.window);
    else if (typeof texture === 'string') {
      const image = new Image();
      image.addEventListener('load', () => drawWindow(ctx, image, theme.window), { once: true });
      image.src = texture;
    } else if (texture) drawWindow(ctx, texture, theme.window);
    return canvas;
  }

  function drawWallLighting(canvas, lights) {
    const density = 1.5;
    if (canvas.width !== width * density) canvas.width = width * density;
    if (canvas.height !== height * density) canvas.height = height * density;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const { side, depth, elevation, glow: colors = linenGlow } of lights) {
      const glowHeight = elevation - 23;
      const [x, y] = project(side, depth, glowHeight);
      const [edgeX, edgeY] = project(side, depth + .40, glowHeight);
      const spread = 106 * scaleAt(depth);
      ctx.save();
      surface(ctx, [[side,0,13], [side,1,13], [side,1,wallHeight], [side,0,wallHeight]]);
      ctx.clip();
      // The glow follows the slope of this wall as its fixture moves in depth.
      ctx.transform(edgeX - x, edgeY - y, 0, spread, x, y);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      glow.addColorStop(0, colors[0]);
      glow.addColorStop(.39, colors[1]);
      glow.addColorStop(1, colors[2]);
      ctx.fillStyle = glow;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
  }

  function textureFace(ctx, corners, texture) {
    const distance = (a, b) => Math.hypot((a[0] - b[0]) * floorWidth, (a[1] - b[1]) * 350, a[2] - b[2]);
    const horizontal = distance(corners[0], corners[1]);
    const vertical = distance(corners[0], corners[3]);
    const turnGrain = texture === 'wood' && vertical > horizontal * 1.55;
    const [topLeft, topRight, bottomRight, bottomLeft] = turnGrain
      ? [corners[0], corners[3], corners[2], corners[1]] : corners;
    const across = turnGrain ? vertical : horizontal;
    const down = turnGrain ? horizontal : vertical;
    if (across < 10 || down < 5) return;

    const point = (u, v) => topLeft.map((axis, i) =>
      (axis + (topRight[i] - axis) * u) * (1 - v) + (bottomLeft[i] + (bottomRight[i] - bottomLeft[i]) * u) * v);
    const seed = Math.round(across * 3 + down * 7);
    ctx.save();
    ctx.clip();
    ctx.lineWidth = .85;

    if (texture === 'wood') {
      const grains = clamp(Math.round(down / 4), 2, 23);
      for (let i = 0; i < grains; i++) {
        const offset = ((i * 17 + seed * 3) % 19) / 19;
        const v = (i + offset * .63 + .2) / grains;
        const left = offset * .38 - .06;
        const span = .44 + ((i * 7 + seed) % 11) / 20;
        const wave = Math.min(3 / down, .09) * (.4 + offset);
        const line = Array.from({ length: 8 }, (_, step) => {
          const t = step / 7;
          return point(left + t * span, v + Math.sin(t * 6.2 + offset * 8) * wave * Math.sin(Math.PI * t));
        });
        surface(ctx, line, null, i % 3 === 0 ? '#fff3c94e' : '#86462839');
      }
      if (across > 70 && down > 24) {
        const u = .25 + (seed % 27) / 100;
        const v = .4 + (seed % 11) / 100;
        for (const offset of [0, .023]) {
          const knot = Array.from({ length: 13 }, (_, index) => {
            const angle = index * Math.PI / 6;
            return point(u + Math.cos(angle) * (.057 + offset), v + Math.sin(angle) * (.019 + offset / 2));
          });
          surface(ctx, knot, null, '#a4673445');
        }
      }
    } else {
      const pixels = corners.map(point => project(...point));
      const [minX, maxX] = [Math.min, Math.max].map(limit => limit(...pixels.map(point => point[0])));
      const [minY, maxY] = [Math.min, Math.max].map(limit => limit(...pixels.map(point => point[1])));
      const light = ctx.createLinearGradient(0, minY, 0, maxY);
      light.addColorStop(0, '#fff5df39');
      light.addColorStop(.48, '#fff4e609');
      light.addColorStop(1, '#39283d2c');
      ctx.fillStyle = light;
      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
      const threads = Math.min(40, Math.floor(down / 1.8));
      ctx.lineWidth = .62;
      for (let i = 1; i <= threads; i++) {
        const v = i / (threads + 1);
        surface(ctx, [point(0, v), point(1, v)], null, i % 2 ? '#fff8ef28' : '#42304713');
      }
      const verticalThreads = Math.min(44, Math.floor(across / 2.4));
      ctx.lineWidth = .5;
      for (let i = 1; i <= verticalThreads; i++) {
        const u = i / (verticalThreads + 1);
        surface(ctx, [point(u, 0), point(u, 1)], null, i % 2 ? '#ffffff19' : '#4a384f10');
      }
    }
    ctx.restore();
  }

  function paintedFace(ctx, face, fill, outline, texture, textureBounds = face) {
    surface(ctx, face, fill);
    if (texture) textureFace(ctx, textureBounds, texture);
    surface(ctx, [...face, face[0]], null, outline);
  }

  function box(ctx, left, right, back, front, bottom, top, material) {
    const [face, topFace, side] = material.colors;
    const outline = '#735547';
    if (left > 0.5) paintedFace(ctx, [[left,back,bottom], [left,front,bottom], [left,front,top], [left,back,top]], side, outline, material.texture);
    if (right < 0.5) paintedFace(ctx, [[right,back,bottom], [right,front,bottom], [right,front,top], [right,back,top]], side, outline, material.texture);
    paintedFace(ctx, [[left,front,bottom], [right,front,bottom], [right,front,top], [left,front,top]], face, outline, material.texture);
    paintedFace(ctx, [[left,back,top], [right,back,top], [right,front,top], [left,front,top]], topFace, outline, material.texture);
  }

  function ringPoints(x, depth, radiusX, radiusDepth, elevation, segments = 24) {
    return Array.from({ length: segments }, (_, index) => {
      const angle = index / segments * Math.PI * 2;
      return [x + Math.cos(angle) * radiusX, depth + Math.sin(angle) * radiusDepth, elevation];
    });
  }

  function cylinder(ctx, x, depth, radiusX, radiusDepth, bottom, top, material, taper = 1) {
    const { colors, texture } = material;
    const lower = ringPoints(x, depth, radiusX * taper, radiusDepth * taper, bottom);
    const upper = ringPoints(x, depth, radiusX, radiusDepth, top);
    const order = lower.map((point, index) => ({ index, depth: point[1] + lower[(index + 1) % lower.length][1] }))
      .sort((a, b) => a.depth - b.depth);
    for (const {index} of order) {
      const next = (index + 1) % lower.length;
      surface(ctx, [lower[index], lower[next], upper[next], upper[index]], upper[index][0] > x ? colors[2] : colors[0]);
    }
    const grainBounds = [[x-radiusX,depth-radiusDepth,top], [x+radiusX,depth-radiusDepth,top],
      [x+radiusX,depth+radiusDepth,top], [x-radiusX,depth+radiusDepth,top]];
    paintedFace(ctx, upper, colors[1], '#644d3e', texture, grainBounds);
    const frontRim = lower.slice(0, lower.length / 2 + 1);
    surface(ctx, frontRim, null, '#644d3e');
  }

  function convexOutline(points) {
    const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const buildSide = ordered => {
      const side = [];
      for (const point of ordered) {
        while (side.length > 1 && turn(side.at(-2), side.at(-1), point) <= 0) side.pop();
        side.push(point);
      }
      return side.slice(0, -1);
    };
    return [...buildSide(sorted), ...buildSide(sorted.reverse())];
  }

  function turnedWood(ctx, x, depth, profile, material) {
    const [wood, litWood, shadedWood, bevel = litWood] = material.colors;
    const rings = profile.map(([z, rx, rd]) => ringPoints(x, depth, rx, rd, z, 48));
    const projected = rings.map(ring => ring.map(point => project(...point)));
    const bands = projected.slice(1).map((ring, index) => {
      const outline = convexOutline([...projected[index], ...ring]);
      const path = new Path2D();
      path.moveTo(...outline[0]);
      for (const point of outline.slice(1)) path.lineTo(...point);
      path.closePath();
      const horizontal = outline.map(point => point[0]);
      const light = ctx.createLinearGradient(Math.min(...horizontal), 0, Math.max(...horizontal), 0);
      const upwardSlope = profile[index + 1][1] < profile[index][1] - .003;
      light.addColorStop(0, shadedWood);
      light.addColorStop(.35, upwardSlope ? bevel : wood);
      light.addColorStop(.67, wood);
      light.addColorStop(1, shadedWood);
      return { path, light };
    });

    ctx.save();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#674833';
    for (const { path } of bands) ctx.stroke(path);
    // Paint the sides together so internal rings do not leave a line across the leg.
    for (const { path, light } of bands) {
      ctx.fillStyle = light;
      ctx.fill(path);
    }
    const [z, rx, rd] = profile.at(-1);
    const grain = [[x-rx,depth-rd,z], [x+rx,depth-rd,z], [x+rx,depth+rd,z], [x-rx,depth+rd,z]];
    ctx.lineWidth = 1.35;
    paintedFace(ctx, rings.at(-1), litWood, '#674833', material.texture, grain);
    ctx.restore();
  }

  function uprightSprite(ctx, image, crop, left, right, depth, bottom, top) {
    if (!image?.naturalWidth) return;
    const [x, y] = project(left, depth, top);
    const [endX, endY] = project(right, depth, bottom);
    ctx.drawImage(image, ...crop, x, y, endX - x, endY - y);
  }

  function modelPainter(ctx, image) {
    return {
      box: (...args) => box(ctx, ...args),
      surface: (...args) => surface(ctx, ...args),
      weave(points, bounds) {
        surface(ctx, points);
        textureFace(ctx, bounds, 'fabric');
      },
      cylinder: (...args) => cylinder(ctx, ...args),
      turnedWood: (...args) => turnedWood(ctx, ...args),
      disc: (x, depth, rx, rd, elevation, color) => surface(ctx, ringPoints(x, depth, rx, rd, elevation), color),
      sprite: (...args) => uprightSprite(ctx, image, ...args),
    };
  }

  function drawWallLamp(canvas, model, { depth, elevation }, density) {
    const { side } = model.lamp;
    const inward = side === 0 ? 1 : -1;
    const inset = inward * model.width;
    const halfDepth = model.depth / 2;
    const base = elevation - model.baseOffset;
    const points = [side, side + inset].flatMap(x => [depth - halfDepth, depth + halfDepth]
      .flatMap(d => [base, base + model.height].map(z => project(x, d, z))));
    const left = Math.floor(Math.min(...points.map(([x]) => x))) - 3;
    const top = Math.floor(Math.min(...points.map(([, y]) => y))) - 3;
    const drawWidth = Math.ceil(Math.max(...points.map(([x]) => x))) + 3 - left;
    const drawHeight = Math.ceil(Math.max(...points.map(([, y]) => y))) + 3 - top;
    canvas.width = Math.ceil(drawWidth * density);
    canvas.height = Math.ceil(drawHeight * density);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / drawWidth, canvas.height / drawHeight);
    ctx.translate(-left, -top);
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';
    const [x, y] = project(side, depth, elevation);
    const [towardFrontX, towardFrontY] = project(side, depth + .01, elevation);
    const wallSlope = (towardFrontY - y) / ((towardFrontX - x) * inward);
    const scale = scaleAt(depth);
    ctx.translate(x, y);
    ctx.scale(inward * scale, scale);
    model.paint(ctx, wallSlope);
    return { x: left / width, y: top / height, width: drawWidth / width, height: drawHeight / height };
  }

  function drawWallFrame(canvas, model, point, image, density) {
    const { frame, crop } = model;
    const [x, y] = project(point.x - model.width / 2, 0, point.elevation + model.height / 2);
    const w = model.width * floorWidth * backScale;
    const h = model.height * backScale;
    const drawWidth = w + 4;
    const drawHeight = h + 5;
    canvas.width = Math.ceil(drawWidth * density);
    canvas.height = Math.ceil(drawHeight * density);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / drawWidth, canvas.height / drawHeight);
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#281d343d';
    ctx.fillRect(3, 4, w + 1, h + 1);
    ctx.fillStyle = frame.edge;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = frame.rim;
    ctx.fillRect(1, 1, w - 3, h - 3);
    ctx.fillStyle = frame.light;
    ctx.fillRect(1, 1, w - 3, 1.5);
    ctx.fillRect(1, 1, 1.5, h - 3);
    ctx.fillStyle = frame.mat;
    ctx.fillRect(4, 4, w - 8, h - 8);

    if (image?.naturalWidth) {
      const mat = 6;
      const artScale = Math.min((w - 2 * mat) / crop[2], (h - 2 * mat) / crop[3]);
      const artWidth = crop[2] * artScale;
      const artHeight = crop[3] * artScale;
      ctx.drawImage(image, ...crop, (w - artWidth) / 2, (h - artHeight) / 2, artWidth, artHeight);
    }
    return { x: x / width, y: y / height, width: drawWidth / width, height: drawHeight / height };
  }

  function drawModel(canvas, model, point, image, density = 3, perchHighlight) {
    if (model.frame) return drawWallFrame(canvas, model, point, image, density);
    if (model.lamp) return drawWallLamp(canvas, model, point, density);
    const { x, depth: front, elevation = 0 } = point;
    const left = x - model.width / 2;
    const right = x + model.width / 2;
    const back = front - model.depth;
    const points = [back, front + 0.012].flatMap(depth => [left - 0.009, right + 0.009]
      .flatMap(side => [elevation, elevation + model.height].map(z => project(side, depth, z))));
    const minX = Math.floor(Math.min(...points.map(point => point[0]))) - 2;
    const maxX = Math.ceil(Math.max(...points.map(point => point[0]))) + 2;
    const minY = Math.floor(project(x, back, elevation + model.height)[1]) - 2;
    const maxY = Math.ceil(project(x, front + 0.012, elevation)[1]) + 2;

    const drawWidth = maxX - minX;
    const drawHeight = maxY - minY;
    canvas.width = Math.ceil(drawWidth * density);
    canvas.height = Math.ceil(drawHeight * density);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / drawWidth, canvas.height / drawHeight);
    ctx.translate(-minX, -minY);
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.imageSmoothingQuality = 'high';

    const footprint = model.shadow ?? model.footprint ?? model;
    const shadowDepth = Math.min(footprint.depth, model.depth);
    const shadowCenter = (back + front) / 2;
    if (model.squareShadow) {
      surface(ctx, [[left-.009,back], [right+.009,back], [right+.009,front+.012], [left-.009,front+.012]], '#6846302b');
    } else if (model.pet && elevation) {
      surface(ctx, ringPoints(x, shadowCenter, model.width * .34, model.depth * .43, elevation), '#51375042');
    } else if (!model.rug) {
      surface(ctx, ringPoints(x, shadowCenter, footprint.width * .5 + .006, shadowDepth * .5 + .011, 0), '#62433034');
    }
    model.paint(modelPainter(ctx, image), { x, left, right, back, front, elevation });
    if (perchHighlight) {
      const { radiusX, radiusDepth, depthOffset, ellipse, elevation: top } = model.perch;
      const center = front - depthOffset;
      const area = ellipse ? ringPoints(x, center, radiusX - .003, radiusDepth - .004, top)
        : [[x-radiusX+.003,center-radiusDepth+.004,top], [x+radiusX-.003,center-radiusDepth+.004,top],
          [x+radiusX-.003,center+radiusDepth-.004,top], [x-radiusX+.003,center+radiusDepth-.004,top]];
      const selected = perchHighlight === 'selected';
      surface(ctx, area, selected ? '#bda3ef72' : '#eee4ff55', selected ? '#6743b4' : '#8661c6');
    }

    return { x: minX / width, y: minY / height, width: drawWidth / width, height: drawHeight / height };
  }

  return { screenPoint, planePoint, floorPoint, wallPoint, sideWallPlacement, fit, fitWall, fitSideWall,
    drawRoom, drawWallLighting, drawModel, width, height, horizon: horizon / height, floorWidth };
})();
