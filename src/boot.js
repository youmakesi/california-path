/* California Path boot loader.
   Loads CSS + HTML partial + safety filter + app, resolving assets relative
   to THIS script's URL so the same boot.js works on GitHub Pages
   (youmakesi.github.io/california-path/) and inside the Perchance loader. */
(function () {
  "use strict";
  var VERSION = "20261219ag";
  window.CAL_VERSION = VERSION;

  var scriptEl = document.currentScript;
  var bootUrl = (scriptEl && scriptEl.src) || "";
  var base = "";
  try { base = bootUrl ? new URL("../", bootUrl).href : ""; } catch (e) { base = ""; }
  if (base && base.charAt(base.length - 1) !== "/") base += "/";
  window.CAL_ASSET_BASE = base; // game-app resolves src/music/... etc. against this

  function asset(rel) { return base + rel; }
  function withV(url) { return url + (url.indexOf("?") === -1 ? "?" : "&") + "v=" + VERSION; }

  function loadCss(href) {
    var link = document.createElement("link");
    link.rel = "stylesheet"; link.href = withV(asset(href));
    document.head.appendChild(link);
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = withV(asset(src)); s.charset = "utf-8";
      s.onload = resolve; s.onerror = function () { reject(new Error("Failed to load " + src)); };
      document.body.appendChild(s);
    });
  }

  function boot() {
    var root = document.getElementById("cal-root");
    if (!root) { root = document.createElement("div"); root.id = "cal-root"; document.body.appendChild(root); }
    loadCss("src/css/game.css");
    fetch(withV(asset("src/partials/app.html")))
      .then(function (r) { if (!r.ok) throw new Error("partial " + r.status); return r.text(); })
      .then(function (html) { root.innerHTML = html; return loadScript("src/safety-filter.js"); })
      .then(function () { return loadScript("src/game-app.js"); })
      .then(function () {
        if (window.CalGame && window.CalGame.init) window.CalGame.init();
        else throw new Error("CalGame.init missing");
      })
      .catch(function (err) {
        root.innerHTML = '<div class="cal-error"><h2>California Path could not load</h2><p>' +
          String(err && err.message || err) + "</p><p>Check your connection and reload the page.</p></div>";
        if (window.console) console.error(err);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
