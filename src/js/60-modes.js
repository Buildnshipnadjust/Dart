/* ===========================================================================
   60 — MODES. Every one of these ends in the same place: DT.dart.throwDart().
   None of them own a copy of a preference; they all edit DT.state.prefs or a
   temporary clone of it.
   =========================================================================== */
DT.streak = function(){
  const s = DT.state, today = DT.dayKey();
  /* older saves stored toDateString(); read either */
  const last = s.lastDay ? (/^\d{4}-/.test(s.lastDay) ? s.lastDay : DT.dayKey(new Date(s.lastDay))) : null;
  if (last === today) return;
  const gap = last ? DT.dayNumber(today) - DT.dayNumber(last) : 99;
  const rested = s.restDay && DT.dayNumber(today) - DT.dayNumber(s.restDay) < 7;
  if (gap === 1) s.streak++;
  else if (gap === 2 && !rested && s.streak > 0){ s.streak++; s.restDay = today; DT.ui.toast("🔥 Missed a day — your streak was saved this time"); }
  else s.streak = 1;
  s.lastDay = today;
};

/* light-touch entitlements — the game itself is never metered */
DT.pro = {
  is(){ return !!DT.state.pro; },
  free: { cheaper: 3, compare: 3, months: 5 },
  use(f){
    if (DT.pro.is()) return true;
    const day = new Date().toDateString();
    if (DT.state.quotaDay !== day){ DT.state.quotaDay = day; DT.state.quota = {}; }
    DT.state.quota = DT.state.quota || {};
    DT.state.quota[f] = (DT.state.quota[f] || 0) + 1;
    DT.save();
    return DT.state.quota[f] <= DT.pro.free[f];
  },
  gate(f, name){
    if (DT.pro.use(f)) return true;
    DT.ui.sheet.open({
      title: "Pro unlocks this",
      sub: name + " is free a few times a day. Pro removes the cap.",
      body: '<div class="card"><h3>What Pro adds</h3><p>Unlimited trip optimisation, month-by-month ' +
        'comparisons, side-by-side destination compares, and group rooms that sync across devices.</p></div>' +
        '<p class="note">There is no paywall on throwing the dart, and there never will be.</p>',
      foot: '<button class="btn" onclick="DT.ui.sheet.close()">Not now</button>'
    });
    return false;
  }
};

