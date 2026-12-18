/* ===========================================================================
   40 — THE DART. One engine. Every throw in the product goes through here, so
   every throw looks and feels the same: map, anticipation, flight, impact,
   reveal. The decision is made before the animation starts; nothing on screen
   is allowed to give it away.
   =========================================================================== */
DT.fx = (function(){
  /* Everything here is synthesised noise and filtered tone rather than plain
     oscillators — a bare square wave is what makes an app sound like a 1997
     ringtone. The dart is air, then wood. */
  let actx = null, hum = null;
  function ctx(){
    if (!actx && (window.AudioContext || window.webkitAudioContext))
      actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx && actx.state === "suspended") actx.resume();
    return actx;
  }
  function noiseBuf(a, dur){
    const n = Math.max(1, Math.floor(a.sampleRate * dur));
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++){
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;      /* a little brown noise: less hiss */
      d[i] = white * 0.7 + last * 3;
    }
    return buf;
  }
  function out(){ return ctx().destination; }

  return {
    unlock(){ ctx(); },

    /* a rising breath while the dart is drawn back */
    charge(dur){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const d = dur || 0.7, t = a.currentTime;
      const src = a.createBufferSource(); src.buffer = noiseBuf(a, d);
      const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(180, t);
      bp.frequency.exponentialRampToValueAtTime(900, t + d);
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + d * 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      src.connect(bp); bp.connect(g); g.connect(out()); src.start(t); src.stop(t + d);
    },

    /* the flight: air moving past you, swelling then passing by */
    whoosh(dur){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const d = Math.max(0.5, (dur || 1900) / 1000), t = a.currentTime;
      const src = a.createBufferSource(); src.buffer = noiseBuf(a, d + 0.1);
      const bp = a.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.85;
      bp.frequency.setValueAtTime(260, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + d * 0.62);
      bp.frequency.exponentialRampToValueAtTime(520, t + d);
      const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5200;
      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + d * 0.55);
      g.gain.exponentialRampToValueAtTime(0.22, t + d * 0.86);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      let tail = g;
      if (a.createStereoPanner){                 /* it flies past, left to right */
        const pan = a.createStereoPanner();
        pan.pan.setValueAtTime(-0.55, t);
        pan.pan.linearRampToValueAtTime(0.5, t + d);
        g.connect(pan); tail = pan;
      }
      src.connect(bp); bp.connect(lp); lp.connect(g); tail.connect(out());
      src.start(t); src.stop(t + d + 0.1);
    },

    /* the landing: a body hit, a wooden crack and a short tail */
    thud(){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const t = a.currentTime;

      const body = a.createOscillator(), bg = a.createGain();
      body.type = "sine";
      body.frequency.setValueAtTime(165, t);
      body.frequency.exponentialRampToValueAtTime(42, t + 0.16);
      bg.gain.setValueAtTime(0.34, t);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      body.connect(bg); bg.connect(out()); body.start(t); body.stop(t + 0.32);

      const crack = a.createBufferSource(); crack.buffer = noiseBuf(a, 0.13);
      const cf = a.createBiquadFilter(); cf.type = "bandpass";
      cf.frequency.setValueAtTime(1700, t); cf.Q.value = 0.7;
      cf.frequency.exponentialRampToValueAtTime(420, t + 0.13);
      const cg = a.createGain();
      cg.gain.setValueAtTime(0.3, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      crack.connect(cf); cf.connect(cg); cg.connect(out()); crack.start(t);

      const tail = a.createBufferSource(); tail.buffer = noiseBuf(a, 0.5);
      const tf = a.createBiquadFilter(); tf.type = "lowpass"; tf.frequency.value = 380;
      const tg = a.createGain();
      tg.gain.setValueAtTime(0.09, t + 0.02);
      tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      tail.connect(tf); tf.connect(tg); tg.connect(out()); tail.start(t + 0.02);
    },

    /* the reveal: a soft wooden chime, not a fanfare */
    ding(){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const t = a.currentTime;
      [[784, 0], [1175, 0.09], [1568, 0.17]].forEach(([f, off], i) => {
        const o = a.createOscillator(), g = a.createGain();
        const lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2600;
        o.type = "triangle";
        o.frequency.setValueAtTime(f, t + off);
        g.gain.setValueAtTime(0.0001, t + off);
        g.gain.linearRampToValueAtTime(0.09 - i * 0.02, t + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + off + 0.75);
        o.connect(lp); lp.connect(g); g.connect(out());
        o.start(t + off); o.stop(t + off + 0.8);
      });
    },

    tap(){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const t = a.currentTime;
      const src = a.createBufferSource(); src.buffer = noiseBuf(a, 0.035);
      const f = a.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1400;
      const g = a.createGain();
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      src.connect(f); f.connect(g); g.connect(out()); src.start(t);
    },

    /* a held breath while you steady your hand */
    steady(on){
      const a = actx;
      if (on){
        if (!DT.state.sound || hum) return;
        const A = ctx(); if (!A) return;
        const t = A.currentTime;
        const src = A.createBufferSource(); src.buffer = noiseBuf(A, 2); src.loop = true;
        const bp = A.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 5;
        bp.frequency.setValueAtTime(200, t); bp.frequency.linearRampToValueAtTime(560, t + 1.6);
        const g = A.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.045, t + 0.35);
        src.connect(bp); bp.connect(g); g.connect(out()); src.start(t);
        hum = { src, g };
      } else if (hum && a){
        hum.g.gain.setTargetAtTime(0.0001, a.currentTime, 0.04);
        try { hum.src.stop(a.currentTime + 0.25); } catch (e){}
        hum = null;
      }
    },
    /* the arm comes through */
    release(grade){
      if (!DT.state.sound) return;
      this.whoosh(380);
      if (grade === "bull") setTimeout(() => this.coin(9), 60);
    },
    /* one note of a points count, climbing */
    coin(i){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const t = a.currentTime, f = 660 * Math.pow(2, Math.min(i || 0, 14) / 12);
      const o = a.createOscillator(), g = a.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      o.connect(g); g.connect(out()); o.start(t); o.stop(t + 0.18);
    },
    /* rubber on paper */
    stamp(){
      if (!DT.state.sound) return;
      const a = ctx(); if (!a) return;
      const t = a.currentTime;
      const src = a.createBufferSource(); src.buffer = noiseBuf(a, 0.09);
      const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900;
      const g = a.createGain(); g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      src.connect(f); f.connect(g); g.connect(out()); src.start(t);
      const o = a.createOscillator(), og = a.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.1);
      og.gain.setValueAtTime(0.25, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(og); og.connect(out()); o.start(t); o.stop(t + 0.15);
    },
    /* a level, a golden dart: four notes going up */
    fanfare(){
      if (!DT.state.sound) return;
      [0, 4, 7, 12].forEach((s, i) => setTimeout(() => this.coin(s + 2), i * 95));
      setTimeout(() => this.ding(), 420);
    },

    buzz(ms){ if (navigator.vibrate && DT.state.sound) navigator.vibrate(ms); }
  };
})();

