/* T-2269: decorative star-flow backdrop for the public pages only (/, /login, /signup).
   Draws on a canvas behind everything, never takes a click, never touches app state, storage,
   network or routing. If it fails, the site is exactly as before. */
(function () {
  try {
    if (!window.matchMedia || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var PUB = { "/": 1, "/login": 1, "/signup": 1 }, root = document.documentElement;
    var c = document.createElement("canvas"); c.className = "sf-fx"; c.setAttribute("aria-hidden", "true");
    document.body.appendChild(c);
    var x = c.getContext("2d"), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0, S = [], raf = 0, on = false;
    var fine = matchMedia("(pointer: fine)").matches, mx = 0.5, my = 0.5, px = 0.5, py = 0.5, lastY = scrollY, vel = 0, shoot = null;
    var COL = ["255,255,255", "248,166,118", "210,205,132", "246,140,80"];
    function size() {
      W = innerWidth; H = innerHeight; c.width = W * dpr; c.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(220, W * H / 7000)); S = [];
      for (var i = 0; i < n; i++) { var z = Math.random(); S.push({ x: Math.random() * W, y: Math.random() * H, z: z, r: 0.4 + z * 1.4, c: COL[Math.random() < 0.7 ? 0 : 1 + (i % 3)], p: Math.random() * 6.28 }); }
    }
    function check() {
      var want = !!PUB[location.pathname];
      if (want !== on) { on = want; root.classList.toggle("sf-fx-on", on); c.style.display = on ? "" : "none"; if (on) go(); }
    }
    function frame(t) {
      raf = 0; if (!on) return;
      var y = scrollY, dy = y - lastY; lastY = y; vel = vel * 0.9 + dy * 0.1;
      px += (mx - px) * 0.05; py += (my - py) * 0.05;
      var ox = (px - 0.5) * 40, oy = (py - 0.5) * 30;
      x.clearRect(0, 0, W, H);
      for (var i = 0; i < S.length; i++) {
        var s = S[i], sp = 0.08 + s.z * 0.35;
        s.x += sp * 0.6; s.y -= sp * 0.25 + dy * s.z * 0.5;
        if (s.x > W + 10) s.x = -10; if (s.y < -10) s.y = H + 10; if (s.y > H + 10) s.y = -10;
        var tw = 0.55 + 0.45 * Math.sin(t / (700 + s.z * 900) + s.p), sx = s.x + ox * s.z, sy = s.y + oy * s.z;
        var streak = Math.min(30, Math.abs(vel) * s.z * 1.2);
        x.globalAlpha = (0.25 + s.z * 0.6) * tw;
        if (streak > 1.5) { x.strokeStyle = "rgb(" + s.c + ")"; x.lineWidth = s.r; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx, sy + (vel > 0 ? streak : -streak)); x.stroke(); }
        else { x.fillStyle = "rgb(" + s.c + ")"; x.beginPath(); x.arc(sx, sy, s.r, 0, 6.29); x.fill(); }
      }
      if (!shoot && Math.random() < 0.004) shoot = { x: Math.random() * W * 0.6, y: Math.random() * H * 0.4, l: 0 };
      if (shoot) {
        shoot.l += 0.02; var a = shoot.l, hx = shoot.x + a * 520, hy = shoot.y + a * 220;
        var g = x.createLinearGradient(hx - 120, hy - 50, hx, hy); g.addColorStop(0, "rgba(248,166,118,0)"); g.addColorStop(1, "rgba(255,235,210,0.9)");
        x.globalAlpha = Math.sin(Math.PI * Math.min(a, 1)); x.strokeStyle = g; x.lineWidth = 1.5; x.beginPath(); x.moveTo(hx - 120, hy - 50); x.lineTo(hx, hy); x.stroke();
        if (a >= 1) shoot = null;
      }
      x.globalAlpha = 1;
      if (fine) { root.style.setProperty("--sfx", (px * 100).toFixed(1) + "%"); root.style.setProperty("--sfy", (py * 100).toFixed(1) + "%"); }
      if (!document.hidden) raf = requestAnimationFrame(frame);
    }
    function go() { if (!raf && on && !document.hidden) raf = requestAnimationFrame(frame); }
    size(); check();
    addEventListener("resize", size, { passive: true });
    if (fine) addEventListener("pointermove", function (e) { mx = e.clientX / W; my = e.clientY / H; }, { passive: true });
    document.addEventListener("visibilitychange", go);
    ["pushState", "replaceState"].forEach(function (k) {
      var orig = history[k];
      history[k] = function () { var r = orig.apply(this, arguments); setTimeout(check, 0); return r; };
    });
    addEventListener("popstate", check);
  } catch (e) {}
})();
