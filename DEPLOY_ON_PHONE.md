# Deploy Pawprints VR using only your Samsung phone (GitHub Pages, free, HTTPS)

Total time: ~15 minutes the first time. Menu names on GitHub change now and then; if a button is named slightly differently, look for the closest one.

## 1. Unzip on the phone
1. Download `pawprints-vr.zip` to your phone (it lands in **Downloads**).
2. Open **My Files** -> **Downloads** -> tap the ZIP -> **Extract** (choose "Extract here" or a folder). You now have a folder `pawprints-vr` with 12 files, no sub-folders.

## 2. Create a GitHub account and repository
1. In Chrome go to **github.com** -> Sign up (free). Confirm your e-mail.
2. Tap the **+** (top right) -> **New repository**.
3. Name: `pawprints-vr`. Choose **Public** (free Pages needs public). Tap **Create repository**.

## 3. Upload the files
1. On the empty repository page tap **uploading an existing file** (or **Add file -> Upload files**).
   * If you don't see it: Chrome menu (three dots) -> tick **Desktop site**, reload.
2. Tap **choose your files** -> Android file picker -> open Downloads/pawprints-vr -> long-press one file -> **Select all** -> **Done/Open**.
3. Wait until all files show in the list (index.html, style.css, main.js, cat.js, brain.js, room.js, audio.js, toy.js, xrinput.js, loader.js, README.md, DEPLOY_ON_PHONE.md).
4. Scroll down -> **Commit changes**.

## 4. Turn on the website
1. In the repository: **Settings** -> **Pages** (left menu; on phone tap the menu icon first).
2. Under **Build and deployment**: Source = **Deploy from a branch**. Branch = **main**, folder = **/ (root)** -> **Save**.
3. Wait 1-3 minutes and refresh the page. A banner appears: *Your site is live at* **https://YOURNAME.github.io/pawprints-vr/**
   (HTTPS is automatic — WebXR requires it.)

## 5. Test on the phone first
Open that address in Chrome on the Samsung. You should see the **Pawprints** start screen. Tap **Preview on this screen**: the room and kitten appear.
If you see a red box with text, that's the error message — send it to me.

## 6. Open it on the Quest 3S
1. Put on the Quest -> open **Browser**.
2. Type the same address (or use the Quest's voice-typing / pair keyboard). Bookmark it.
3. The status list should show green dots. Tap/point at **Play in VR** with the controller trigger.
   If the browser asks for permission to enter immersive mode, accept.
4. For passthrough: **Play in Mixed Reality**. (Experimental.)
5. To leave VR: press the Meta button and choose **Exit**, or press the Quest menu button and exit.

## 7. Updating the game later
* Edit: open the file on GitHub -> pencil icon -> change -> **Commit changes**.
* Or re-upload a new file with the same name (Add file -> Upload files) — it replaces the old one.
* Pages republishes in about a minute. In Quest Browser, close the tab and reopen the address if you still see the old version.

## Optional: faster, more reliable loading
The game downloads Babylon.js from a CDN (jsDelivr). To host it yourself, upload a copy of `babylon.js`
(from the `babylonjs` package, v7.x) next to `index.html`; the loader tries that file first.

## Other hosts that accept uploads from a phone
Cloudflare Pages ("Direct Upload") and Netlify Drop also host static sites over HTTPS. I haven't verified their current phone upload UI,
so GitHub Pages is the recommended route above.
