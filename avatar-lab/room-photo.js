'use strict';

const photoDensity = 2;

async function photoImage(source) {
  const image = new Image();
  image.src = source;
  await image.decode();
  return image;
}

function photoCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function percentages(value) {
  return [...value.matchAll(/(-?[\d.]+)%/g)].map(([, number]) => Number(number) / 100);
}

function photoBounds(element, world) {
  const { width, height } = roomPerspective;
  const rect = element.getBoundingClientRect();
  return {
    x: (rect.left - world.left) * width / world.width,
    y: (rect.top - world.top) * height / world.height,
    width: rect.width * width / world.width,
    height: rect.height * height / world.height,
  };
}

function snapshotPhoto() {
  if (activeDrag) stopRoomDrag(false);
  const world = sceneWorld.getBoundingClientRect();
  const avatarStyle = getComputedStyle(avatar);
  const parts = [...avatar.children].filter(part => !part.hidden).map(part => {
    const style = getComputedStyle(part);
    return {
      ...photoBounds(part, world), source: part.getAttribute('src'), filter: style.filter,
      mask: percentages(style.maskImage ?? ''), clip: percentages(style.clipPath), color: style.backgroundColor,
    };
  });
  const props = [...roomObjects.values()].filter(object => object.model && !object.element.hidden).map(object => ({
    model: object.model, point: objectPosition(object), source: object.image?.getAttribute('src'),
    z: Number(object.element.style.zIndex),
  }));
  return {
    background: findItem('background', look.background), camera: { ...camera }, lights: roomLights(), props,
    speech: look.speechOn ? { text: look.speechText, position: look.avatarPosition, size: speechSize } : null,
    person: {
      parts, bounds: photoBounds(avatar, world), z: Number(avatar.style.zIndex),
      ground: Number(avatarStyle.getPropertyValue('--object-ground')),
      shadowWidth: percentages(avatarStyle.getPropertyValue('--shadow-width'))[0],
      shadowHeight: percentages(avatarStyle.getPropertyValue('--shadow-height'))[0],
    },
  };
}

function headWithPhotoMask(image, stops) {
  const { naturalWidth: width, naturalHeight: height } = image;
  const [centerStart, centerEnd, leftStart, leftEnd, rightStart, rightEnd, edgeStart, edgeEnd] = stops;
  const mask = photoCanvas(width, height);
  const matte = mask.getContext('2d');
  const sides = matte.createLinearGradient(0, 0, width, 0);
  sides.addColorStop(leftStart, '#000');
  sides.addColorStop(leftEnd, '#0000');
  sides.addColorStop(rightStart, '#0000');
  sides.addColorStop(rightEnd, '#000');
  matte.fillStyle = sides;
  matte.fillRect(0, 0, width, height);
  const fade = (start, end) => {
    const gradient = matte.createLinearGradient(0, height * start, 0, height * end);
    gradient.addColorStop(0, '#000');
    gradient.addColorStop(1, '#0000');
    matte.fillStyle = gradient;
    matte.fillRect(0, 0, width, height);
  };
  matte.globalCompositeOperation = 'destination-in';
  fade(edgeStart, edgeEnd);
  matte.globalCompositeOperation = 'source-over';
  fade(centerStart, centerEnd);

  const head = photoCanvas(width, height);
  const paint = head.getContext('2d');
  paint.drawImage(image, 0, 0);
  paint.globalCompositeOperation = 'destination-in';
  paint.drawImage(mask, 0, 0);
  return head;
}

function photoHue(image, filter) {
  const match = filter.match(/hue-rotate\((-?[\d.]+)deg\)/);
  if (!match) return image;
  const angle = Number(match[1]) * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const canvas = photoCanvas(image.naturalWidth, image.naturalHeight);
  const paint = canvas.getContext('2d');
  paint.drawImage(image, 0, 0);
  const picture = paint.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = picture;
  for (let i = 0; i < data.length; i += 4) {
    const red = data[i], green = data[i + 1], blue = data[i + 2];
    const luminance = .213 * red + .715 * green + .072 * blue;
    data[i] = luminance + cosine * (red - luminance) + sine * (blue - luminance);
    data[i + 1] = luminance + cosine * (green - luminance) + sine * (.143 * red + .14 * green - .283 * blue);
    data[i + 2] = luminance + cosine * (blue - luminance) + sine * (luminance - red);
  }
  paint.putImageData(picture, 0, 0);
  return canvas;
}

