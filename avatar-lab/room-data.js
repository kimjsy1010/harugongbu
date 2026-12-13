'use strict';

const roomData = (() => {
  const avatarFields = { hair: 'avatarHair', face: 'avatarFace', top: 'avatarTop', bottom: 'avatarBottom', shoes: 'avatarShoes' };
  const avatarCategories = [...Object.keys(avatarFields), 'special'];
  const objectCategories = ['furniture', 'plant', 'pet', 'frame', 'rug', 'light'];
  const roomCategories = ['background', ...objectCategories];
  const simpleAvatarPrice = 30;
  const prices = { hair: simpleAvatarPrice, face: simpleAvatarPrice, top: simpleAvatarPrice,
    bottom: simpleAvatarPrice, shoes: simpleAvatarPrice, special: 100,
    background: 100, furniture: 80, plant: 35, pet: 100, frame: 45, rug: 55, light: 60 };
  const tierPrices = { free: 0, detailed: 40, elaborate: 50 };
  // The regular price applies to simple designs. Group the other items by
  // their visible details, including patterns, cut, and layered pieces.
  const avatarPriceTiers = {
    hair: {
      free: ['brown-bob', 'brown-short'],
      detailed: [
        'pigtails', 'bun', 'side-ponytail', 'coral-wave-bob', 'ink-high-ponytail',
        'curly', 'chestnut-quiff', 'silver-two-block', 'teal-wavy-part',
        'chocolate-tousled', 'burgundy-french-crop', 'ash-short-faux-hawk',
        'cocoa-pin', 'copper-sweep', 'matcha-curls',
      ],
      elaborate: [
        'braided-pigtails', 'lavender-double-buns', 'honey-long-waves',
        'butter-ribbon-half-up', 'ink-single-side-braid', 'cherry-layered-hush-cut',
        'mocha-mini-twists', 'peony-loop', 'ice-braid',
      ],
    },
    face: {
      free: ['smile', 'wink'],
      detailed: [
        'curious-folded-lids', 'olive-bright-grin', 'violet-mischief', 'wine-rosy-pout',
        'dimple-crescent-eyes', 'keen-fox-features', 'bright-oval-features',
        'sea-glass', 'apricot-freckles', 'pine-grin',
      ],
      elaborate: ['odd-eye-cheeky-grin', 'toothy-softfold-features', 'cinnamon-specs', 'iris-starlight'],
    },
    top: {
      free: ['pink', 'blue'],
      detailed: [
        'ribbon-blouse', 'coral-cardigan', 'olive-safari-shirt', 'navy-zip-hoodie',
        'burgundy-rugby-shirt', 'lilac-ruffle-blouse', 'cream-daisy-sweatshirt',
        'ocean-striped-tee', 'forest-pullover', 'periwinkle-windbreaker',
        'honey-plaid-shirt', 'steel-henley-raglan', 'wave-bowling', 'panda-pocket',
      ],
      elaborate: [
        'mustard-varsity', 'denim-layered-vest', 'berry-knit-vest', 'peach-sailor-blouse',
        'rose-tie-wrap-blouse', 'lemon-smocked-puff-blouse', 'terracotta-toggle-duffle',
        'sage-fringed-poncho-knit', 'cocoa-cable-turtleneck',
        'berry-cape', 'lilac-ballet', 'pilot-patch',
      ],
    },
    bottom: {
      free: ['cream-shorts'],
      detailed: [
        'khaki-cargo-shorts', 'rose-button-skirt', 'butter-embroidered-shorts',
        'sky-bow-culottes', 'forest-check-crops', 'brick-track-pants', 'lilac-star-skirt',
        'strawberry-gingham-bloomers', 'sand-corduroy-pants', 'teal-patch-crops',
        'oat-stripe-linen-pants', 'navy-curved-split-running-shorts',
        'oatmeal-barrel-pants', 'deep-teal-bootcut-denim', 'soda-court', 'night-comet',
      ],
      elaborate: [
        'sage-wrap-skort', 'plum-two-tier-midi-skirt', 'powder-blue-tulip-shorts',
        'indigo-taper-carpenter-pants', 'rose-petals', 'fern-camp', 'star-patches',
      ],
    },
    shoes: {
      free: ['pink-sneakers', 'blue-sneakers'],
      detailed: [
        'brown-boots', 'cream-bow-flats', 'cloud-rain-boots', 'apricot-check-slip-ons',
        'silver-retro-runners', 'rose-lace-ankle-boots', 'charcoal-check-skate-shoes',
        'tangerine-futsal-shoes', 'oat-shearling-slippers',
        'storm-cleats', 'mustard-chelsea',
      ],
      elaborate: [
        'plum-winter-boots', 'burgundy-hiking-shoes', 'lemon-daisy-tbars', 'mint-trail-sandals',
        'blossom-ballet', 'lilac-bunny', 'penguin-steps',
      ],
    },
  };
  const avatarPrices = Object.fromEntries(Object.entries(avatarPriceTiers).map(([category, tiers]) => [
    category,
    new Map(Object.entries(tiers).flatMap(([tier, ids]) => ids.map(id => [id, tierPrices[tier]]))),
  ]));
  const objects = new Map(objectCategories.flatMap(category => labCatalog[category].items.map(item => [item.id, { category, item }])));
  const item = (category, id) => Object.hasOwn(labCatalog, category) ? labCatalog[category].items.find(entry => entry.id === id) : undefined;
  const key = (category, id) => `${category}/${id}`;
  const speechLimit = 24;
  const segmenter = Intl.Segmenter && new Intl.Segmenter('ko', { granularity: 'grapheme' });

  function speechLetters(text) {
    if (typeof text !== 'string') return [];
    const letters = [];
    // One extra character is enough to detect overflow on paste.
    for (const part of segmenter ? segmenter.segment(text) : text) {
      letters.push(segmenter ? part.segment : part);
      if (letters.length > speechLimit) break;
    }
    return letters;
  }

  function speechText(value) {
    return speechLetters(value).slice(0, speechLimit).join('').replace(/\s+/g, ' ').trim();
  }

  function price(category, id) {
    if (!item(category, id)) return undefined;
    if (category === 'faceShape' || (category === 'special' && id === 'none') ||
        (category === 'background' && id === 'sunny-mint-room')) return 0;
    return avatarPrices[category]?.get(id) ?? prices[category];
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
      speechText: '', speechOn: false,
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
    look.speechText = speechText(raw?.speechText);
    look.speechOn = raw?.speechOn === true && Boolean(look.speechText);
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
    for (const field of [...avatarCategories, 'faceShape', 'background', 'specialHair', 'avatarPosition', 'speechText', 'speechOn']) {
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
    position, mountPet, normalize, lookFor, stateFor, diff, mergePatch, applyPatch, buy,
    speechLimit, speechLetters, speechText };
})();
