/* ==========================================================================
 * brain.js — autonomous cat AI (Milestones 2 + 3 prototype)
 *
 *  - personality traits (0..1) shape every decision
 *  - needs (hunger, thirst, energy, play, social, grooming) drift over time
 *  - fear + trust: a new kitten flees from you; trust grows when you are calm
 *  - behaviours: idle, sit, groom, wander, sleep, stretch, eat/drink, chase &
 *    bat the ball, zoomies, perch (jump onto furniture), approach player,
 *    flee & hide, being petted
 *
 * No top-level BABYLON usage (engine loads async).
 * ========================================================================== */

export const PERSONALITIES = {
  shy:          { boldness: .12, playfulness: .40, laziness: .40, affection: .50, curiosity: .35, energy: .45, independence: .40, clinginess: .20, mischief: .10 },
  playful:      { boldness: .65, playfulness: .95, laziness: .15, affection: .55, curiosity: .70, energy: .80, independence: .35, clinginess: .35, mischief: .45 },
  lazy:         { boldness: .50, playfulness: .20, laziness: .95, affection: .55, curiosity: .20, energy: .15, independence: .50, clinginess: .30, mischief: .05 },
  affectionate: { boldness: .60, playfulness: .45, laziness: .35, affection: .95, curiosity: .45, energy: .45, independence: .15, clinginess: .60, mischief: .05 },
  curious:      { boldness: .60, playfulness: .55, laziness: .15, affection: .45, curiosity: .95, energy: .60, independence: .40, clinginess: .25, mischief: .35 },
  energetic:    { boldness: .75, playfulness: .75, laziness: .05, affection: .40, curiosity: .65, energy: .98, independence: .40, clinginess: .20, mischief: .50 },
  independent:  { boldness: .70, playfulness: .30, laziness: .45, affection: .20, curiosity: .50, energy: .45, independence: .95, clinginess: .02, mischief: .20 },
  clingy:       { boldness: .45, playfulness: .40, laziness: .35, affection: .85, curiosity: .35, energy: .40, independence: .02, clinginess: .98, mischief: .05 },
  mischievous:  { boldness: .80, playfulness: .70, laziness: .10, affection: .35, curiosity: .80, energy: .85, independence: .55, clinginess: .10, mischief: .98 }
};

export const TRUST_STAGES = ['Stranger', 'Getting comfortable', 'Trusting', 'Friendly', 'Deeply bonded'];
export const trustStage = t => Math.min(4, Math.floor(t / 20));

