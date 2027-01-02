/**
 * Liquid Glass 光源跟随（纯原生 JS，零依赖）
 * 参考 liquid-glass-ui 的 light-source 模块：
 *  - PC：pointermove 按指针在玻璃元素内的相对位置写入 --lg-light-x / --lg-light-y
 *  - 移动端：deviceorientation 陀螺仪倾角映射光源方向（iOS 需用户手势授权，静默处理）
 * 未启用时保持 CSS 中的默认静态高光，不影响任何既有交互。
 */
(function () {
  'use strict';
  if (window.__lgGlassInit) return;
  window.__lgGlassInit = true;

  var SELECTOR = [
    '.tabs.gooey-nav', '.bulkbar'
  ].join(',');

  var reduced = false;
  try {
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) {
    reduced = false;
  }
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /* ---------- 指针光源：rAF 节流，仅更新当前悬停的玻璃元素 ---------- */
  var pendingEl = null;
  var pendingX = 0;
  var pendingY = 0;
  var rafId = null;

  function flush() {
    rafId = null;
    var el = pendingEl;
    if (!el || !el.isConnected) return;
    var rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var x = clamp(((pendingX - rect.left) / rect.width) * 100, -20, 120);
    var y = clamp(((pendingY - rect.top) / rect.height) * 100, -20, 120);
    el.style.setProperty('--lg-light-x', x.toFixed(1) + '%');
    el.style.setProperty('--lg-light-y', y.toFixed(1) + '%');
  }

  if (!reduced) {
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      var target = e.target;
      var el = target && target.closest ? target.closest(SELECTOR) : null;
      if (!el) return;
      pendingEl = el;
      pendingX = e.clientX;
      pendingY = e.clientY;
      if (rafId == null) rafId = window.requestAnimationFrame(flush);
    }, { passive: true });
  }

  /* ---------- 陀螺仪光源：倾角映射高光方向 ---------- */
  var gyroRaf = null;
  var gyroX = 50;
  var gyroY = 20;

  function applyGyro() {
    gyroRaf = null;
    var els = document.querySelectorAll(SELECTOR);
    for (var i = 0; i < els.length; i++) {
      els[i].style.setProperty('--lg-light-x', gyroX.toFixed(1) + '%');
      els[i].style.setProperty('--lg-light-y', gyroY.toFixed(1) + '%');
    }
  }

  function onDeviceOrientation(e) {
    if (e.gamma == null && e.beta == null) return;
    var gamma = clamp(e.gamma || 0, -45, 45);
    var beta = clamp((e.beta == null ? 45 : e.beta) - 45, -45, 45);
    gyroX = clamp(50 + gamma * 1.6, 0, 100);
    gyroY = clamp(20 + beta * 1.2, -20, 80);
    if (gyroRaf == null) gyroRaf = window.requestAnimationFrame(applyGyro);
  }

  function requestGyroPermission() {
    var DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === 'function') {
      DOE.requestPermission().then(function (state) {
        if (state === 'granted') {
          window.addEventListener('deviceorientation', onDeviceOrientation);
        }
      }).catch(function () { /* 用户拒绝或不可用，保持默认光源 */ });
    }
  }

  var DOE = window.DeviceOrientationEvent;
  if (!reduced) {
    if (DOE && typeof DOE.requestPermission !== 'function') {
      window.addEventListener('deviceorientation', onDeviceOrientation);
    } else if (DOE && typeof DOE.requestPermission === 'function') {
      window.addEventListener('touchend', function onTouch() {
        window.removeEventListener('touchend', onTouch);
        requestGyroPermission();
      }, { once: true });
    }
  }

  /* ==========================================================================
     SVG feDisplacementMap 真实边缘折射（第二层）
     位移贴图（canvas 生成圆角矩形 SDF）→ feDisplacementMap → backdrop-filter: url(#id)
     Chromium 生效；Firefox / Safari 不支持 backdrop-filter url()，自动降级为毛玻璃
     ========================================================================== */
  var REFRACT_SELECTOR = [
    '.tabs.gooey-nav', '.bulkbar'
  ].join(',');

  function isChromium() {
    var ua = navigator.userAgent || '';
    if (/CriOS|FxiOS|EdgiOS/.test(ua)) return false;
    if (/Firefox\//.test(ua)) return false;
    if (/Version\/[\d.]+.*Safari\//.test(ua)) return false;
    return /(Chrome|Chromium|Edg|OPR)\//.test(ua);
  }
  function supportsSvgBackdrop() {
    if (!isChromium()) return false;
    try {
      return !!(window.CSS && CSS.supports && CSS.supports('backdrop-filter', 'url(#lg-probe)'));
    } catch (e) {
      return false;
    }
  }
  if (!supportsSvgBackdrop()) return;

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var svgHost = null;
  var defsEl = null;
  var filterSeq = 0;
  var filterCache = Object.create(null);

  function ensureSvgHost() {
    if (svgHost) return;
    svgHost = document.createElementNS(SVG_NS, 'svg');
    svgHost.setAttribute('aria-hidden', 'true');
    svgHost.setAttribute('width', '0');
    svgHost.setAttribute('height', '0');
    svgHost.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;pointer-events:none;';
    defsEl = document.createElementNS(SVG_NS, 'defs');
    svgHost.appendChild(defsEl);
    (document.body || document.documentElement).appendChild(svgHost);
  }

  var XLINK_NS = 'http://www.w3.org/1999/xlink';
  var REFRACT_STRENGTH = 1; // 折射率 1.00×（形状圆角 0.60、折射圈厚度 1.00× 已对应下方 SDF 参数）

  function smoothStep(a, b, t) {
    t = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function parseRadius(el, w, h) {
    var cs = window.getComputedStyle(el);
    var raw = cs.borderTopLeftRadius || '0';
    var r = parseFloat(raw) || 0;
    if (raw.indexOf('%') >= 0) r = Math.min(w, h) * r / 100;
    return Math.max(0, Math.min(r, Math.min(w, h) / 2));
  }

  /* 位移贴图与 SVG filter：按元素真实像素尺寸与圆角构建 SDF，
     四边等厚折射圈 + 向内采样放大，避免宽条形元素只有左右两端弯曲 */
  function buildFilter(w, h, radius) {
    var key = Math.round(w) + '|' + Math.round(h) + '|' + Math.round(radius);
    if (filterCache[key]) return filterCache[key];
    ensureSvgHost();

    var mw = Math.round(w);
    var mh = Math.round(h);
    var maxPixels = 260000;
    if (mw * mh > maxPixels) {
      var k = Math.sqrt(maxPixels / (mw * mh));
      mw = Math.max(8, Math.round(mw * k));
      mh = Math.max(8, Math.round(mh * k));
    }
    var cv = document.createElement('canvas');
    cv.width = mw;
    cv.height = mh;
    var ctx = cv.getContext('2d');
    if (!ctx) return null;
    var data = new Uint8ClampedArray(mw * mh * 4);
    var raw = new Float32Array(mw * mh * 2);
    var maxRaw = 0;
    var ri = 0;
    var cx = w / 2;
    var cy = h / 2;
    var rad = Math.max(0, Math.min(radius, cx, cy));
    // 折射圈厚度（像素）：四边一致，受元素短边约束
    var bezel = Math.max(8, Math.min(42, Math.min(w, h) * 0.45));
    var maxDisp = Math.min(24, bezel * 0.65 * REFRACT_STRENGTH);
    for (var j = 0; j < mh; j++) {
      var y = ((j + 0.5) / mh) * h;
      for (var i = 0; i < mw; i++) {
        var x = ((i + 0.5) / mw) * w;
        var px = Math.abs(x - cx) - (cx - rad);
        var py = Math.abs(y - cy) - (cy - rad);
        var ax = px > 0 ? px : 0;
        var ay = py > 0 ? py : 0;
        var d = Math.hypot(ax, ay) + Math.min(Math.max(px, py), 0) - rad;
        var t = 1 + d / bezel;
        var dx = 0;
        var dy = 0;
        if (t > 0) {
          if (t > 1) t = 1;
          var f = t * t * (3 - 2 * t);
          var nx, ny;
          if (px > 0 || py > 0) {
            nx = x < cx ? -ax : ax;
            ny = y < cy ? -ay : ay;
          } else if (px > py) {
            nx = x < cx ? -1 : 1;
            ny = 0;
          } else {
            nx = 0;
            ny = y < cy ? -1 : 1;
          }
          var len = Math.hypot(nx, ny) || 1;
          nx /= len;
          ny /= len;
          // 向内（朝中心）采样，形成边缘放大/弯曲的液态玻璃透镜
          dx = -nx * f * maxDisp;
          dy = -ny * f * maxDisp;
        }
        raw[ri++] = dx;
        raw[ri++] = dy;
        var adx = Math.abs(dx);
        var ady = Math.abs(dy);
        if (adx > maxRaw) maxRaw = adx;
        if (ady > maxRaw) maxRaw = ady;
      }
    }
    if (!(maxRaw > 0)) return null;
    var idx = 0;
    for (var p = 0; p < data.length; p += 4) {
      data[p] = (0.5 + raw[idx++] / (2 * maxRaw)) * 255;
      data[p + 1] = (0.5 + raw[idx++] / (2 * maxRaw)) * 255;
      data[p + 2] = 0;
      data[p + 3] = 255;
    }
    ctx.putImageData(new ImageData(data, mw, mh), 0, 0);

    var id = 'lg-refract-' + (++filterSeq);
    var filter = document.createElementNS(SVG_NS, 'filter');
    filter.setAttribute('id', id);
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', w);
    filter.setAttribute('height', h);
    filter.setAttribute('color-interpolation-filters', 'sRGB');
    var mapId = id + '_map';
    var feImg = document.createElementNS(SVG_NS, 'feImage');
    feImg.setAttribute('id', mapId);
    feImg.setAttribute('x', '0');
    feImg.setAttribute('y', '0');
    feImg.setAttribute('width', w);
    feImg.setAttribute('height', h);
    feImg.setAttribute('preserveAspectRatio', 'none');
    feImg.setAttribute('result', mapId);
    feImg.setAttributeNS(XLINK_NS, 'href', cv.toDataURL());
    var feDisp = document.createElementNS(SVG_NS, 'feDisplacementMap');
    feDisp.setAttribute('in', 'SourceGraphic');
    feDisp.setAttribute('in2', mapId);
    feDisp.setAttribute('scale', (2 * maxRaw).toFixed(2));
    feDisp.setAttribute('xChannelSelector', 'R');
    feDisp.setAttribute('yChannelSelector', 'G');
    filter.appendChild(feImg);
    filter.appendChild(feDisp);
    defsEl.appendChild(filter);

    filterCache[key] = { id: id, node: filter };
    return filterCache[key];
  }

  function updateRefraction(el) {
    if (!el || !el.isConnected) return;
    var w = el.offsetWidth || 0;
    var h = el.offsetHeight || 0;
    if (w < 8 || h < 8) return;
    var radius = parseRadius(el, w, h);
    var f = buildFilter(w, h, radius);
    if (!f) return;
    var key = Math.round(w) + 'x' + Math.round(h) + '|' + Math.round(radius);
    if (el.__lgRefractKey === key) return;
    el.__lgRefractKey = key;
    // 背景模糊 3.75px，兼顾折射观感与下方信息可读性
    var val = 'url(#' + f.id + ') blur(3.75px) contrast(1.15) brightness(1.04) saturate(1.1)';
    el.style.setProperty('backdrop-filter', val);
    el.style.setProperty('-webkit-backdrop-filter', val);
  }

  var ro = null;
  var observed = null;
  if (typeof ResizeObserver === 'function') {
    observed = new WeakSet();
    ro = new ResizeObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) updateRefraction(entries[i].target);
    });
  }

  function observeEl(el) {
    if (!el || !ro || observed.has(el)) return;
    observed.add(el);
    ro.observe(el);
    updateRefraction(el);
  }

  function scanRefract(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches && root.matches(REFRACT_SELECTOR)) observeEl(root);
    if (root.querySelectorAll) {
      var els = root.querySelectorAll(REFRACT_SELECTOR);
      for (var i = 0; i < els.length; i++) observeEl(els[i]);
    }
  }

  if (ro) {
    scanRefract(document.body || document.documentElement);
    var moRaf = null;
    var mo = new MutationObserver(function (records) {
      if (moRaf != null) return;
      moRaf = window.requestAnimationFrame(function () {
        moRaf = null;
        for (var i = 0; i < records.length; i++) {
          var added = records[i].addedNodes;
          for (var k = 0; k < added.length; k++) scanRefract(added[k]);
        }
      });
    });
    mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
  }
})();
