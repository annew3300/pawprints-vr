/* ==========================================================================
 * cat.js  —  Procedural kitten model + code-driven animation (Milestone 1 base)
 *
 * No GLB files needed: the kitten is built from primitives so it works with
 * zero asset uploads.  Later you can replace buildMeshes() with a GLB loaded
 * via BABYLON.SceneLoader and keep the same animation API (see README).
 *
 * IMPORTANT: Babylon is loaded asynchronously, so never touch BABYLON at the
 * top level of this file — only inside functions/constructors.
 *
 * Cat faces local +Z.  Units are metres.
 * ========================================================================== */

export const COATS = {
  orangeTabby: {
    base: '#ec8a2c', stripe: '#b6561a', light: '#f9d3a0', belly: '#fbe6c4',
    nose: '#f39aa3', earInner: '#f6a7ab', eye: '#9ed43f', pattern: 'tabby'
  }
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

/* ---------- pose table ---------- */
// Leg params per leg: y = hip height, z = forward offset, r = rotation about X, l = length multiplier
const BASE = {
  bodyY: .15, bodyZ: -.12, bodyPitch: 0, bodyRoll: 0,
  headY: .12, headZ: .33, headPitch: 0, headYaw: 0, headRoll: 0,
  FLy: .13, FLz: .14, FLr: 0, FLl: 1,   FRy: .13, FRz: .14, FRr: 0, FRl: 1,
  HLy: .13, HLz: -.12, HLr: 0, HLl: 1,  HRy: .13, HRz: -.12, HRr: 0, HRl: 1,
  tailRaise: .35, tailCurl: 0, tailSway: 1,
  ears: .3, earBack: 0, eyes: 1
};
function legs(f, h) {
  return {
    FLy: f[0], FLz: f[1], FLr: f[2], FLl: f[3], FRy: f[0], FRz: f[1], FRr: f[2], FRl: f[3],
    HLy: h[0], HLz: h[1], HLr: h[2], HLl: h[3], HRy: h[0], HRz: h[1], HRr: h[2], HRl: h[3]
  };
}
function pose(o) { return Object.assign({}, BASE, o); }

export const POSES = {
  stand:   pose({}),
  alert:   pose({ ears: .1, tailRaise: .7, headPitch: -.1 }),
  sit:     pose({ bodyY: .075, bodyZ: -.1, bodyPitch: -.7, headY: .08, headZ: .28, headPitch: .5,
                  ...legs([.2, .09, 0, 1.5], [.07, -.1, -1.35, .8]), tailRaise: .2, tailCurl: .7, ears: .28 }),
  groom:   pose({ bodyY: .075, bodyZ: -.1, bodyPitch: -.7, headY: .06, headZ: .25, headPitch: .95,
                  ...legs([.2, .09, 0, 1.5], [.07, -.1, -1.35, .8]), FLy: .22, FLz: .12, FLr: -2.0, FLl: 1,
                  tailRaise: .2, tailCurl: .7, ears: .35 }),
  crouch:  pose({ bodyY: .095, bodyZ: -.12, bodyPitch: .05, headY: .06, headZ: .33, headPitch: .15,
                  ...legs([.1, .15, -.5, .8], [.1, -.12, .5, .8]), ears: .8, earBack: .4, tailRaise: -.15, tailSway: .4 }),
  loaf:    pose({ bodyY: .075, bodyZ: -.05, headY: .05, headZ: .31, headPitch: .1,
                  ...legs([.075, .15, -1.5, .65], [.07, -.1, -1.5, .65]), ears: .45, tailRaise: .1, tailCurl: 1.0, tailSway: .5 }),
  sleep:   pose({ bodyY: .07, bodyZ: -.04, headY: .03, headZ: .29, headPitch: .75, headYaw: .5, headRoll: .3,
                  ...legs([.075, .15, -1.5, .65], [.07, -.1, -1.5, .65]), ears: .55, earBack: .2,
                  tailRaise: .05, tailCurl: 1.7, tailSway: .15, eyes: 0 }),
  stretch: pose({ bodyY: .16, bodyZ: -.04, bodyPitch: .4, headY: .04, headZ: .34, headPitch: -.35,
                  ...legs([.1, .2, -1.15, 1.0], [.17, -.12, 0, 1.25]), tailRaise: .9, eyes: .5 }),
  eat:     pose({ bodyY: .1, bodyZ: -.1, bodyPitch: .35, headY: .03, headZ: .34, headPitch: .8,
                  ...legs([.13, .14, -.2, 1.0], [.1, -.12, .35, .9]), tailRaise: .1, tailSway: .6 }),
  jump:    pose({ bodyY: .2, bodyZ: -.1, bodyPitch: -.35, headY: .12, headZ: .33, headPitch: .3,
                  ...legs([.18, .2, -.9, 1], [.18, -.15, .9, 1.1]), tailRaise: .6, ears: .15 }),
  land:    pose({ bodyY: .09, bodyZ: -.12, bodyPitch: .05, headY: .07, headZ: .33, headPitch: .1,
                  ...legs([.1, .15, -.3, .8], [.1, -.12, .3, .8]), ears: .5 })
};

const LEGS = ['FL', 'FR', 'HL', 'HR'];
const LEG_X = { FL: -.055, FR: .055, HL: -.06, HR: .06 };
const LEG_PHASE = { FL: 0, HR: 0, FR: Math.PI, HL: Math.PI };

/* ---------- textures ---------- */
function makeFurTexture(scene, coat, kind) {
  const B = BABYLON;
  const rnd = mulberry(kind === 'tail' ? 7 : 11);
  if (kind === 'tail') {
    const t = new B.DynamicTexture('furTail', { width: 64, height: 128 }, scene, true);
    const c = t.getContext();
    c.fillStyle = coat.base; c.fillRect(0, 0, 64, 128);
    c.fillStyle = coat.stripe;
    for (let y = 8; y < 128; y += 22) c.fillRect(0, y, 64, 9);
    c.fillRect(0, 112, 64, 16);
    t.update(); return t;
  }
  const t = new B.DynamicTexture('furBody' + kind, { width: 512, height: 256 }, scene, true);
  const c = t.getContext();
  c.fillStyle = coat.base; c.fillRect(0, 0, 512, 256);
  c.strokeStyle = coat.stripe; c.lineCap = 'round';
  const n = kind === 'head' ? 10 : 15;
  for (let i = 0; i < n; i++) {
    const x = (i + .5) * 512 / n + (rnd() - .5) * 14;
    c.globalAlpha = .55 + rnd() * .3;
    c.lineWidth = 8 + rnd() * 12;
    c.beginPath();
    const y0 = 38, y1 = 218;
    c.moveTo(x, y0);
    const wob = (rnd() - .5) * 14;
    c.bezierCurveTo(x + wob, y0 + 50, x - wob, y1 - 50, x + wob * .3, y1);
    c.stroke();
  }
  c.globalAlpha = 1;
  t.update(); return t;
}
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ========================================================================== */
export class CatModel {
  constructor(scene, shadowGen, coat = COATS.orangeTabby) {
    const B = BABYLON;
    this.scene = scene; this.coat = coat; this.meshes = [];

    this.root = new B.TransformNode('cat', scene);
    this.body = new B.TransformNode('catBody', scene); this.body.parent = this.root;
    this.head = new B.TransformNode('catHead', scene); this.head.parent = this.body;

    const hex = h => B.Color3.FromHexString(h);
    const mat = (name, color, tex) => {
      const m = new B.StandardMaterial(name, scene);
      if (tex) { m.diffuseTexture = tex; m.diffuseColor = new B.Color3(1, 1, 1); }
      else m.diffuseColor = hex(color);
      m.specularColor = B.Color3.Black();
      m.emissiveColor = hex(color || coat.base).scale(.16);   // soft "fur" ambient lift
      return m;
    };
    const furBody = mat('furBody', coat.base, makeFurTexture(scene, coat, 'body'));
    const furHead = mat('furHead', coat.base, makeFurTexture(scene, coat, 'head'));
    const furTail = mat('furTail', coat.base, makeFurTexture(scene, coat, 'tail'));
    const baseMat = mat('catBase', coat.base);
    const lightMat = mat('catLight', coat.light);
    const bellyMat = mat('catBelly', coat.belly);
    const noseMat = mat('catNose', coat.nose);
    const innerMat = mat('catInner', coat.earInner);
    const eyeMat = new B.StandardMaterial('catEye', scene);
    eyeMat.diffuseColor = hex(coat.eye); eyeMat.specularColor = B.Color3.Black(); eyeMat.emissiveColor = hex(coat.eye).scale(.55);
    const pupilMat = new B.StandardMaterial('catPupil', scene);
    pupilMat.diffuseColor = new B.Color3(.03, .02, .03); pupilMat.specularColor = B.Color3.Black(); pupilMat.emissiveColor = new B.Color3(.02, .01, .02);
    const hiMat = new B.StandardMaterial('catHi', scene);
    hiMat.disableLighting = true; hiMat.emissiveColor = new B.Color3(1, 1, 1);

    const add = (m, parent, cast = true) => {
      m.parent = parent; m.isPickable = true; m.metadata = { cat: true };
      this.meshes.push(m); if (cast && shadowGen) shadowGen.addShadowCaster(m); return m;
    };
    const sph = (name, sx, sy, sz, x, y, z, parent, material, seg = 14, cast = true) => {
      const m = B.MeshBuilder.CreateSphere(name, { diameter: 1, segments: seg }, scene);
      m.scaling.set(sx, sy, sz); m.position.set(x, y, z); m.material = material; return add(m, parent, cast);
    };

    /* ---- torso ---- */
    this.torso = sph('torso', .2, .17, .34, 0, .03, .12, this.body, furBody, 16);
    sph('rump', .19, .16, .2, 0, .01, 0, this.body, baseMat);
    sph('chest', .17, .16, .17, 0, .02, .23, this.body, baseMat);
    sph('neck', .11, .11, .1, 0, .09, .285, this.body, baseMat, 10);
    sph('belly', .15, .09, .3, 0, -.035, .12, this.body, bellyMat, 10);

    /* ---- head ---- */
    sph('skull', .187, .162, .17, 0, 0, 0, this.head, furHead, 16);
    sph('muzzle', .065, .05, .06, 0, -.028, .062, this.head, lightMat, 10);
    sph('nose', .02, .014, .016, 0, -.011, .09, this.head, noseMat, 8, false);
    sph('cheekL', .07, .05, .07, -.058, -.025, .02, this.head, baseMat, 8);
    sph('cheekR', .07, .05, .07, .058, -.025, .02, this.head, baseMat, 8);

    // ears
    this.ears = [];
    for (const s of [-1, 1]) {
      const n = new B.TransformNode('ear', scene); n.parent = this.head; n.position.set(s * .052, .068, -.005);
      const outer = B.MeshBuilder.CreateCylinder('earO', { height: .07, diameterTop: 0, diameterBottom: .064, tessellation: 4 }, scene);
      outer.scaling.z = .45; outer.position.y = .035; outer.material = baseMat; add(outer, n);
      const inner = B.MeshBuilder.CreateCylinder('earI', { height: .055, diameterTop: 0, diameterBottom: .042, tessellation: 4 }, scene);
      inner.scaling.z = .3; inner.position.set(0, .03, .008); inner.material = innerMat; add(inner, n, false);
      this.ears.push({ node: n, side: s });
    }

    // eyes
    this.eyes = [];
    for (const s of [-1, 1]) {
      const n = new B.TransformNode('eye', scene); n.parent = this.head; n.position.set(s * .04, .018, .074); n.rotation.y = s * .25;
      sph('eyeball', .045, .05, .027, 0, 0, 0, n, eyeMat, 10, false);
      sph('pupil', .027, .036, .014, 0, 0, .0105, n, pupilMat, 8, false);
      sph('glint', .009, .009, .006, s * -.007, .011, .016, n, hiMat, 6, false);
      this.eyes.push(n);
    }

    // whiskers
    const lines = [];
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      lines.push([new B.Vector3(s * .035, -.018 + k * .006, .08), new B.Vector3(s * .15, -.03 + (k - 1) * .03, .065)]);
    }
    const whisk = B.MeshBuilder.CreateLineSystem('whiskers', { lines }, scene);
    whisk.color = new B.Color3(1, .97, .92); whisk.parent = this.head; whisk.isPickable = false;

    /* ---- legs ---- */
    this.legs = {};
    for (const k of LEGS) {
      const node = new B.TransformNode('leg' + k, scene); node.parent = this.root;
      const cyl = B.MeshBuilder.CreateCylinder('legMesh' + k, { height: .13, diameterTop: .045, diameterBottom: .034, tessellation: 8 }, scene);
      cyl.material = baseMat; add(cyl, node);
      const paw = B.MeshBuilder.CreateSphere('paw' + k, { diameter: 1, segments: 8 }, scene);
      paw.scaling.set(.054, .04, .068); paw.material = lightMat; add(paw, node);
      this.legs[k] = { node, cyl, paw };
    }

    /* ---- tail (5 chained segments) ---- */
    this.tailRoot = new B.TransformNode('tail', scene); this.tailRoot.parent = this.body; this.tailRoot.position.set(0, .04, -.05);
    this.tail = [];
    let parent = this.tailRoot;
    for (let i = 0; i < 5; i++) {
      const seg = new B.TransformNode('tailSeg' + i, scene); seg.parent = parent;
      seg.position.z = i === 0 ? 0 : -.05;
      const d = .04 - i * .003;
      const m = B.MeshBuilder.CreateCylinder('tailMesh' + i, { height: .055, diameterTop: d - .003, diameterBottom: d, tessellation: 8 }, scene);
      m.rotation.x = Math.PI / 2; m.position.z = -.025; m.material = furTail; add(m, seg);
      this.tail.push(seg); parent = seg;
    }
    sph('tailTip', .032, .032, .032, 0, 0, -.05, parent, mat('tailTip', coat.stripe), 8);

    /* ---- animation state ---- */
    this.time = 0;
    this.poseName = 'stand'; this.tgt = POSES.stand; this.cur = Object.assign({}, POSES.stand); this.blendRate = 7;
    this.speed = 0; this.gait = 0; this.phase = 0;
    this.lookTarget = null; this.lookYaw = 0; this.lookPitch = 0;
    this.idleYaw = 0; this.idlePitch = 0; this.idleLookT = 1;
    this.blinkT = 2; this.blink = 0; this.eyeClose = 0; this.eyeCloseSm = 0;
    this.twitchT = 3; this.twitch = 0; this.twitchSide = 0;
    this.tailDir = Math.random() < .5 ? 1 : -1;
    this.setPose('stand');
    this.update(0.016);
  }

  setPose(name, rate = 7) {
    if (!POSES[name]) return;
    this.poseName = name; this.tgt = POSES[name]; this.blendRate = rate;
  }
  setSpeed(v) { this.speed = v; }

  getHeadPos() { this.head.computeWorldMatrix(true); return this.head.getAbsolutePosition(); }
  getTorsoPos() { this.torso.computeWorldMatrix(true); return this.torso.getAbsolutePosition(); }

  update(dt) {
    this.time += dt;
    const c = this.cur, tg = this.tgt;
    const k = 1 - Math.exp(-this.blendRate * dt);
    for (const key in tg) c[key] += (tg[key] - c[key]) * k;

    const asleep = this.poseName === 'sleep';

    // gait
    const gaitTarget = (this.speed > .06 && (this.poseName === 'stand' || this.poseName === 'alert')) ? 1 : 0;
    this.gait += (gaitTarget - this.gait) * (1 - Math.exp(-9 * dt));
    const run = clamp((this.speed - .7) / .9, 0, 1);
    this.phase += dt * (this.speed < .75 ? this.speed * 34 : 22 + this.speed * 4);
    const g = this.gait;
    const amp = lerp(.5, .95, run);

    // breathing
    const breath = Math.sin(this.time * (asleep ? 1.7 : 2.3)) * (asleep ? .04 : .02);
    this.torso.scaling.y = .17 * (1 + breath);

    // body
    const bob = g * lerp(.008, .03, run) * Math.sin(this.phase * 2);
    this.body.position.set(0, c.bodyY + bob, c.bodyZ);
    this.body.rotation.x = c.bodyPitch + g * run * .08 * Math.sin(this.phase * 2 + 1);
    this.body.rotation.z = c.bodyRoll + g * .05 * Math.sin(this.phase);

    // legs
    for (const kk of LEGS) {
      const L = this.legs[kk];
      const swing = g * amp * Math.sin(this.phase + LEG_PHASE[kk]);
      let rot = c[kk + 'r'] + swing;
      if (kk === 'FL' && this.poseName === 'groom') rot += .12 * Math.sin(this.time * 9);
      L.node.position.set(LEG_X[kk], c[kk + 'y'], c[kk + 'z']);
      L.node.rotation.x = rot;
      const len = c[kk + 'l'];
      L.cyl.scaling.y = len; L.cyl.position.y = -.065 * len;
      L.paw.position.set(0, -.13 * len + .008, .008);
    }

    // head & look
    let ty = 0, tp = 0;
    if (!asleep) {
      if (this.lookTarget) {
        const hp = this.getHeadPos(), lt = this.lookTarget;
        const dx = lt.x - hp.x, dy = lt.y - hp.y, dz = lt.z - hp.z;
        ty = clamp(wrapPi(Math.atan2(dx, dz) - this.root.rotation.y), -1.1, 1.1);
        tp = clamp(Math.atan2(-dy, Math.max(Math.hypot(dx, dz), .05)), -.6, .8);
      } else {
        this.idleLookT -= dt;
        if (this.idleLookT <= 0) {
          this.idleLookT = 1.2 + Math.random() * 3;
          this.idleYaw = (Math.random() - .5) * 1.0; this.idlePitch = (Math.random() - .5) * .35;
        }
        ty = this.idleYaw; tp = this.idlePitch;
      }
    }
    const lk = 1 - Math.exp(-7 * dt);
    this.lookYaw += (ty - this.lookYaw) * lk; this.lookPitch += (tp - this.lookPitch) * lk;
    let hp2 = c.headPitch + this.lookPitch + g * .04 * Math.sin(this.phase * 2);
    if (this.poseName === 'groom') hp2 += .14 * Math.sin(this.time * 9);
    this.head.position.set(0, c.headY, c.headZ);
    this.head.rotation.set(hp2, c.headYaw + this.lookYaw, c.headRoll + g * .03 * Math.sin(this.phase));

    // ears
    this.twitchT -= dt;
    if (this.twitchT <= 0) { this.twitchT = 2 + Math.random() * 5; this.twitch = 1; this.twitchSide = Math.random() < .5 ? -1 : 1; }
    if (this.twitch > 0) this.twitch = Math.max(0, this.twitch - dt * 5);
    for (const e of this.ears) {
      const tw = (e.side === this.twitchSide) ? Math.sin(this.twitch * Math.PI * 3) * this.twitch * .3 : 0;
      e.node.rotation.z = -e.side * (c.ears + tw);
      e.node.rotation.x = -c.earBack;
    }

    // eyes (blink + closing)
    this.blinkT -= dt;
    if (this.blinkT <= 0) { this.blink = 1; this.blinkT = 2 + Math.random() * 4; }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - dt * 7);
    this.eyeCloseSm += (this.eyeClose - this.eyeCloseSm) * (1 - Math.exp(-6 * dt));
    const open = Math.max(.07, c.eyes * (1 - this.eyeCloseSm) * (1 - Math.sin(this.blink * Math.PI)));
    for (const e of this.eyes) e.scaling.y = open;

    // tail
    const sw = c.tailSway * (1 + g * .6);
    for (let i = 0; i < this.tail.length; i++) {
      const s = this.tail[i];
      const raise = i === 0 ? c.tailRaise * .5 : c.tailRaise * .125;
      s.rotation.x = raise + Math.sin(this.time * 1.9 - i * .6) * .04 * sw;
      s.rotation.y = this.tailDir * (c.tailCurl / 5) + Math.sin(this.time * 1.3 - i * .7) * .13 * sw * (.4 + i * .25);
    }
  }
}
