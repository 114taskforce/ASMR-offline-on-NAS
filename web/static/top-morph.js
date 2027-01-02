/* 顶部导航 ↔ 圆形返回键：灵动岛式自然收缩 / 展开 */
(function () {
  "use strict";
  if (window.TopMorph) return;

  var reduced = false;
  try { reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* 忽略 */ }

  var overlay = null;
  var blob = null;

  function ensureOverlay() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.id = "top-morph";
    overlay.setAttribute("aria-hidden", "true");
    blob = document.createElement("span");
    blob.className = "top-morph__blob";
    overlay.appendChild(blob);
    (document.body || document.documentElement).appendChild(overlay);
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }
  function easeOutCubic(t) {
    // 快出慢收的非线性缓动：起步迅速、收尾柔和，带一点张力但不越界
    return 1 - Math.pow(1 - t, 3);
  }
  function radiusOf(r) {
    return r.w > r.h * 1.8 ? Math.min(12, r.h / 2) : Math.min(r.w, r.h) / 2;
  }

  function play(fromRect, toRect, opts) {
    opts = opts || {};
    if (!fromRect || !toRect || reduced) return Promise.resolve();
    var from = { x: fromRect.left, y: fromRect.top, w: fromRect.width, h: fromRect.height };
    var to = { x: toRect.left, y: toRect.top, w: toRect.width, h: toRect.height };
    if (from.w < 2 || from.h < 2 || to.w < 2 || to.h < 2) return Promise.resolve();

    ensureOverlay();

    var duration = opts.duration || 250;
    var fromL = from.x;
    var fromR = from.x + from.w;
    var fromT = from.y;
    var fromB = from.y + from.h;
    var toL = to.x;
    var toR = to.x + to.w;
    var toT = to.y;
    var toB = to.y + to.h;
    var startRadius = radiusOf(from);
    var endRadius = radiusOf(to);
    var vw = window.innerWidth || document.documentElement.clientWidth || 0;
    var vh = window.innerHeight || document.documentElement.clientHeight || 0;

    // 先按起始矩形初始化，避免显示瞬间出现在 (0,0) 造成闪动
    blob.style.width = from.w.toFixed(2) + "px";
    blob.style.height = from.h.toFixed(2) + "px";
    blob.style.borderRadius = startRadius.toFixed(2) + "px";
    blob.style.transform = "translate(" + fromL.toFixed(2) + "px," + fromT.toFixed(2) + "px)";
    overlay.classList.add("show");

    var startTime = performance.now();
    var resolveDone;
    var done = new Promise(function (resolve) { resolveDone = resolve; });

    function frame(now) {
      var t = clamp01((now - startTime) / duration);
      var e = easeOutCubic(t);
      // 四条边分别做单调插值：只会在起止矩形之间变化，
      // 不会越过按钮左边缘，也不会冲出屏幕范围。
      var l = lerp(fromL, toL, e);
      var r = lerp(fromR, toR, e);
      var top = lerp(fromT, toT, e);
      var bottom = lerp(fromB, toB, e);
      if (vw > 0) {
        l = Math.max(0, l);
        r = Math.min(vw, r);
      }
      if (vh > 0) {
        top = Math.max(0, top);
        bottom = Math.min(vh, bottom);
      }
      var w = Math.max(1, r - l);
      var h = Math.max(1, bottom - top);
      var radius = lerp(startRadius, endRadius, e);
      radius = Math.min(radius, w / 2, h / 2);
      blob.style.width = w.toFixed(2) + "px";
      blob.style.height = h.toFixed(2) + "px";
      blob.style.borderRadius = radius.toFixed(2) + "px";
      blob.style.transform = "translate(" + l.toFixed(2) + "px," + top.toFixed(2) + "px)";

      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        overlay.classList.remove("show");
        resolveDone();
      }
    }

    requestAnimationFrame(frame);
    return done;
  }

  window.TopMorph = { play: play };
})();
