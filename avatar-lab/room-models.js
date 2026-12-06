'use strict';

const roomModels = (() => {
  const wood = (...colors) => ({ colors, texture: 'wood' });
  const fabric = (...colors) => ({ colors, texture: 'fabric' });
  const oak = wood('#bb803f', '#e7b36a', '#9f6333');
  const oakLight = wood('#d59b56', '#edbf7d', '#b1733d');
  const linen = fabric('#f1d7b9', '#fff0d8', '#dbc0a5');
  const lavender = fabric('#ad82ba', '#c6a0cf', '#906e9e');
  const sage = fabric('#9aac82', '#c5d2a8', '#7d926a');
  const sageDark = fabric('#859a70', '#b1bf94', '#6d825c');
  const cream = wood('#efdaba', '#f9e9cd', '#cfb697');
  const lightDrawer = wood('#f1d7b9', '#fff0d8', '#dbc0a5');

  function lavenderBed({ box, surface }, { left, right, back, front }) {
    for (const edge of [left, right - .023]) box(edge, edge + .023, back, back + .035, 0, 102, oakLight);
    box(left + .023, right - .023, back, back + .027, 35, 89, oak);
    surface([[left+.027,back+.027,79], [right-.027,back+.027,79]], null, '#f1bf7e');
    box(left, right, back + .025, front, 15, 32, oak);
    box(left + .007, right - .007, back + .034, front - .008, 32, 51, linen);
    box(left + .026, right - .026, back + .055, back + .133, 51, 61, linen);
    box(left + .002, right - .002, back + .147, front - .009, 30, 54, lavender);
    surface([[left+.014,back+.159,54], [right-.014,back+.159,54], [right-.014,back+.201,54], [left+.014,back+.201,54]], '#e1bce1');
    surface([[left+.016,back+.191,54], [right-.016,back+.191,54]], null, '#aa83b8');
    surface([[left+.028,back+.218,54], [left+.037,back+.26,54], [left+.032,front-.122,54]], null, '#e3c3dfad');
    surface([[right-.045,back+.22,54], [right-.039,back+.273,54], [right-.042,front-.099,54]], null, '#ab81b573');
    surface([[left+.012,front-.062,54], [right-.012,front-.062,54]], null, '#a57db4');
    box(left + .02, right - .02, front - .023, front, 12, 39, oakLight);
    surface([[left+.025,front,33], [right-.025,front,33]], null, '#f2c587');
    for (const edge of [left, right - .022]) box(edge, edge + .022, front - .027, front, 0, 44, oakLight);
  }

  function bookcase({ box, surface }, { left, right, back, front }) {
    const darkWood = wood('#a87752', '#bb8d64', '#9b6b50');
    box(left + .012, right - .012, back + .008, front - .008, 0, 11, oak);
    box(left, right, back, back + .016, 7, 102, darkWood);
    for (const z of [12, 56]) box(left, right, back, front - .009, z, z + 8, cream);
    const covers = [sage, lavender, oakLight, linen];
    const widths = [.016, .024, .018, .014];
    const bookHeights = [27, 32, 25, 30];
    const shelves = [{ start: left + .023, top: 20 }, { start: right - .102, top: 64 }];
    shelves.forEach(({start, top}, row) => {
      let x = start;
      widths.forEach((w, i) => {
        const y = front - .029 + (i % 2) * .003;
        box(x, x + w, back + .033, y, top, top + bookHeights[i], covers[(i + row) % covers.length]);
        surface([[x+.002,y,top+7], [x+w-.002,y,top+7]], null, '#f6e0b3c4');
        x += w + .003;
      });
    });
    for (const x of [left, right - .014]) box(x, x + .014, back, front, 6, 101, cream);
    box(left, right, back, front, 98, 107, oakLight);
    surface([[left+.008,front,104], [right-.008,front,104]], null, '#f6d495');
  }

  function sofa({ box, surface }, { x, left, right, back, front }) {
    for (const depth of [back + .018, front - .038]) {
      for (const edge of [left + .024, right - .043]) box(edge, edge + .019, depth, depth + .024, 0, 17, oak);
    }
    box(left + .008, right - .008, back + .011, front - .006, 12, 42, sageDark);
    for (const [start, end] of [[left + .026, x - .003], [x + .003, right - .026]]) {
      box(start, end, back + .01, back + .062, 36, 99, sage);
      const cushionFace = back + .062;
      surface([[start+.008,cushionFace,55], [start+.008,cushionFace,87], [start+.014,cushionFace,93],
        [end-.014,cushionFace,93], [end-.008,cushionFace,87], [end-.008,cushionFace,55]], null, '#e2ebc0a8');
      box(start, end, back + .043, front - .008, 38, 53, sage);
      surface([[start+.008,front-.01,51], [end-.008,front-.01,51]], null, '#d6dfb4');
    }
    for (const edge of [left, right - .029]) {
      box(edge, edge + .029, back + .035, front, 28, 68, sage);
      box(edge + .004, edge + .025, back + .038, front - .004, 67, 73, sage);
    }
  }

  const tableWood = wood('#c18b58', '#edc188', '#a16b43', '#d6a878');
  // Each row is the elevation and the two radii of a horizontal section.
  const tableProfile = [
    [0, .044, .066], [3, .048, .071], [7, .046, .068], [10, .032, .049],
    [14, .023, .035], [21, .017, .027], [54, .016, .025], [63, .020, .030],
    [69, .027, .041], [70, .066, .099], [73, .070, .104], [77, .070, .104], [79, .069, .104],
  ];

  function table({ turnedWood }, { x, back, front }) {
    turnedWood(x, (back + front) / 2, tableProfile, tableWood);
  }

  function dresser({ box, surface }, {x, left, right, back, front}) {
    box(left + .008, right - .008, back + .006, front - .008, 0, 14, oak);
    box(left + .004, right - .004, back + .004, front - .004, 10, 109, cream);
    for (const bottom of [18, 46, 74]) {
      box(left + .016, right - .016, front - .013, front - .002, bottom, bottom + 23, lightDrawer);
      const y = front - .002;
      surface([[x-.006,y,bottom+8], [x+.006,y,bottom+8], [x+.006,y,bottom+15], [x-.006,y,bottom+15]], '#af7742', '#90623a');
      surface([[x-.004,y,bottom+13], [x+.003,y,bottom+13]], null, '#f9d393');
    }
    box(left, right, back, front, 105, 115, oakLight);
    surface([[left+.009,front,112], [right-.009,front,112]], null, '#ffdd9e');
  }

  function tvConsole({ box, surface }, { x, left, right, back, front }) {
    const walnut = wood('#916141', '#b48256', '#774d39');
    const slats = wood('#ac774d', '#ca9461', '#8d5c41');
    const metal = { colors: ['#393840', '#52515a', '#26262d'] };
    for (const edge of [left + .016, right - .033]) {
      box(edge, edge + .017, back + .012, front - .017, 0, 11, walnut);
    }
    box(left + .004, right - .004, back + .005, front - .004, 8, 37, walnut);
    surface([[x-.039,front-.003,14], [x+.039,front-.003,14], [x+.039,front-.003,34],
      [x-.039,front-.003,34]], '#483125');
    box(x - .024, x + .025, front - .012, front - .002, 15, 22, metal);
    surface([[x+.016,front-.001,19], [x+.020,front-.001,19]], null, '#96cfad');
    for (const [start, end] of [[left + .011, x - .041], [x + .041, right - .011]]) {
      box(start, end, front - .011, front, 13, 36, slats);
      for (let rail = start + .007; rail < end - .004; rail += .007) {
        surface([[rail,front,15], [rail,front,34]], null, '#71482e85');
      }
    }
    box(left, right, back, front, 36, 43, walnut);
    surface([[left+.008,front,40], [right-.008,front,40]], null, '#cfa578');

    const screenDepth = back + .049;
    box(x - .042, x + .042, back + .028, back + .08, 43, 48, metal);
    box(x - .008, x + .008, back + .036, screenDepth, 48, 58, metal);
    box(x - .077, x + .077, back + .033, screenDepth, 54, 121, metal);
    const glass = screenDepth + .001;
    surface([[x-.071,glass,60], [x+.071,glass,60], [x+.071,glass,115], [x-.071,glass,115]], '#263b4a');
    surface([[x-.071,glass,97], [x-.071,glass,115], [x+.040,glass,115], [x+.005,glass,97]], '#66839558');
    surface([[x-.061,glass,111], [x+.047,glass,111]], null, '#97b1ba3b');
    surface([[x+.055,glass,57], [x+.06,glass,57]], null, '#9fc5b4');
  }

  function rattanChair({ box, surface }, { x, left, right, back, front }) {
    const cane = wood('#b18052', '#d9ad74', '#967048');
    const caneBack = back + .037;
    for (const edge of [left + .012, right - .026]) {
      box(edge, edge + .014, back + .013, caneBack, 0, 54, cane);
      box(edge, edge + .014, front - .038, front - .012, 0, 69, cane);
    }

    const backrest = (width, bottom, shoulder, top, color) => surface([
      [x-width,caneBack,bottom], [x+width,caneBack,bottom], [x+width,caneBack,shoulder],
      [x+width*.83,caneBack,top-5], [x+width*.56,caneBack,top], [x-width*.56,caneBack,top],
      [x-width*.83,caneBack,top-5], [x-width,caneBack,shoulder]
    ], color);
    backrest(.054, 44, 97, 112, '#956840');
    backrest(.051, 47, 96, 110, '#d5a26b');
    backrest(.043, 52, 94, 104, '#ac7950');
    for (let offset = -.039; offset <= .04; offset += .006) {
      const top = 103 - Math.max(0, Math.abs(offset) - .025) * 530;
      surface([[x+offset,caneBack,54], [x+offset,caneBack,top]], null, '#e8bb80');
    }
    for (let z = 55; z <= 99; z += 4) {
      const half = z > 94 ? .038 : .041;
      surface([[x-half,caneBack,z], [x+half,caneBack,z]], null, '#f4c990b8');
    }

    box(left + .013, right - .013, caneBack, front - .01, 37, 46, cane);
    box(left + .016, right - .016, caneBack + .013, front - .012, 45, 55, linen);
    surface([[left+.023,front-.012,51], [right-.023,front-.012,51]], null, '#fff1d6');
    for (const edge of [left, right - .015]) {
      box(edge, edge + .015, caneBack - .006, front - .005, 66, 73, cane);
    }
  }

  function fabricStool({ box, cylinder, surface }, { x, back, front }) {
    const center = (back + front) / 2;
    const blue = fabric('#668597', '#a3bfcc', '#5d7a90');
    const piping = { colors: ['#9ebac6', '#acc8d0', '#819eaf'] };
    for (const depth of [center - .050, center + .032]) {
      for (const edge of [x - .031, x + .020]) {
        box(edge, edge + .011, depth, depth + .02, 0, 17, oak);
      }
    }
    cylinder(x, center, .043, .073, 12, 16, oakLight);
    cylinder(x, center, .051, .087, 15, 39, blue, .9);
    cylinder(x, center, .051, .087, 38, 43, piping);
    cylinder(x, center, .048, .082, 42, 47, blue, 1.04);
    const seam = Array.from({ length: 25 }, (_, index) => {
      const angle = index * Math.PI / 12;
      return [x + Math.cos(angle) * .044, center + Math.sin(angle) * .075, 47.15];
    });
    surface(seam, null, '#d3e3e6a1');
  }

  const clinicSteel = { colors: ['#8b9ca0', '#d3dedc', '#73858a'] };
  const clinicRubber = { colors: ['#555b67', '#78808b', '#414752'] };
  const clinicWhite = { colors: ['#e8e5d9', '#fffaf0', '#c7ccc4'] };
  const clinicBlue = fabric('#6b9da9', '#afd1d9', '#547f91');
  const clinicMint = fabric('#79a999', '#b6d6bf', '#608b7f');
  const clinicLilac = { colors: ['#a79ab9', '#d5c7e0', '#827792'] };

  function clinicExamTable({ box, surface }, { left, right, back, front }) {
    for (const depth of [back + .017, front - .036]) {
      for (const edge of [left + .024, right - .042]) {
        box(edge - .002, edge + .02, depth - .003, depth + .022, 0, 5, clinicRubber);
        box(edge, edge + .018, depth, depth + .019, 4, 57, clinicSteel);
      }
    }
    box(left + .024, right - .024, front - .039, front - .02, 17, 23, clinicSteel);
    box(left, right, back, front, 50, 63, clinicWhite);
    box(left + .005, right - .005, back + .005, front - .005, 62, 75, clinicBlue);
    box(left + .018, right - .041, back + .018, front - .018, 75, 77, clinicWhite);
    box(left + .025, left + .084, back + .024, front - .025, 77, 85, clinicBlue);
    surface([[left+.012,front-.005,71], [right-.01,front-.005,71]], null, '#cde7e7');
    surface([[left+.032,front-.025,82], [left+.076,front-.025,82]], null, '#d1e9ed');
  }

  function clinicSwivelStool({ box, cylinder, disc }, { x, back, front }) {
    const center = (back + front) / 2;
    for (const depth of [back + .014, front - .037]) {
      for (const side of [x - .04, x + .027]) {
        box(side, side + .013, depth, depth + .022, 0, 10, clinicRubber);
      }
    }
    box(x - .043, x + .043, center - .012, center + .013, 7, 12, clinicSteel);
    for (const side of [x - .035, x + .029]) box(side, side + .006, back + .028, front - .025, 8, 13, clinicSteel);
    cylinder(x, center, .014, .021, 10, 18, clinicSteel);
    cylinder(x, center, .008, .012, 17, 45, clinicSteel);
    box(x + .011, x + .031, center + .007, center + .015, 39, 43, clinicRubber);
    cylinder(x, center, .047, .067, 43, 54, clinicMint, .92);
    disc(x, center, .038, .055, 54, '#c9e1ca');
  }

  function clinicSink({ box, disc, cylinder, surface }, { x, left, right, back, front }) {
    const center = (back + front) / 2;
    const cabinet = wood('#d3c3a4', '#f1e6c8', '#ae9e85');
    box(left + .011, right - .011, back + .009, front - .009, 0, 11, clinicSteel);
    box(left + .004, right - .004, back + .004, front - .004, 8, 79, cabinet);
    for (const [start, end] of [[left + .012, x - .004], [x + .004, right - .012]]) {
      box(start, end, front - .009, front - .002, 16, 69, clinicWhite);
      box(end - .014, end - .006, front - .003, front, 43, 54, clinicSteel);
    }
    box(left, right, back, front, 77, 85, clinicWhite);
    box(left, right, back, back + .013, 83, 96, clinicWhite);
    disc(x, center + .008, .046, .042, 85, '#90a4a7');
    disc(x, center + .008, .039, .035, 85, '#bdd4d4');
    disc(x, center + .016, .009, .010, 85, '#758e94');
    cylinder(x, back + .026, .009, .009, 85, 105, clinicSteel);
    box(x - .006, x + .006, back + .026, center - .002, 102, 108, clinicSteel);
    surface([[x+.003,back+.028,108], [x+.003,center-.005,108]], null, '#f0f5f1');
    const soap = { colors: ['#d79587', '#efb8a1', '#b47570'] };
    cylinder(right - .023, back + .041, .009, .013, 85, 102, soap);
    box(right - .026, right - .017, back + .034, back + .049, 101, 108, clinicWhite);
  }

  function clinicSupplyCart({ box, cylinder, surface }, { x, left, right, back, front }) {
    for (const y of [back + .012, front - .027]) {
      for (const edge of [left + .012, right - .024]) box(edge, edge + .012, y, y + .018, 0, 11, clinicRubber);
    }
    for (const edge of [left + .008, right - .019]) {
      box(edge, edge + .011, back + .011, back + .026, 8, 87, clinicSteel);
    }
    for (const z of [21, 47, 74]) {
      box(left, right, back, front, z, z + 6, clinicMint);
      surface([[left+.008,front,z+4], [right-.008,front,z+4]], null, '#deeee1');
    }
    for (const edge of [left + .008, right - .019]) {
      box(edge, edge + .011, front - .026, front - .011, 8, 84, clinicSteel);
    }
    box(left + .018, x - .004, back + .018, back + .057, 80, 91, clinicWhite);
    surface([[left+.019,back+.057,85], [x-.006,back+.057,85]], null, '#9baea9');
    cylinder(x + .019, back + .039, .010, .013, 80, 96, clinicLilac);
    cylinder(x + .041, back + .052, .009, .012, 80, 92, clinicWhite);
    box(right - .011, right, back + .02, front - .02, 88, 94, clinicSteel);
  }

  function clinicPrivacyScreen({ box, surface }, { left, right, back, front }) {
    const span = (right - left - .022) / 3;
    const rails = [left + .011, left + .011 + span, right - .011 - span, right - .011];
    const depths = [front - .042, back + .034, front - .042, back + .034];
    const panels = ['#cdbce2', '#baa9d1', '#cdbce2'];
    for (const edge of [rails[0], rails[3]]) {
      box(edge - .006, edge + .006, back + .008, front - .008, 7, 13, clinicSteel);
      box(edge - .008, edge + .008, back + .01, back + .029, 0, 9, clinicRubber);
      box(edge - .008, edge + .008, front - .029, front - .01, 0, 9, clinicRubber);
    }
    panels.forEach((color, i) => {
      const x0 = rails[i], x1 = rails[i + 1], d0 = depths[i], d1 = depths[i + 1];
      surface([[x0,d0,25], [x1,d1,25], [x1,d1,147], [x0,d0,147]], color, '#81758f');
      surface([[x0,d0,35], [x1,d1,35]], null, '#f2e6f5');
      surface([[x0,d0,132], [x1,d1,132]], null, '#f2e6f5');
      for (const offset of [.25, .50, .75]) {
        const x = x0 + (x1 - x0) * offset;
        const y = d0 + (d1 - d0) * offset;
        surface([[x,y,38], [x,y,129]], null, '#8975a54f');
      }
    });
    rails.forEach((x, i) => box(x - .004, x + .004, depths[i] - .004, depths[i] + .004, 10, 151, clinicSteel));
  }

  function clinicDoctorDesk({ box, surface }, { x, left, right, back, front }) {
    const maple = wood('#cfb190', '#f3dbab', '#ae8d72');
    const pedestal = right - .071;
    for (const depth of [back + .014, front - .032]) {
      box(left + .01, left + .023, depth, depth + .019, 0, 5, clinicRubber);
      box(left + .011, left + .022, depth + .002, depth + .017, 4, 77, clinicSteel);
    }
    box(left + .02, pedestal, back + .018, back + .038, 40, 72, clinicWhite);
    box(pedestal + .006, right - .01, back + .023, front - .024, 0, 11, clinicSteel);
    box(pedestal, right - .006, back + .016, front - .011, 8, 75, maple);
    for (const bottom of [16, 43]) {
      box(pedestal + .006, right - .012, front - .022, front - .007, bottom, bottom + 23, clinicWhite);
      surface([[pedestal+.022,front-.007,bottom+13], [right-.023,front-.007,bottom+13]], null, '#667b7c');
    }
    box(left, right, back, front, 73, 83, maple);
    surface([[left+.008,front,81], [right-.007,front,81]], null, '#f8e5c1');

    const dark = { colors: ['#435e67', '#738e96', '#314a54'] };
    const monitor = x - .043;
    const screen = back + .059;
    box(monitor - .022, monitor + .022, back + .031, back + .077, 83, 88, dark);
    box(monitor - .006, monitor + .006, back + .044, screen, 87, 102, clinicSteel);
    box(monitor - .040, monitor + .040, back + .047, screen, 96, 136, dark);
    surface([[monitor-.034,screen,102], [monitor+.034,screen,102],
      [monitor+.034,screen,130], [monitor-.034,screen,130]], '#c3dbd9');
    surface([[monitor-.027,screen,123], [monitor+.024,screen,123]], null, '#6b9e9d');
    surface([[monitor-.027,screen,115], [monitor+.007,screen,115]], null, '#91b4b1');
    box(monitor - .029, monitor + .025, front - .069, front - .044, 83, 86, clinicWhite);
    box(x + .012, x + .024, front - .063, front - .046, 83, 87, clinicWhite);

    const board = { colors: ['#a484a6', '#c8b0cd', '#896f8b'] };
    box(x + .039, right - .014, front - .103, front - .026, 83, 86, board);
    box(x + .044, right - .02, front - .095, front - .034, 86, 88, clinicWhite);
    box(x + .053, right - .027, front - .099, front - .089, 88, 91, clinicSteel);
    for (const depth of [front - .073, front - .058, front - .045]) {
      surface([[x+.05,depth,88], [right-.027,depth,88]], null, '#a9bfb8');
    }
  }

  function clinicPatientChair({ box, surface }, { x, left, right, back, front }) {
    const cushion = fabric('#d3a295', '#ebc0a8', '#b98077');
    const rear = back + .025;
    for (const side of [left + .008, right - .023]) {
      box(side, side + .014, rear - .002, rear + .017, 0, 5, clinicRubber);
      box(side + .002, side + .013, rear, rear + .014, 4, 103, clinicSteel);
      box(side, side + .014, front - .026, front - .007, 0, 5, clinicRubber);
      box(side + .002, side + .013, front - .024, front - .009, 4, 50, clinicSteel);
      box(side + .002, side + .013, rear + .007, front - .009, 33, 40, clinicSteel);
    }
    box(left + .003, right - .003, rear + .011, front - .004, 44, 50, clinicSteel);
    box(left + .005, right - .005, rear + .013, front - .008, 49, 59, cushion);
    const panel = rear + .018;
    surface([[left+.003,panel,65], [right-.003,panel,65], [right-.003,panel,101],
      [right-.012,panel,109], [left+.012,panel,109], [left+.003,panel,101]], '#d6a396', '#855f5b');
    surface([[left+.011,panel,76], [left+.011,panel,99], [left+.018,panel,103],
      [right-.018,panel,103], [right-.011,panel,99], [right-.011,panel,76]], null, '#f3cbb7');
    surface([[left+.012,front-.008,55], [x,front-.008,54], [right-.012,front-.008,55]], null, '#f3cbb7');
  }

  function plant({ box, cylinder, disc, sprite, surface }, {x, back, front}, design) {
    const center = (back + front) / 2;
    const { radius, potDepth, potHeight, palette, crop, leafWidth, height,
      taper = .76, stem = .5, leafBottom = potHeight - 1, rim = palette } = design;
    if (design.rectangular) {
      const left = x - radius;
      const right = x + radius;
      const near = center + potDepth;
      const far = center - potDepth;
      box(left + .005, right - .005, far + .006, near - .006, 0, potHeight - 5, palette);
      box(left, right, far, near, potHeight - 6, potHeight, rim);
      surface([[left+.006,far+.009,potHeight], [right-.006,far+.009,potHeight],
        [right-.006,near-.009,potHeight], [left+.006,near-.009,potHeight]], '#73513c');
    } else {
      cylinder(x, center, radius, potDepth, 0, potHeight - 4, palette, taper);
      cylinder(x, center, radius + .003, potDepth + .003, potHeight - 8, potHeight, rim);
      disc(x, center, radius * .84, potDepth * .79, potHeight, '#73513c');
    }
    sprite(crop, x - leafWidth * stem, x + leafWidth * (1 - stem), center, leafBottom, height);
  }

  function planterModel(design) {
    const { crop, potHeight, height, radius, potDepth, stem = .5, root = 1 } = design;
    const foliageHeight = (height - potHeight + 1) / root;
    const leafWidth = foliageHeight * crop[2] / crop[3] / roomPerspective.floorWidth;
    const footprint = { width: 2 * (radius + .003), depth: 2 * (potDepth + .003) };
    const width = Math.max(footprint.width, 2 * leafWidth * Math.max(stem, 1 - stem));
    const plantDesign = { ...design, leafWidth, leafBottom: height - foliageHeight };
    return { width, depth: footprint.depth, height, footprint, usesImage: true,
      paint: (painter, point) => plant(painter, point, plantDesign) };
  }

  function petModel(item) {
    const [left, top, right, bottom] = item.imageBounds;
    const height = item.height ?? 75;
    const width = (right - left) / (bottom - top) * height / roomPerspective.floorWidth;
    return {
      height, width, depth: .056, usesImage: true, pet: true,
      paint({sprite}, { back, front, left: x0, right: x1, elevation }) {
        sprite([left, top, right - left, bottom - top], x0, x1, (back + front) / 2, elevation, elevation + height);
      }
    };
  }

  const rugRectangle = [[-1,-.84], [1,-.84], [1,.84], [-1,.84]];
  const rugEllipse = Array.from({ length: 72 }, (_, index) => {
    const angle = index * Math.PI / 36;
    return [Math.cos(angle), Math.sin(angle)];
  });
  const rugFlower = rugEllipse.map(([u, v], index) => {
    const radius = .86 + .14 * Math.cos(index * Math.PI / 6);
    return [u * radius, v * radius];
  });

  function rugModel({ width, depth, outline, binding, pile, decorate }) {
    const height = 1.6;
    return {
      width, depth, height, rug: true,
      paint({ surface, weave }, { x, back, front }) {
        const center = (back + front) / 2;
        const point = (u, v, elevation = height) => [x + u * width / 2, center + v * depth / 2, elevation];
        const contour = (scale, elevation, shift = 0) =>
          outline.map(([u, v]) => point(u * scale, v * scale + shift, elevation));
        const patch = (points, color) => surface(points.map(coordinate => point(...coordinate)), color);
        const thread = (points, color) => surface(points.map(coordinate => point(...coordinate)), null, color);
        const band = (scale, color) => surface(contour(scale), color);

        surface(contour(1.018, 0, .018), '#523d3432');
        surface(contour(1, 0), '#50373776');
        band(1, binding);
        band(.94, pile);
        decorate({ band, patch, thread });
        weave(contour(.97), [point(-1,-1), point(1,-1), point(1,1), point(-1,1)]);
      }
    };
  }

  function terracottaChecks({ patch, thread }) {
    const checks = ['#f5d4ab', '#dfa27e', '#bf725b'];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const left = -.89 + col * 1.78 / 9;
        const right = -.89 + (col + 1) * 1.78 / 9;
        const back = -.72 + row * 1.44 / 5;
        const front = -.72 + (row + 1) * 1.44 / 5;
        patch([[left,back], [right,back], [right,front], [left,front]], checks[row % 2 + col % 2]);
      }
    }
    thread([[-.91,-.75], [.91,-.75], [.91,.75], [-.91,.75], [-.91,-.75]], '#f1c19b');
    for (const side of [-1, 1]) {
      for (let i = 0; i < 39; i++) {
        const u = -.96 + i * .05;
        const variation = i % 3;
        const tip = [u + (variation - 1) * .007, side * (.96 + variation * .015), .5];
        thread([[u, side * .83], tip], variation === 0 ? '#d2a980' : '#f0cfad');
      }
    }
  }

  function juteBraids({ band }) {
    const fibers = ['#cdaa74', '#dfbd87', '#c3a06a', '#e4c48e', '#cea974'];
    for (let i = 18; i > 0; i--) band(.93 * i / 18, fibers[i % fibers.length]);
    band(.085, '#eed4a1');
  }

  function lavenderStitches({ band, thread }) {
    band(.87, '#bda7d5');
    band(.77, '#ded0ec');
    for (let i = 0; i < rugEllipse.length; i += 3) {
      const [u, v] = rugEllipse[i];
      const [nextU, nextV] = rugEllipse[(i + 1) % rugEllipse.length];
      thread([[u*.83,v*.83], [nextU*.83,nextV*.83]], '#f5ebf4');
    }
  }

  function apricotPetals({ band, patch, thread }) {
    band(.88, '#f3aa91');
    for (let i = 0; i < rugEllipse.length; i += 12) {
      const [u, v] = rugEllipse[i];
      thread([[u*.42,v*.42], [u*.67,v*.67]], '#ffc5a9');
    }
    patch(rugEllipse.map(([u, v]) => [u*.32,v*.32]), '#ce8f59');
    patch(rugEllipse.map(([u, v]) => [u*.26,v*.26]), '#ffe0a1');
  }

  const rubber = { radius: .038, potDepth: .056, potHeight: 51, palette: { colors: ['#bd764d', '#e6a274', '#a55d43'] },
    crop: [258, 25, 704, 865], leafWidth: .106, height: 173 };
  const jade = { radius: .027, potDepth: .040, potHeight: 32, palette: { colors: ['#c8dae0', '#e9ecdc', '#a6c4cd'] },
    crop: [148, 92, 976, 624], leafWidth: .076, height: 79 };

  function lampOval(ctx, x, y, rx, ry, fill, outline) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }

  function woodenLampMount(ctx, wallSlope) {
    ctx.save();
    ctx.transform(1, wallSlope, 0, 1, 0, 0);
    lampOval(ctx, -1, 3, 8.3, 19.5, '#50362336');
    lampOval(ctx, 1.7, 0, 7.7, 18.5, '#9c683f', '#614232');
    lampOval(ctx, 2, -.5, 5.7, 16, '#c48f59');
    ctx.beginPath();
    ctx.moveTo(1, -14);
    ctx.bezierCurveTo(-2, -8, 2, 7, .3, 12);
    ctx.moveTo(4.3, -11);
    ctx.bezierCurveTo(2.5, -5, 6, 7, 3.8, 13);
    ctx.strokeStyle = '#89583660';
    ctx.lineWidth = .8;
    ctx.stroke();
    lampOval(ctx, 2.3, -12, 1.35, 1.35, '#f6d08b', '#89603c');
    lampOval(ctx, 2.3, 12, 1.35, 1.35, '#f6d08b', '#89603c');
    ctx.restore();
  }

  function brassLampArm(ctx, arm) {
    ctx.lineCap = 'round';
    ctx.lineWidth = 5.2;
    ctx.strokeStyle = '#6c4834';
    ctx.stroke(arm);
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#bf8a54';
    ctx.stroke(arm);
    ctx.save();
    ctx.translate(0, -.65);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#f2cc8b';
    ctx.stroke(arm);
    ctx.restore();
  }

  function curvedLampArm(ctx) {
    const arm = new Path2D();
    arm.moveTo(4, 4);
    arm.bezierCurveTo(12, 4, 14, 15, 25, 15);
    arm.quadraticCurveTo(39, 15, 39, -2);
    brassLampArm(ctx, arm);
  }

  function wallSconce(ctx, wallSlope) {
    woodenLampMount(ctx, wallSlope);
    curvedLampArm(ctx);
    ctx.translate(39, 0);
    ctx.lineWidth = 1;
    lampOval(ctx, 0, -2, 5.8, 3.3, '#c28e50', '#855936');
    lampOval(ctx, 0, -3, 4.7, 2.9, '#fff0bc');

    const shade = new Path2D();
    shade.moveTo(-12.8, -38.5);
    shade.quadraticCurveTo(0, -42, 12.8, -38.5);
    shade.quadraticCurveTo(15.4, -21, 22, -7.4);
    shade.bezierCurveTo(22, .1, -22, .1, -22, -7.4);
    shade.quadraticCurveTo(-15.4, -21, -12.8, -38.5);
    shade.closePath();
    const linen = ctx.createLinearGradient(-22, -14, 22, -16);
    linen.addColorStop(0, '#d4a679');
    linen.addColorStop(.27, '#f4d9ac');
    linen.addColorStop(.49, '#fff1cd');
    linen.addColorStop(.74, '#ecd1a7');
    linen.addColorStop(1, '#bd895f');
    ctx.fillStyle = linen;
    ctx.fill(shade);

    ctx.save();
    ctx.clip(shade);
    for (let y = -36; y < -4; y += 2.4) {
      ctx.beginPath();
      ctx.moveTo(-23, y);
      ctx.quadraticCurveTo(0, y + 3, 23, y);
      ctx.strokeStyle = '#fff8e064';
      ctx.lineWidth = .45;
      ctx.stroke();
    }
    for (const place of [-.75, -.45, -.15, .15, .45, .75]) {
      ctx.beginPath();
      ctx.moveTo(13 * place, -40);
      ctx.quadraticCurveTo(16 * place, -23, 23 * place, -2);
      ctx.strokeStyle = '#87603e40';
      ctx.lineWidth = .85;
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#785337';
    ctx.stroke(shade);
    ctx.beginPath();
    ctx.moveTo(-21, -8);
    ctx.bezierCurveTo(-14, -2.2, 14, -2.2, 21, -8);
    ctx.strokeStyle = '#fdf0c3';
    ctx.stroke();
    lampOval(ctx, 0, -38.6, 12.4, 2.25, '#fae4b7', '#b07b54');
  }

  function opalSconce(ctx, wallSlope) {
    woodenLampMount(ctx, wallSlope);
    curvedLampArm(ctx);
    ctx.translate(39, 0);
    ctx.lineWidth = 1.15;
    lampOval(ctx, 0, -3, 8.1, 4.8, '#a8784e', '#6c4936');
    const opal = ctx.createRadialGradient(-6, -29, 2, 1, -21, 22);
    opal.addColorStop(0, '#fffef3');
    opal.addColorStop(.53, '#fff2d1');
    opal.addColorStop(.82, '#eacfa9');
    opal.addColorStop(1, '#c4a48e');
    lampOval(ctx, 0, -22, 17.8, 18.6, opal, '#967254');
    lampOval(ctx, -5.8, -31, 6.4, 3.2, '#fffdf1b8');
    ctx.beginPath();
    ctx.ellipse(0, -22, 15.9, 16.7, 0, .47, 1.84);
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = '#d0aaa58c';
    ctx.stroke();
    lampOval(ctx, 0, -4.5, 8.4, 1.55, '#e1b877', '#9a693e');
  }

  function amberSconce(ctx, wallSlope) {
    ctx.save();
    ctx.transform(1, wallSlope, 0, 1, 0, 0);
    lampOval(ctx, -.7, 3, 7.3, 18, '#432b2336');
    lampOval(ctx, 1.5, 0, 7, 17.6, '#80563f', '#51382f');
    lampOval(ctx, 2.3, 0, 4.8, 14.6, '#ac7a51', '#dda065');
    lampOval(ctx, 2.3, 9.3, 1.35, 1.35, '#f0c997');
    ctx.restore();

    const hook = new Path2D();
    hook.moveTo(5, -4);
    hook.bezierCurveTo(13, -13, 15, -37, 27, -39);
    hook.quadraticCurveTo(38, -42, 39, -32);
    brassLampArm(ctx, hook);
    ctx.translate(39, 0);
    ctx.lineWidth = 1.15;
    lampOval(ctx, 0, -30, 3.8, 4.4, '#b07b4c', '#644333');

    const glass = new Path2D('M -16 -18 Q 0 -22 16 -18 L 14 9 Q 0 14 -14 9 Z');
    const amber = ctx.createLinearGradient(-16, 0, 16, 0);
    amber.addColorStop(0, '#ab653d');
    amber.addColorStop(.28, '#ebad5d');
    amber.addColorStop(.54, '#ffcf7a');
    amber.addColorStop(.79, '#efa75c');
    amber.addColorStop(1, '#aa613b');
    ctx.fillStyle = amber;
    ctx.strokeStyle = '#674333';
    ctx.fill(glass);
    ctx.stroke(glass);
    const flame = ctx.createRadialGradient(0, 1, .4, 0, 1, 11);
    flame.addColorStop(0, '#fffaad');
    flame.addColorStop(.42, '#ffe891');
    flame.addColorStop(1, '#ffd58200');
    lampOval(ctx, 0, 1, 12, 11, flame);
    ctx.beginPath();
    ctx.moveTo(-8, -17);
    ctx.lineTo(-7, 10);
    ctx.moveTo(8, -17);
    ctx.lineTo(7, 10);
    ctx.strokeStyle = '#855333';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-11, -15);
    ctx.lineTo(-10, 7);
    ctx.moveTo(11, -15);
    ctx.lineTo(10, 7);
    ctx.strokeStyle = '#ffedb790';
    ctx.stroke();

    const cap = new Path2D('M -18 -19 Q -14 -22 -11 -27 Q 0 -30 11 -27 Q 14 -22 18 -19 Q 0 -15 -18 -19 Z');
    ctx.fillStyle = '#946040';
    ctx.strokeStyle = '#59392e';
    ctx.fill(cap);
    ctx.stroke(cap);
    ctx.beginPath();
    ctx.moveTo(-14, -20.5);
    ctx.quadraticCurveTo(0, -18.5, 14, -20.5);
    ctx.strokeStyle = '#ddaa6b';
    ctx.stroke();
    lampOval(ctx, 0, 13.5, 3.2, 2.8, '#bc8551', '#674333');
    lampOval(ctx, 0, 10.3, 14.2, 3.1, '#97623f', '#674333');
    lampOval(ctx, 0, 9.8, 12.3, 1.2, '#e5b574');
  }

  function sageSconce(ctx, wallSlope) {
    woodenLampMount(ctx, wallSlope);
    const neck = new Path2D();
    neck.moveTo(5, -4);
    neck.bezierCurveTo(16, -11, 15, -38, 30, -38);
    neck.quadraticCurveTo(40, -38, 40, -28);
    brassLampArm(ctx, neck);
    ctx.translate(40, 0);
    ctx.lineWidth = 1.15;
    lampOval(ctx, 0, -28, 6.2, 4.1, '#ba8a58', '#6c5039');

    const dome = new Path2D('M -23 -8 C -21 -20 -13 -30 -4 -31 L 4 -31 C 13 -30 21 -20 23 -8 Q 0 1.5 -23 -8 Z');
    const enamel = ctx.createLinearGradient(-21, -28, 22, -5);
    enamel.addColorStop(0, '#899b7b');
    enamel.addColorStop(.32, '#c1cda9');
    enamel.addColorStop(.6, '#a0b392');
    enamel.addColorStop(1, '#667e67');
    ctx.fillStyle = enamel;
    ctx.strokeStyle = '#4d6051';
    ctx.fill(dome);
    ctx.stroke(dome);
    ctx.beginPath();
    ctx.moveTo(-17, -13);
    ctx.quadraticCurveTo(-13, -26, -5, -27);
    ctx.strokeStyle = '#edf1cf95';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    lampOval(ctx, 0, -7.2, 22.5, 4.7, '#89a386', '#516859');
    lampOval(ctx, 0, -7.05, 19.1, 2.85, '#e3c393');
    lampOval(ctx, 0, -6.1, 6.2, 2.25, '#fff4be');
  }

  const wallLamp = { width: .079, depth: .212, height: 70, baseOffset: 24 };
  const wallLamps = Object.fromEntries([
    ['wall-lamp', wallSconce],
    ['opal-lamp', opalSconce, ['#fff5d8dd', '#ffe9be70', '#ffe2af00']],
    ['amber-lantern', amberSconce, ['#ffdd9cdd', '#ffb76478', '#ff9d4800']],
    ['sage-lamp', sageSconce, ['#fff0bde4', '#ffdd9a6e', '#ffc97400']],
  ].flatMap(([id, paint, glow]) => ['left', 'right'].map((wall, side) => [
    `${wall}-${id}`, { ...wallLamp, paint, lamp: { side, glow } }
  ])));

  return {
    ...wallLamps,
    'lavender-bed': {
      width: .216, depth: .355, height: 102, squareShadow: true, paint: lavenderBed,
      perch: { elevation: 54, radiusX: .106, radiusDepth: .0995, depthOffset: .1085 },
    },
    'low-bookcase': { width: .22, depth: .125, height: 107, squareShadow: true, paint: bookcase },
    'mint-sofa': { width: .233, depth: .187, height: 99, squareShadow: true, paint: sofa },
    'round-side-table': {
      width: .138, depth: .208, height: 79, shadow: { width: .096, depth: .142 }, paint: table,
      perch: { elevation: 79, radiusX: .069, radiusDepth: .104, depthOffset: .104, ellipse: true },
    },
    'cream-dresser': { width: .168, depth: .118, height: 115, squareShadow: true, paint: dresser },
    'low-tv-console': { width: .214, depth: .123, height: 121, squareShadow: true, paint: tvConsole },
    'rattan-chair': { width: .118, depth: .155, height: 112, shadow: { width: .087, depth: .115 }, paint: rattanChair },
    'blue-fabric-stool': {
      width: .104, depth: .176, height: 48, shadow: { width: .079, depth: .123 }, paint: fabricStool,
      perch: { elevation: 47, radiusX: .048, radiusDepth: .082, depthOffset: .088, ellipse: true },
    },
    'clinic-exam-table': { width: .248, depth: .148, height: 85, paint: clinicExamTable },
    'clinic-swivel-stool': { width: .099, depth: .149, height: 54, paint: clinicSwivelStool },
    'clinic-sink': { width: .168, depth: .128, height: 109, squareShadow: true, paint: clinicSink },
    'clinic-supply-cart': { width: .122, depth: .124, height: 97, paint: clinicSupplyCart },
    'clinic-privacy-screen': { width: .194, depth: .118, height: 152, paint: clinicPrivacyScreen },
    'clinic-doctor-desk': { width: .234, depth: .171, height: 137, paint: clinicDoctorDesk },
    'clinic-patient-chair': { width: .106, depth: .136, height: 110, paint: clinicPatientChair },
    'rubber-plant': { width: rubber.leafWidth, depth: .125, height: rubber.height, usesImage: true,
      footprint: { width: .082, depth: .118 }, paint: (painter, point) => plant(painter, point, rubber) },
    'jade-plant': { width: jade.leafWidth, depth: .09, height: jade.height, usesImage: true,
      footprint: { width: .06, depth: .086 }, paint: (painter, point) => plant(painter, point, jade) },
    'monstera': planterModel({
      radius: .039, potDepth: .053, potHeight: 46, height: 149, taper: .73,
      palette: { colors: ['#bd8059', '#e6a273', '#a56648'] }, rim: { colors: ['#d39165', '#efb385', '#bb7956'] },
      stem: .481, root: .931, crop: [73, 13, 1391, 999],
    }),
    'snake-plant': planterModel({
      radius: .032, potDepth: .046, potHeight: 53, height: 173, taper: .92,
      palette: { colors: ['#c6c6a8', '#e1dbc2', '#a8af97'] }, rim: { colors: ['#d8d8b7', '#f0ebd0', '#b8bda5'] },
      stem: .468, crop: [82, 31, 859, 1457],
    }),
    'bunny-cactus': planterModel({
      radius: .029, potDepth: .041, potHeight: 29, height: 95, taper: .66,
      palette: { colors: ['#d9a952', '#f1cc75', '#be8b38'] }, rim: { colors: ['#e6b85d', '#f8dc96', '#cfa14d'] },
      stem: .498, root: .999, crop: [94, 46, 959, 1199],
    }),
    'pink-geranium': planterModel({
      radius: .038, potDepth: .052, potHeight: 39, height: 126, taper: .81,
      palette: { colors: ['#dc9eaa', '#f2c2c7', '#bb7e92'] }, rim: { colors: ['#edb4bc', '#f9d4d2', '#ca8799'] },
      stem: .485, root: .999, crop: [18, 14, 1267, 1123],
    }),
    'lavender': planterModel({
      radius: .032, potDepth: .046, potHeight: 43, height: 147, taper: .89,
      palette: { colors: ['#a69bbb', '#c5b9d6', '#8b7ca3'] }, rim: { colors: ['#bcb0d2', '#d4cbe7', '#9c8db5'] },
      stem: .476, root: .999, crop: [223, 36, 830, 1153],
    }),
    'pine-bonsai': planterModel({
      radius: .056, potDepth: .057, potHeight: 23, height: 112, rectangular: true,
      palette: { colors: ['#718e92', '#9db7b9', '#567176'] }, rim: { colors: ['#89a4a8', '#b3ccca', '#647f83'] },
      stem: .438, root: .999, crop: [72, 29, 1260, 1078],
    }),
    ...Object.fromEntries(labCatalog.pet.items.map(item => [item.id, petModel(item)])),
    'blossom-frame': {
      width: .089, height: 85, usesImage: true, crop: [283, 256, 305, 305],
      frame: { rim: '#aa6d46', light: '#e0aa74', edge: '#6e462e', mat: '#fff0da' },
    },
    'aurora-frame': {
      width: .112, height: 58, usesImage: true, crop: [0, 35, 1774, 823],
      frame: { rim: '#625379', light: '#a492b9', edge: '#3d314f', mat: '#e7dff4' },
    },
    'jellyfish-frame': {
      width: .083, height: 96, usesImage: true, crop: [875, 130, 627, 749],
      frame: { rim: '#48818b', light: '#8fc4c8', edge: '#295661', mat: '#dcecf0' },
    },
    'cloud-whale-frame': {
      width: .112, height: 92, usesImage: true, crop: [0, 0, 1402, 1122],
      frame: { rim: '#4d7a87', light: '#9cc8c9', edge: '#2b4e59', mat: '#e4f4ee' },
    },
    'mushroom-garden-frame': {
      width: .102, height: 143, usesImage: true, crop: [0, 0, 1024, 1536],
      frame: { rim: '#6f7850', light: '#b3b987', edge: '#424c36', mat: '#eee8cf' },
    },
    'potato-king-frame': {
      width: .089, height: 100, usesImage: true, crop: [0, 0, 1122, 1402],
      frame: { rim: '#ae7d36', light: '#eac070', edge: '#66442c', mat: '#fff1d5' },
    },
    'box-cat-frame': {
      width: .103, height: 65, usesImage: true, crop: [0, 0, 1536, 1024],
      frame: { rim: '#ad6749', light: '#e4a47b', edge: '#704433', mat: '#f8e0ba' },
    },
    'office-duck-frame': {
      width: .062, height: 61, usesImage: true, crop: [0, 0, 1254, 1254],
      frame: { rim: '#4b7772', light: '#97c5ab', edge: '#2b4d50', mat: '#e4f0df' },
    },
    'moon-rabbit-frame': {
      width: .055, height: 51, usesImage: true, crop: [0, 0, 1254, 1254],
      frame: { rim: '#79658d', light: '#cbb2de', edge: '#4b395c', mat: '#f2e6f3' },
    },
    'sunset-lighthouse-frame': {
      width: .108, height: 60, usesImage: true, crop: [0, 0, 1774, 887],
      frame: { rim: '#856253', light: '#d3a18a', edge: '#553d35', mat: '#fff0e4' },
    },
    'strawberry-cake-frame': {
      width: .066, height: 72, usesImage: true, crop: [0, 0, 1122, 1402],
      frame: { rim: '#a76f81', light: '#e0afbc', edge: '#714c60', mat: '#fff3e6' },
    },
    'space-hamster-frame': {
      width: .059, height: 57, usesImage: true, crop: [0, 0, 1254, 1254],
      frame: { rim: '#585f86', light: '#aab4d5', edge: '#353954', mat: '#eff2ff' },
    },
    'clinic-eye-chart-frame': {
      width: .086, height: 131, usesImage: true, crop: [0, 0, 600, 900],
      frame: { rim: '#618a87', light: '#a5c1af', edge: '#435f61', mat: '#f8f4e7' },
    },
    'clinic-anatomy-frame': {
      width: .107, height: 130, usesImage: true, crop: [0, 0, 700, 900],
      frame: { rim: '#b18b65', light: '#dcc19a', edge: '#785f4f', mat: '#faf1dd' },
    },
    'terracotta-check-rug': rugModel({
      width: .354, depth: .48, outline: rugRectangle, binding: '#9e563e', pile: '#cd865e', decorate: terracottaChecks,
    }),
    'round-jute-rug': rugModel({
      width: .178, depth: .37, outline: rugEllipse, binding: '#91744e', pile: '#bf9a68', decorate: juteBraids,
    }),
    'lavender-oval-rug': rugModel({
      width: .226, depth: .258, outline: rugEllipse, binding: '#8870a2', pile: '#a58ac0', decorate: lavenderStitches,
    }),
    'apricot-flower-rug': rugModel({
      width: .145, depth: .28, outline: rugFlower, binding: '#bb765c', pile: '#da8a73', decorate: apricotPetals,
    }),
  };
})();
