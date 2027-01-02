/* PeekRating —— React Bits 的 <PeekRating /> 原生移植版
 *
 * 悬停时星星逐级抬升、指针所在星放大、气泡显示标签；点击落下后目标星弹一下。
 * 用法：
 *   var api = PeekRating.mount(el, { value: 3, onChange: fn });
 *   api.set(5);           // 静默更新数值
 *   api.destroy();
 */
(function () {
  "use strict";

  var EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
  var STAR_D =
    "M12 2.35c.24 0 .46.13.57.34l2.42 4.9 5.41.79c.5.07.7.69.34 1.04l-3.92 3.82.93 5.39" +
    "c.09.5-.44.88-.88.64L12 16.77l-4.87 2.56c-.44.24-.97-.14-.88-.64l.93-5.39-3.92-3.82" +
    "c-.36-.35-.16-.97.34-1.04l5.41-.79 2.42-4.9c.11-.21.33-.34.57-.34z";

  function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }
  function reduced() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function mount(host, opts) {
    if (!host) return null;
    opts = opts || {};
    var count = opts.count || 5;
    var labels = opts.labels || [];
    var lift = opts.lift == null ? 6 : opts.lift;
    var magnify = opts.magnify == null ? 1.15 : opts.magnify;
    var popScale = opts.popScale == null ? 1.3 : opts.popScale;
    var showTip = opts.showTip !== false;
    var allowClear = opts.allowClear !== false;
    var readOnly = !!opts.readOnly;
    var disabled = !!opts.disabled;
    var size = opts.size || 28;
    var rise = opts.riseDuration || 320;

    var value = clamp(opts.value || 0, 0, count);
    var hover = null;
    var pressing = false;
    var pointerId = null;
    var settled = false;
    var rect = null;

    var tipH = clamp(Math.round(size * 0.72), 25, 34);
    var room = readOnly ? 0 : Math.round(lift + tipH + Math.max(0, magnify - 1) * size + 5);

    var root = document.createElement("div");
    root.className = "peek-rating" + (opts.className ? " " + opts.className : "");
    root.setAttribute("role", readOnly ? "img" : "radiogroup");
    root.setAttribute("aria-label", opts.ariaLabel || "评价");
    if (disabled) root.setAttribute("aria-disabled", "true");
    root.style.setProperty("--pr-active", opts.activeColor || "#ffb627");
    root.style.setProperty("--pr-idle", opts.idleColor || "#52525b");
    root.style.setProperty("--pr-tip", opts.tipColor || "#202023");
    root.style.setProperty("--pr-tip-text", opts.tipTextColor || "#f5f5f5");
    root.style.setProperty("--pr-size", size + "px");
    root.style.setProperty("--pr-gap", (opts.gap == null ? Math.round(size * 0.22) : opts.gap) + "px");
    root.style.setProperty("--pr-room", room + "px");
    root.style.setProperty("--pr-tip-height", tipH + "px");
    root.style.setProperty("--pr-rise", rise + "ms");
    if (readOnly) root.classList.add("peek-rating--ro");

    var row = document.createElement("div");
    row.className = "peek-rating__row";

    var tip = null;
    if (!readOnly && showTip) {
      tip = document.createElement("span");
      tip.className = "peek-rating__tip";
      tip.setAttribute("aria-hidden", "true");
      row.appendChild(tip);
    }

    var stars = [];
    var lifts = [];
    var glyphs = [];

    for (var i = 0; i < count; i++) {
      var star = document.createElement(readOnly ? "span" : "button");
      star.className = "peek-rating__star";
      if (!readOnly) {
        star.type = "button";
        star.setAttribute("role", "radio");
        star.setAttribute("aria-label", (i + 1) + " / " + count + (labels[i] ? "，" + labels[i] : ""));
        star.tabIndex = -1;
      }
      var liftEl = document.createElement("span");
      liftEl.className = "peek-rating__lift";
      var glyph = document.createElement("span");
      glyph.className = "peek-rating__glyph";
      glyph.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + STAR_D + '"/></svg>';
      liftEl.appendChild(glyph);
      star.appendChild(liftEl);
      row.appendChild(star);
      stars.push(star);
      lifts.push(liftEl);
      glyphs.push(glyph);
    }
    root.appendChild(row);

    function paint() {
      var previewing = hover !== null && !settled;
      var shown = previewing ? hover + 1 : value;
      var still = reduced();
      for (var i = 0; i < count; i++) {
        var lifted = previewing && !still && i <= hover;
        lifts[i].style.transform = lifted
          ? "translateY(" + (-lift * Math.max(0.25, 1 - (hover - i) * 0.22)) + "px) scale(" +
            (i === hover ? magnify : 1) + ")"
          : "translateY(0px) scale(1)";
        glyphs[i].dataset.lit = i < shown ? "true" : "false";
        if (!readOnly) stars[i].setAttribute("aria-checked", value === i + 1 ? "true" : "false");
        if (!readOnly) {
          stars[i].tabIndex = value === 0 ? (i === 0 ? 0 : -1) : (value === i + 1 ? 0 : -1);
        }
      }
      if (readOnly) root.setAttribute("aria-label", value + " / " + count);
      if (!tip) return;
      if (previewing) {
        var slot = row.clientWidth / count;
        var wasHidden = tip.dataset.show !== "true";
        if (wasHidden) tip.style.transition = "none";
        tip.textContent = labels[hover] != null ? labels[hover] : String(hover + 1);
        tip.style.transform = "translate(calc(" + slot * (hover + 0.5) + "px - 50%), 0)";
        if (wasHidden) {
          void tip.offsetWidth;
          tip.style.transition = "";
        }
        tip.dataset.show = "true";
      } else {
        tip.dataset.show = "false";
      }
    }

    function setHover(index) {
      if (index === hover) return;
      hover = index;
      if (index !== null) settled = false;
      paint();
    }

    function measure() {
      rect = row.getBoundingClientRect();
    }

    function indexAt(x, y) {
      if (!rect || !rect.width) return null;
      if (pressing && (y < rect.top - size || y > rect.bottom + size)) return null;
      var idx = clamp(Math.floor(((x - rect.left) / rect.width) * count), 0, count - 1);
      return idx;
    }

    function commit(next, pop) {
      value = clamp(next, 0, count);
      settled = true;
      paint();
      if (pop !== false && value > 0 && popScale > 1 && !reduced()) {
        var glyph = glyphs[value - 1];
        if (glyph && typeof glyph.animate === "function") {
          glyph.getAnimations().forEach(function (a) { a.cancel(); });
          glyph.animate([
            { transform: "scale(1)", easing: EASE_OUT },
            { transform: "scale(" + popScale + ")", offset: 0.35, easing: EASE_OUT },
            { transform: "scale(1)" }
          ], { duration: 300 });
        }
      }
      if (typeof opts.onChange === "function") opts.onChange(value);
    }

    if (!readOnly) {
      root.addEventListener("keydown", function (e) {
        if (disabled) return;
        var min = allowClear ? 0 : 1;
        var next;
        switch (e.key) {
          case "ArrowRight": next = clamp(value + 1, min, count); break;
          case "ArrowLeft": next = clamp(value - 1, min, count); break;
          case "ArrowUp": next = clamp(value + 1, min, count); break;
          case "ArrowDown": next = clamp(value - 1, min, count); break;
          case "Home": next = 1; break;
          case "End": next = count; break;
          case "Backspace":
          case "Delete":
            if (!allowClear) return;
            next = 0;
            break;
          case " ":
          case "Enter": {
            var idx = stars.indexOf(e.target);
            if (idx === -1) return;
            next = allowClear && idx + 1 === value ? 0 : idx + 1;
            break;
          }
          default:
            return;
        }
        e.preventDefault();
        hover = null;
        commit(next, false);
        stars[Math.max(next, 1) - 1].focus();
      });

      row.addEventListener("pointerenter", function (e) {
        if (disabled || e.pointerType !== "mouse") return;
        measure();
      });
      row.addEventListener("pointerdown", function (e) {
        if (disabled || e.button !== 0 || pointerId !== null) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
        pointerId = e.pointerId;
        pressing = true;
        measure();
        setHover(indexAt(e.clientX, e.clientY));
      });
      row.addEventListener("pointermove", function (e) {
        if (disabled) return;
        if (e.pointerType !== "mouse" && !pressing) return;
        if (pressing && e.pointerId !== pointerId) return;
        if (!pressing && !rect) measure();
        setHover(indexAt(e.clientX, e.clientY));
      });
      var endPress = function (e) {
        if (!pressing || e.pointerId !== pointerId) return;
        pressing = false;
        pointerId = null;
        if (e.type === "pointerup" && hover !== null) {
          var next = hover + 1;
          commit(allowClear && next === value ? 0 : next);
        }
        if (e.type !== "pointerup" || e.pointerType !== "mouse") setHover(null);
      };
      row.addEventListener("pointerup", endPress);
      row.addEventListener("pointercancel", endPress);
      row.addEventListener("lostpointercapture", endPress);
      row.addEventListener("pointerleave", function () {
        if (!pressing) setHover(null);
      });
      stars.forEach(function (star) {
        star.addEventListener("click", function (e) {
          if (disabled || e.detail !== 0) return;   // 键盘触发的激活
          var idx = stars.indexOf(star);
          commit(allowClear && idx + 1 === value ? 0 : idx + 1, false);
        });
      });
    }

    paint();
    host.appendChild(root);

    return {
      root: root,
      get: function () { return value; },
      set: function (v) {
        value = clamp(v || 0, 0, count);
        hover = null;
        paint();
      },
      setDisabled: function (on) {
        disabled = !!on;
        root.classList.toggle("is-disabled", disabled);
      },
      destroy: function () {
        if (root.parentNode) root.parentNode.removeChild(root);
      }
    };
  }

  window.PeekRating = { mount: mount };
})();
