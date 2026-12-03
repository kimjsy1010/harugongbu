'use strict';

const roomData = (() => {
  const avatarFields = { hair: 'avatarHair', face: 'avatarFace', top: 'avatarTop', bottom: 'avatarBottom', shoes: 'avatarShoes' };
  const avatarCategories = [...Object.keys(avatarFields), 'special'];
  const objectCategories = ['furniture', 'plant', 'pet', 'frame', 'rug', 'light'];
  const roomCategories = ['background', ...objectCategories];
  const prices = { hair: 60, face: 35, top: 65, bottom: 55, shoes: 50, special: 100,
    background: 100, furniture: 80, plant: 35, pet: 100, frame: 45, rug: 55, light: 60 };
  const existingPrices = {
    hair: { "brown-bob": 0, "pigtails": 30, "bun": 30, "long-straight": 35, "side-ponytail": 35, "braided-pigtails": 35, "brown-short": 0, "sport": 30, "curly": 30, "black-middle-part": 35, "chestnut-quiff": 35, "light-brown-fringe": 35 },
    face: { "smile": 0, "wink": 0, "big-laugh": 35, "surprised": 35, "pout": 35, "sleepy": 35, "round-button-smile": 35, "calm-almond": 35, "shy-downturned": 35, "mischievous-upturned": 35, "curious-folded-lids": 35, "freckled-grin": 35 },
    top: { "pink": 0, "blue": 0, "ribbon-blouse": 35, "coral-cardigan": 35, "teal-polo": 35, "mustard-varsity": 35, "mint": 30, "lavender": 35, "olive-safari-shirt": 30, "navy-zip-hoodie": 40, "burgundy-rugby-shirt": 35, "denim-layered-vest": 35, "lilac-ruffle-blouse": 35, "berry-knit-vest": 35, "cream-daisy-sweatshirt": 30, "peach-sailor-blouse": 40, "ocean-striped-tee": 30, "forest-pullover": 35, "periwinkle-windbreaker": 40, "honey-plaid-shirt": 35 },
    bottom: { "cream-shorts": 0, "navy-pleated-skirt": 35, "lavender-denim-shorts": 35, "khaki-cargo-shorts": 35, "navy-joggers": 35, "rose-button-skirt": 35, "sage-wrap-skort": 40, "butter-embroidered-shorts": 30, "sky-bow-culottes": 35, "indigo-rollup-shorts": 30, "forest-check-crops": 35, "charcoal-pleated-slacks": 40, "brick-track-pants": 35 },
    shoes: { "pink-sneakers": 0, "blue-sneakers": 0, "cherry-mary-janes": 35, "lilac-velcro": 35, "green-high-tops": 35, "brown-boots": 35, "cream-bow-flats": 30, "cloud-rain-boots": 40, "apricot-check-slip-ons": 35, "plum-winter-boots": 35, "navy-indoor-shoes": 30, "camel-moccasins": 35, "silver-retro-runners": 35, "burgundy-hiking-shoes": 40 }
  };
  const objects = new Map(objectCategories.flatMap(category => labCatalog[category].items.map(item => [item.id, { category, item }])));
  const item = (category, id) => Object.hasOwn(labCatalog, category) ? labCatalog[category].items.find(entry => entry.id === id) : undefined;
  const key = (category, id) => `${category}/${id}`;

  function price(category, id) {
    if (!item(category, id)) return undefined;
    if (category === 'faceShape' || (category === 'special' && id === 'none') ||
        (category === 'background' && id === 'sunny-mint-room')) return 0;
    return existingPrices[category]?.[id] ?? prices[category];
  }

  function inventoryRef(category, id) {
    return avatarCategories.includes(category)
      ? ['avatarItems', id] : ['roomItems', key(category, id)];
  }

  function owned(child, category, id) {
    const [field, itemKey] = inventoryRef(category, id);
    return price(category, id) === 0 || child?.[field]?.[itemKey] === true;
  }

  function defaults(type) {
    const boy = type === 'boy';
    return {
      hair: boy ? 'brown-short' : 'brown-bob', face: 'smile', faceShape: 'balanced',
      top: boy ? 'blue' : 'pink', bottom: 'cream-shorts', shoes: boy ? 'blue-sneakers' : 'pink-sneakers',
      special: 'none', specialHair: null, background: 'sunny-mint-room',
      avatarPosition: { x: .5, depth: (.864 * 620 - 354) / (550 - 354) }, roomItems: {}
    };
  }

  function position(raw, model, fallback, background) {
    raw = raw ?? fallback;
    if (model?.lamp) return Number.isFinite(raw.depth) && Number.isFinite(raw.elevation)
      ? roomPerspective.fitSideWall(raw, model) : fallback;
    if (model?.frame) return Number.isFinite(raw.x) && Number.isFinite(raw.elevation)
      ? roomPerspective.fitWall(raw, model, background) : roomPerspective.fitWall(fallback, model, background);
    return Number.isFinite(raw.x) && Number.isFinite(raw.depth)
      ? roomPerspective.fit(raw, model?.footprint ?? model ?? { width: .11, depth: .022 }) : fallback;
  }

  function mountPet(model, host, point, offset) {
    const { elevation, depthOffset, radiusX, radiusDepth, ellipse } = host.perch;
    const usableX = Math.max(.001, radiusX - model.width * .34 - .004);
    const usableDepth = Math.max(.001, radiusDepth - model.depth * .43 - .004);
    const scale = ellipse ? Math.max(1, Math.hypot(offset.x / usableX, offset.depth / usableDepth)) : 1;
    const x = Math.max(-usableX, Math.min(usableX, offset.x / scale));
    const depth = Math.max(-usableDepth, Math.min(usableDepth, offset.depth / scale));
    return {
      x: point.x + x, depth: point.depth - depthOffset + depth + model.depth / 2,
      elevation, support: { id: offset.id, x, depth }
    };
  }

  function normalize(raw, child, fallback) {
    const select = (category, id) => item(category, id) && owned(child, category, id) ? id : fallback[category];
    const look = Object.fromEntries([...avatarCategories, 'background', 'faceShape']
      .map(category => [category, select(category, raw?.[category])]));
    look.specialHair = look.special === 'none' ? null : select('hair', raw?.specialHair ?? look.hair);
    look.avatarPosition = position(raw?.avatarPosition, null, fallback.avatarPosition);
    look.roomItems = {};
    for (const [id, { category, item: prop }] of objects) {
      const placement = raw?.roomItems?.[id];
      if (placement && owned(child, category, id)) {
        look.roomItems[id] = position(placement, roomModels[id], prop.home, look.background);
      }
    }
    for (const id of Object.keys(look.roomItems)) {
      const support = raw.roomItems[id].support;
      const host = roomModels[support?.id];
      if (roomModels[id].pet && host?.perch && Object.hasOwn(look.roomItems, support.id) &&
          Number.isFinite(support.x) && Number.isFinite(support.depth)) {
        look.roomItems[id] = mountPet(roomModels[id], host, look.roomItems[support.id], support);
      }
    }
    return look;
  }

  function lookFor(child, type) {
    const fallback = defaults(type);
    if (child?.studioLook) return normalize(child.studioLook, child, fallback);
    const raw = Object.fromEntries(Object.entries(avatarFields).map(([category, field]) => [category, child?.[field]]));
    raw.background = child?.roomBackground;
    const pet = item('pet', child?.roomPet);
    raw.roomItems = pet ? { [pet.id]: pet.home } : {};
    return normalize(raw, child, fallback);
  }

  function stateFor(child, type) {
    const inventory = [...avatarCategories, ...roomCategories].flatMap(category => labCatalog[category].items
      .filter(entry => owned(child, category, entry.id)).map(entry => key(category, entry.id)));
    const stars = Number.isSafeInteger(child.stars) ? Math.max(0, child.stars) : 0;
    return { stars, owned: inventory, look: lookFor(child, type), defaults: defaults(type) };
  }

  function diff(before, after) {
    const changes = {};
    for (const field of [...avatarCategories, 'faceShape', 'background', 'specialHair', 'avatarPosition']) {
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) changes[field] = after[field];
    }
    const placements = {};
    for (const id of new Set([...Object.keys(before.roomItems), ...Object.keys(after.roomItems)])) {
      if (JSON.stringify(before.roomItems[id]) !== JSON.stringify(after.roomItems[id])) placements[id] = after.roomItems[id] ?? null;
    }
    if (Object.keys(placements).length) changes.roomItems = placements;
    return changes;
  }

  function mergePatch(older, newer) {
    const changes = { ...older, ...newer };
    if (older.roomItems || newer.roomItems) changes.roomItems = { ...older.roomItems, ...newer.roomItems };
    return changes;
  }

  function applyPatch(look, patch) {
    const result = mergePatch(look, patch);
    result.roomItems = Object.fromEntries(Object.entries(result.roomItems).filter(([, placement]) => placement !== null));
    return result;
  }

  function buy(child, category, id) {
    const cost = price(category, id);
    if (!cost || owned(child, category, id)) return { status: 'owned' };
    const stars = Number.isSafeInteger(child.stars) ? child.stars : 0;
    if (stars < cost) return { status: 'insufficient' };
    const [field, itemKey] = inventoryRef(category, id);
    return { status: 'purchased', fields: { stars: stars - cost, [field]: { ...child[field], [itemKey]: true } } };
  }

  return { avatarCategories, objectCategories, roomCategories, objects, item, key, price, defaults,
    position, mountPet, normalize, lookFor, stateFor, diff, mergePatch, applyPatch, buy };
})();