DT.dart = (function(){
  const COPY_FLY = ["In the air…", "Somewhere down there…", "Flying…", "Where's it going…"];
  const COPY_RARE = ["Something rare…", "Off the map…", "Now that's unusual…"];

  let el = {}, busy = false;
  DT.dartState = "IDLE";

  function set(s){ DT.dartState = s; }
  const wait = ms => DT.tween(ms);
  function say(text, sub){
    el.copy.textContent = text; el.copy.classList.toggle("show", !!text);
    el.scope.textContent = sub || ""; el.scope.classList.toggle("show", !!sub);
  }
  function quiet(){ el.copy.classList.remove("show"); el.scope.classList.remove("show"); }
  function hurry(){ if (busy && DT.rate < 3) { DT.rate = 3.4; el.skip.classList.remove("show"); } }

  function bind(){
    el = {
      layer: document.getElementById("throwing"),
      copy: document.querySelector(".throw-copy"),
      scope: document.querySelector(".throw-scope"),
      skip: document.getElementById("skip"),
      reveal: document.getElementById("reveal"),
      reel: document.getElementById("reel")
    };
    el.skip.addEventListener("click", hurry);
    el.reveal.addEventListener("pointerdown", hurry);
  }

  /* ---- the slot reel ------------------------------------------------------
     While the dart is in the air the names roll past, slowing as it drops. */
  function reelShow(n, cls){
    const c = DT.byId[n.country] || n, d = DT.shapePath(c.id), z = DT.SHAPE_SIZE;
    el.reel.className = "reel on" + (cls ? " " + cls : "");
    el.reel.innerHTML = (d ? '<svg viewBox="-4 -4 ' + (z + 8) + ' ' + (z + 8) + '"><path d="' + d + '"/></svg>' : "") +
      '<b>' + DT.esc(n.name) + '</b>';
  }

  /* ---- the one throw ------------------------------------------------------
     req: { scope, prefs, chaos, filter, label, kindLabel, decide(aim), golden }
     Aim first. Then the decision, in silence. Then the show. */
  async function throwDart(req){
    req = req || {};
    if (busy) return null;
    if (DT.degraded){ DT.ui.toast("The destination data didn't load."); return null; }

    busy = true; DT.rate = 1;
    set("AIMING");
    DT.ui.hideChrome(true);
    el.layer.className = "on";
    el.reveal.classList.remove("on"); el.reveal.innerHTML = "";
    el.reel.className = "reel";
    DT.map.clearTarget(); DT.map.unplant();

    const parent = req.scope ? DT.byId[req.scope] : null;
    if (parent) DT.map.to(parent.lat, parent.lon, DT.map.zoomFor(parent.level), 600);
    else DT.map.whirl(false, 560);
    say(req.golden ? "✨ Golden dart" : "", req.label || null);

    /* ---- 1. aim ---- */
    let shot;
    if (req.golden){
      shot = { aim: "bull", golden: true };
      await wait(700);
    } else shot = await DT.aim.run();
    if (!shot){
      busy = false; set("IDLE");
      el.layer.className = ""; quiet();
      DT.ui.hideChrome(false);
      DT.map.home(600);
      if (DT.state.lastHit && DT.byId[DT.state.lastHit]) DT.map.plant(DT.byId[DT.state.lastHit]);
      return null;
    }
    if (shot.golden){ DT.state.gold = Math.max(0, DT.state.gold - 1); DT.save(); }

    /* ---- 2. the decision ---- */
    const result = req.decide ? req.decide(shot.aim)
      : DT.choose(Object.assign({}, req, { aim: shot.aim, fresh: !!shot.golden }));
    if (!result){
      busy = false; set("IDLE");
      DT.ui.hideChrome(false);
      el.layer.className = ""; quiet();
      DT.ui.noMatches(req);
      return null;
    }
    const n = result.node, tier = DT.game.tier(n);

    /* ---- 3. flight ---- */
    set("FLYING");
    el.layer.classList.add("flying");
    say(DT.pick(COPY_FLY), req.label || null);
    el.skip.classList.add("show");
    const { W, H } = DT.map.size(), frac = 0.38;
    const flightMs = 2700;
    DT.map.roll(n.lat, n.lon, DT.map.zoomFor(n.level, 2.2), frac, flightMs, !!parent);
    DT.fx.whoosh(flightMs);
    const pool = DT.countries.filter(c => c.id !== n.country && DT.SHAPES[c.id]);
    let next = 0, shown = 0;
    const dart = await DT.stage.fly({
      ms: flightMs,
      to: () => [W / 2, H * frac],
      bend: (Math.random() - 0.5) * W * 0.4,
      tell: tier >= 2 ? (tier === 3 ? "#FFC857" : "#FF6B5F") : null,
      tick(t){
        if (t > 0.6 && tier >= 2 && !el.copy.dataset.rare){ el.copy.dataset.rare = 1; say(DT.pick(COPY_RARE), req.label || null); }
        /* fast at first, then the names come slower and slower */
        if (t >= next && t < 0.97){
          reelShow(DT.pick(pool), shown % 2 ? "b" : "");
          shown++;
          next = t + 0.025 + Math.pow(t, 2.6) * 0.16;
        }
      }
    });
    delete el.copy.dataset.rare;

    /* ---- 4. impact ---- */
    set("IMPACT");
    DT.stage.stick(dart, n);
    DT.map.impact(n.lat, n.lon);
    DT.map.plant(n);
    DT.state.lastHit = n.id;
    reelShow(n, "hit t-" + DT.game.TIERS[tier].id);
    const at = DT.mapPx(n.lon, n.lat);
    DT.stage.burst(at[0], at[1], tier);
    DT.stage.shake(7 + tier * 4);
    if (tier >= 2) DT.stage.rays(n, tier === 3 ? "rgba(255,200,87,.5)" : "rgba(255,107,95,.3)");
    DT.fx.thud(); DT.fx.buzz(tier >= 2 ? [20, 40, 30, 40, 40] : [18, 40, 26]);
    el.skip.classList.remove("show");
    quiet();
    const g = DT.game.record(result, shot.aim);
    const vs = DT.social.settle(result, g);
    DT.map.focus(n.lat, n.lon, DT.map.zoomFor(n.level), 0.2, 900);
    await wait(760);

    /* ---- 5. reveal ---- */
    set("REVEAL");
    el.reel.className = "reel";
    DT.fx.ding();
    const T = DT.game.TIERS[tier];
    el.reveal.innerHTML =
      '<div class="rv-stamp' + (g.isNew ? " new" : "") + '">' + DT.game.stamp(n) +
        (g.isNew ? '<em>New stamp</em>' : '<em class="again">Stamp ×' + DT.state.stamps[n.id].n + '</em>') + '</div>' +
      '<div class="rv-name">' + DT.esc(n.name) + '</div>' +
      '<div class="rv-kind"><span class="tier t-' + T.id + '">' + T.name + '</span> ' + DT.esc(revealKind(n, req)) + '</div>' +
      '<div class="rv-row"><span class="rv-match">' + result.match + '% match</span>' +
        '<span class="rv-pts">+<b>0</b></span></div>' +
      '<div class="rv-lines">' + g.lines.map(l => '<span>' + DT.esc(l.label) + ' <b>+' + l.pts + '</b></span>').join("") + '</div>' +
      (vs ? '<div class="rv-vs ' + (vs.win ? "win" : "lose") + '">' + DT.esc(vs.line) + '</div>' : "") +
      '<div class="rv-tap">Tap to continue</div>';
    el.reveal.classList.add("on");
    if (g.isNew){ setTimeout(() => DT.fx.stamp(), 380 / DT.rate); }
    const out = el.reveal.querySelector(".rv-pts b");
    await wait(520);
    let shownPts = 0, step = 0;
    await DT.tween(900, k => {
      const v = Math.round(g.total * (1 - Math.pow(1 - k, 2)));
      if (v !== shownPts){ shownPts = v; out.textContent = v; if (step++ % 3 === 0) DT.fx.coin(Math.min(14, step / 3)); }
    });
    out.textContent = g.total;
    await wait(1500);

    /* ---- 6. result ---- */
    set("RESULT");
    el.reveal.classList.remove("on");
    el.layer.className = "";
    DT.stage.rays(null);
    DT.stage.fade(dart, 380);
    DT.ui.hideChrome(false);
    DT.rate = 1;
    busy = false;

    DT.state.seen.push(n.id); if (DT.state.seen.length > 24) DT.state.seen.shift();
    DT.state.throws++;
    DT.state.best = Math.max(DT.state.best, result.match);
    DT.streak();
    DT.save(true);

    result.aim = shot.aim; result.game = g; result.vs = vs;
    set("IDLE");
    if (g.levelUp || g.skins.length) await DT.ui.party(g);
    return result;
  }

  function revealKind(n, req){
    if (req && req.kindLabel) return req.kindLabel;
    if (n.level === 0) return "Country · " + (DT.CONT_NAME[n.cont] || "");
    if (n.level === 1) return (n.kind === "city" ? "City" : n.kind === "island" ? "Island" : n.kind === "state" ? "State" : "Region") + " · " + n.countryName;
    return "In " + (DT.byId[n.parent] ? DT.byId[n.parent].name : n.countryName);
  }

  return { bind, throwDart, hurry, busy: () => busy };
})();

DT.CONT_NAME = { eu:"Europe", as:"Asia", af:"Africa", na:"North America", sa:"South America", oc:"Oceania" };

