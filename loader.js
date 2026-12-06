/* Loads Babylon.js before the game starts.
 * Order: local file "babylon.js" (if you add one) -> jsDelivr (pinned) -> jsDelivr (7.x) -> unpkg -> babylonjs CDN.
 * The game (main.js) waits for window.babylonReady.
 * TIP: for fastest/most reliable loading, upload your own copy of babylon.js next to index.html. */
(function () {
  var SOURCES = [
    'babylon.js',
    'https://cdn.jsdelivr.net/npm/babylonjs@7.30.0/babylon.js',
    'https://cdn.jsdelivr.net/npm/babylonjs@7/babylon.js',
    'https://unpkg.com/babylonjs@7/babylon.js',
    'https://cdn.babylonjs.com/babylon.js'
  ];
  function load(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { resolve(src); };
      s.onerror = function () { s.remove(); reject(new Error('failed: ' + src)); };
      document.head.appendChild(s);
    });
  }
  window.babylonReady = (async function () {
    var tried = [];
    for (var i = 0; i < SOURCES.length; i++) {
      try {
        await load(SOURCES[i]);
        if (window.BABYLON) { window.__babylonSource = SOURCES[i]; return SOURCES[i]; }
        tried.push(SOURCES[i] + ' (no BABYLON global)');
      } catch (e) { tried.push(SOURCES[i]); }
    }
    throw new Error('Could not load Babylon.js. Tried:\n' + tried.join('\n') +
      '\nCheck your internet connection, or upload babylon.js next to index.html.');
  })();
})();
