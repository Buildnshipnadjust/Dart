/* ===========================================================================
   38 — THE AIM. Press and hold to steady your hand, let go to throw.

   Hold and the wobble settles for a second or so, then your arm gets tired and
   it comes back, so there is a right moment and it is yours to find. Where the
   dart is when you let go decides how much of the world is in play: see
   DT.choose. A quick tap on the button opens the board and waits for you.
   =========================================================================== */
DT.aim = (function(){
  let live = null;                  /* the aim in progress, if any */
  let pressedAt = 0;                /* a finger is down, and since when */

  const R = DT.stage.ZONE;
  function grade(d){ return d <= R.bull ? "bull" : d <= R.sharp ? "sharp" : d <= R.good ? "good" : "wild"; }

  /* how much the hand shakes, t ms into a hold */
  function wobble(t){
    if (t < 0) return 1.12;
    if (t < 750) return 1.12 - 0.86 * (1 - Math.pow(1 - t / 750, 2.4));
    if (t < 1900) return 0.26;
    return Math.min(1.35, 0.26 + (t - 1900) / 1500);
  }
  function at(a, now){
    const t = (now - a.t0) / 1000 * (DT.map.reduce ? 0.55 : 1);
    const target = pressedAt ? wobble(now - pressedAt) : 1.12;
    a.shake += (target - a.shake) * 0.16;
    const s = a.shake;
    return { x: s * (0.72 * Math.sin(t * 5.1 + a.p) + 0.34 * Math.sin(t * 8.3 + 1)),
             y: s * (0.72 * Math.sin(t * 4.3 + a.p * 1.7 + 1.2) + 0.30 * Math.sin(t * 9.1)), shake: s };
  }

  function press(){
    if (pressedAt) return;
    pressedAt = performance.now();
    if (!live) return;
    live.presses++; DT.fx.steady(true);
    const tip = document.getElementById("aimTip"), a = live;
    tip.textContent = "Steady… let go to throw";
    setTimeout(() => { if (live === a && pressedAt) tip.textContent = "Let go when it crosses the middle"; }, 900);
  }
  function release(){
    if (!pressedAt) return;
    const held = performance.now() - pressedAt; pressedAt = 0;
    DT.fx.steady(false);
    if (!live) return;
    /* the tap that opened the board is not a throw */
    if (live.presses === 0 && held < 240){ live.hint(); return; }
    live.let_go();
  }

  /* the press usually starts on a button, so the release is heard everywhere */
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", () => { pressedAt = 0; DT.fx.steady(false); }, true);
  window.addEventListener("blur", () => { pressedAt = 0; });

  function bind(){
    const layer = document.getElementById("throwing");
    layer.addEventListener("pointerdown", e => {
      if (e.target.closest("button")) return;
      if (live){ e.preventDefault(); press(); }
      else if (layer.classList.contains("flying")) DT.dart.hurry();
    });
    layer.addEventListener("contextmenu", e => e.preventDefault());
    document.getElementById("aimX").addEventListener("click", () => { if (live) live.cancel(); });
    document.addEventListener("keydown", e => {
      if (!live) return;
      if (e.key === "Escape"){ e.stopImmediatePropagation(); live.cancel(); }
      else if ((e.key === " " || e.key === "Enter") && !e.target.closest("#aimX")){ e.preventDefault(); if (!e.repeat) press(); }
    }, true);
    document.addEventListener("keyup", e => {
      if ((e.key === " " || e.key === "Enter") && pressedAt){ e.preventDefault(); release(); }
    }, true);
  }

  /* Every button that throws works the same way: hold it and you are already
     steadying your hand. */
  function holdable(btn, start){
    btn.addEventListener("pointerdown", e => {
      if (e.button != null && e.button !== 0) return;
      if (DT.dart.busy()) return;
      DT.fx.unlock(); pressedAt = performance.now();
      start();
    });
    btn.addEventListener("contextmenu", e => e.preventDefault());
    btn.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault(); e.stopPropagation();
      if (e.repeat || DT.dart.busy()) return;
      DT.fx.unlock(); pressedAt = 0; start();
    });
  }

  /* resolves with { aim, x, y }, or null if the player backed out */
  function run(o){
    const layer = document.getElementById("throwing"), tip = document.getElementById("aimTip");
    if (DT.state.quick){
      pressedAt = 0;
      const r = Math.random(), aim = r < 0.1 ? "bull" : r < 0.42 ? "sharp" : r < 0.84 ? "good" : "wild";
      return Promise.resolve({ aim, x: 0, y: 0, quick: true });
    }
    return new Promise(res => {
      const say = t => { tip.textContent = t; };
      const a = {
        t0: performance.now(), p: Math.random() * 6, shake: 1.12, presses: 0, alpha: 0, grow: 0.86, stuck: false, hot: null, pull: 0,
        at(){
          if (a.fixed) return a.fixed;
          const m = at(a, performance.now());
          a.hot = grade(Math.hypot(m.x, m.y));
          a.pull += ((pressedAt ? 1 : 0) - a.pull) * 0.14;
          return m;
        },
        hint(){ say("Press and hold to steady your hand"); tip.classList.remove("nudge"); void tip.offsetWidth; tip.classList.add("nudge"); },
        cancel(){ if (a.over) return; a.over = true; end(); DT.stage.aimOff(); res(null); },
        async let_go(){
          if (a.over) return; a.over = true;
          const m = a.at(); a.fixed = m; a.stuck = true;
          const d = Math.hypot(m.x, m.y), g = grade(d);
          a.hot = g; live = null;
          const badge = document.getElementById("aimBadge"), A = DT.game.AIM[g];
          badge.className = "aim-badge on " + g;
          badge.textContent = A.name;
          DT.fx.release(g); DT.fx.buzz(g === "bull" ? [14, 30, 30] : 14);
          if (g === "bull"){ const s = DT.stage.spot(); DT.stage.burst(s.x, s.y, 3); }
          end();
          res({ aim: g, x: m.x, y: m.y });
          await DT.tween(g === "bull" ? 520 : 330, k => { a.grow = 1 + 0.06 * Math.sin(k * Math.PI); });
          await DT.tween(260, k => { a.alpha = 1 - k; a.grow = 1 + k * 0.5; });
          badge.classList.remove("on");
          DT.stage.aimOff();
        }
      };
      function end(){ live = null; layer.classList.remove("aiming"); tip.classList.remove("show"); document.getElementById("aimX").classList.remove("show"); }
      live = a;
      layer.classList.add("aiming");
      say(pressedAt ? "Steady… let go to throw" : "Press and hold to steady your hand");
      tip.classList.add("show"); document.getElementById("aimX").classList.add("show");
      DT.stage.aimOn(a);
      if (pressedAt) DT.fx.steady(true);
      DT.tween(260, k => { if (!a.over){ a.alpha = k; a.grow = 0.86 + 0.14 * k; } });
      if (pressedAt) setTimeout(() => { if (live === a && pressedAt) say("Let go when it crosses the middle"); }, 900);
    });
  }

  return { bind, run, holdable, grade, wobble, active: () => !!live, _press: press, _release: release };
})();

