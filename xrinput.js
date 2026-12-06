/* ==========================================================================
 * xrinput.js — Quest controller handling (Milestone 0 base, extended in M4)
 *
 *  - tracks each controller's position + velocity (used for petting + throwing)
 *  - shows a small soft "paw" marker at each hand so you can always see it
 *    even if Babylon can't download the official controller models
 *  - squeeze (grip) = grab/throw ball, trigger = "psst!"
 *
 * Teleport locomotion is provided by Babylon's default XR experience.
 * ========================================================================== */
export class XRInput {
  constructor(scene, xr, game) {
    this.scene = scene; this.game = game; this.hands = new Map();
    this.mat = new BABYLON.StandardMaterial('handMat', scene);
    this.mat.diffuseColor = new BABYLON.Color3(1, .72, .75); this.mat.emissiveColor = new BABYLON.Color3(.5, .28, .3); this.mat.specularColor = BABYLON.Color3.Black();
    xr.input.onControllerAddedObservable.add(c => this._add(c));
    xr.input.onControllerRemovedObservable.add(c => this._remove(c));
  }

  _add(ctrl) {
    const B = BABYLON, id = ctrl.uniqueId;
    const marker = B.MeshBuilder.CreateSphere('hand' + id, { diameter: .055, segments: 8 }, this.scene);
    marker.material = this.mat; marker.isPickable = false; marker.setEnabled(false);
    const h = { id, ctrl, marker, pos: new B.Vector3(), last: new B.Vector3(), vel: new B.Vector3(), speed: 0, valid: false, holding: false, firstFrame: true };
    this.hands.set(id, h);
    ctrl.onMotionControllerInitObservable.add(mc => {
      const sq = mc.getComponentOfType('squeeze');
      if (sq) sq.onButtonStateChangedObservable.add(c => { if (c.changes.pressed) { c.pressed ? this.game.onGrab(h) : this.game.onRelease(h); } });
      const tr = mc.getComponentOfType('trigger');
      if (tr) tr.onButtonStateChangedObservable.add(c => { if (c.changes.pressed && c.pressed) this.game.onTrigger(h); });
      h.motion = mc;
    });
  }
  _remove(ctrl) {
    const h = this.hands.get(ctrl.uniqueId); if (!h) return;
    if (h.holding) this.game.onRelease(h);
    h.marker.dispose(); this.hands.delete(ctrl.uniqueId);
  }

  haptic(h, strength = .15, ms = 40) { try { h.motion?.pulse?.(strength, ms); } catch (e) { /* ignore */ } }

  update(dt) {
    for (const h of this.hands.values()) {
      const node = h.ctrl.grip || h.ctrl.pointer;
      if (!node) { h.valid = false; h.marker.setEnabled(false); continue; }
      node.computeWorldMatrix(true);
      h.pos.copyFrom(node.getAbsolutePosition());
      if (h.firstFrame) { h.last.copyFrom(h.pos); h.firstFrame = false; }
      if (dt > 0) {
        const raw = h.pos.subtract(h.last).scaleInPlace(1 / dt);
        BABYLON.Vector3.LerpToRef(h.vel, raw, .35, h.vel);
      }
      h.speed = h.vel.length(); h.last.copyFrom(h.pos);
      h.valid = true; h.marker.position.copyFrom(h.pos); h.marker.setEnabled(true);
    }
  }
  setMarkersVisible(v) { for (const h of this.hands.values()) h.marker.setEnabled(v && h.valid); }
}