DT.modes = (function(){
  const S = DT.ui.sheet;
  const P = () => DT.state.prefs;
  const clone = () => JSON.parse(JSON.stringify(DT.state.prefs));

  /* ---- the three levels of the same throw ------------------------------ */
  /* QUICK  — throw now, high chaos, ignore soft preferences
     SMART  — use everything the user has told us
     CHAOS  — the dart decides the preferences too, then throws            */
  async function discover(level){
    DT.fx.unlock();
    DT.state.level = level; DT.save();
    if (level === "chaos") return buildAdventure(true);
    const prefs = level === "quick"
      ? Object.assign(clone(), { themes: [], fauna: [], region: "any", wild: 92, budget: Math.max(P().budget, 2200) })
      : P();
    const golden = takeGold();
    const res = await DT.dart.throwDart({ prefs, chaos: prefs.wild, label: labelFor(level), golden });
    if (res) DT.ui.showResult(res);
    else if (golden) armedGold = true;
  }

  /* ---- golden darts ------------------------------------------------------ */
  let armedGold = false;
  function goldArmed(){ return armedGold && DT.state.gold > 0; }
  function goldArm(on){ armedGold = !!on && DT.state.gold > 0; DT.ui.renderHome(); }
  function takeGold(){ const g = goldArmed(); armedGold = false; return g; }
  function goldInfo(){
    const n = DT.state.gold;
    S.open({
      title: "Golden darts",
      sub: "You have " + n + ". They are never sold — only earned.",
      body: '<div class="card"><h3>' + DT.ui.goldDart(20) + ' What one does</h3><p>A guaranteed bullseye that lands somewhere ' +
        'you have never been, still inside your filters. The bullseye bonus and the new stamp come with it.</p></div>' +
        '<div class="card"><h3>How to earn them</h3><p>Finish all three daily missions. Go up a level. ' +
        'Every tenth country in your passport.</p></div>',
      foot: n ? '<button class="btn primary" id="gArm">' + DT.ui.goldDart(18) + ' Load a golden dart</button>'
              : '<button class="btn" onclick="DT.ui.sheet.close();DT.modes.missions()">See today\'s missions</button>',
      mount(body, foot){
        const b = foot.querySelector("#gArm");
        if (b) b.onclick = () => { S.close(); goldArm(true); DT.ui.toast("Golden dart loaded — hold the button"); };
      }
    });
  }

  /* ---- missions ---------------------------------------------------------- */
  function missions(){
    const list = DT.game.daily(), d = DT.state.daily;
    const mid = new Date(); mid.setHours(24, 0, 0, 0);
    const hrs = Math.max(1, Math.round((mid - Date.now()) / 36e5));
    S.open({
      title: "Today's missions",
      sub: "Three a day, new ones at midnight · " + hrs + "h left",
      body: list.map(m =>
        '<div class="mission ' + (m.done ? "on" : "") + '"><em>' + m.icon + '</em><div class="grow"><h4>' + DT.esc(m.text) + '</h4>' +
        '<div class="bar"><i style="width:' + Math.round(m.got / m.n * 100) + '%"></i></div></div>' +
        '<b>' + (m.done ? "✓" : "+" + DT.game.MISSION_PTS) + '</b></div>').join("") +
        '<div class="card reward ' + (d.paid ? "on" : "") + '"><h3>' + DT.ui.goldDart(20) + ' All three</h3>' +
        '<p>' + (d.paid ? "Done — the golden dart is yours." : "Finish every mission today and earn a golden dart.") + '</p></div>',
      foot: '<button class="btn primary" onclick="DT.ui.sheet.close()">🎯 Go throw</button>'
    });
  }

  /* ---- after a challenge throw ------------------------------------------- */
  function vsResult(res){
    const v = res.vs;
    S.open({
      title: v.win ? "You beat " + v.name : v.mine === v.theirs ? "Dead heat" : v.name + " keeps the crown",
      sub: v.win ? "Send it back and make them try again." : "Throw again, or send your score anyway.",
      body: '<div class="vs-board"><div class="' + (v.win ? "" : "lose") + '"><b>' + v.mine + '</b><span>You</span></div><i>vs</i>' +
        '<div class="' + (v.win ? "lose" : "") + '"><b>' + v.theirs + '</b><span>' + DT.esc(v.name) + '</span></div></div>' +
        (DT.state.nick ? "" : '<label class="fld" style="margin-top:14px"><span>Your name, so ' + DT.esc(v.name) +
          ' knows who sent it</span><input id="vsNick2" class="field" maxlength="20" placeholder="Your first name"></label>'),
      foot: '<div class="btn-row"><button class="btn" onclick="DT.ui.sheet.close()">Close</button>' +
            '<button class="btn primary" id="vsBack">↗️ Send it back</button></div>',
      mount(b, f){
        f.querySelector("#vsBack").onclick = () => {
          const nk = b.querySelector("#vsNick2");
          if (nk && nk.value.trim()){ DT.state.nick = nk.value.trim().slice(0, 20); DT.save(true); }
          const text = (DT.state.nick || "I") + " scored " + v.mine + " against your " + v.theirs + " — " +
            (v.win ? "your move 🎯 " : "beat that 🎯 ") + DT.social.link(res);
          DT.social.send(text); S.close();
        };
      }
    });
  }
  function labelFor(level){
    if (level === "quick") return "Anywhere in the world";
    const p = P(), bits = [];
    if (p.region !== "any") bits.push(DT.ui.label(DT.REGIONS, p.region));
    if (p.themes.length)
      bits.push(p.themes.map(t => DT.ui.label(DT.THEMES, t))
        .join(p.themeMode === "any" ? " or " : " + "));
    bits.push("under " + DT.money(p.budget));
    return bits.join(" · ");
  }

  /* Everything else — filters, play styles, dares, couples, groups — only
     arms the throw. The dart leaves the hand when you press the button on the
     home screen, and not before. */
  function armed(){
    return { classic:"Classic", dare:"Dare", couples:"Couples", group:"Group" }[DT.state.style] || "Classic";
  }
  async function throwNow(){
    DT.fx.unlock();
    const style = DT.state.style;
    if (style === "dare"){
      const d = DT.DARES.find(x => x.id === DT.state.dare) || DT.pick(DT.DARES);
      return runDare(d);
    }
    if (style === "couples" && !DT.state.vs){
      const c = DT.state.couples;
      if (!c.a.length || !c.b.length){ DT.ui.toast("Set up Couples first"); return couples(); }
      return coupleThrow();
    }
    if (style === "group" && !DT.state.vs){
      if (DT.state.group.length < 2){ DT.ui.toast("Add people to your group first"); return group(); }
      return groupThrow();
    }
    return discover("smart");
  }

  async function rethrow(){
    const res = await DT.dart.throwDart({ prefs: P(), label: labelFor(DT.state.level), golden: takeGold() });
    if (res) DT.ui.showResult(res);
  }

  /* narrowing: country -> region -> spot, one throw per level */
  async function narrow(prev){
    const n = prev.node;
    if (!n.kids.length) return;
    const res = await DT.dart.throwDart({
      scope: n.id, prefs: P(), chaos: Math.max(30, P().wild),
      label: "Somewhere in " + n.name
    });
    if (res) DT.ui.showResult(res, { badge: "narrowed from " + n.name });
  }

  /* ---- MY ADVENTURE — the only filter surface in the product ----------- */
  function adventure(){
    const p = P();
    const sec = (title, hint, inner) =>
      '<div class="group-label">' + title + (hint ? ' <span>' + hint + '</span>' : '') + '</div>' + inner;
    const picks = (vocab, sel, key) => '<div class="picks">' + vocab.map(v =>
      '<button class="pick ' + (sel.indexOf(v[0]) !== -1 ? 'on' : '') + '" data-' + key + '="' + v[0] + '">' +
      '<em>' + v[2] + '</em>' + v[1] + '</button>').join("") + '</div>';

    S.open({
      title: "Advanced filters",
      sub: "Tell the dart as much or as little as you like.",
      body:
        sec("🌍 Where", "one", '<div class="picks">' + DT.REGIONS.map(r =>
          '<button class="pick ' + (p.region === r[0] ? 'on' : '') + '" data-region="' + r[0] + '">' +
          '<em>' + r[2] + '</em>' + r[1] + '</button>').join("") + '</div>') +

        sec("☀️ What kind of trip", "pick as many as you like",
          picks(DT.THEMES, p.themes, "theme") +
          '<div class="seg" id="themeSeg">' +
          '<button data-tm="all" class="' + (p.themeMode !== "any" ? "on" : "") + '">All of these</button>' +
          '<button data-tm="any" class="' + (p.themeMode === "any" ? "on" : "") + '">Any of these</button></div>' +
          '<p class="note" id="themeNote">' + themeNote(p) + '</p>') +

        sec("💰 How much", "per person, everything in",
          '<div class="slider-box"><div class="row-sp"><span class="tiny">Total budget</span>' +
          '<span class="slider-val" id="budOut">' + DT.money(p.budget) + '</span></div>' +
          '<input type="range" id="bud" min="250" max="8000" step="50" value="' + p.budget + '"></div>' +
          '<div class="chips" style="margin-top:12px">' +
          [["Cheap", 600], ["Moderate", 1200], ["Comfortable", 2500], ["Luxury", 5000]].map(b =>
            '<button class="chip" data-bud="' + b[1] + '">' + b[0] + '</button>').join("") + '</div>') +

        sec("📅 When", "",
          '<div class="chips">' +
          [["flex", "I'm flexible"], ["month", "A month"], ["dates", "Exact dates"]].map(w =>
            '<button class="chip ' + (p.when === w[0] ? 'on' : '') + '" data-when="' + w[0] + '">' + w[1] + '</button>').join("") +
          '</div><div id="whenExtra" style="margin-top:10px"></div>' +
          '<div class="slider-box"><div class="row-sp"><span class="tiny">How many days</span>' +
          '<span class="slider-val" id="daysOut">' + p.days + '</span></div>' +
          '<input type="range" id="days" min="2" max="28" value="' + p.days + '"></div>') +

        sec("✈️ How far", "",
          '<div class="chips">' + [[3, "Nearby"], [6, "Short haul"], [12, "Long haul"], [24, "Anywhere"]].map(f =>
            '<button class="chip ' + (p.maxFlight === f[0] ? 'on' : '') + '" data-far="' + f[0] + '">' + f[1] + '</button>').join("") +
          '</div>' +
          '<button class="btn" id="origBtn" style="margin-top:12px">✈️ Flying from: ' +
          DT.esc(DT.originLabel(p)) + '</button>' +
          '<div class="row" style="margin-top:12px;gap:8px"><span class="tiny" style="flex:1">Travelling</span>' +
          '<div class="chips">' + [1,2,3,4,6].map(t =>
            '<button class="chip ' + (p.travellers === t ? 'on' : '') + '" data-trav="' + t + '">' + t + '</button>').join("") +
          '</div></div>') +

        sec("🔁 Been there already", "",
          '<div class="seg" id="visitSeg">' +
          '<button data-v="1" class="' + (p.avoidVisited ? "on" : "") + '">Somewhere new</button>' +
          '<button data-v="0" class="' + (p.avoidVisited ? "" : "on") + '">Happy to return</button></div>' +
          '<p class="note">Turn this off and the dart can send you back to a country you have already marked as visited.</p>') +

        sec("⚠️ Travel warnings", "",
          '<div class="seg" id="riskSeg">' +
          '<button data-r="avoid" class="' + (p.unsafePolicy !== "allow" ? "on" : "") + '">Skip them</button>' +
          '<button data-r="allow" class="' + (p.unsafePolicy === "allow" ? "on" : "") + '">Include them</button></div>' +
          '<p class="note">Countries with an active war or a do-not-travel advisory are left out of the ' +
          'throw by default. You can still mark them visited and add them to your wishlist either way.</p>') +

        sec("🧭 How wild", "",
          '<div class="slider-box"><div class="row-sp"><span class="tiny">Safe choice ←→ Surprise me</span>' +
          '<span class="slider-val" id="wildOut">' + wildWord(p.wild) + '</span></div>' +
          '<input type="range" id="wild" min="0" max="100" value="' + p.wild + '"></div>') +

        sec("🐾 Wildlife", "optional, pick as many as you like",
          '<button class="btn" id="faunaBtn">' + faunaLabel(p) + '</button>' +
          '<div id="faunaBox" class="' + (p.fauna.length ? '' : 'hidden') + '">' +
          '<div class="picks" style="margin-top:12px">' + DT.FAUNA.map(f =>
            '<button class="pick ' + (p.fauna.indexOf(f[0]) !== -1 ? 'on' : '') + '" data-f="' + f[0] + '">' +
            '<em>' + f[2] + '</em>' + f[1] + '</button>').join("") + '</div>' +
          '<div class="seg" id="fMode">' +
          '<button data-m="any" class="' + (p.faunaMode === "any" ? "on" : "") + '">Any of them</button>' +
          '<button data-m="all" class="' + (p.faunaMode === "all" ? "on" : "") + '">All of them</button></div>' +
          '<button class="btn ghost sm" id="fClear" style="margin-top:10px;width:100%">Clear animals</button>' +
          '<p class="note">Nothing is applied until you throw — the button at the bottom does that.</p>' +
          '</div>') +

        '<div class="group-label">⚡ Shortcuts</div><div class="chips">' +
        DT.PRESETS.map(pr => '<button class="chip" data-preset="' + pr[0] + '">' + pr[2] + ' ' + pr[1] + '</button>').join("") +
        '</div>',
      foot:
        '<div class="btn-row"><button class="btn" id="advDart">🎯 Dart decides</button>' +
        '<button class="btn primary" id="advGo">💾 Save filters</button></div>',
      mount(body, foot){
        const rerender = () => { S.close(); setTimeout(adventure, 60); };
        body.querySelectorAll("[data-region]").forEach(b => b.onclick = () => {
          p.region = b.dataset.region; DT.save();
          body.querySelectorAll("[data-region]").forEach(x => x.classList.toggle("on", x === b));
          DT.fx.tap();
        });
        const noteEl = () => body.querySelector("#themeNote");
        body.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => {
          DT.toggle(p.themes, b.dataset.theme); DT.save();
          b.classList.toggle("on"); noteEl().textContent = themeNote(p); DT.fx.tap();
        });
        body.querySelectorAll("#themeSeg button").forEach(b => b.onclick = () => {
          p.themeMode = b.dataset.tm; DT.save();
          body.querySelectorAll("#themeSeg button").forEach(x => x.classList.toggle("on", x === b));
          noteEl().textContent = themeNote(p); DT.fx.tap();
        });
        const bud = body.querySelector("#bud"), budOut = body.querySelector("#budOut");
        bud.oninput = () => { p.budget = +bud.value; budOut.textContent = DT.money(p.budget); DT.save(); };
        body.querySelectorAll("[data-bud]").forEach(b => b.onclick = () => {
          p.budget = +b.dataset.bud; bud.value = p.budget; budOut.textContent = DT.money(p.budget); DT.save(); DT.fx.tap();
        });
        const days = body.querySelector("#days"), daysOut = body.querySelector("#daysOut");
        days.oninput = () => { p.days = +days.value; daysOut.textContent = p.days; DT.save(); };
        body.querySelectorAll("#riskSeg button").forEach(b => b.onclick = () => {
          p.unsafePolicy = b.dataset.r; DT.save();
          body.querySelectorAll("#riskSeg button").forEach(x => x.classList.toggle("on", x === b));
          DT.fx.tap();
        });
        body.querySelectorAll("#visitSeg button").forEach(b => b.onclick = () => {
          p.avoidVisited = b.dataset.v === "1"; DT.save();
          body.querySelectorAll("#visitSeg button").forEach(x => x.classList.toggle("on", x === b));
          DT.fx.tap();
        });
        const wild = body.querySelector("#wild"), wildOut = body.querySelector("#wildOut");
        wild.oninput = () => { p.wild = +wild.value; wildOut.textContent = wildWord(p.wild); DT.save(); };
        body.querySelectorAll("[data-far]").forEach(b => b.onclick = () => {
          p.maxFlight = +b.dataset.far; DT.save();
          body.querySelectorAll("[data-far]").forEach(x => x.classList.toggle("on", x === b)); DT.fx.tap();
        });
        body.querySelectorAll("[data-trav]").forEach(b => b.onclick = () => {
          p.travellers = +b.dataset.trav; DT.save();
          body.querySelectorAll("[data-trav]").forEach(x => x.classList.toggle("on", x === b)); DT.fx.tap();
        });
        body.querySelector("#origBtn").onclick = () => { S.close(); setTimeout(origins, 220); };
        const whenExtra = body.querySelector("#whenExtra");
        function whenUI(){
          if (p.when === "month"){
            whenExtra.innerHTML = '<div class="chips">' + DT.MONTHS.map((m, i) =>
              '<button class="chip ' + (p.month === i ? 'on' : '') + '" data-month="' + i + '">' + m + '</button>').join("") + '</div>';
            whenExtra.querySelectorAll("[data-month]").forEach(b => b.onclick = () => {
              p.month = +b.dataset.month; DT.save(); whenUI(); DT.fx.tap();
            });
          } else if (p.when === "dates"){
            whenExtra.innerHTML = '<input type="date" id="d1" class="field" style="width:auto" value="' +
              (p.start || "") + '">';
            whenExtra.querySelector("#d1").onchange = e => {
              p.start = e.target.value; p.month = new Date(e.target.value).getMonth(); DT.save();
            };
          } else whenExtra.innerHTML = '<p class="note">Flexible means the dart also gets to pick the month — usually the cheapest one.</p>';
        }
        whenUI();
        body.querySelectorAll("[data-when]").forEach(b => b.onclick = () => {
          p.when = b.dataset.when; if (p.when === "month" && p.month == null) p.month = new Date().getMonth();
          DT.save();
          body.querySelectorAll("[data-when]").forEach(x => x.classList.toggle("on", x === b));
          whenUI(); DT.fx.tap();
        });
        const faunaBox = body.querySelector("#faunaBox"), faunaBtn = body.querySelector("#faunaBtn");
        faunaBtn.onclick = () => { faunaBox.classList.toggle("hidden"); DT.fx.tap(); };
        body.querySelectorAll("[data-f]").forEach(b => b.onclick = () => {
          DT.toggle(p.fauna, b.dataset.f);
          b.classList.toggle("on");
          faunaBtn.textContent = faunaLabel(p);
          DT.save(); DT.fx.tap();
        });
        body.querySelectorAll("#fMode button").forEach(b => b.onclick = () => {
          p.faunaMode = b.dataset.m; DT.save();
          body.querySelectorAll("#fMode button").forEach(x => x.classList.toggle("on", x === b));
          DT.fx.tap();
        });
        body.querySelector("#fClear").onclick = () => {
          p.fauna = []; DT.save();
          body.querySelectorAll("[data-f]").forEach(x => x.classList.remove("on"));
          faunaBtn.textContent = faunaLabel(p);
          DT.ui.toast("Animals cleared");
        };
        body.querySelectorAll("[data-preset]").forEach(b => b.onclick = () => {
          applyPreset(b.dataset.preset); rerender(); DT.ui.toast("Preset applied");
        });
        foot.querySelector("#advGo").onclick = () => {
          DT.save(true); S.close(); DT.ui.renderHome();
          DT.ui.toast("Filters saved — throw when you're ready");
        };
        foot.querySelector("#advDart").onclick = () => { S.close(); setTimeout(() => buildAdventure(false), 220); };
      },
      onClose(){ DT.ui.renderHome(); }
    });
  }
  function faunaLabel(p){
    return p.fauna.length
      ? p.fauna.map(f => DT.ui.icon(DT.FAUNA, f)).join(" ") + "  " + p.fauna.length + " chosen"
      : "🐾 Choose animals";
  }
  /* say out loud what the current combination will actually do */
  function themeNote(p){
    const names = p.themes.map(t => DT.ui.label(DT.THEMES, t).toLowerCase());
    if (!names.length) return "Tick nothing and the dart is free to send you anywhere.";
    if (names.length === 1) return "The dart will only land somewhere that is " + names[0] + ".";
    if (p.themeMode === "any")
      return "The dart can land somewhere that is " + names.join(" or ") + " — one is enough.";
    const pool = DT.countries.filter(n => DT.themeOk(n, p)).length;
    if (pool)
      return "The dart will only land somewhere that is " + names.join(" and ") +
        " — " + pool + " place" + (pool === 1 ? "" : "s") + " qualify.";
    /* work out which single filter is doing the blocking */
    let best = null;
    p.themes.forEach(drop => {
      const q = Object.assign({}, p, { themes: p.themes.filter(t => t !== drop) });
      const n = DT.countries.filter(x => DT.themeOk(x, q)).length;
      if (n && (!best || n > best.n)) best = { drop, n };
    });
    if (best)
      return "Nothing is all of those at once. Untick " +
        DT.ui.label(DT.THEMES, best.drop).toLowerCase() + " and " + best.n + " places qualify.";
    return "Nothing matches that combination — the dart will throw anyway and tell you what it missed.";
  }
  function wildWord(v){ return v < 20 ? "Safe" : v < 45 ? "Curious" : v < 70 ? "Adventurous" : v < 90 ? "Wild" : "Chaos"; }

  function applyPreset(id){
    const pr = DT.PRESETS.find(x => x[0] === id); if (!pr) return;
    const p = P(), o = pr[3];
    p.themes = (o.themes || []).slice();
    p.fauna = (o.fauna || []).slice();
    p.minTemp = o.minTemp != null ? o.minTemp : null;
    p.maxTemp = o.maxTemp != null ? o.maxTemp : null;
    if (o.wild != null) p.wild = o.wild;
    if (o.days) p.days = o.days;
    if (o.budgetMode === "cheap") p.budget = Math.min(p.budget, 700);
    DT.save();
  }


  /* ---- FLYING FROM ------------------------------------------------------
     Every airport the app knows, by country, searchable, and you can pick as
     many as you like — the engine then prices each trip from whichever of
     your airports is closest to it. */
  function origins(){
    const p = P();
    const sel = () => p.origins || (p.origins = []);

    function listHTML(q){
      const query = (q || "").trim().toLowerCase();
      const groups = DT.airportsByCountry.map(g => {
        const list = !query ? g.list : g.list.filter(a =>
          a.city.toLowerCase().indexOf(query) !== -1 ||
          a.code.toLowerCase().indexOf(query) !== -1 ||
          g.country.toLowerCase().indexOf(query) !== -1);
        return list.length ? { g, list } : null;
      }).filter(Boolean);

      if (!groups.length)
        return '<p class="note">No airport matches that. Try a city, a country or a three-letter code.</p>';

      return groups.map(({ g, list }) =>
        '<div class="air-group"><h4>' + DT.esc(g.country) + '</h4>' +
        list.map(a =>
          '<button class="air ' + (sel().indexOf(a.code) !== -1 ? 'on' : '') + '" data-a="' + a.code + '">' +
          '<b>' + a.code + '</b><span>' + DT.esc(a.city) + '</span>' +
          '<i>' + (sel().indexOf(a.code) !== -1 ? '✓' : '+') + '</i></button>').join("") +
        '</div>').join("");
    }

    S.open({
      title: "Flying from",
      sub: "Pick every airport you would actually use. The dart prices each trip from the closest one.",
      body: '<input id="airSearch" class="field" placeholder="Search city, country or code" ' +
        'autocomplete="off" style="margin-bottom:6px">' +
        '<div id="airChosen"></div><div id="airList" class="air-list"></div>',
      foot: '<div class="btn-row"><button class="btn" id="airClear">Clear</button>' +
            '<button class="btn primary" id="airSave">💾 Save airports</button></div>',
      mount(body, foot){
        const listEl = body.querySelector("#airList");
        const chosenEl = body.querySelector("#airChosen");
        const search = body.querySelector("#airSearch");

        function paintChosen(){
          const list = sel().map(c => DT.byAirport[c]).filter(Boolean);
          chosenEl.innerHTML = list.length
            ? '<div class="chips" style="margin-bottom:12px">' + list.map(a =>
                '<button class="chip on" data-rm="' + a.code + '">' + a.code + ' · ' +
                DT.esc(a.city) + ' ✕</button>').join("") + '</div>'
            : '<p class="note" style="margin:0 0 12px">Nothing chosen yet.</p>';
          chosenEl.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
            DT.toggle(sel(), b.dataset.rm); paint(search.value); DT.fx.tap();
          });
        }
        function paint(q){
          listEl.innerHTML = listHTML(q);
          listEl.querySelectorAll("[data-a]").forEach(b => b.onclick = () => {
            DT.toggle(sel(), b.dataset.a);
            b.classList.toggle("on");
            b.querySelector("i").textContent = b.classList.contains("on") ? "✓" : "+";
            paintChosen(); DT.fx.tap();
          });
          paintChosen();
        }
        paint("");
        search.oninput = () => paint(search.value);
        foot.querySelector("#airClear").onclick = () => { p.origins = []; paint(search.value); };
        foot.querySelector("#airSave").onclick = () => {
          if (!sel().length){ DT.ui.toast("Pick at least one airport"); return; }
          DT.save(true); S.close();
          DT.ui.toast("Flying from " + DT.originLabel());
          DT.ui.renderHome();
        };
      }
    });
  }

  /* ---- BUILD MY ADVENTURE — the dart chooses the parameters too --------- */
  async function buildAdventure(auto){
    DT.fx.unlock();
    const p = P();
    const style = await DT.board.ask("What kind of trip?", "The dart is choosing for you",
      DT.THEMES.map(t => ({ label: t[2] + " " + t[1], value: t[0] })));
    p.themes = [style.value];

    const wildPick = await DT.board.ask("How adventurous?", "",
      [{ label:"🛋️ Easy", value:15 }, { label:"🧭 Curious", value:45 },
       { label:"🥾 Wild", value:75 }, { label:"🌪️ Chaos", value:95 }]);
    p.wild = wildPick.value;

    const len = await DT.board.ask("How long?", "",
      [{ label:"3 days", value:3 }, { label:"5 days", value:5 }, { label:"8 days", value:8 },
       { label:"12 days", value:12 }, { label:"3 weeks", value:21 }]);
    p.days = len.value;

    const when = await DT.board.ask("When?", "",
      DT.MONTHS.map((m, i) => ({ label:m, value:i })),
      o => { const d = (o.value - new Date().getMonth() + 12) % 12; return d < 8 ? 3 : 1; });
    p.when = "month"; p.month = when.value;

    if (auto){
      const reg = await DT.board.ask("Which part of the world?", "",
        DT.REGIONS.map(r => ({ label: r[2] + " " + r[1], value: r[0] })));
      p.region = reg.value;
    }
    DT.save(true);
    DT.ui.renderHome();
    DT.ui.toast("The dart set your filters — now throw it");
  }

  /* ---- SURPRISE ME ------------------------------------------------------ */
  async function surprise(){
    DT.fx.unlock();
    const p = clone();
    p.themes = []; p.fauna = []; p.region = "any"; p.wild = 100;
    p.when = "flex"; p.month = null;
    const month = DT.pick([0,1,2,3,4,5,6,7,8,9,10,11]);
    const golden = takeGold();
    const res = await DT.dart.throwDart({
      prefs: p, chaos: 100, month, golden,
      label: "No rules · " + DT.MONTHS[month] + " · under " + DT.money(P().budget),
      decide: aim => DT.choose({ prefs: p, chaos: 100, month, aim, fresh: golden })
    });
    if (res) DT.ui.showResult(res, { note: "Surprise me ignores everything except your budget, your origin and how long you have." });
  }

  /* ---- PLAY STYLES ------------------------------------------------------ */
  function styles(){
    const items = [
      ["classic", "🎯", "Classic", "The dart finds your best destination."],
      ["dare", "🎲", "Dare", "The dart sets a challenge, then answers it."],
      ["couples", "❤️", "Couples", "One destination two people can both love."],
      ["group", "👥", "Group", "The dart finds where the group actually agrees."]
    ];
    S.open({
      title: "Play style",
      body: items.map(i =>
        '<div class="item" data-style="' + i[0] + '"><em>' + i[1] + '</em><div class="grow">' +
        '<h4>' + i[2] + '</h4><p>' + i[3] + '</p></div><span>›</span></div>').join(""),
      mount(body){
        body.querySelectorAll("[data-style]").forEach(b => b.onclick = () => {
          const st = b.dataset.style;
          DT.state.style = st; DT.save(true); S.close(); DT.ui.renderHome();
          setTimeout(() => {
            if (st === "dare") dare();
            else if (st === "couples") couples();
            else if (st === "group") group();
            else DT.ui.toast("Classic it is — throw when you're ready");
          }, 240);
        });
      }
    });
  }

  /* ---- DARE ------------------------------------------------------------- */
  function dare(){
    S.open({
      title: "Dare mode",
      sub: "Pick your challenge, or let the dart pick it.",
      body: DT.DARES.map(d =>
        '<div class="item" data-dare="' + d.id + '"><em>' + d.icon + '</em><div class="grow">' +
        '<h4>' + d.title + '</h4><p>' + d.line + '</p></div><span>›</span></div>').join(""),
      foot: '<button class="btn primary" id="dareRandom">🎲 Let the dart choose my dare</button>',
      mount(body, foot){
        body.querySelectorAll("[data-dare]").forEach(b => b.onclick = () => {
          arm(b.dataset.dare); S.close();
        });
        foot.querySelector("#dareRandom").onclick = async () => {
          S.close();
          const pick = await DT.board.ask("Your dare", "No takebacks",
            DT.DARES.map(d => ({ label: d.icon + " " + d.title, value: d.id })));
          arm(pick.value);
        };
        function arm(id){
          const d = DT.DARES.find(x => x.id === id);
          if (!d) return;
          DT.state.style = "dare"; DT.state.dare = id; DT.save(true);
          DT.ui.renderHome();
          DT.ui.toast(d.icon + " " + d.title + " — throw the dart to accept");
        }
      }
    });
  }
  async function runDare(d){
    if (!d) return;
    const p = clone();
    if (d.apply) d.apply(p);
    const res = await DT.dart.throwDart({
      prefs: p, chaos: Math.max(60, p.wild), filter: d.filter, golden: takeGold(),
      label: d.icon + " " + d.title, kindLabel: "Dare accepted"
    });
    if (res) DT.ui.showResult(res, { badge: d.title, note: "Dare: " + d.line + " Your saved preferences were not changed." });
  }

  /* the same warning rule the solo throw uses, and the region you picked */
  function safe(){
    return DT.countries.filter(n => (P().unsafePolicy === "allow" || n.tags.indexOf("risk") === -1) && DT.inRegion(n, P().region));
  }

  /* ---- COUPLES ---------------------------------------------------------- */
  function couples(){
    const c = DT.state.couples;
    const grid = (who, sel) => '<div class="picks">' + DT.THEMES.map(t =>
      '<button class="pick ' + (sel.indexOf(t[0]) !== -1 ? 'on' : '') + '" data-' + who + '="' + t[0] + '">' +
      '<em>' + t[2] + '</em>' + t[1] + '</button>').join("") + '</div>';
    S.open({
      title: "Couples",
      sub: "Three things each. Pass the phone over when you're done.",
      body: '<div class="group-label">You <span id="cA">' + c.a.length + '/3</span></div>' + grid("a", c.a) +
            '<div class="group-label">Them <span id="cB">' + c.b.length + '/3</span></div>' + grid("b", c.b),
      foot: '<button class="btn primary" id="cGo">💾 Save both lists</button>',
      mount(body, foot){
        function wire(who){
          body.querySelectorAll("[data-" + who + "]").forEach(b => b.onclick = () => {
            const list = c[who], id = b.dataset[who];
            if (list.indexOf(id) === -1 && list.length >= 3){ DT.ui.toast("Three each — deselect one first"); return; }
            DT.toggle(list, id); b.classList.toggle("on");
            body.querySelector("#c" + who.toUpperCase()).textContent = list.length + "/3";
            DT.save(); DT.fx.tap();
          });
        }
        wire("a"); wire("b");
        foot.querySelector("#cGo").onclick = () => {
          if (!c.a.length || !c.b.length){ DT.ui.toast("Both of you need at least one pick"); return; }
          DT.state.style = "couples"; DT.save(true); S.close(); DT.ui.renderHome();
          DT.ui.toast("Couples mode ready — throw the dart");
        };
      }
    });
  }
  async function coupleThrow(){
    const c = DT.state.couples, month = DT.targetMonths()[0];
    const scored = safe().map(n => {
      const base = DT.score(n, P(), month);
      const pair = DT.pairScore(n, c.a, c.b, month);
      return Object.assign({}, base, { match: pair.match, pair });
    }).sort((a, b) => b.match - a.match);
    const pool = scored.slice(0, 12);
    const res = await DT.dart.throwDart({
      label: "Both of you · " + c.a.length + " + " + c.b.length + " picks",
      kindLabel: "Couples pick",
      decide: () => pool.length ? DT.pick(pool.slice(0, 6)) : null
    });
    if (res) DT.ui.showResult(res, {
      badge: res.match + "% both love it",
      note: "You scored it " + res.pair.a + "%, they scored it " + res.pair.b +
            "%. A compromise can never rate higher than either person's own score."
    });
  }

  /* ---- GROUP ------------------------------------------------------------ */
  function group(){
    const g = DT.state.group;
    S.open({
      title: "Group",
      sub: "Everyone picks three things. The dart finds the overlap.",
      body: (g.length ? g.map((p, i) =>
          '<div class="item"><em>' + (["🙂","😎","🤠","🥳","🧐","🤓"][i % 6]) + '</em><div class="grow">' +
          '<h4>' + DT.esc(p.name) + '</h4><p>' + p.themes.map(t => DT.ui.label(DT.THEMES, t)).join(", ") + '</p></div>' +
          '<button class="del" data-rm="' + i + '">✕</button></div>').join("")
        : '<div class="empty"><em>👥</em><p>No one has voted yet.</p></div>') +
        '<button class="btn" style="margin-top:14px" id="gAdd">➕ Add a person on this phone</button>' +
        '<button class="btn ghost" style="margin-top:8px" id="gLink">🔗 Copy an invite link</button>',
      foot: '<button class="btn primary" id="gGo">💾 Save the group</button>',
      mount(body, foot){
        body.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => {
          g.splice(+b.dataset.rm, 1); DT.save(); S.close(); setTimeout(group, 60);
        });
        body.querySelector("#gAdd").onclick = () => { S.close(); setTimeout(addPerson, 120); };
        body.querySelector("#gLink").onclick = () => {
          const url = location.origin + location.pathname + "#invite";
          navigator.clipboard ? navigator.clipboard.writeText(url).then(() => DT.ui.toast("Invite link copied"))
                              : DT.ui.toast(url);
        };
        foot.querySelector("#gGo").onclick = () => {
          if (g.length < 2){ DT.ui.toast("Add at least two people"); return; }
          DT.state.style = "group"; DT.save(true); S.close(); DT.ui.renderHome();
          DT.ui.toast("Group ready — throw the dart");
        };
      }
    });
  }
  function addPerson(){
    const sel = [];
    S.open({
      title: "Who's this?",
      body: '<input id="gName" class="field" placeholder="Name" style="margin-bottom:6px">' +
        '<div class="group-label">Their three things</div><div class="picks">' +
        DT.THEMES.map(t => '<button class="pick" data-t="' + t[0] + '"><em>' + t[2] + '</em>' + t[1] + '</button>').join("") +
        '</div>',
      foot: '<button class="btn primary" id="gSave">💾 Add to the group</button>',
      mount(body, foot){
        body.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
          const id = b.dataset.t;
          if (sel.indexOf(id) === -1 && sel.length >= 3){ DT.ui.toast("Three each"); return; }
          DT.toggle(sel, id); b.classList.toggle("on"); DT.fx.tap();
        });
        foot.querySelector("#gSave").onclick = () => {
          const name = (body.querySelector("#gName").value || "").trim() || ("Person " + (DT.state.group.length + 1));
          if (!sel.length){ DT.ui.toast("Pick at least one thing"); return; }
          DT.state.group.push({ name, themes: sel.slice() }); DT.save();
          S.close(); setTimeout(group, 120);
        };
      }
    });
  }
  async function groupThrow(){
    const g = DT.state.group, month = DT.targetMonths()[0];
    const scored = safe().map(n => {
      const base = DT.score(n, P(), month);
      const gs = DT.groupScore(n, g, month);
      return Object.assign({}, base, { match: gs.match, group: gs });
    }).sort((a, b) => b.match - a.match).slice(0, 10);
    const res = await DT.dart.throwDart({
      label: g.length + " people · lowest score still counts",
      kindLabel: "Group consensus",
      decide: () => DT.pick(scored.slice(0, 5))
    });
    if (res) DT.ui.showResult(res, {
      badge: res.match + "% group fit",
      note: g.map((p, i) => DT.esc(p.name) + " " + res.group.each[i] + "%").join(" · ") +
            ". The group score is held down by whoever likes it least."
    });
  }

  /* ---- WILDLIFE ---------------------------------------------------------
     There is no separate wildlife screen any more. It lives inside My
     adventure, so choosing animals never takes you out of your filters. */
  function wildlife(){
    adventure();
    setTimeout(() => {
      const box = document.getElementById("faunaBox");
      if (box){
        box.classList.remove("hidden");
        box.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 380);
  }

  /* ---- TRIP TOOLS (only ever reachable from a result) ------------------- */
  function cheaperSheet(res){
    if (!DT.pro.gate("cheaper", "Make it cheaper")) return;
    const c = DT.cheaper(res);
    S.open({
      title: "Make it cheaper",
      sub: "Your estimated trip: " + DT.money(c.base),
      body: (c.options.length ? c.options.map((o, i) =>
        '<div class="item" data-o="' + i + '"><em>' + o.icon + '</em><div class="grow">' +
        '<h4>' + DT.esc(o.label) + '</h4><p>' + (o.note || "applies to this trip only") + '</p></div>' +
        '<b class="save">−' + DT.money(o.save) + '</b></div>').join("")
        : '<p class="note">Nothing obvious to trim — this is already a lean version of the trip.</p>') +
        '<p class="note">Savings are modelled from flight distance, season and typical daily spend. ' +
        'They are estimates, not quotes, and they do not stack cleanly — apply one, then look again.</p>',
      mount(body){
        body.querySelectorAll("[data-o]").forEach(b => b.onclick = async () => {
          const o = c.options[+b.dataset.o];
          S.close();
          if (o.node){
            const r2 = DT.score(o.node, P(), res.month);
            DT.ui.closeResult();
            const thrown = await DT.dart.throwDart({
              label: "Cheaper: " + o.node.name, kindLabel: "Cheaper alternative",
              decide: () => r2
            });
            if (thrown) DT.ui.showResult(thrown, { badge: "cheaper option" });
          } else if (o.apply){
            o.apply(); DT.save();
            const r2 = DT.score(res.node, P());
            DT.ui.showResult(r2, { badge: "adjusted", note: "Applied: " + o.label + "." });
            DT.ui.toast("Saved " + DT.money(o.save));
          } else {
            DT.ui.toast(o.label + " — about " + DT.money(o.save) + " off");
          }
        });
      }
    });
  }

  function monthsSheet(res){
    if (!DT.pro.gate("months", "Month comparison")) return;
    const rows = DT.byMonth(res.node);
    const max = Math.max(...rows.map(r => r.cost));
    const min = Math.min(...rows.map(r => r.cost));
    const h = c => 20 + (max === min ? 40 : (c - min) / (max - min) * 62);
    S.open({
      title: "When to go",
      sub: DT.esc(res.node.name) + " through the year",
      body: '<div style="display:flex;gap:4px;align-items:flex-end;height:130px;margin:10px 0 6px">' +
        rows.map(r => '<div style="flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px">' +
          '<span style="font-size:9px;color:var(--ink-dim)">' + r.temp + '°</span>' +
          '<div style="width:100%;height:' + Math.round(h(r.cost)) + 'px;border-radius:4px;background:' +
          (r.m === res.month ? "#FFC857" : r.good ? "#43B97F" : "rgba(16,42,67,.16)") + '"></div>' +
          '<span style="font-size:9px">' + r.label[0] + '</span></div>').join("") + '</div>' +
        '<p class="note">Green months are good months to be there. Taller bars cost more — the cheapest ' +
        'good months are usually the shoulder weeks either side of high season.</p>' +
        rows.filter(r => r.good).sort((a, b) => a.cost - b.cost).slice(0, 3).map(r =>
          '<div class="item" data-m="' + r.m + '"><em>📅</em><div class="grow"><h4>' + r.label + '</h4>' +
          '<p>' + r.temp + '°C · ' + r.match + '% match · ' + r.season + ' season</p></div>' +
          '<b>' + DT.money(r.cost) + '</b></div>').join(""),
      mount(body){
        body.querySelectorAll("[data-m]").forEach(b => b.onclick = () => {
          P().when = "month"; P().month = +b.dataset.m; DT.save(); S.close();
          DT.ui.showResult(DT.score(res.node, P()), { badge: "in " + DT.MONTHS[P().month] });
          DT.ui.toast("Dates moved to " + DT.MONTHS[P().month]);
        });
      }
    });
  }

  function compareSheet(res){
    if (!DT.pro.gate("compare", "Compare")) return;
    const others = DT.rank({ prefs: P(), month: res.month })
      .filter(r => r.node.id !== res.node.id).slice(0, 3);
    const all = [res].concat(others);
    S.open({
      title: "Compare",
      sub: "Against the next best places for the same trip",
      body: '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13.5px">' +
        '<tr><th style="text-align:left;padding:8px 6px;color:var(--ink-dim);font-weight:600">Where</th>' +
        '<th style="padding:8px 6px;color:var(--ink-dim);font-weight:600">Match</th>' +
        '<th style="padding:8px 6px;color:var(--ink-dim);font-weight:600">Total</th>' +
        '<th style="padding:8px 6px;color:var(--ink-dim);font-weight:600">Flight</th>' +
        '<th style="padding:8px 6px;color:var(--ink-dim);font-weight:600">Temp</th></tr>' +
        all.map((r, i) => '<tr style="border-top:1px solid rgba(16,42,67,.1);' +
          (i === 0 ? 'background:rgba(255,200,87,.18)' : '') + '">' +
          '<td style="padding:11px 6px">' + r.node.flag + ' ' + DT.esc(r.node.name) + '</td>' +
          '<td style="text-align:center;font-weight:700">' + r.match + '</td>' +
          '<td style="text-align:center">' + DT.money(r.cost.total) + '</td>' +
          '<td style="text-align:center">' + r.cost.hours + 'h</td>' +
          '<td style="text-align:center">' + r.temp + '°</td></tr>').join("") +
        '</table></div><p class="note">All costs are estimates for ' + P().days + ' days, ' +
        P().travellers + ' travelling, from ' + DT.esc(DT.originLabel()) + '.</p>'
    });
  }

  function share(res){
    const n = res.node;
    const text = "🎯 The dart sent me to " + n.flag + " " + n.name + " — " + res.match +
      "% match, about " + DT.money(res.cost.total) + " for " + P().days + " days. " + n.why;
    if (navigator.share) navigator.share({ title: "Dart Traveler", text }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => DT.ui.toast("Copied"));
    else DT.ui.toast(text);
  }

  function buildTrip(res){
    const n = res.node;
    const start = new Date();
    start.setDate(start.getDate() + 30);
    DT.state.trips.unshift({
      id: "t" + Date.now().toString(36), country: n.country,
      name: n.name, flag: n.flag, days: P().days, travellers: P().travellers,
      total: res.cost.total, month: DT.MONTHS[res.month], match: res.match,
      added: new Date().toISOString().slice(0, 10),
      start: start.toISOString().slice(0, 10),
      notes: "", pages: [], photos: []
    });
    const g = DT.game.grant(25);
    DT.ui.closeResult();
    if (g.levelUp) setTimeout(() => DT.ui.party(g), 900);
    DT.ui.toast("Trip saved — write it up in the journal");
    setTimeout(() => DT.ui.go("trips"), 300);
  }

  /* ---- YOUR JOURNEY ----------------------------------------------------- */
  function journey(){
    const v = DT.state.visited;
    const conts = new Set(v.map(id => DT.byId[id] && DT.byId[id].cont).filter(Boolean));
    S.open({
      title: "Your journey",
      sub: "The dart skips what you've already done.",
      body:
        '<div class="stats">' +
        '<div class="stat"><b>' + v.filter(id => DT.byId[id] && DT.byId[id].level === 0).length +
        '</b><span>countries visited</span></div>' +
        '<div class="stat"><b>' + conts.size + '/6</b><span>continents</span></div>' +
        '<div class="stat"><b>' + (DT.countries.length - v.filter(id => DT.byId[id] && DT.byId[id].level === 0).length) +
        '</b><span>countries to go</span></div>' +
        '<div class="stat"><b>' + DT.state.throws + '</b><span>darts thrown</span></div>' +
        '</div><div class="bar"><i style="width:' + (v.length / DT.countries.length * 100) + '%"></i></div>' +
        '<div class="group-label">Mark where you\'ve been <span>countries and US states</span></div>' +
        '<input id="jSearch" class="field" placeholder="Search countries" style="margin-bottom:10px">' +
        '<div class="chips" id="jList"></div>',
      foot: '<button class="btn primary" id="jCard">📸 Make my \'places I\'ve been\' card</button>',
      mount(body){
        const list = body.querySelector("#jList"), search = body.querySelector("#jSearch");
        const states = DT.nodes.filter(n => n.kind === "state");
        function paint(q){
          const pool = DT.countries.concat(states);
          const items = pool.filter(c => !q ||
            c.name.toLowerCase().includes(q.toLowerCase()) ||
            (c.kind === "state" && "united states".indexOf(q.toLowerCase()) === 0));
          list.innerHTML = items.slice(0, q ? 40 : 260).map(c =>
            '<button class="chip ' + (DT.has(v, c.id) ? "on" : "") + '" data-c="' + c.id + '">' +
            c.flag + ' ' + DT.esc(c.name) + '</button>').join("");
          list.querySelectorAll("[data-c]").forEach(b => b.onclick = () => {
            DT.toggle(v, b.dataset.c); b.classList.toggle("on"); DT.save(); DT.fx.tap();
          });
        }
        paint(""); search.oninput = () => paint(search.value);
        document.getElementById("jCard").onclick = () => { S.close(); setTimeout(DT.card.open, 260); };
      },
      onClose(){ DT.ui.renderHome(); }
    });
  }

  /* ---- PROFILE ---------------------------------------------------------- */
  function profile(){
    const box = document.getElementById("profileBody");
    const s = DT.state, L = DT.game.level(), album = DT.game.album();
    const got = DT.game.found();
    const tab = s.pTab || "all";
    const groups = ["eu", "as", "af", "na", "sa", "oc"].map(c => {
      const list = album.filter(n => n.cont === c).sort((x, y) => x.name.localeCompare(y.name));
      return { c, list, got: list.filter(n => s.stamps[n.id]).length };
    });
    const show = n => tab === "found" ? !!s.stamps[n.id] : tab === "rare" ? DT.game.tier(n) >= 2 : true;
    box.innerHTML =
      '<div class="pp-head"><div class="pp-lv"><small>Level</small><b>' + L.level + '</b></div><div class="grow">' +
        '<h3>' + DT.esc(L.rank) + '</h3><div class="bar sun"><i style="width:' + Math.round(L.into / L.need * 100) + '%"></i></div>' +
        '<p>' + L.into + ' / ' + L.need + ' points to level ' + (L.level + 1) + '</p></div></div>' +
      '<div class="stats four">' +
        '<div class="stat"><b>' + got + '</b><span>of ' + album.length + ' stamps</span></div>' +
        '<div class="stat"><b>' + s.bulls + '</b><span>bullseyes</span></div>' +
        '<div class="stat"><b>' + s.streak + '</b><span>day streak</span></div>' +
        '<div class="stat gold"><b>' + s.gold + '</b><span>golden darts</span></div></div>' +

      '<div class="group-label">🎯 Your darts <span>tap one to throw with it</span></div>' +
      '<div class="skins">' + DT.game.SKINS.map(k => {
        const ok = DT.game.unlocked(k);
        return '<button class="skin ' + (ok ? "" : "locked ") + (s.skin === k.id ? "on" : "") + '" data-skin="' + k.id + '">' +
          '<canvas width="132" height="40" data-draw="' + k.id + '"></canvas><b>' + DT.esc(k.name) + '</b>' +
          '<span>' + (ok ? (s.skin === k.id ? "Throwing" : "Ready") : "🔒 " + DT.esc(DT.game.howTo(k))) + '</span></button>';
      }).join("") + '</div>' +

      '<div class="group-label">🛂 Passport <span>' + got + ' of ' + album.length + ' countries · tap a stamp</span></div>' +
      '<div class="seg" id="ppTabs">' + [["all", "All"], ["rare", "Rare"], ["found", "Found"]].map(x =>
        '<button data-t="' + x[0] + '" class="' + (tab === x[0] ? "on" : "") + '">' + x[1] + '</button>').join("") + '</div>' +
      '<p class="note">Rarer places score more and show up more often when you miss the board. ' +
        'A postmark means you have really been there.</p>' +
      groups.map(g => {
        const list = g.list.filter(show);
        if (!list.length) return "";
        return '<div class="pp-cont"><h4>' + DT.CONT_NAME[g.c] + '<span>' + g.got + '/' + g.list.length + '</span></h4>' +
          '<div class="bar"><i style="width:' + Math.round(g.got / g.list.length * 100) + '%"></i></div>' +
          '<div class="album">' + list.map(n => s.stamps[n.id]
            ? '<button class="slot" data-n="' + n.id + '">' + DT.game.stamp(n) + '<small>' + DT.esc(n.name) + '</small></button>'
            : '<button class="slot empty t-' + DT.game.TIERS[DT.game.tier(n)].id + '" data-n="' + n.id + '"><span class="ghost">' +
              '<svg viewBox="-4 -4 ' + (DT.SHAPE_SIZE + 8) + ' ' + (DT.SHAPE_SIZE + 8) + '"><path d="' + DT.shapePath(n.id) + '"/></svg></span>' +
              '<small>?</small></button>').join("") + '</div></div>';
      }).join("") +

      '<div class="group-label" style="margin-top:30px">⚙️ Settings</div>' +
      '<div class="item" id="pQuick"><em>⚡</em><div class="grow"><h4>Quick throw</h4>' +
      '<p>' + (s.quick ? "On — one tap throws, the board aims itself" : "Off — hold to aim, let go to throw") + '</p></div>' +
      '<span>' + (s.quick ? "✓" : "") + '</span></div>' +
      '<div class="item" id="pJourney"><em>🌍</em><div class="grow"><h4>Your journey</h4>' +
      '<p>Mark countries and track what\'s left</p></div><span>›</span></div>' +
      '<div class="item" id="pAdv"><em>🎛️</em><div class="grow"><h4>Advanced filters</h4>' +
      '<p>All your travel preferences, in one place</p></div><span>›</span></div>' +
      '<div class="item" id="pSound"><em>' + (DT.state.sound ? "🔊" : "🔇") + '</em><div class="grow">' +
      '<h4>Sound and haptics</h4><p>' + (DT.state.sound ? "On" : "Off") + '</p></div>' +
      '<span>' + (DT.state.sound ? "✓" : "") + '</span></div>' +
      '<div class="item" id="pOrigin"><em>✈️</em><div class="grow"><h4>Flying from</h4>' +
      '<p>' + DT.esc(DT.originLabel()) + '</p></div><span>›</span></div>' +

      '<div class="card"><div class="row-sp"><h3>Dart Traveler Pro</h3>' +
      '<span class="fact">' + (DT.pro.is() ? "Active" : "Free") + '</span></div>' +
      '<p>Unlimited trip optimisation, month comparisons and cross-device group rooms. ' +
      'Throwing the dart stays free forever.</p>' +
      (DT.pro.is() ? "" : '<button class="btn" style="margin-top:12px" id="pPro">See what Pro adds</button>') +
      '</div>' +

      '<div class="item" id="pApi"><em>🔌</em><div class="grow"><h4>Live data and links</h4>' +
      '<p>' + (DT.api.status().live
        ? "Live flight times are on"
        : "Using built-in estimates — see README-APIS.md") +
      (DT.api.status().affiliates.length
        ? " · " + DT.api.status().affiliates.length + " affiliate link" +
          (DT.api.status().affiliates.length === 1 ? "" : "s") + " active" : "") +
      '</p></div><span>›</span></div>' +
      '<div class="item" id="pGet"><em>📲</em><div class="grow"><h4>Get the app</h4>' +
      '<p>' + DT.LINK.replace("https://", "") + ' — share it with anyone</p></div><span>↗</span></div>' +
      '<div class="item" id="pCard"><em>📸</em><div class="grow"><h4>Places I\'ve been</h4>' +
      '<p>A shareable card of every country you\'ve marked</p></div><span>›</span></div>' +
      '<div class="item" id="pMap"><em>🗺️</em><div class="grow"><h4>Map data</h4><p>' +
      (DT.map.tiles() ? DT.map.attribution()
        : DT.geo.source() === "natural-earth"
          ? "Offline coastlines — map tiles unavailable right now"
          : "Built-in outline — connect once to load the real map") +
      '</p></div>' + (DT.geo.source() === "natural-earth" ? '<span>✓</span>' : '<span>↻</span>') + '</div>' +
      '<div class="item" id="pExport"><em>📤</em><div class="grow"><h4>Export my data</h4>' +
      '<p>Everything is stored on this device only</p></div><span>›</span></div>' +
      '<div class="item" id="pReset"><em>🗑️</em><div class="grow"><h4>Reset everything</h4>' +
      '<p>Wishlist, trips, journal and stats</p></div><span>›</span></div>' +
      '<p class="note">Dart Traveler v' + DT.version + ' · ' + DT.nodes.length + ' destinations across ' +
      DT.countries.length + ' countries. All prices are estimates.</p>' +
      (DT.degraded ? '<div class="err">' + DT.degraded + '</div>' : '');

    box.querySelectorAll("canvas[data-draw]").forEach(cv => DT.ui.drawSkin(cv, cv.dataset.draw));
    box.querySelectorAll("[data-skin]").forEach(b => b.onclick = () => {
      const k = DT.game.SKINS.find(x => x.id === b.dataset.skin);
      if (!DT.game.unlocked(k)){ DT.ui.toast("🔒 " + k.name + ": " + DT.game.howTo(k)); return; }
      DT.state.skin = k.id; DT.save(true); DT.fx.tap(); profile();
    });
    box.querySelectorAll("#ppTabs [data-t]").forEach(b => b.onclick = () => { DT.state.pTab = b.dataset.t; DT.save(); profile(); });
    box.querySelectorAll("[data-n]").forEach(b => b.onclick = () => {
      const n = DT.byId[b.dataset.n], st = DT.state.stamps[n.id];
      if (!st){
        const T = DT.game.TIERS[DT.game.tier(n)];
        DT.ui.toast(T.name + " · " + DT.CONT_NAME[n.cont] + " · worth +" + (T.pts + 20) + " when the dart finds it");
        return;
      }
      const inner = DT.game.inside(n);
      DT.ui.go("home");
      DT.ui.showResult(DT.score(n), { badge: "stamped " + st.n + "×" + (inner.of ? " · " + inner.got + "/" + inner.of + " regions" : "") });
      DT.map.focus(n.lat, n.lon, DT.map.zoomFor(0), 0.2, 800);
    });
    document.getElementById("pQuick").onclick = () => { DT.state.quick = !DT.state.quick; DT.save(); profile(); DT.ui.renderHome(); };
    document.getElementById("pJourney").onclick = journey;
    document.getElementById("pAdv").onclick = adventure;
    document.getElementById("pSound").onclick = () => {
      DT.state.sound = !DT.state.sound; DT.save(); profile();
      if (DT.state.sound) DT.fx.ding();
    };
    document.getElementById("pOrigin").onclick = () => origins();
    const pp = document.getElementById("pPro");
    if (pp) pp.onclick = () => DT.pro.gate("__show", "Pro") || null;
    document.getElementById("pApi").onclick = () => {
      const st = DT.api.status();
      S.open({
        title: "Live data and links",
        sub: "What the app is using right now.",
        body: '<div class="card"><h3>Flight times and prices</h3><p>' +
          (st.live ? "Live, from Amadeus. Estimates are used whenever a route comes back empty."
                   : "Estimates, worked out from great-circle distance, season and typical daily spend. " +
                     "Nothing is fetched and no account is needed.") + '</p></div>' +
          '<div class="card"><h3>Booking links</h3><p>' +
          (st.affiliates.length
            ? "Affiliate ids set for: " + st.affiliates.join(", ") + "."
            : "The Find flights, Places to stay and Things to do buttons work already — " +
              "they are plain searches. Add affiliate ids and the same buttons start earning.") +
          '</p></div><p class="note">Step-by-step instructions, and the accounts you need, ' +
          'are in README-APIS.md next to this file.</p>'
      });
    };
    document.getElementById("pGet").onclick = async () => {
      const text = "Dart Traveler — throw a dart at the world and go there. " + DT.LINK;
      if (navigator.share){ try { await navigator.share({ text }); return; } catch (e){ return; } }
      if (navigator.clipboard){ await navigator.clipboard.writeText(DT.LINK); DT.ui.toast("Link copied"); return; }
      DT.ui.toast(DT.LINK);
    };
    document.getElementById("pCard").onclick = () => DT.card.open();
    document.getElementById("pMap").onclick = () => {
      if (DT.geo.source() === "natural-earth"){ DT.ui.toast("Real coastlines already loaded"); return; }
      DT.ui.toast("Looking for the map data…");
      DT.geo.load().then(ok => {
        DT.ui.toast(ok ? "Real coastlines downloaded" : "Still offline — using the built-in outline");
        profile();
      });
    };
    document.getElementById("pExport").onclick = () => {
      const blob = new Blob([JSON.stringify(DT.state, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "dart-traveler-data.json"; a.click();
      DT.ui.toast("Exported");
    };
    document.getElementById("pReset").onclick = () => {
      S.open({
        title: "Reset everything?",
        sub: "This clears your wishlist, trips, journal and stats on this device. It cannot be undone.",
        foot: '<div class="btn-row"><button class="btn" onclick="DT.ui.sheet.close()">Keep it</button>' +
              '<button class="btn primary" id="rYes">Reset</button></div>',
        mount(body, foot){
          foot.querySelector("#rYes").onclick = () => {
            DT.state = DT.defaults(); DT.save(); S.close(); profile(); DT.ui.renderHome();
            DT.ui.toast("Everything reset");
          };
        }
      });
    };
  }

  return { goldArmed, goldArm, goldInfo, missions, vsResult, discover, throwNow, rethrow, narrow, adventure, buildAdventure, surprise, styles, dare, runDare, origins,
           couples, group, wildlife, cheaperSheet, monthsSheet, compareSheet,
           share, buildTrip, journey, profile, applyPreset };
})();

