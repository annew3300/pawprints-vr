/* ==========================================================================
 * main.js — Pawprints VR entry point
 *   engine + scene + lights -> room -> kitten (model + brain + audio) -> XR
 *
 * Modes
 *   preview : plain screen (phone/desktop). Drag = look, tap kitten = pet, tap floor = drop ball.
 *   vr      : immersive-vr, teleport locomotion, controller petting / ball.
 *   ar      : immersive-ar (Quest passthrough). Kitten spawns ~1.3 m in front of you. (experimental)
 *
 * URL options (handy for testing from a phone):
 *   ?personality=playful   shy | playful | lazy | affectionate | curious | energetic | independent | clingy | mischievous
 *   ?trust=70              start with a high trust level (0-100) to see friendly behaviour right away
 * ========================================================================== */
import { buildRoom } from './room.js';
import { CatModel, COATS } from './cat.js';
import { CatBrain, PERSONALITIES } from './brain.js';
import { CatAudio } from './audio.js';
import { Ball } from './toy.js';
import { XRInput } from './xrinput.js';

const $ = id => document.getElementById(id);
const errBox = $('errors');
function logError(msg) { errBox.hidden = false; errBox.textContent += msg + '\n'; console.error(msg); }
window.addEventListener('error', e => logError('Error: ' + e.message + ' (' + String(e.filename || '').split('/').pop() + ':' + e.lineno + ')'));
window.addEventListener('unhandledrejection', e => logError('Promise: ' + ((e.reason && e.reason.message) || e.reason)));

function setStatus(rows) {
  $('status').innerHTML = '';
  for (const [text, cls] of rows) { const li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls; $('status').appendChild(li); }
}