function paintPhotoAvatar(ctx, person, images) {
  const { bounds, ground, shadowWidth, shadowHeight } = person;
  ctx.save();
  ctx.translate(bounds.x + bounds.width / 2, bounds.y + bounds.height * ground);
  ctx.scale(bounds.width * shadowWidth * Math.SQRT1_2, bounds.height * shadowHeight * Math.SQRT1_2);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, '#3d2a2866');
  shadow.addColorStop(.72, '#3d2a2800');
  ctx.fillStyle = shadow;
  ctx.fillRect(-Math.SQRT1_2, -Math.SQRT1_2, Math.SQRT2, Math.SQRT2);
  ctx.restore();

  for (const { x, y, width, height, source, filter, mask, clip, color } of person.parts) {
    ctx.save();
    if (source) {
      let image = images.get(source);
      if (mask.length === 8) image = headWithPhotoMask(image, mask);
      if (clip.length === 1) {
        ctx.beginPath();
        ctx.rect(x, y, width, height * (1 - clip[0]));
        ctx.clip();
      }
      if ('filter' in ctx) ctx.filter = filter;
      else if (filter !== 'none') image = photoHue(image, filter);
      ctx.drawImage(image, x, y, width, height);
    } else if (clip.length >= 6) {
      ctx.beginPath();
      ctx.moveTo(x + clip[0] * width, y + clip[1] * height);
      for (let i = 2; i < clip.length; i += 2) ctx.lineTo(x + clip[i] * width, y + clip[i + 1] * height);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.restore();
  }
}

async function renderRoomPhoto(snapshot) {
  const { width, height } = roomPerspective;
  const backdrop = roomView.backgroundSource(snapshot.background, '../');
  const sources = new Set([backdrop, ...snapshot.person.parts.map(part => part.source), ...snapshot.props.map(prop => prop.source)]);
  const images = new Map(await Promise.all([...sources].filter(Boolean).map(async source => [source, await photoImage(source)])));
  const canvas = photoCanvas(width * photoDensity, height * photoDensity);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(photoDensity, photoDensity);
  ctx.save();
  ctx.translate(snapshot.camera.x * width, snapshot.camera.y * height);
  ctx.scale(snapshot.camera.scale, snapshot.camera.scale);
  ctx.drawImage(roomPerspective.drawRoom(snapshot.background.id, images.get(backdrop), photoDensity), 0, 0, width, height);
  if (snapshot.lights.length) {
    const lighting = photoCanvas(width, height);
    roomPerspective.drawWallLighting(lighting, snapshot.lights);
    ctx.drawImage(lighting, 0, 0, width, height);
  }
  const order = [snapshot.person, ...snapshot.props].sort((a, b) => a.z - b.z);
  for (const object of order) {
    if (object === snapshot.person) paintPhotoAvatar(ctx, snapshot.person, images);
    else {
      const layer = photoCanvas(1, 1);
      const bounds = roomPerspective.drawModel(layer, object.model, object.point, images.get(object.source));
      ctx.drawImage(layer, bounds.x * width, bounds.y * height, bounds.width * width, bounds.height * height);
    }
  }
  ctx.restore();
  if (snapshot.speech) {
    const { text, position, size } = snapshot.speech;
    await roomView.loadSpeechFont();
    roomView.drawSpeech(ctx, text, position, size, snapshot.camera);
  }
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode room photo')), 'image/png');
  });
}

const photoDialog = document.querySelector('#photo-dialog');
const photoTitle = document.querySelector('#photo-title');
const photoStatus = document.querySelector('#photo-status');
const photoResult = document.querySelector('#photo-result');
const photoPreview = document.querySelector('#photo-preview');
const photoSave = document.querySelector('#photo-save');
const photoDownload = document.querySelector('#photo-download');
const photoShare = document.querySelector('#photo-share');
const photoAlbum = document.querySelector('#photo-album');
const photoUrls = new Set();
const photoDate = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' });
let activePhoto = null;
let photoView = 0;
let photoDatabase;

