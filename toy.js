/* ==========================================================================
 * toy.js — the yarn ball: simple hand-written physics (gravity, bounce, roll)
 * Later (Milestone 4/5) swap for a physics engine if you need stacking etc.
 * ========================================================================== */
export class Ball {
  constructor(scene, shadowGen, bounds) {
    const B = BABYLON;
    this.r = .04; this.bounds = bounds; this.vel = new B.Vector3(); this.held = null;
    const tex = new B.DynamicTexture('yarn', { width: 128, height: 128 }, scene, true);
    const c = tex.getContext(); c.fillStyle = '#f08aa0'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#ffd6de'; c.lineWidth = 5;
    for (let i = -128; i < 256; i += 18) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 128, 128); c.stroke(); }
    tex.update();
    this.mesh = B.MeshBuilder.CreateSphere('yarnBall', { diameter: this.r * 2, segments: 12 }, scene);
    const m = new B.StandardMaterial('yarnMat', scene); m.diffuseTexture = tex; m.specularColor = B.Color3.Black(); m.emissiveColor = new B.Color3(.15, .08, .1);
    this.mesh.material = m; this.mesh.isPickable = false;
    if (shadowGen) shadowGen.addShadowCaster(this.mesh);
    this.pos = this.mesh.position;
  }
  place(x, y, z) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); }
  dropAt(p) { this.place(p.x, .9, p.z); }
  nudge(vx, vy, vz) { this.vel.set(vx, vy, vz); }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  grab(hand) { this.held = hand; this.vel.set(0, 0, 0); }
  release(v) { this.held = null; this.vel.copyFrom(v); }

  update(dt) {
    if (this.held) return;
    const v = this.vel, p = this.pos, r = this.r;
    v.y -= 9.81 * dt;
    p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
    if (p.y < r) { p.y = r; if (v.y < -.5) v.y = -v.y * .5; else v.y = 0; }
    if (p.y > 2.4) { p.y = 2.4; v.y = -Math.abs(v.y) * .4; }
    if (p.y <= r + .002) {
      const f = Math.exp(-1.5 * dt); v.x *= f; v.z *= f;
      if (Math.hypot(v.x, v.z) < .03) { v.x = 0; v.z = 0; }
    }
    const b = this.bounds;
    if (b.circle) {
      const dx = p.x - b.circle.x, dz = p.z - b.circle.z, d = Math.hypot(dx, dz);
      if (d > b.circle.r) { const nx = dx / d, nz = dz / d; p.x = b.circle.x + nx * b.circle.r; p.z = b.circle.z + nz * b.circle.r;
        const dot = v.x * nx + v.z * nz; if (dot > 0) { v.x -= 1.6 * dot * nx; v.z -= 1.6 * dot * nz; } }
    } else {
      if (p.x < b.minX) { p.x = b.minX; v.x = Math.abs(v.x) * .6; } if (p.x > b.maxX) { p.x = b.maxX; v.x = -Math.abs(v.x) * .6; }
      if (p.z < b.minZ) { p.z = b.minZ; v.z = Math.abs(v.z) * .6; } if (p.z > b.maxZ) { p.z = b.maxZ; v.z = -Math.abs(v.z) * .6; }
    }
    this.mesh.rotation.x += v.z * dt / r; this.mesh.rotation.z -= v.x * dt / r;
  }
}