async function boot() {
  const params = new URLSearchParams(location.search);
  const personality = PERSONALITIES[params.get('personality')] ? params.get('personality') : 'shy';
  const startTrust = params.has('trust') ? Math.max(0, Math.min(100, Number(params.get('trust')))) : undefined;
  $('personality').value = personality;
  $('personality').addEventListener('change', e => { const p = new URLSearchParams(location.search); p.set('personality', e.target.value); location.search = p.toString(); });

  try { await window.babylonReady; }
  catch (e) { $('loading').textContent = e.message; $('loading').classList.add('err'); return; }
  $('loading').textContent = 'Building the living room…';
  await new Promise(r => setTimeout(r, 30));

  const B = BABYLON, V3 = B.Vector3;

  /* ---------- engine / scene ---------- */
  const canvas = $('renderCanvas');
  const engine = new B.Engine(canvas, true, { antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' }, false);
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 2));
  const scene = new B.Scene(engine);
  const OPAQUE = new B.Color4(.11, .08, .14, 1), CLEAR = new B.Color4(0, 0, 0, 0);
  scene.clearColor = OPAQUE; scene.skipPointerMovePicking = true;

  const hemi = new B.HemisphericLight('hemi', new V3(.1, 1, .2), scene);
  hemi.intensity = .85; hemi.diffuse = new B.Color3(1, .96, .9); hemi.groundColor = new B.Color3(.55, .42, .38);
  const sun = new B.DirectionalLight('sun', new V3(-.3, -.8, -.55), scene);
  sun.position = new V3(1.5, 3.5, 3); sun.intensity = .85; sun.diffuse = new B.Color3(1, .9, .72); sun.shadowMinZ = .5; sun.shadowMaxZ = 12;
  const sg = new B.ShadowGenerator(1024, sun);
  sg.usePercentageCloserFiltering = true; sg.filteringQuality = B.ShadowGenerator.QUALITY_LOW; sg.bias = .003; sg.normalBias = .01;

  /* ---------- cameras ---------- */
  const orbitCam = new B.ArcRotateCamera('orbit', -Math.PI / 2, 1.2, 3.6, new V3(.2, .3, .4), scene);
  orbitCam.lowerRadiusLimit = 1; orbitCam.upperRadiusLimit = 6; orbitCam.upperBetaLimit = 1.5; orbitCam.minZ = .05; orbitCam.wheelPrecision = 60;
  orbitCam.attachControl(canvas, true);
  scene.activeCamera = orbitCam;
  // XR copies this camera's yaw + position (height is ignored) as the VR start spot
  const startCam = new B.UniversalCamera('start', new V3(0, 1.6, -1.7), scene);
  startCam.setTarget(new V3(0, 1.2, 0)); startCam.minZ = .05;

  /* ---------- world ---------- */
  const room = buildRoom(scene, sg);
  const audio = new CatAudio();
  const cat = new CatModel(scene, sg, COATS.orangeTabby);
  cat.root.position.copyFrom(room.catStart); cat.root.rotation.y = Math.PI;
  const ball = new Ball(scene, sg, room.env.bounds); ball.place(room.ballStart.x, room.ballStart.y, room.ballStart.z);
  const brain = new CatBrain(cat, room.env, audio, { personality, trust: startTrust });

  const arEnv = {
    bounds: { circle: { x: 0, z: -.4, r: 1.7 } }, obstacles: [],
    hide: [{ x: -1.4, z: -1.3 }, { x: 1.4, z: -1.3 }, { x: 0, z: .9 }], sleep: [{ x: 1.0, z: -.3 }], food: null, water: null, perches: []
  };
  let currentWorld = 'room';
  function setWorld(mode) {                       // 'room' (preview + VR) or 'ar'
    const wantAR = mode === 'ar';
    if (wantAR && currentWorld !== 'ar') {
      room.setVisible(false); scene.clearColor = CLEAR; currentWorld = 'ar';
      brain.setEnvironment(arEnv); ball.bounds = arEnv.bounds;
      cat.root.position.set(0, 0, -.4); cat.root.rotation.y = 0; ball.place(.3, .6, -.9);
    } else if (!wantAR && currentWorld !== 'room') {
      room.setVisible(true); scene.clearColor = OPAQUE; currentWorld = 'room';
      brain.setEnvironment(room.env); ball.bounds = room.env.bounds;
      cat.root.position.copyFrom(room.catStart); ball.place(room.ballStart.x, room.ballStart.y, room.ballStart.z);
    }
  }

  /* ---------- WebXR ---------- */
  const sup = { vr: false, ar: false };
  if (navigator.xr) {
    try { sup.vr = await navigator.xr.isSessionSupported('immersive-vr'); } catch (e) { /* ignore */ }
    try { sup.ar = await navigator.xr.isSessionSupported('immersive-ar'); } catch (e) { /* ignore */ }
  }
  let xr = null, xrInput = null, inXR = false, menuVisible = true;

  const game = {
    onGrab(h) { if (ball.held) return; if (V3.Distance(h.pos, ball.pos) < .35) { ball.grab(h); h.holding = true; xrInput.haptic(h, .3, 60); } },
    onRelease(h) { if (ball.held === h) { ball.release(h.vel.scale(1.15)); h.holding = false; } },
    onTrigger(h) { brain.callCat(h.pos); xrInput.haptic(h, .1, 30); }
  };

  if (sup.vr || sup.ar) {
    try {
      xr = await scene.createDefaultXRExperienceAsync({ disableDefaultUI: true, floorMeshes: [room.floor], optionalFeatures: true });
      xrInput = new XRInput(scene, xr, game);
      xr.baseExperience.onStateChangedObservable.add(state => {
        if (state === B.WebXRState.IN_XR) { inXR = true; showMenu(false); }
        else if (state === B.WebXRState.NOT_IN_XR) {
          inXR = false; setWorld('room'); scene.activeCamera = orbitCam; xrInput.setMarkersVisible(false);
          showMenu(true);
        }
      });
    } catch (e) { logError('WebXR setup failed: ' + e.message); xr = null; }
  }

  async function enterXR(mode) {
    if (!xr) return;
    audio.init();                                   // needs the user gesture
    setWorld(mode === 'ar' ? 'ar' : 'room');
    scene.activeCamera = startCam; showMenu(false);
    try {
      await xr.baseExperience.enterXRAsync(mode === 'ar' ? 'immersive-ar' : 'immersive-vr', 'local-floor', xr.renderTarget);
    } catch (e) {
      logError('Could not start ' + (mode === 'ar' ? 'Mixed Reality' : 'VR') + ': ' + e.message);
      setWorld('room'); scene.activeCamera = orbitCam; showMenu(true);
    }
  }

  /* ---------- UI ---------- */
  function showMenu(v) { menuVisible = v; $('menu').classList.toggle('hidden', !v); $('hud').hidden = v || inXR; }
  $('btnPreview').onclick = () => { audio.init(); setWorld('room'); scene.activeCamera = orbitCam; showMenu(false); };
  $('btnVR').onclick = () => enterXR('vr');
  $('btnMR').onclick = () => enterXR('ar');
  $('btnMenu').onclick = () => showMenu(true);

  const eng = `Babylon.js ${B.Engine.Version}`;
  setStatus([
    [eng + ' (' + String(window.__babylonSource || '').replace(/^https?:\/\//, '').split('/')[0] + ')', 'ok'],
    [location.protocol === 'https:' || location.hostname === 'localhost' ? 'Secure connection (HTTPS)' : 'Not HTTPS - WebXR needs HTTPS!', window.isSecureContext ? 'ok' : 'no'],
    [navigator.xr ? 'WebXR is available' : 'WebXR not available in this browser (use Meta Quest Browser)', navigator.xr ? 'ok' : 'no'],
    [sup.vr ? 'Immersive VR supported' : 'Immersive VR not supported here', sup.vr ? 'ok' : 'no'],
    [sup.ar ? 'Mixed Reality (passthrough) supported' : 'Mixed Reality not supported here', sup.ar ? 'ok' : 'no']
  ]);
  $('btnPreview').disabled = false;
  $('btnVR').disabled = !(xr && sup.vr);
  $('btnMR').disabled = !(xr && sup.ar);
  $('loading').hidden = true;

  /* ---------- phone / desktop preview input ---------- */
  scene.onPointerObservable.add(pi => {
    if (pi.type !== B.PointerEventTypes.POINTERTAP || inXR || menuVisible) return;
    const pk = scene.pick(scene.pointerX, scene.pointerY, m => m.isPickable);
    if (!pk || !pk.hit) return;
    audio.init();
    if (pk.pickedMesh.metadata && pk.pickedMesh.metadata.cat) brain.tapPet(cat.getHeadPos().clone());
    else if (pk.pickedMesh === room.floor) ball.dropAt(pk.pickedPoint);
  });
  window.addEventListener('resize', () => engine.resize());

  /* ---------- game loop ---------- */
  const previewPlayer = room.playerStart.clone(), previewHead = new V3(0, 1.6, -1.7);
  let hudT = 0;
  scene.onBeforeRenderObservable.add(() => {
    const dt = Math.min(.05, (engine.getDeltaTime() || 16) / 1000);
    const cam = scene.activeCamera;
    let playerPos = previewPlayer, playerHead = previewHead;
    if (inXR && cam) { playerHead = cam.globalPosition; playerPos = playerHead; }

    if (inXR && xrInput) {
      xrInput.update(dt);
      for (const h of xrInput.hands.values()) {
        if (!h.valid) continue;
        if (h.holding) { ball.pos.copyFrom(h.pos); continue; }
        const dHead = V3.Distance(h.pos, cat.getHeadPos()), dBody = V3.Distance(h.pos, cat.getTorsoPos());
        const zone = dHead < .15 ? 'head' : (dBody < .18 ? 'back' : null);
        if (zone) {
          const res = brain.petting(dt, zone, h.speed, h.pos);
          if (res === 'ok' && h.speed > .05) { h.hapT = (h.hapT || 0) - dt; if (h.hapT <= 0) { xrInput.haptic(h, .12, 30); h.hapT = .25; } }
          else if (res === 'scare') xrInput.haptic(h, .4, 80);
        }
      }
    }

    ball.update(dt);
    brain.update(dt, { playerPos, playerHead, ball });
    cat.update(dt);

    if (audio.ctx && cam) { audio.setListener(cam.globalPosition, cam.getForwardRay(1).direction); audio.setCatPos(cat.getHeadPos()); }

    hudT -= dt; if (hudT <= 0 && !menuVisible) { hudT = .3; $('debug').textContent = brain.debug(); }
  });

  engine.runRenderLoop(() => { if (menuVisible && !inXR) return; scene.render(); });
  window.__pawprints = { scene, engine, cat, brain, ball, room, xr, audio };      // handy for debugging
}

boot().catch(e => logError('Startup failed: ' + (e && e.message || e)));
