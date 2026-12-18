/* ===========================================================================
   50 — UI SHELL. Screens, one reusable sheet, the home screen and the result.
   The home screen has exactly one job: make you want to throw.
   =========================================================================== */
DT.esc = s => String(s).replace(/[&<>"']/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

DT.ui = (function(){
  let current = "home", lastResult = null;

  /* ---- chrome ---------------------------------------------------------- */
  /* the home screen makes its own fog top and bottom, so the full-screen
     scrim stays off there and the middle of the map is left clear */
  function scrimFor(name){
    document.getElementById("scrim").classList.toggle("on",
      name !== "home" && name !== "wishlist");
  }

  function hideChrome(hide){
    document.getElementById("app").style.opacity = hide ? "0" : "1";
    document.getElementById("app").style.pointerEvents = hide ? "none" : "";
    document.getElementById("app").style.transition = "opacity .35s";
    if (hide) document.getElementById("scrim").classList.remove("on"); else scrimFor(current);
    if (hide) closeResult(true);
  }

  function go(name){
    current = name;
    document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === name));
    document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.go === name));
    DT.map.drift(name === "home");
    scrimFor(name);
    const at = document.getElementById("attrib");
    if (at) at.style.visibility = name === "home" ? "" : "hidden";
    if (name !== "wishlist") DT.map.pins([]);
    if (name === "home") DT.map.home(600); else { DT.map.clearTarget(); DT.map.world(600, 0); }
    const r = { trips: renderTrips, wishlist: renderWishlist, journal: renderJournal,
                profile: renderProfile, home: renderHome }[name];
    if (r) r();
    DT.fx.tap();
  }

  let toastT = null;
  const toasts = [];
  function toast(msg){
    if (toasts[toasts.length - 1] === msg) return;
    toasts.push(msg);
    if (toasts.length === 1) nextToast();
  }
  function nextToast(){
    const t = document.getElementById("toast");
    if (!toasts.length) return;
    t.textContent = toasts[0]; t.classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => {
      t.classList.remove("on");
      setTimeout(() => { toasts.shift(); nextToast(); }, 260);
    }, toasts.length > 1 ? 1900 : 2400);
  }

  /* ---- a level, a new dart -------------------------------------------- */
  function party(g){
    return new Promise(res => {
      const el = document.getElementById("party");
      const L = g.after;
      const bits = [];
      if (g.levelUp) bits.push('<div class="pt-lv"><small>Level</small><b>' + L.level + '</b></div>' +
        '<h2>' + DT.esc(L.rank) + '</h2><p>You levelled up' + (g.gold ? ' — <b>+' + g.gold + ' golden dart' + (g.gold > 1 ? "s" : "") + '</b>' : "") + '</p>');
      g.skins.forEach(k => bits.push('<div class="pt-skin"><canvas width="240" height="70" data-skin="' + k.id + '"></canvas>' +
        '<p>New dart unlocked: <b>' + DT.esc(k.name) + '</b></p><button class="btn sm" data-wear="' + k.id + '">Throw with it</button></div>'));
      el.innerHTML = '<div class="pt-card">' + bits.join("") + '<button class="btn primary" id="ptGo">Keep throwing</button></div>';
      el.classList.add("on");
      el.querySelectorAll("canvas[data-skin]").forEach(cv => drawSkin(cv, cv.dataset.skin));
      el.querySelectorAll("[data-wear]").forEach(b => b.onclick = () => {
        DT.state.skin = b.dataset.wear; DT.save(true); b.textContent = "✓ Equipped"; b.disabled = true;
      });
      DT.stage.confetti(140); DT.fx.fanfare(); DT.fx.buzz([30, 50, 30, 50, 60]);
      const done = () => { el.classList.remove("on"); clearTimeout(tm); renderHome(); res(); };
      const tm = setTimeout(done, 7000);
      el.querySelector("#ptGo").onclick = done;
    });
  }
  /* a dart, drawn side on, for the picker and the celebrations */
  function drawSkin(cv, id){
    const k = DT.game.SKINS.find(s => s.id === id) || DT.game.SKINS[0];
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.width, h = cv.height;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + "px"; cv.style.height = h + "px";
    const c = cv.getContext("2d"); c.scale(dpr, dpr);
    DT.stage.dart(c, w * 0.93, h / 2, 0, w * 0.86, 0.62, k);
  }

  /* ---- sheet ----------------------------------------------------------- */
  const sheet = (function(){
    let wrap, head, body, foot, onClose = null;
    function init(){
      wrap = document.getElementById("sheet");
      head = wrap.querySelector(".sheet-head");
      body = wrap.querySelector(".sheet-body");
      foot = wrap.querySelector(".sheet-foot");
      wrap.querySelector(".sheet-bg").addEventListener("click", () => close());
    }
    let closeTimer = null;
    function open(o){
      clearTimeout(closeTimer); closeTimer = null;   /* a queued close must not
                                                        hide the sheet we are
                                                        about to open */
      head.innerHTML = '<button class="x" data-close>✕</button><h2>' + o.title + '</h2>' +
        (o.sub ? '<p class="sub">' + o.sub + '</p>' : "");
      body.innerHTML = o.body || "";
      foot.innerHTML = o.foot || "";
      foot.style.display = o.foot ? "" : "none";
      onClose = o.onClose || null;
      wrap.classList.add("on");
      requestAnimationFrame(() => wrap.classList.add("in"));
      head.querySelector("[data-close]").addEventListener("click", () => close());
      if (o.mount) o.mount(body, foot);
      DT.fx.tap();
    }
    function close(){
      wrap.classList.remove("in");
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => wrap.classList.remove("on"), 320);
      if (onClose) { const f = onClose; onClose = null; f(); }
    }
    return { init, open, close, isOpen: () => wrap.classList.contains("in") };
  })();

  /* ---- home ------------------------------------------------------------ */
  function renderHome(){
    const p = DT.prefs();
    const bits = [];
    if (p.themes.length)
      bits.push(p.themes.slice(0, 2).map(t => label(DT.THEMES, t))
        .join(p.themeMode === "any" ? " or " : " + "));
    if (p.region !== "any") bits.push(label(DT.REGIONS, p.region));
    bits.push(DT.money(p.budget) + " per person");
    bits.push(p.days + " days");
    document.getElementById("homeSummary").textContent = bits.join(" · ");
    renderHud();
    const styleName = { classic:"Classic", dare:"Dare", couples:"Couples", group:"Group" }[DT.state.style] || "Classic";
    const dare = DT.state.style === "dare" && DT.DARES.find(d => d.id === DT.state.dare);
    document.getElementById("styleName").textContent = dare ? "Dare: " + dare.title : styleName;
    DT.map.marks.clear();
    DT.state.wishlist.forEach(id => {
      const n = DT.byId[id]; if (n) DT.map.marks.add(n.lat, n.lon, "wish");
    });
    DT.state.visited.forEach(id => {
      const n = DT.byId[id]; if (n) DT.map.marks.add(n.lat, n.lon, "dot");
    });
  }
  function renderHud(){
    const s = DT.state, L = DT.game.level();
    document.getElementById("hud").innerHTML =
      '<button data-hud="streak" title="Day streak">🔥 <b>' + s.streak + '</b></button>' +
      '<button data-hud="gold" title="Golden darts">' + goldDart() + ' <b>' + s.gold + '</b></button>' +
      '<button data-hud="level" class="lv" title="Your level">Lv <b>' + L.level + '</b></button>';
    document.getElementById("xpBar").innerHTML =
      '<span><b>' + DT.esc(L.rank) + '</b> · ' + DT.game.found() + ' of ' + DT.game.album().length + ' stamps</span>' +
      '<i><u style="width:' + Math.round(L.into / L.need * 100) + '%"></u></i>' +
      '<small>' + (L.need - L.into) + ' pts to level ' + (L.level + 1) + '</small>';
    document.querySelectorAll("#hud [data-hud]").forEach(b => b.onclick = () => {
      const k = b.dataset.hud;
      if (k === "gold") DT.modes.goldInfo();
      else if (k === "streak") toast(s.streak ? "🔥 " + s.streak + " day" + (s.streak === 1 ? "" : "s") + " in a row. One missed day is forgiven each week."
                                              : "Throw today to start a streak");
      else go("profile");
    });
    document.getElementById("xpBar").onclick = () => go("profile");

    /* today: the mystery and the missions */
    const p = DT.social.today(), m = p.m, list = DT.game.daily(), left = list.filter(x => !x.done);
    const doneN = list.length - left.length;
    document.getElementById("today").innerHTML =
      '<button class="today-card ' + (m.done ? (m.won ? "ok" : "miss") : "live") + '" id="tMyst">' +
        '<em>🕵️</em><span><b>Mystery #' + p.no + '</b><small>' +
        (m.done ? (m.won ? "Solved in " + m.guesses.length + " ✓" : "It was " + DT.esc(p.node.name)) :
          m.guesses.length ? (6 - m.guesses.length) + " guesses left" : "Guess the country") + '</small></span></button>' +
      '<button class="today-card ' + (doneN === list.length ? "ok" : "") + '" id="tMiss">' +
        '<em>' + (left[0] ? left[0].icon : "🌟") + '</em><span><b>Missions <i class="pips">' +
        list.map(x => '<i class="' + (x.done ? "on" : "") + '"></i>').join("") + '</i></b><small>' +
        (left[0] ? DT.esc(left[0].text) + (left[0].n > 1 ? " · " + left[0].got + "/" + left[0].n : "") : "All done — golden dart earned") +
        '</small></span></button>';
    document.getElementById("tMyst").onclick = () => DT.social.open();
    document.getElementById("tMiss").onclick = () => DT.modes.missions();

    /* the throw button says what it is about to do */
    const btn = document.getElementById("throwBtn"), sub = document.getElementById("throwSub");
    btn.classList.toggle("golden", !!DT.modes.goldArmed());
    btn.innerHTML = DT.state.vs ? "⚔️ Beat " + DT.state.vs.points + " · hold to aim"
      : DT.modes.goldArmed() ? goldDart(24) + " Golden dart · hold"
      : "🎯 " + (DT.state.quick ? "Throw the dart" : "Hold to aim");
    sub.innerHTML = DT.state.vs ? "Challenge from " + DT.esc(DT.state.vs.name) + ' · <button id="vsDrop">cancel</button>'
      : DT.modes.goldArmed() ? "Guaranteed bullseye, somewhere you've never been · " + '<button id="goldOff">not now</button>'
      : DT.state.quick ? "Quick throw is on" : "Hold · steady · let go";
    const off = document.getElementById("goldOff");
    if (off) off.onclick = () => { DT.modes.goldArm(false); };
    const drop = document.getElementById("vsDrop");
    if (drop) drop.onclick = () => { DT.state.vs = null; DT.save(); renderHome(); };
  }
  function goldDart(size){
    size = size || 15;
    return '<svg class="gdart" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M2.5 21.5l4-4" stroke="#7A8C99" stroke-width="1.8" stroke-linecap="round"/>' +
      '<path d="M5.6 18.4l1.6-3.2 5.6-5.6 1.6 1.6-5.6 5.6z" fill="#FFC857" stroke="#9A6A00" stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M13.2 10.8l3.6-3.6" stroke="#9A6A00" stroke-width="1.4" stroke-linecap="round"/>' +
      '<path d="M15.6 8.4l1-6 2.6 2.6zM15.6 8.4l6-1-2.6-2.6z" fill="#FF6B5F" stroke="#C23A2E" stroke-width=".9" stroke-linejoin="round"/></svg>';
  }
  function label(vocab, id){ const r = vocab.find(v => v[0] === id); return r ? r[1] : id; }
  function icon(vocab, id){ const r = vocab.find(v => v[0] === id); return r ? r[2] : "•"; }

  /* ---- result ---------------------------------------------------------- */
  function ring(match){
    const c = 2 * Math.PI * 25;
    return '<div class="match-ring"><svg width="60" height="60">' +
      '<circle cx="30" cy="30" r="25" stroke="rgba(16,42,67,.12)" stroke-width="6" fill="none"/>' +
      '<circle cx="30" cy="30" r="25" stroke="#FFC857" stroke-width="6" fill="none" stroke-linecap="round" ' +
      'stroke-dasharray="' + c + '" stroke-dashoffset="' + (c * (1 - match / 100)) + '"/></svg>' +
      '<b>' + match + '</b></div>';
  }

  let closeT = null, openedAt = 0;
  function showResult(res, extra){
    openedAt = Date.now();
    /* a close scheduled a moment ago must not hide the card we are opening */
    clearTimeout(closeT); closeT = null;
    lastResult = res;
    const n = res.node, p = DT.prefs(), c = res.cost;
    const el = document.getElementById("result");
    const path = n.level === 0 ? DT.CONT_NAME[n.cont]
      : n.level === 1 ? n.countryName
      : (DT.byId[n.parent] ? DT.byId[n.parent].name + " · " + n.countryName : n.countryName);

    const facts = [
      ['🌡️', '<b>' + res.temp + '°C</b> in ' + DT.MONTHS[res.month]],
      ['✈️', '<b>' + c.hours + 'h</b> flight'],
      ['💰', '<b>' + DT.money(c.total) + '</b> total · Estimate'],
      ['👥', p.travellers + (p.travellers > 1 ? " people" : " person") + ' · ' + p.days + ' days']
    ].map(f => '<span class="fact">' + f[0] + ' ' + f[1] + '</span>').join("");

    /* lead with what the person asked for, then fill up with the rest */
    const picked = (p.themes || []).filter(t => (n.offers || n.tags).indexOf(t) !== -1);
    const rest = (n.tags || []).filter(t => picked.indexOf(t) === -1);
    const tags = picked.concat(rest).slice(0, 4).map(t =>
      '<span class="fact">' + icon(DT.TAGS, t) + ' ' + label(DT.TAGS, t) + '</span>').join("");

    const saved = DT.has(DT.state.wishlist, n.id);
    const more = [];
    if (n.kids.length) more.push(['narrow', '🎯 Narrow it down']);
    more.push(['cheaper', '💰 Make it cheaper']);
    more.push(['months', '📅 Best months']);
    more.push(['compare', '⚖️ Compare']);
    if (res.game) more.unshift(['vs', '⚔️ Challenge a friend']);
    more.push(['share', '↗️ Share']);
    more.push(['again', '🎯 Throw again']);
    more.push(['flights', '✈️ Find flights']);
    more.push(['stay', '🏨 Places to stay']);
    more.push(['todo', '🎟️ Things to do']);

    el.innerHTML =
      '<button class="res-grab" data-act="close"><i></i><span>Close</span></button>' +
      '<div class="res-head"><div class="res-title">' +
        '<em>' + n.flag + '</em>' +
        '<div style="flex:1;min-width:0"><h2>' + DT.esc(n.name) + '</h2>' +
        '<div class="res-path">' + DT.esc(path) + (extra && extra.badge ? ' · ' + extra.badge : '') + '</div></div>' +
        ring(res.match) +
      '</div>' + (res.game ? scoreStrip(res) : "") + '<div class="facts">' + facts + '</div></div>' +
      '<div class="res-body">' +
        '<div class="facts">' + tags + '</div>' +
        '<div class="why"><b>Why the dart likes it</b><p>' + DT.esc(n.why) + '</p></div>' +
        (function(){
          /* if a filter is satisfied by somewhere inside the country rather
             than the country's own headline, say where */
          const sup = DT.suppliers(n, p.themes || []);
          if (!sup.length) return "";
          return '<div class="supplies">🎯 ' + sup.map(s =>
            s.themes.map(t => label(DT.TAGS, t)).join(" and ") +
            ' in <b>' + DT.esc(s.node.name) + '</b>').join(", and ") +
            '. <span>Narrow it down to go straight there.</span></div>';
        })() +
        '<div class="watch"><span>⚠️</span><span>' + DT.esc(n.watch) + '</span></div>' +
        (function(){
          const cav = DT.caveats(res);
          return cav.length ? '<div class="caveat"><b>Where it does not fit</b>' +
            cav.map(c => '<span>' + DT.esc(c) + '</span>').join("") + '</div>' : "";
        })() +
        (extra && extra.note ? '<div class="note">' + extra.note + '</div>' : '') +
        '<div class="more-row">' + more.map(m =>
          '<button data-act="' + m[0] + '">' + m[1] + '</button>').join("") + '</div>' +
      '</div>' +
      '<div class="res-foot"><div class="btn-row">' +
        '<button class="btn" data-act="save">' + (saved ? '❤️ Saved' : '♡ Save') + '</button>' +
        '<button class="btn primary" data-act="build">✈️ Build this trip</button>' +
      '</div></div>';

    el.classList.add("on");
    document.getElementById("resultCatch").classList.add("on");
    DT.map.plant(res.node);
    DT.state.lastHit = res.node.id;
    document.body.classList.add("result-open");
    requestAnimationFrame(() => el.classList.add("in"));
    el.querySelectorAll("[data-act]").forEach(b =>
      b.addEventListener("click", () => act(b.dataset.act, res)));
    liveUpgrade(res);
    if (res.game && !res.told){
      res.told = true;
      const g = res.game;
      g.missions.forEach(x => toast("✅ " + x.text + " · +" + DT.game.MISSION_PTS));
      if (g.dailyPaid) toast("✨ All three missions — golden dart earned");
      else if (g.gold && !g.levelUp) toast("✨ " + g.count + " countries stamped — golden dart earned");
      if (res.vs) setTimeout(() => DT.modes.vsResult(res), 900);
    }
  }

  function scoreStrip(res){
    const g = res.game, T = DT.game.TIERS[g.tier];
    return '<div class="score-strip"><span class="pts">+' + g.total + '</span>' +
      '<span class="aim a-' + g.aim + '">' + DT.game.AIM[g.aim].name.replace("!", "") + '</span>' +
      (g.tier ? '<span class="tier t-' + T.id + '">' + T.name + '</span>' : "") +
      (g.isNew ? '<span class="new">New stamp</span>' : "") +
      (res.vs ? '<span class="vs ' + (res.vs.win ? "win" : "lose") + '">' + (res.vs.win ? "Won" : "Lost") + ' vs ' + DT.esc(res.vs.name) + '</span>' : "") +
      '</div>';
  }

  function closeResult(instant){
    document.body.classList.remove("result-open");
    document.getElementById("resultCatch").classList.remove("on");
    const el = document.getElementById("result");
    el.classList.remove("in");
    clearTimeout(closeT);
    if (instant) el.classList.remove("on");
    else closeT = setTimeout(() => el.classList.remove("on"), 420);
  }

  function act(a, res){
    const n = res.node;
    if (a === "save"){
      DT.toggle(DT.state.wishlist, n.id); DT.save();
      if (DT.has(DT.state.wishlist, n.id)){
        const ev = DT.game.event("save", {});
        ev.done.forEach(x => setTimeout(() => toast("✅ " + x.text + " · +" + DT.game.MISSION_PTS), 500));
        if (ev.gold) setTimeout(() => toast("✨ All three missions — golden dart earned"), 600);
      }
      toast(DT.has(DT.state.wishlist, n.id) ? "Saved to your wishlist" : "Removed from wishlist");
      showResult(res);
    }
    else if (a === "build") DT.modes.buildTrip(res);
    else if (a === "vs") DT.social.challenge(res);
    else if (a === "again"){ closeResult(); DT.modes.rethrow(); }
    else if (a === "narrow"){ closeResult(); DT.modes.narrow(res); }
    else if (a === "cheaper") DT.modes.cheaperSheet(res);
    else if (a === "months") DT.modes.monthsSheet(res);
    else if (a === "compare") DT.modes.compareSheet(res);
    else if (a === "share") DT.modes.share(res);
    else if (a === "close"){ closeResult(); DT.map.home(700); renderHome(); }
    else if (a === "flights") open(DT.api.flightLink(n));
    else if (a === "stay") open(DT.api.stayLink(n));
    else if (a === "todo") open(DT.api.doLink(n));
  }

  function open(url){
    window.open(url, "_blank", "noopener,noreferrer");
  }

  /* if a live provider is configured, quietly upgrade the flight numbers */
  async function liveUpgrade(res){
    if (!DT.api.configured()) return;
    const live = await DT.api.flight(res.node);
    if (live.source !== "live") return;
    if (!lastResult || lastResult.node.id !== res.node.id) return;
    const el = document.getElementById("result");
    if (!el.classList.contains("on")) return;
    const facts = el.querySelector(".facts");
    if (!facts) return;
    facts.innerHTML = facts.innerHTML
      .replace(/<b>[\d.]+h<\/b> flight/, "<b>" + live.hours + "h</b> flight · live")
      .replace(/Estimate/, "Live price");
  }

  /* ---- no matches (never blame the user's filters without checking) ----- */
  function noMatches(req){
    const p = DT.prefs();
    const all = DT.rank({ scope: req.scope, prefs: Object.assign({}, p, {
      region: "any", themes: [], fauna: [], budget: 99999, maxFlight: 24 }) });
    const best = DT.rank({ scope: req.scope });
    const culprit = p.budget < 400 ? "budget" : p.maxFlight < 4 ? "flight time"
      : p.fauna.length && p.faunaMode === "all" ? "wildlife list" : "filters";
    sheet.open({
      title: "Nothing fits — yet",
      sub: all.length ? "The world loaded fine. Your " + culprit + " is doing the blocking."
                      : "The destination data didn't load.",
      body: (best[0] ? '<div class="card"><h3>Closest thing to it</h3><p>' +
          best[0].node.flag + ' ' + DT.esc(best[0].node.name) + ' at ' + best[0].match +
          '% — ' + DT.money(best[0].cost.total) + ' total, ' + best[0].cost.hours + 'h away.</p></div>' : "") +
        '<div class="card"><h3>Loosen one thing</h3><p>Raising the budget usually opens more than anything else. ' +
        'Widening the dates is the next best lever.</p></div>',
      foot: '<div class="btn-row"><button class="btn" id="nmAdv">Open advanced filters</button>' +
            '<button class="btn primary" id="nmFix">Loosen it for me</button></div>',
      mount(){
        document.getElementById("nmAdv").onclick = () => { sheet.close(); DT.modes.adventure(); };
        document.getElementById("nmFix").onclick = () => {
          p.budget = Math.max(p.budget * 1.6, 900); p.maxFlight = Math.max(p.maxFlight, 12);
          p.faunaMode = "any"; DT.save(); sheet.close();
          toast("Budget and flight time relaxed"); DT.modes.rethrow();
        };
      }
    });
  }

  /* ---- shared list rendering ------------------------------------------- */
  function renderWishlist(){
    const box = document.getElementById("wishBody");
    const p = DT.prefs();
    const items = DT.state.wishlist.map(id => DT.byId[id]).filter(Boolean);

    /* the map behind this screen flies your wishlist, framed into the strip
       between the heading and the list */
    DT.map.pins(items);
    if (items.length){
      const lat = items.reduce((a, n) => a + n.lat, 0) / items.length;
      const lon = items.reduce((a, n) => a + n.lon, 0) / items.length;
      DT.map.fitWorld(lat, lon, 0.34, 700);
    } else DT.map.fitWorld(14, null, 0.34, 700);

    box.innerHTML =
      (items.length
        ? '<div class="card"><div class="row-sp"><div><h3>Let the wishlist pull the dart</h3>' +
          '<p>' + items.length + ' place' + (items.length > 1 ? 's' : '') + ' saved. The dart still decides.</p>' +
          '</div></div><div class="seg" id="pullSeg">' +
          ['None', 'Some', 'Strong'].map((l, i) =>
            '<button data-v="' + i + '" class="' + (p.wishlistPull === i ? 'on' : '') + '">' + l + '</button>').join("") +
          '</div></div>'
        : '<div class="empty" style="padding:18px 6px 6px"><h3>Nothing saved yet</h3>' +
          '<p>Add the places you already dream about, or save one the dart finds you.</p></div>') +
      items.map(n =>
        '<div class="item"><em>' + n.flag + '</em><div class="grow">' +
        '<h4>' + DT.esc(n.name) + '</h4><p>' + wishLine(n) + '</p></div>' +
        '<button class="del" data-rm="' + DT.esc(n.id) + '">✕</button></div>').join("") +
      '<button class="btn primary" style="margin-top:16px" id="wishAdd">➕ Add a place to my wishlist</button>' +
      '<p class="note">Anything the dart finds you can be saved here too, straight from the result card.</p>';

    box.querySelectorAll("#pullSeg button").forEach(b => b.onclick = () => {
      p.wishlistPull = +b.dataset.v; DT.save(); renderWishlist();
    });
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
      DT.toggle(DT.state.wishlist, b.dataset.rm); DT.save(); renderWishlist(); toast("Removed");
    });
    document.getElementById("wishAdd").onclick = () => addToWishlist();
  }

  function wishLine(n){
    const s = DT.score(n);
    const where = n.level === 0 ? DT.CONT_NAME[n.cont] : n.countryName;
    return where + " · " + s.match + "% · " + DT.money(s.cost.total) + " · " + s.cost.hours + "h";
  }

  /* pick anywhere in the world by hand — no dart required */
  function addToWishlist(){
    function listFor(q){
      const query = (q || "").trim().toLowerCase();
      const pool = DT.nodes.filter(n => n.level < 2);
      const hits = (query
        ? pool.filter(n => n.name.toLowerCase().indexOf(query) !== -1 ||
                           (n.countryName || "").toLowerCase().indexOf(query) !== -1)
        : DT.countries).slice(0, 300);
      if (!hits.length) return '<p class="note">Nothing matches that. Try a country or a region.</p>';
      return hits.map(n => {
        const on = DT.has(DT.state.wishlist, n.id);
        return '<button class="air ' + (on ? "on" : "") + '" data-w="' + DT.esc(n.id) + '">' +
          '<b style="min-width:26px;font-size:17px">' + n.flag + '</b>' +
          '<span>' + DT.esc(n.name) + (n.level ? ' <small style="color:var(--ink-dim)">· ' +
            DT.esc(n.countryName) + '</small>' : '') + '</span>' +
          '<i>' + (on ? "✓" : "+") + '</i></button>';
      }).join("");
    }
    sheet.open({
      title: "Add to your wishlist",
      sub: "Countries and regions. Search, or scroll the world.",
      body: '<input id="wSearch" class="field" placeholder="Search a country or region" ' +
        'autocomplete="off" style="margin-bottom:12px"><div id="wList"></div>',
      foot: '<button class="btn primary" id="wDone">💾 Save wishlist</button>',
      mount(body, foot){
        const listEl = body.querySelector("#wList"), search = body.querySelector("#wSearch");
        function paint(){
          listEl.innerHTML = listFor(search.value);
          listEl.querySelectorAll("[data-w]").forEach(b => b.onclick = () => {
            DT.toggle(DT.state.wishlist, b.dataset.w);
            b.classList.toggle("on");
            b.querySelector("i").textContent = b.classList.contains("on") ? "✓" : "+";
            DT.save(); DT.fx.tap();
          });
        }
        paint();
        search.oninput = paint;
        foot.querySelector("#wDone").onclick = () => {
          DT.save(true); sheet.close(); renderWishlist();
          toast(DT.state.wishlist.length + " place" + (DT.state.wishlist.length === 1 ? "" : "s") + " on your wishlist");
        };
      },
      onClose(){ renderWishlist(); }
    });
  }

  function renderTrips(){
    DT.journal.syncVisited();
    const box = document.getElementById("tripsBody");
    const next = DT.journal.upcoming();

    if (!next.length){
      box.innerHTML = '<div class="empty"><em>🧳</em><h3>Nothing booked in</h3>' +
        '<p>Trips with a date in the future live here. Build one from a result, ' +
        'or add one by hand — everything you have already done sits in the journal.</p>' +
        '<button class="btn primary" onclick="DT.ui.go(\'home\')">🎯 Throw a dart</button>' +
        '<button class="btn" style="margin-top:10px" onclick="DT.journal.newUpcoming()">➕ Add a trip</button></div>';
      return;
    }

    const d = DT.journal.daysUntil(next[0]);
    const when = d === 0 ? "today" : d === 1 ? "tomorrow" : "in " + d + " days";
    box.innerHTML =
      '<div class="countdown"><div class="cd-icons">✈️ 🤩</div>' +
        '<b>Next trip ' + when + '</b>' +
        '<span>' + next[0].flag + ' ' + DT.esc(next[0].name) +
        (next[0].start ? ' · ' + new Date(next[0].start).toLocaleDateString("en-GB",
          { day: "numeric", month: "long" }) : "") + '</span></div>' +
      next.map(t => {
        const n = DT.journal.daysUntil(t);
        return '<button class="item" style="width:100%;text-align:left" data-trip="' + t.id + '">' +
          '<em>' + (t.flag || "🧳") + '</em><div class="grow">' +
          '<h4>' + DT.esc(t.name || "Untitled trip") + '</h4>' +
          '<p>' + (n === 0 ? "Today" : n === 1 ? "Tomorrow" : "In " + n + " days") +
          (t.days ? " · " + t.days + " days" : "") +
          (t.total ? " · " + DT.money(t.total) + " est." : "") +
          ' · ' + packedLine(t) + '</p></div><span>›</span></button>';
      }).join("") +
      '<button class="btn" style="margin-top:14px" id="tripNew">➕ Add a trip</button>' +
      '<p class="note">Open a trip for its packing list and your valuables. ' +
      'The day it starts it moves into the journal, so you can write it up.</p>';

    box.querySelectorAll("[data-trip]").forEach(b =>
      b.onclick = () => DT.journal.openTrip(b.dataset.trip));
    document.getElementById("tripNew").onclick = () => DT.journal.newUpcoming();
  }

  function packedLine(t){
    const list = (t.packing || []);
    if (!list.length) return "packing list ready";
    const done = list.filter(i => i.done).length;
    return done + "/" + list.length + " packed";
  }

  function renderJournal(){ DT.journal.render(); }

  function renderProfile(){ DT.modes.profile(); }

  /* the flag is a button: tap where the dart landed to read the card again */
  function wireReopen(){
    document.addEventListener("pointerdown", e => {
      /* Only where the map is actually the background. On the list screens the
         page covers the map, so a tap on a card was landing on an invisible
         flag underneath and yanking the result sheet open. */
      if (current !== "home" && current !== "wishlist") return;
      if (!e.isPrimary || (e.button != null && e.button !== 0)) return;
      if (document.getElementById("result").classList.contains("on")) return;
      if (sheet.isOpen() || DT.dart.busy()) return;
      if (e.target.closest("button, input, textarea, select, a, label, .item, .card, " +
                           "#nav, #result, .sheet, #install, #topbar, .screen-top, " +
                           ".home-foot, .screen-foot, .throw-zone")) return;

      if (current === "wishlist"){
        const pin = DT.map.pinAt(e.clientX, e.clientY);
        if (!pin) return;
        const wish = DT.state.wishlist.map(id => DT.byId[id])
          .find(n => n && n.lat === pin.lat && n.lon === pin.lon);
        if (wish){ DT.fx.tap(); showResult(DT.score(wish), { badge: "on your wishlist" }); }
        return;
      }

      const pl = DT.map.planted();
      if (!pl) return;
      if (!DT.map.hitTest(pl.lat, pl.lon, e.clientX, e.clientY)) return;
      const node = DT.byId[DT.state.lastHit];
      if (!node) return;
      DT.fx.tap();
      showResult(lastResult && lastResult.node.id === node.id ? lastResult : DT.score(node));
      DT.map.focus(node.lat, node.lon, DT.map.zoomFor(node.level), 0.17, 700);
    }, true);
  }

  /* three ways out of a result, because one is never enough on a phone */
  function wireDismiss(){
    /* A tap opens the card on pointerdown; the browser then sends a click for
       the same tap, which lands on this layer once the card is up and closes it
       again. Anything within half a second of opening is that stray click. */
    document.getElementById("resultCatch").addEventListener("click", () => {
      if (Date.now() - openedAt < 500) return;
      closeResult(); DT.map.home(700);
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      if (sheet.isOpen()) sheet.close();
      else if (document.getElementById("result").classList.contains("on")){ closeResult(); DT.map.home(700); }
    });
    const el = document.getElementById("result");
    let y0 = null;
    el.addEventListener("pointerdown", e => {
      if (!e.target.closest(".res-head") && !e.target.closest(".res-grab")) return;
      y0 = e.clientY;
    });
    el.addEventListener("pointermove", e => {
      if (y0 == null) return;
      const dy = Math.max(0, e.clientY - y0);
      el.style.transform = dy ? "translateY(" + dy + "px)" : "";
      if (window.innerWidth >= 820) el.style.transform = "translateX(-50%) translateY(" + dy + "px)";
    });
    el.addEventListener("pointerup", e => {
      if (y0 == null) return;
      const dy = e.clientY - y0; y0 = null;
      el.style.transform = "";
      if (dy > 70){ closeResult(); DT.map.home(700); }
    });
    el.addEventListener("pointercancel", () => { y0 = null; el.style.transform = ""; });
  }

  return { party, drawSkin, goldDart, renderHud, go, toast, sheet, hideChrome, scrimFor, addToWishlist, showResult, closeResult, noMatches, wireDismiss,
           renderHome, renderWishlist, renderTrips, renderJournal, label, icon, ring,
           last: () => lastResult, init(){ sheet.init(); wireDismiss(); wireReopen(); } };
})();

