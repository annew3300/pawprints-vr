/* ==========================================================================
 * room.js — the virtual living room (all procedural, no asset files)
 * Returns the meshes plus the "environment data" the cat AI needs:
 * bounds, obstacles, hide spots, sleep spots, food/water, perches.
 * Do not touch BABYLON at top level (it loads asynchronously).
 * ========================================================================== */

export const ROOM = { W: 5.2, D: 4.4, H: 2.6 };

function dyn(scene, w, h, draw) {
  const t = new BABYLON.DynamicTexture('dyn', { width: w, height: h }, scene, true);
  const c = t.getContext(); draw(c, w, h); t.update(); return t;
}
function rng(seed) { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function buildRoom(scene, shadowGen) {
  const B = BABYLON, V3 = B.Vector3, C3 = B.Color3;
  const { W, D, H } = ROOM;
  const meshes = [];
  const mats = {};

  const M = (key, hex, o = {}) => {
    if (mats[key]) return mats[key];
    const m = new B.StandardMaterial(key, scene);
    m.diffuseColor = C3.FromHexString(hex);
    const s = o.spec ?? .04; m.specularColor = new C3(s, s, s);
    if (o.emissive) m.emissiveColor = C3.FromHexString(o.emissive);
    if (o.tex) { m.diffuseTexture = o.tex; m.diffuseColor = new C3(1, 1, 1); }
    return (mats[key] = m);
  };
  const reg = (m, { cast = true, receive = true } = {}) => {
    meshes.push(m); m.isPickable = false; m.receiveShadows = receive;
    if (cast && shadowGen) shadowGen.addShadowCaster(m); return m;
  };
  const box = (name, w, h, d, x, y, z, mat, o) => {
    const m = B.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.position.set(x, y, z); m.material = mat; return reg(m, o);
  };
  const cyl = (name, dia, h, x, y, z, mat, o, tess = 20) => {
    const m = B.MeshBuilder.CreateCylinder(name, { diameter: dia, height: h, tessellation: tess }, scene);
    m.position.set(x, y, z); m.material = mat; return reg(m, o);
  };
  const sphere = (name, dia, x, y, z, mat, o) => {
    const m = B.MeshBuilder.CreateSphere(name, { diameter: dia, segments: 10 }, scene);
    m.position.set(x, y, z); m.material = mat; return reg(m, o);
  };

  /* ---------- floor (wood planks) ---------- */
  const woodTex = dyn(scene, 1024, 1024, (c, w, h) => {
    const r = rng(5); const n = 8, pw = w / n;
    for (let i = 0; i < n; i++) {
      const l = 52 + r() * 10; c.fillStyle = `hsl(28, 48%, ${l}%)`; c.fillRect(i * pw, 0, pw, h);
      c.globalAlpha = .12; c.strokeStyle = '#6b3f1d';
      for (let g = 0; g < 14; g++) { const x = i * pw + r() * pw; c.lineWidth = 1 + r() * 2; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (r() - .5) * 12, h); c.stroke(); }
      c.globalAlpha = 1; c.fillStyle = 'rgba(70,40,15,.55)'; c.fillRect(i * pw, 0, 3, h);
      const j = r() * h; c.fillRect(i * pw, j, pw, 3);
    }
  });
  woodTex.uScale = W; woodTex.vScale = D;
  const floor = B.MeshBuilder.CreateGround('floor', { width: W, height: D }, scene);
  floor.material = M('wood', '#c58b55', { tex: woodTex, spec: .08 });
  reg(floor, { cast: false }); floor.isPickable = true;

  /* ---------- walls / ceiling ---------- */
  const wallMat = M('wall', '#f3dcc3'), trimMat = M('trim', '#fff7ea'), ceilMat = M('ceil', '#fff4e6');
  const T = .1, hx = W / 2, hz = D / 2;
  const wall = (name, w, h, d, x, y, z, mat = wallMat) => box(name, w, h, d, x, y, z, mat, { cast: false });
  wall('wallL', T, H, D + .2, -hx - T / 2, H / 2, 0);
  wall('wallR', T, H, D + .2, hx + T / 2, H / 2, 0);
  wall('wallFront', W + .2, H, T, 0, H / 2, -hz - T / 2);
  // back wall with a window hole
  const wx0 = .15, wx1 = 1.65, wy0 = .85, wy1 = 1.95;
  const seg = (x0, x1, y0, y1, n) => wall(n, x1 - x0, y1 - y0, T, (x0 + x1) / 2, (y0 + y1) / 2, hz + T / 2);
  seg(-hx - .1, wx0, 0, H, 'bwL'); seg(wx1, hx + .1, 0, H, 'bwR'); seg(wx0, wx1, 0, wy0, 'bwB'); seg(wx0, wx1, wy1, H, 'bwT');
  wall('ceiling', W + .2, T, D + .2, 0, H + T / 2, 0, ceilMat);
  // baseboards
  const bb = M('bb', '#fffaf0');
  box('bbL', .03, .09, D, -hx + .015, .045, 0, bb, { cast: false });
  box('bbR', .03, .09, D, hx - .015, .045, 0, bb, { cast: false });
  box('bbF', W, .09, .03, 0, .045, -hz + .015, bb, { cast: false });
  box('bbB', W, .09, .03, 0, .045, hz - .015, bb, { cast: false });

  /* ---------- window: sky, frame, sill, sun patch ---------- */
  const skyTex = dyn(scene, 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fc9f5'); g.addColorStop(.6, '#cfe9fb'); g.addColorStop(1, '#ffe3b8');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  });
  const sky = B.MeshBuilder.CreatePlane('sky', { width: 9, height: 6 }, scene);
  sky.position.set(.9, 1.4, hz + 2.2);
  const skyMat = new B.StandardMaterial('skyMat', scene);
  skyMat.disableLighting = true; skyMat.emissiveTexture = skyTex; skyMat.diffuseColor = C3.Black(); skyMat.specularColor = C3.Black();
  sky.material = skyMat; reg(sky, { cast: false, receive: false });
  const fr = M('frame', '#fffaf0');
  const wcx = (wx0 + wx1) / 2, wcy = (wy0 + wy1) / 2;
  box('frT', wx1 - wx0 + .08, .05, .12, wcx, wy1 + .025, hz, fr, { cast: false });
  box('frB', wx1 - wx0 + .08, .05, .12, wcx, wy0 - .025, hz, fr, { cast: false });
  box('frL', .05, wy1 - wy0, .12, wx0 - .025, wcy, hz, fr, { cast: false });
  box('frR', .05, wy1 - wy0, .12, wx1 + .025, wcy, hz, fr, { cast: false });
  box('frM', .03, wy1 - wy0, .1, wcx, wcy, hz, fr, { cast: false });
  box('frH', wx1 - wx0, .03, .1, wcx, wcy, hz, fr, { cast: false });
  box('sill', 1.6, .04, .3, wcx, wy0 + .02, hz - .15, M('sill', '#fff3df'));   // top y = .87
  // curtains
  const curt = M('curtain', '#f4a6a0');
  box('curL', .22, 1.35, .06, wx0 - .16, 1.3, hz - .06, curt, { cast: false });
  box('curR', .22, 1.35, .06, wx1 + .16, 1.3, hz - .06, curt, { cast: false });
  cyl('curRod', .02, 2.0, wcx, 2.05, hz - .08, M('rod', '#7a5a3a'), { cast: false }, 8).rotation.z = Math.PI / 2;
  // warm sun patch on the floor
  const sunPatch = B.MeshBuilder.CreatePlane('sunPatch', { width: 1.5, height: 1.9 }, scene);
  sunPatch.rotation.x = Math.PI / 2; sunPatch.position.set(wcx - .2, .004, hz - 1.3);
  const sunMat = new B.StandardMaterial('sunMat', scene);
  sunMat.disableLighting = true; sunMat.emissiveColor = new C3(1, .88, .55); sunMat.diffuseColor = C3.Black(); sunMat.specularColor = C3.Black();
  sunMat.alpha = .2; sunMat.backFaceCulling = false; sunPatch.material = sunMat; reg(sunPatch, { cast: false, receive: false });

  /* ---------- rug + coffee table ---------- */
  const rugTex = dyn(scene, 256, 256, (c, w, h) => {
    c.fillStyle = '#8fd0c0'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fff3e2'; c.lineWidth = 8; c.beginPath(); c.arc(128, 128, 104, 0, 7); c.stroke();
    c.strokeStyle = '#f6a6a0'; c.lineWidth = 6; c.beginPath(); c.arc(128, 128, 76, 0, 7); c.stroke();
    c.fillStyle = '#fff3e2';
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; c.beginPath(); c.arc(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46, 7, 0, 7); c.fill(); }
  });
  const rug = cyl('rug', 2.3, .012, -.5, .006, .4, M('rug', '#8fd0c0', { tex: rugTex }), { cast: false }, 40); rug.scaling.z = .75;
  const tableMat = M('tableWood', '#d9a066');
  box('tableTop', 1.0, .05, .6, -.5, .4, .4, tableMat);
  for (const [dx, dz] of [[-.43, -.24], [.43, -.24], [-.43, .24], [.43, .24]]) box('tableLeg', .05, .38, .05, -.5 + dx, .19, .4 + dz, tableMat);

  /* ---------- sofa (left wall) ---------- */
  const sofaMat = M('sofa', '#7fa7d9'), cush = M('cushion', '#9cbde8');
  const sx = -hx + .55;
  box('sofaBase', .9, .26, 1.9, sx, .13 + .0, .4, sofaMat);
  box('sofaSeat1', .72, .13, .88, sx + .06, .325, .4 - .46, cush);
  box('sofaSeat2', .72, .13, .88, sx + .06, .325, .4 + .46, cush);          // seat top y = .39
  box('sofaBack', .2, .62, 1.9, -hx + .2, .55, .4, sofaMat);
  box('sofaArmA', .9, .22, .2, sx, .37, .4 - .85, sofaMat);
  box('sofaArmB', .9, .22, .2, sx, .37, .4 + .85, sofaMat);
  box('pillow', .1, .3, .32, sx - .12, .53, .4 - .5, M('pillow', '#f6c35a')).rotation.z = -.2;

  /* ---------- cat bed ---------- */
  const bedX = 1.4, bedZ = -.5;
  const bedRim = B.MeshBuilder.CreateTorus('bedRim', { diameter: .62, thickness: .16, tessellation: 28 }, scene);
  bedRim.position.set(bedX, .08, bedZ); bedRim.material = M('bedRim', '#f4a6a0'); reg(bedRim);
  cyl('bedCushion', .5, .07, bedX, .045, bedZ, M('bedCush', '#fff0dc'), {}, 24);

  /* ---------- cat tree (scratching post) ---------- */
  const tX = 2.0, tZ = 1.4;
  const sisal = M('sisal', '#d8c08c'), plat = M('plat', '#b98f64');
  box('treeBase', .6, .05, .6, tX, .025, tZ, plat);
  cyl('treePostA', .11, .85, tX + .12, .45, tZ + .1, sisal);
  box('treeLow', .42, .04, .42, tX - .25, .43, tZ - .05, plat);                   // lower platform top y = .45
  cyl('treePostB', .1, .4, tX - .25, .23, tZ - .05, sisal);
  box('treeTop', .4, .04, .4, tX + .12, .87, tZ + .1, plat);
  sphere('treeBall', .08, tX + .3, .8, tZ + .3, M('toyBall', '#f4a6a0'));

  /* ---------- bowls ---------- */
  const foodBowl = cyl('foodBowl', .17, .045, -1.2, .0225, 1.88, M('bowl', '#fffaf0'));
  cyl('kibble', .14, .02, -1.2, .045, 1.88, M('kibble', '#8a5a34'), { cast: false });
  cyl('waterBowl', .17, .045, -.85, .0225, 1.88, M('bowl'));
  cyl('water', .14, .02, -.85, .045, 1.88, M('water', '#8fd0f0', { emissive: '#305070' }), { cast: false });

  /* ---------- bookshelf (right wall) ---------- */
  const shelf = M('shelf', '#b98f64');
  const bx = hx - .17;
  box('shelfBack', .04, 1.5, 1.3, hx - .03, .75, -.4, shelf);
  box('shelfSideA', .3, 1.5, .04, bx, .75, -.4 - .64, shelf);
  box('shelfSideB', .3, 1.5, .04, bx, .75, -.4 + .64, shelf);
  const bookCols = ['#e86a5c', '#f4c35a', '#6aa8d8', '#7cc7a0', '#c58ad8', '#fff3e2'];
  const r = rng(9);
  for (let i = 0; i < 4; i++) {
    const y = .05 + i * .45;
    box('shelfBoard', .3, .03, 1.3, bx, y, -.4, shelf);
    let z = -.4 - .55;
    for (let b = 0; b < 8; b++) {
      const w = .05 + r() * .05, h = .22 + r() * .12;
      box('book', .2, h, w, bx + .02, y + .015 + h / 2, z + w / 2, M('book' + (b % 6), bookCols[(b + i) % 6]), { cast: false });
      z += w + .02;
    }
  }

  /* ---------- plant & lamp ---------- */
  cyl('pot', .28, .26, -2.2, .13, 1.8, M('pot', '#e7835a'));
  const leaf = M('leaf', '#5fae6a');
  sphere('leafA', .36, -2.2, .5, 1.8, leaf); sphere('leafB', .28, -2.08, .72, 1.74, leaf); sphere('leafC', .26, -2.3, .66, 1.9, leaf);
  cyl('lampBase', .22, .03, -2.3, .015, -1.5, M('lampMetal', '#6b5a7a'));
  cyl('lampPole', .03, 1.45, -2.3, .75, -1.5, M('lampMetal'), {}, 8);
  const shade = B.MeshBuilder.CreateCylinder('lampShade', { height: .3, diameterTop: .22, diameterBottom: .38, tessellation: 20 }, scene);
  shade.position.set(-2.3, 1.55, -1.5); shade.material = M('lampShade', '#ffe7a8', { emissive: '#ffd37a' }); reg(shade, { cast: false });

  /* ---------- wall art ---------- */
  const pics = [['#8fd0c0', -1.6, 1.55], ['#f6a6a0', -.9, 1.7], ['#f4c35a', -.3, 1.5]];
  for (const [col, x, y] of pics) {
    box('frame', .42, .52, .03, x, y, hz - .02, M('picFrame', '#7a5a3a'), { cast: false });
    box('art', .34, .44, .035, x, y, hz - .035, M('art' + col, col), { cast: false });
  }

  /* ---------- welcome sign (shown in VR) ---------- */
  const signTex = dyn(scene, 1024, 640, (c, w, h) => {
    c.fillStyle = '#2c2038'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ff9d2e'; c.fillRect(0, 0, w, 14);
    c.fillStyle = '#fff3e2'; c.font = 'bold 82px sans-serif'; c.fillText('Pawprints VR', 54, 120);
    c.font = '38px sans-serif'; c.fillStyle = '#e8d9f2';
    const lines = ['Your kitten is shy. Be gentle & patient.',
      'Thumbstick forward: teleport',
      'Grip: grab & throw the yarn ball',
      'Trigger: "psst!" (call the kitten)',
      'Move a controller slowly over the kitten',
      'to pet it. Fast hands scare it!'];
    lines.forEach((t, i) => c.fillText(t, 54, 205 + i * 62));
  });
  const sign = B.MeshBuilder.CreatePlane('sign', { width: 1.28, height: .8 }, scene);
  sign.position.set(-.85, 1.5, hz - .06);
  const signMat = new B.StandardMaterial('signMat', scene);
  signMat.emissiveTexture = signTex; signMat.diffuseColor = C3.Black(); signMat.specularColor = C3.Black(); signMat.disableLighting = true;
  sign.material = signMat; reg(sign, { cast: false, receive: false });

  /* ---------- environment data for the cat AI ---------- */
  const env = {
    bounds: { minX: -hx + .3, maxX: hx - .3, minZ: -hz + .3, maxZ: hz - .3 },
    obstacles: [
      { x: -2.1, z: -.2, r: .5 }, { x: -2.1, z: .4, r: .5 }, { x: -2.1, z: 1.0, r: .5 },   // sofa
      { x: tX, z: tZ, r: .3 },                                                              // cat tree
      { x: 2.3, z: -.95, r: .3 }, { x: 2.3, z: -.4, r: .3 }, { x: 2.3, z: .15, r: .3 },     // bookshelf
      { x: -2.2, z: 1.8, r: .28 },                                                          // plant
      { x: -2.3, z: -1.5, r: .15 }                                                          // lamp
    ],
    hide: [{ x: -.5, z: .4 }, { x: -1.75, z: 1.9 }, { x: 2.3, z: 1.95 }, { x: -2.1, z: -1.9 }],
    sleep: [{ x: bedX, z: bedZ }],
    food: { x: -1.2, z: 1.62, fx: -1.2, fz: 1.88 },
    water: { x: -.85, z: 1.62, fx: -.85, fz: 1.88 },
    perches: [
      { name: 'sofa',   x: -2.0, y: .39, z: .4, ax: -1.2, az: .4 },
      { name: 'tree',   x: tX - .25, y: .45, z: tZ - .05, ax: 1.35, az: tZ - .05 },
      { name: 'window', x: wcx, y: .89, z: hz - .15, ax: wcx, az: 1.35, look: new V3(wcx, 1.3, hz + 3) }
    ]
  };

  return {
    meshes, floor, env, sign,
    playerStart: new V3(0, 0, -1.7),
    catStart: new V3(.8, 0, .9),
    ballStart: new V3(.3, .6, -.3),
    setVisible(v) { for (const m of meshes) m.setEnabled(v); }
  };
}