const MOVE_STATES = new Set(['wander', 'flee', 'chase', 'approach', 'zoomies', 'goEat', 'goSleep', 'goPerch']);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function wrapPi(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
function weightedPick(list) {
  let sum = 0; for (const [, w] of list) sum += Math.max(0, w);
  if (sum <= 0) return list[0][0];
  let r = Math.random() * sum;
  for (const [n, w] of list) { r -= Math.max(0, w); if (r <= 0) return n; }
  return list[0][0];
}

export class CatBrain {
  constructor(cat, env, audio, opts = {}) {
    this.cat = cat; this.env = env; this.audio = audio;
    this.name = PERSONALITIES[opts.personality] ? opts.personality : 'shy';
    this.traits = PERSONALITIES[this.name];
    this.trust = opts.trust ?? 8; this.fear = 0;
    this.time = 0; this.curSpeed = 0; this.vocalCD = 4; this.reactT = 0;
    this.needs = { hunger: .35, thirst: .25, energy: .85, play: .4, social: .3, groom: .3 };
    this.petTimer = 0; this.attentionT = 0; this.attentionPos = null;
    this.jump = null; this.elevated = false; this.target = null; this.perch = null; this.calmChase = false; this.zoomT = 0; this.zoomRetarget = 0;
    this.dPlayer = 99; this.eatKind = 'food';
    this._enter('idle');
  }

  get stage() { return trustStage(this.trust); }
  get stageName() { return TRUST_STAGES[this.stage]; }
  setEnvironment(env) { this.env = env; this.elevated = false; this.jump = null; this.cat.root.position.y = 0; this._enter('idle'); }

  debug() {
    const n = this.needs;
    return `${this.name} kitten | ${this.state}\ntrust ${this.trust.toFixed(0)} (${this.stageName})  fear ${this.fear.toFixed(2)}\n` +
      `hunger ${n.hunger.toFixed(2)} energy ${n.energy.toFixed(2)} play ${n.play.toFixed(2)} social ${n.social.toFixed(2)}`;
  }

  /* ---------------- public interaction API ---------------- */
  petting(dt, zone, handSpeed, handPos) {
    if (['flee', 'jumping', 'landing'].includes(this.state)) return 'ignored';
    if (handSpeed > 2.0) { this.fear = Math.min(1, this.fear + .6); return 'scare'; }
    const need = 14 + (1 - this.traits.boldness) * 20;          // shy cats need ~30 trust before accepting touch
    if (this.trust < need) {
      this.fear = Math.min(1, this.fear + dt * .8);
      if (this.state !== 'hide' && this.state !== 'perched') this.cat.lookTarget = handPos;
      return 'wary';
    }
    if (this.state !== 'petted') { this._enter('petted'); this._vocal('chirp', true); }
    this.petTimer = .9; this.cat.lookTarget = handPos;
    this.trust = Math.min(100, this.trust + dt * (1 + this.traits.affection * 1.5));
    this.needs.social = Math.max(0, this.needs.social - dt * .1);
    this.fear = Math.max(0, this.fear - dt * .5);
    return 'ok';
  }
  tapPet(headPos) { return this.petting(.5, 'head', .3, headPos); }

  callCat(handPos) {                     // trigger button: "psst!"
    this.attentionT = 4; this.attentionPos = handPos.clone();
    if (['idle', 'sit', 'watch', 'groom', 'wander'].includes(this.state) && this.trust >= 30 && this.fear < .3) this._begin('approach');
  }

  /* ---------------- main update ---------------- */
  update(dt, ctx) {
    this.time += dt; this.stateT += dt; this.vocalCD -= dt;
    const cp = this.cat.root.position, pp = ctx.playerPos;
    this.dPlayer = Math.hypot(pp.x - cp.x, pp.z - cp.z); this._lastPlayer = pp;
    this._needs(dt);
    this._fearAndTrust(dt);

    if (this.petTimer > 0) { this.petTimer -= dt; if (this.petTimer <= 0 && this.state === 'petted') this._enter('sit'); }
    if (this.attentionT > 0) this.attentionT -= dt;

    this.reactT -= dt;
    if (this.reactT <= 0) { this.reactT = .3; this._reactions(ctx); }

    this._runState(dt, ctx);
    this._jumpUpdate(dt);
    this._gaze(ctx);

    const moving = MOVE_STATES.has(this.state);
    if (!moving) this.curSpeed += (0 - this.curSpeed) * (1 - Math.exp(-8 * dt));
    this.cat.setSpeed(this.curSpeed);
    this.cat.eyeClose = this.state === 'petted' ? .92 : 0;

    const purr = this.state === 'petted' ? 1 : (this.state === 'sleep' && this.trust > 45 ? .25 : 0);
    this.audio?.setPurr(purr);
  }

  /* ---------------- internals ---------------- */
  _needs(dt) {
    const n = this.needs, t = this.traits, sl = this.state === 'sleep';
    n.hunger = Math.min(1, n.hunger + dt / 240);
    n.thirst = Math.min(1, n.thirst + dt / 300);
    n.energy = sl ? Math.min(1, n.energy + dt / 40) : Math.max(0, n.energy - dt / 260 * (.6 + t.energy * .8));
    n.play = Math.min(1, n.play + dt / 150 * (.5 + t.playfulness));
    n.social = Math.min(1, n.social + dt / 120 * (.4 + t.clinginess + t.affection * .5));
    n.groom = Math.min(1, n.groom + dt / 200);
  }

  _fearAndTrust(dt) {
    const bold = this.traits.boldness, trustN = clamp(this.trust / 100, 0, 1);
    const fleeDist = lerp(1.6, .45, trustN) * (1.25 - bold * .6);
    const safe = ['approach', 'petted', 'perched'].includes(this.state);
    if (this.dPlayer < fleeDist && !safe) {
      this.fear += dt * (1 - bold) * 1.4 * (1 - this.trust / 110) * (1 + (fleeDist - this.dPlayer));
    } else this.fear -= dt * .35;
    this.fear = clamp(this.fear, 0, 1);
    if (this.dPlayer > .9 && this.dPlayer < 4 && this.fear < .25 && this.state !== 'hide') {
      this.trust = Math.min(100, this.trust + dt * .18 * (.6 + this.traits.affection));       // calm presence = slow trust
    }
    if (this.fear > .9) this.trust = Math.max(0, this.trust - dt * .3);
  }

  _reactions(ctx) {
    const cp = this.cat.root.position;
    if (this.fear > .75 && !['flee', 'hide', 'jumping', 'landing', 'perched'].includes(this.state)) { this._begin('flee'); return; }
    const b = ctx.ball;
    if (b && !b.held && this.fear < .3 && ['idle', 'sit', 'wander', 'groom', 'watch'].includes(this.state) && b.pos.y < .3) {
      const bd = Math.hypot(b.pos.x - cp.x, b.pos.z - cp.z);
      const bold = this.trust > 25 || this.traits.boldness > .5;
      if (b.speed > .5 && bd < 3.5 && bold && (this.traits.playfulness + this.traits.curiosity * .5) > Math.random() * 1.5) { this.calmChase = false; this._begin('chase'); }
    }
    if (this.state === 'idle' && this.needs.social > .8 && this.trust > 30 && this.traits.clinginess > .3) this._vocal('meow');
    if (this.needs.hunger > .85) this._vocal('meow');
  }

  _vocal(kind, force = false) {
    if (!force && this.vocalCD > 0) return;
    this.vocalCD = 5 + Math.random() * 6;
    this.audio?.[kind]?.();
  }

  _gaze(ctx) {
    const cat = this.cat, s = this.state;
    if (s === 'petted') return;                                  // petting() sets the target
    if (s === 'sleep' || s === 'jumping') { cat.lookTarget = null; return; }
    if (this.attentionT > 0 && this.attentionPos && ['idle', 'sit', 'watch', 'groom'].includes(s)) { cat.lookTarget = this.attentionPos; return; }
    if (s === 'hide') { cat.lookTarget = ctx.playerHead; return; }
    if (s === 'watch' && ctx.ball) { cat.lookTarget = ctx.ball.pos; return; }
    if (s === 'perched' && this.perch?.look) { cat.lookTarget = this.perch.look; return; }
    if (s === 'approach' || ((s === 'sit' || s === 'idle') && this.dPlayer < 4 && (this.trust > 15 || this.traits.curiosity > .6))) { cat.lookTarget = ctx.playerHead; return; }
    if (s === 'chase' && ctx.ball) { cat.lookTarget = ctx.ball.pos; return; }
    cat.lookTarget = null;
  }

  /* ----- state entry ----- */
  _enter(s, dur) {
    this.state = s; this.stateT = 0; const cat = this.cat; cat.lookTarget = null;
    const R = (a, b) => a + Math.random() * (b - a);
    switch (s) {
      case 'idle':    cat.setPose('stand'); this.stateDur = R(2, 5); break;
      case 'sit':     cat.setPose('sit'); this.stateDur = R(5, 12); break;
      case 'groom':   cat.setPose('groom'); this.stateDur = R(5, 9); break;
      case 'sleep':   cat.setPose('sleep', 3); this.stateDur = R(18, 38); break;
      case 'stretch': cat.setPose('stretch', 4); this.stateDur = 2.6; break;
      case 'hide':    cat.setPose('crouch'); this.stateDur = R(8, 14); break;
      case 'petted':  cat.setPose('loaf'); this.stateDur = 999; break;
      case 'eat':     cat.setPose('eat'); this.stateDur = R(6, 9); break;
      case 'watch':   cat.setPose('crouch'); this.stateDur = R(1, 2); break;
      case 'perched': cat.setPose(this.perch?.look ? 'sit' : (Math.random() < .5 ? 'sit' : 'loaf')); this.stateDur = R(10, 22); break;
      case 'landing': cat.setPose('land', 14); this.stateDur = .25; break;
      default:        cat.setPose('stand'); this.stateDur = 14;      // movement states
    }
    if (dur) this.stateDur = dur;
  }

  /* ----- choose behaviours ----- */
  _next() {
    const t = this.traits, n = this.needs, e = this.env, sleepy = 1 - n.energy, c = [];
    c.push(['wander', 1.6 + t.curiosity * 2 + t.energy * 1.5]);
    c.push(['sit', 1.5 + t.laziness]);
    c.push(['groom', 1 + n.groom * 3]);
    c.push(['goSleep', sleepy * sleepy * 8 + t.laziness * (sleepy > .3 ? 2 : .3)]);
    if (e.food) c.push(['goEat', n.hunger > .55 || n.thirst > .6 ? Math.max(n.hunger, n.thirst) * 6 : .2]);
    if (e.perches?.length) c.push(['goPerch', .5 + t.curiosity * 1.5 + t.mischief * 1.5]);
    c.push(['goBall', 0.2 + t.playfulness * 2.5 * n.play]);
    if (this.trust > 40 && this.fear < .2) c.push(['approach', (t.affection * 3 + t.clinginess * 3) * n.social * (this.trust / 100)]);
    if (n.energy > .65 && this.fear < .2 && this.trust > 20) c.push(['zoomies', t.energy * 1.3 * n.play]);
    this._begin(weightedPick(c));
  }

  _begin(name) {
    const e = this.env, cp = this.cat.root.position;
    switch (name) {
      case 'wander': {
        const shyHome = this.traits.boldness < .4 && this.trust < 30 && e.hide?.length && Math.random() < .6;
        if (shyHome) { const h = e.hide[Math.floor(Math.random() * e.hide.length)]; this.target = { x: h.x + (Math.random() - .5) * .6, z: h.z + (Math.random() - .5) * .6 }; }
        else this.target = this._randomPoint();
        this.walkSpeed = (.3 + this.needs.energy * .25) * (this.trust < 25 ? .85 : 1);
        this._enter('wander'); break;
      }
      case 'sit': case 'groom': case 'idle': this._enter(name); break;
      case 'goSleep': {
        let spot;
        if (this.traits.boldness < .4 && this.trust < 50 && e.hide?.length) spot = e.hide[Math.floor(Math.random() * e.hide.length)];
        else spot = e.sleep?.[0] || e.hide?.[0] || { x: cp.x, z: cp.z };
        this.target = { x: spot.x, z: spot.z }; this.walkSpeed = .4; this._enter('goSleep'); break;
      }
      case 'goEat': {
        this.eatKind = this.needs.thirst > this.needs.hunger ? 'water' : 'food';
        const s = e[this.eatKind] || e.food; this.target = { x: s.x, z: s.z, fx: s.fx, fz: s.fz }; this.walkSpeed = .45; this._enter('goEat'); break;
      }
      case 'goPerch': {
        this.perch = e.perches[Math.floor(Math.random() * e.perches.length)];
        this.target = { x: this.perch.ax, z: this.perch.az }; this.walkSpeed = .5; this._enter('goPerch'); break;
      }
      case 'goBall': this.calmChase = true; this._enter('chase'); break;
      case 'chase': this._enter('chase'); break;
      case 'approach': this.walkSpeed = .55; this._enter('approach'); break;
      case 'zoomies': this.zoomT = 4 + Math.random() * 3; this.zoomRetarget = 0; this._vocal('trill', true); this._enter('zoomies'); break;
      case 'flee': {
        const pp = this._lastPlayer || { x: 0, z: -2 };
        let best = null, bd = -1;
        for (const h of (e.hide || [])) { const d = Math.hypot(h.x - pp.x, h.z - pp.z) - Math.hypot(h.x - cp.x, h.z - cp.z) * .3; if (d > bd) { bd = d; best = h; } }
        this.target = best ? { x: best.x, z: best.z } : this._randomPoint();
        this._enter('flee'); break;
      }
    }
  }

  _randomPoint() {
    const b = this.env.bounds;
    for (let i = 0; i < 12; i++) {
      let x, z;
      if (b.circle) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * b.circle.r; x = b.circle.x + Math.cos(a) * r; z = b.circle.z + Math.sin(a) * r; }
      else { x = lerp(b.minX, b.maxX, Math.random()); z = lerp(b.minZ, b.maxZ, Math.random()); }
      let ok = true; for (const o of this.env.obstacles) if (Math.hypot(x - o.x, z - o.z) < o.r + .3) { ok = false; break; }
      if (ok) return { x, z };
    }
    return b.circle ? { x: b.circle.x, z: b.circle.z } : { x: 0, z: 0 };
  }

  /* ----- movement helpers ----- */
  _steer(tx, tz, speed, dt, stop = .12) {
    const r = this.cat.root, p = r.position;
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < stop) { this.curSpeed += (0 - this.curSpeed) * (1 - Math.exp(-8 * dt)); return true; }
    const diff = wrapPi(Math.atan2(dx, dz) - r.rotation.y), rate = 3.5 + speed * 1.5;
    r.rotation.y += clamp(diff, -rate * dt, rate * dt);
    const want = Math.abs(diff) < .9 ? speed : speed * .15;
    this.curSpeed += (want - this.curSpeed) * (1 - Math.exp(-6 * dt));
    p.x += Math.sin(r.rotation.y) * this.curSpeed * dt; p.z += Math.cos(r.rotation.y) * this.curSpeed * dt;
    this._collide();
    return false;
  }
  _face(tx, tz, dt) {
    const r = this.cat.root, diff = wrapPi(Math.atan2(tx - r.position.x, tz - r.position.z) - r.rotation.y);
    r.rotation.y += clamp(diff, -3 * dt, 3 * dt);
  }
  _collide() {
    if (this.elevated || this.jump) return;
    const p = this.cat.root.position, b = this.env.bounds;
    if (b.circle) { const dx = p.x - b.circle.x, dz = p.z - b.circle.z, d = Math.hypot(dx, dz); if (d > b.circle.r) { p.x = b.circle.x + dx / d * b.circle.r; p.z = b.circle.z + dz / d * b.circle.r; } }
    else { p.x = clamp(p.x, b.minX, b.maxX); p.z = clamp(p.z, b.minZ, b.maxZ); }
    for (const o of this.env.obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), m = o.r + .1;
      if (d < m && d > 1e-4) { p.x = o.x + dx / d * m; p.z = o.z + dz / d * m; }
    }
    // push-out can nudge the cat past a wall: clamp once more (the wall wins)
    if (b.circle) { const dx = p.x - b.circle.x, dz = p.z - b.circle.z, d = Math.hypot(dx, dz); if (d > b.circle.r) { p.x = b.circle.x + dx / d * b.circle.r; p.z = b.circle.z + dz / d * b.circle.r; } }
    else { p.x = clamp(p.x, b.minX, b.maxX); p.z = clamp(p.z, b.minZ, b.maxZ); }
  }

  /* ----- jumping (onto furniture) ----- */
  _startJump(to, dur, next) {
    const r = this.cat.root, from = r.position.clone();
    r.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
    this.jump = { from, to, t: 0, dur, next, apex: Math.max(.22, Math.abs(to.y - from.y) * .5 + .2) };
    this.state = 'jumping'; this.stateT = 0; this.cat.setPose('jump', 10); this.curSpeed = 0;
  }
  _jumpUpdate(dt) {
    if (!this.jump) return;
    const j = this.jump, p = this.cat.root.position; j.t += dt;
    const u = Math.min(1, j.t / j.dur);
    p.x = lerp(j.from.x, j.to.x, u); p.z = lerp(j.from.z, j.to.z, u);
    p.y = lerp(j.from.y, j.to.y, u) + 4 * j.apex * u * (1 - u);
    if (u >= 1) {
      p.y = j.to.y; this.elevated = j.to.y > .05; const next = j.next; this.jump = null;
      this._enter('landing'); this.afterLanding = next;
    }
  }

  /* ----- per-state behaviour ----- */
  _runState(dt, ctx) {
    const cat = this.cat, cp = cat.root.position, pp = ctx.playerPos;
    this._lastPlayer = pp;
    switch (this.state) {
      case 'idle':
        if (this.dPlayer < 3 && this.traits.curiosity > .5 && this.trust > 20) this._face(pp.x, pp.z, dt);
        if (this.stateT > this.stateDur) this._next(); break;
      case 'sit':
        if (this.stateT > this.stateDur) this._next(); break;
      case 'groom':
        if (this.stateT > this.stateDur) { this.needs.groom = 0; this._enter('sit'); } break;
      case 'wander':
        if (this._steer(this.target.x, this.target.z, this.walkSpeed, dt, .15) || this.stateT > 14) this._next(); break;
      case 'goSleep':
        if (this._steer(this.target.x, this.target.z, this.walkSpeed, dt, .12) || this.stateT > 16) this._enter('sleep'); break;
      case 'sleep':
        if (this.dPlayer < .5 && this.trust < 40) { this.fear = Math.min(1, this.fear + .5); this._enter('idle'); break; }
        if (this.stateT > this.stateDur || this.needs.energy >= 1) this._enter('stretch'); break;
      case 'stretch':
        if (this.stateT > this.stateDur) this._enter('idle'); break;
      case 'goEat':
        if (this._steer(this.target.x, this.target.z, this.walkSpeed, dt, .1) || this.stateT > 14) { this._enter('eat'); this.eatFace = { x: this.target.fx ?? cp.x, z: this.target.fz ?? cp.z + 1 }; } break;
      case 'eat':
        if (this.eatFace) this._face(this.eatFace.x, this.eatFace.z, dt);
        if (this.stateT > this.stateDur) { if (this.eatKind === 'water') this.needs.thirst = 0; else this.needs.hunger = 0; this._enter('sit'); } break;
      case 'goPerch':
        if (this._steer(this.target.x, this.target.z, this.walkSpeed, dt, .1) || this.stateT > 14) {
          this._face(this.perch.x, this.perch.z, 1);
          this._startJump({ x: this.perch.x, y: this.perch.y, z: this.perch.z }, .75, 'perched');
        } break;
      case 'perched':
        if (this.stateT > this.stateDur) { this._startJump({ x: this.perch.ax, y: 0, z: this.perch.az }, .7, 'idle'); }
        break;
      case 'landing':
        if (this.stateT > this.stateDur) { this._enter(this.afterLanding || 'idle'); if (this.state === 'idle' || this.state === 'sit') this.elevated = false; } break;
      case 'flee':
        if (this._steer(this.target.x, this.target.z, 1.6, dt, .2) || this.stateT > 8) this._enter('hide');
        break;
      case 'hide':
        if (this.fear > .6 && this.dPlayer < .7) this._vocal('hiss');
        if (this.stateT > this.stateDur && this.fear < .15) { this._enter('idle'); }
        break;
      case 'approach': {
        const goal = this.attentionPos && this.attentionT > 0 ? this.attentionPos : pp;
        const arrived = this._steer(goal.x, goal.z, this.walkSpeed, dt, .75);
        if (arrived || this.stateT > 14) { this.needs.social = 0; this._vocal('meow', true); this._enter('sit'); }
        break;
      }
      case 'petted': break;
      case 'chase': {
        const b = ctx.ball;
        if (!b || b.held) { this._next(); break; }
        const dx = b.pos.x - cp.x, dz = b.pos.z - cp.z, d = Math.hypot(dx, dz);
        const sp = this.calmChase ? .55 : (d > 1.2 ? 1.7 : .9);
        const arrived = this._steer(b.pos.x, b.pos.z, sp, dt, .17);
        if (arrived || d < .2) {
          const L = d || 1;
          b.nudge(dx / L * (.9 + Math.random() * .9), .9 + Math.random() * .7, dz / L * (.9 + Math.random() * .9));
          this._vocal('chirp', true); this.needs.play = Math.max(0, this.needs.play - .25);
          this._enter('watch'); break;
        }
        if (this.stateT > 12) this._next(); break;
      }
      case 'watch':
        if (this.stateT > this.stateDur) { if (ctx.ball && !ctx.ball.held && ctx.ball.speed > .4 && this.fear < .3) { this.calmChase = false; this._begin('chase'); } else this._next(); }
        break;
      case 'zoomies':
        this.zoomT -= dt; this.zoomRetarget -= dt;
        if (this.zoomRetarget <= 0 || !this.target) { this.target = this._randomPoint(); this.zoomRetarget = 1 + Math.random() * .8; }
        this._steer(this.target.x, this.target.z, 2.1, dt, .25);
        if (this.zoomT <= 0) this._enter('sit');
        break;
    }
  }
}
