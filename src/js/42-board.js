/* ===========================================================================
   The choice dart. When the dart is deciding a preference rather than a
   place, the board is the stage instead of the map — same states, same beats.
   =========================================================================== */
DT.board = (function(){
  let cv, ctx, out, titleEl, subEl, wrap, spin = 0, opts = [], raf = null;

  function bind(){
    wrap = document.getElementById("board");
    cv = document.getElementById("boardCanvas");
    ctx = cv.getContext("2d");
    out = document.getElementById("boardOut");
    titleEl = document.getElementById("boardTitle");
    subEl = document.getElementById("boardSub");
  }
  function size(){
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const s = cv.clientWidth;
    cv.width = s * dpr; cv.height = s * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return s;
  }
  function draw(dart){
    const s = size(), c = s / 2, R = c - 16;
    ctx.clearRect(0, 0, s, s);
    const step = Math.PI * 2 / opts.length;
    for (let i = 0; i < opts.length; i++){
      const a0 = spin + i * step - Math.PI / 2 - step / 2;
      ctx.beginPath(); ctx.moveTo(c, c);
      ctx.arc(c, c, R, a0, a0 + step); ctx.closePath();
      ctx.fillStyle = i % 2 ? "rgba(18,184,176,.20)" : "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = "rgba(16,42,67,.14)"; ctx.lineWidth = 1; ctx.stroke();
      /* keep every label the right way up, whichever side of the wheel it is on */
      const mid = a0 + step / 2;
      const flip = Math.cos(mid) < 0;
      ctx.save();
      ctx.translate(c, c); ctx.rotate(mid + (flip ? Math.PI : 0));
      ctx.textAlign = flip ? "left" : "right"; ctx.textBaseline = "middle";
      ctx.fillStyle = "#102A43";
      ctx.font = "700 " + Math.max(10, Math.min(14, R / 9)) + "px system-ui, sans-serif";
      const label = opts[i].label.length > 14 ? opts[i].label.slice(0, 13) + "…" : opts[i].label;
      ctx.fillText(label, flip ? -(R - 12) : R - 12, 0);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(c, c, R * 0.16, 0, 7);
    ctx.fillStyle = "#FFC857"; ctx.fill();
    /* pointer */
    ctx.beginPath(); ctx.moveTo(c, 6); ctx.lineTo(c - 9, 22); ctx.lineTo(c + 9, 22); ctx.closePath();
    ctx.fillStyle = "#FF6B5F"; ctx.fill();
    if (dart){
      ctx.save(); ctx.translate(dart.x, dart.y); ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#FF6B5F";
      ctx.beginPath(); ctx.moveTo(13,0); ctx.lineTo(-5,4.5); ctx.lineTo(-2,0); ctx.lineTo(-5,-4.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#102A43";
      ctx.beginPath(); ctx.moveTo(-5,0); ctx.lineTo(-14,6); ctx.lineTo(-11,0); ctx.lineTo(-14,-6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /* which option is under the pointer right now — the visible source of truth */
  function underPointer(){
    if (!opts.length) return -1;
    const step = Math.PI * 2 / opts.length;
    let k = Math.round(-spin / step) % opts.length;
    return (k + opts.length) % opts.length;
  }

  /* options: [{label, value}] — returns the chosen one after the animation */
  function ask(title, sub, options, weightFn){
    return new Promise(resolve => {
      opts = options; spin = 0;
      titleEl.textContent = title;
      subEl.textContent = sub || "";
      out.textContent = ""; out.classList.remove("show");
      wrap.classList.add("on");
      DT.ui.hideChrome(true);

      /* decide first, animate second — same rule as the map */
      let idx;
      if (weightFn){
        const w = options.map(weightFn), tot = w.reduce((a, b) => a + b, 0);
        let r = Math.random() * tot; idx = 0;
        for (let i = 0; i < w.length; i++){ r -= w[i]; if (r <= 0){ idx = i; break; } }
      } else idx = Math.floor(Math.random() * options.length);

      const step = Math.PI * 2 / options.length;
      const turns = 4 + Math.floor(Math.random() * 3);   /* whole turns only, or the
                                                            pointer lands on a different
                                                            segment than the one we chose */
      const endSpin = turns * Math.PI * 2 - idx * step;
      const dur = DT.map.reduce ? 500 : 2100;
      const t0 = performance.now();
      DT.fx.charge();
      let whooshed = false;

      (function step2(){
        const k = DT.clamp((performance.now() - t0) / dur, 0, 1);
        const e = 1 - Math.pow(1 - k, 3.2);
        spin = endSpin * e;
        const s = cv.clientWidth;
        let dart = null;
        if (k > 0.55){
          if (!whooshed){ DT.fx.whoosh(820); whooshed = true; }
          const dk = DT.clamp((k - 0.55) / 0.4, 0, 1);
          dart = { x: s / 2, y: s + 40 - (s * 0.5 + 60) * (dk * dk * (3 - 2 * dk)) };
        }
        draw(dart);
        if (k < 1) raf = requestAnimationFrame(step2);
        else {
          draw({ x: cv.clientWidth / 2, y: 34 });
          DT.fx.thud(); DT.fx.buzz([18, 40, 26]);
          out.textContent = options[idx].label;
          out.classList.add("show");
          setTimeout(() => {
            wrap.classList.remove("on");
            DT.ui.hideChrome(false);
            resolve(options[idx]);
          }, DT.map.reduce ? 400 : 1000);
        }
      })();
    });
  }
  return { bind, ask, underPointer, chosen: () => opts };
})();