function albumTransaction(mode, operation) {
  photoDatabase ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(`harugongbu-room-photos/${host.albumKey}`, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return photoDatabase.then(database => new Promise((resolve, reject) => {
    const transaction = database.transaction('photos', mode);
    const request = operation(transaction.objectStore('photos'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  }));
}

function showPhotoStatus(message = '') {
  photoStatus.textContent = message;
  photoStatus.hidden = !message;
}

function photoUrl(blob) {
  const url = URL.createObjectURL(blob);
  photoUrls.add(url);
  return url;
}

function clearPhotoView() {
  photoView++;
  activePhoto = null;
  photoPreview.hidden = true;
  photoPreview.removeAttribute('src');
  photoDownload.removeAttribute('href');
  photoAlbum.replaceChildren();
  for (const url of photoUrls) URL.revokeObjectURL(url);
  photoUrls.clear();
  photoResult.hidden = true;
  photoAlbum.hidden = true;
  showPhotoStatus();
}

function openPhotoView(title, message) {
  clearPhotoView();
  photoTitle.textContent = title;
  showPhotoStatus(message);
  if (!photoDialog.open) photoDialog.showModal();
  return photoView;
}

function photoFilename(date) {
  return `내 방 ${photoDate.format(date).replace(/[:/]/g, '-')}.png`;
}

function photoFile(photo) {
  return new File([photo.blob], photoFilename(photo.createdAt), { type: 'image/png' });
}

function showPhoto(photo) {
  activePhoto = photo;
  const url = photoUrl(photo.blob);
  photoPreview.src = url;
  photoPreview.hidden = false;
  photoDownload.href = url;
  photoDownload.download = photoFilename(photo.createdAt);
  photoSave.disabled = Boolean(photo.id);
  photoSave.textContent = photo.id ? '사진첩에 저장됨' : '사진첩에 저장';
  photoShare.hidden = !(navigator.canShare?.({ files: [photoFile(photo)] }) && navigator.share);
  photoResult.hidden = false;
  showPhotoStatus();
}

async function takePhoto() {
  if (isShopping()) return;
  const snapshot = snapshotPhoto();
  const createdAt = Date.now();
  const view = openPhotoView('내 방 사진', '사진을 준비하고 있어요.');
  try {
    const blob = await renderRoomPhoto(snapshot);
    if (view === photoView && photoDialog.open) showPhoto({ blob, createdAt });
  } catch {
    if (view === photoView && photoDialog.open) showPhotoStatus('사진을 만들 수 없어요. 창을 닫고 다시 찍어 보세요.');
  }
}

async function openPhotoAlbum() {
  const view = openPhotoView('사진첩', '사진을 불러오고 있어요.');
  try {
    const photos = await albumTransaction('readonly', store => store.getAll());
    if (view !== photoView || !photoDialog.open) return;
    showPhotoStatus(photos.length ? '' : '아직 저장한 사진이 없어요.');
    photoAlbum.hidden = photos.length === 0;
    for (const photo of photos.reverse()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'photo-thumb';
      const preview = new Image();
      preview.alt = '';
      preview.loading = 'lazy';
      preview.src = photoUrl(photo.blob);
      const date = document.createElement('span');
      date.textContent = photoDate.format(photo.createdAt);
      button.append(preview, date);
      button.addEventListener('click', () => {
        openPhotoView('내 방 사진');
        showPhoto(photo);
      });
      photoAlbum.append(button);
    }
  } catch {
    if (view === photoView && photoDialog.open) showPhotoStatus('이 브라우저에서 사진첩을 열 수 없어요.');
  }
}

photoSave.addEventListener('click', async () => {
  const photo = activePhoto;
  if (!photo || photo.id) return;
  photoSave.disabled = true;
  try {
    photo.id = await albumTransaction('readwrite', store => store.add(photo));
    if (activePhoto === photo) {
      photoSave.textContent = '사진첩에 저장됨';
      showPhotoStatus('사진첩에 저장했어요.');
    }
  } catch {
    if (activePhoto === photo) {
      photoSave.disabled = false;
      showPhotoStatus('사진첩에 저장할 수 없어요. PNG로 다운로드할 수 있어요.');
    }
  }
});

photoShare.addEventListener('click', async () => {
  if (!activePhoto) return;
  try {
    await navigator.share({ files: [photoFile(activePhoto)] });
  } catch (error) {
    if (error.name !== 'AbortError') showPhotoStatus('기기에서 공유할 수 없어요. PNG로 다운로드할 수 있어요.');
  }
});

document.querySelector('#take-room-photo').addEventListener('click', takePhoto);
document.querySelector('#open-photo-album').addEventListener('click', openPhotoAlbum);
document.querySelector('#photo-back-album').addEventListener('click', openPhotoAlbum);
document.querySelector('#photo-close').addEventListener('click', () => photoDialog.close());
photoDialog.addEventListener('close', () => {
  if (!photoDialog.open) clearPhotoView();
});
