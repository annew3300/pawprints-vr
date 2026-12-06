# Pawprints VR — WebXR cat simulator (Milestone 0 + early 1/2/3 prototype)

A browser game for **Meta Quest 3S** (Quest Browser). No APK, no PC, no build step.
Babylon.js + WebXR + plain JavaScript. Everything is procedural, so there are **no asset files** to upload.

## What is in this build

| Milestone | Status in this ZIP |
|---|---|
| 0 – WebXR room, controllers, placeholder kitten | **Done** (orange tabby kitten, living room, teleport, controller markers) |
| 1 – Cute kitten with stand/walk/run/sit/sleep/groom/stretch/eat/crouch/jump poses, blinking, ear twitch, tail, look-at | **Done (procedural placeholder model)** |
| 2 – Autonomous AI + 9 personalities + needs | **Prototype done** (wander, sit, groom, sleep, eat/drink, perch on furniture, chase ball, zoomies, hide) |
| 3 – Trust & bonding (5 stages) | **Prototype done** (fear -> flee/hide, trust grows with calm presence and gentle petting, approach you at higher trust) |
| 4 – VR petting | **Basic**: head + back zones, slow strokes = purr/eyes close, fast hands scare. Belly rubs, chin, paws, hand-tracking: not yet |
| 5 – Sounds/toys/food/routines | **Partial**: synthesised meow, chirp, trill, hiss, purr with spatial audio; yarn ball; food/water bowls |
| 6 – Breeds/colours | Not yet (coat system exists: `COATS` in `cat.js`) |
| 7 – Mixed Reality | **Experimental**: passthrough mode, kitten spawns ~1.3 m in front of you. No plane detection/anchors yet |
| 8 – Optimisation/polish | Not yet |

### Honest status
The code passes syntax checks and a headless simulation of the AI/animation/room build (27 x 10 simulated minutes,
no NaNs, no escapes, no stuck states). **It has NOT been run on a real Quest or in a real browser yet** — the
build environment has no browser/GPU. Expect to report visual tweaks (proportions, pose angles, colours).
The red error box at the bottom of the screen shows any JavaScript error on-screen (no dev console needed).

## Files (flat on purpose — easy to upload from Android)

| File | Purpose |
|---|---|
| `index.html`, `style.css` | Start screen + preview HUD |
| `loader.js` | Loads Babylon.js (local `babylon.js` if present, else CDNs) |
| `main.js` | Engine, scene, lights, XR entry (VR/MR), game loop |
| `room.js` | The living room + data for the AI (bounds, obstacles, hide spots, perches, bowls) |
| `cat.js` | Procedural kitten model + animation system + `COATS` + `POSES` |
| `brain.js` | AI: personalities, needs, fear/trust, behaviours |
| `audio.js` | Synthesised spatial cat sounds |
| `toy.js` | Yarn ball physics |
| `xrinput.js` | Quest controllers: hand markers, grip, trigger, velocity |

## Controls
* **Quest:** thumbstick forward + release = teleport. Grip = grab/throw ball. Trigger = "psst!". Slowly move a controller over the kitten to pet it.
* **Phone/screen preview:** drag = look, tap kitten = pet, tap floor = drop the ball.
* **URL options:** `?personality=playful` (shy, playful, lazy, affectionate, curious, energetic, independent, clingy, mischievous) and `?trust=70` (skip the shy phase to test friendly behaviour).

## Editing from your phone
Edit any file on GitHub in Chrome: open the file -> pencil icon -> change -> **Commit changes**. GitHub Pages republishes in ~1 minute.
Reload in Quest Browser (close and reopen the tab if you still see the old version).
Values you can safely tweak first:
* Kitten colours: `COATS.orangeTabby` in `cat.js`
* Poses: `POSES` in `cat.js` (numbers are metres/radians; see comments for the leg format `[height, forward, rotation, length]`)
* Shyness distances / trust speed: `_fearAndTrust` in `brain.js`
* Personalities: `PERSONALITIES` in `brain.js`
* Room layout: `room.js`

## Replacing the placeholder kitten with a real model (later)
1. Make or buy a rigged, animated **.glb** (e.g. Sketchfab/Quaternius CC0 cats, or a Blender export).
2. Upload it next to `index.html` (GitHub web upload works for .glb).
3. In `cat.js`, load it with `BABYLON.SceneLoader.ImportMeshAsync('', './', 'kitten.glb', scene)`, parent the result to `this.root`,
   and map animation groups (`idle`, `walk`, `sleep`...) to the pose names in `POSES`. The brain only calls
   `cat.setPose(name)`, `cat.setSpeed(v)`, `cat.lookTarget`, `cat.eyeClose`, so it keeps working unchanged.
4. Use Draco/Meshopt-compressed GLB + KTX2 textures when optimising (Milestone 8).

## First test checklist (please report back)
1. Does the start screen show green dots for HTTPS, WebXR, VR? 2. Does **Play in VR** enter immersive mode?
3. Do you see the room, the kitten and pink hand markers on your controllers? 4. Does teleport work?
5. Does the kitten move, and does it run away when you walk toward it? 6. Can you grab/throw the ball (grip)?
7. Any red error text? Photo/screenshot it. 8. Does **Play in Mixed Reality** show your real room with the kitten?
