/* ===========================================================================
   35 — THE GAME. Stamps, points, levels, darts and daily missions. It only
   ever reacts to things the rest of the app already did; it never decides where
   the dart goes and it never hides a feature behind a level.

   House rules, on purpose: golden darts can only be earned, nothing expires,
   and one missed day never breaks a streak.
   =========================================================================== */
DT.game = (function(){
  const S = () => DT.state;

  /* ---- how far off the beaten track ------------------------------------- */
  /* An editorial judgement, not a statistic: roughly, how few people you know
     have been there. Anything not listed is tier 0. */
  const LEGEND = "TV NR TK PN NU KI MH FM WF SH FK IO CC CX SJ TM ST GL NF MS PM KM".split(" ");
  const RARE = ("BT MN TL SB VU WS TO PW CK NC MP GU GW GQ GA CG GN SL LR MR DJ LS SZ BI TJ KG LI FO GY SR GF PF " +
    "SC DM VC AI BN YT MG AS AX PG BJ TG MW ER EH CF TD SS NE ML BF SO YE KP AF LY SD CD AO DZ BL MZ SM").split(" ");
  const UNCOMMON = ("AD VA MC LU MD XK MK BA BY GE AM AZ UZ KZ KW BH OM LA MM NP BD PK IQ IR SY PS BW NA ZM ZW UG RW " +
    "ET SN GM GH CI CM NG CV RE MU BZ GT HN NI SV BO PY UY GD AG KN LC TC VG VI KY BM BQ CW SX MF MQ GP GI GG IM JE " +
    "FJ TT HT EE LV LT AL ME RS BB VE EC SA LB UA RU TN KE QA MO BS PA").split(" ");
  const TIER = {};
  UNCOMMON.forEach(i => { TIER[i] = 1; });
  RARE.forEach(i => { TIER[i] = 2; });
  LEGEND.forEach(i => { TIER[i] = 3; });

  const TIERS = [
    { id: "classic",  name: "Classic",   color: "#12B8B0", ink: "#0A7F79", pts: 0 },
    { id: "uncommon", name: "Uncommon",  color: "#43B97F", ink: "#22794D", pts: 10 },
    { id: "rare",     name: "Rare",      color: "#FF6B5F", ink: "#C23A2E", pts: 25 },
    { id: "legend",   name: "Legendary", color: "#FFC857", ink: "#7A5200", pts: 60 }
  ];
  function tier(n){
    const t = TIER[n.country] || 0;
    return n.level > 0 && t === 0 && n.tags.indexOf("hiddengem") !== -1 ? 1 : t;
  }

  /* ---- the aim ----------------------------------------------------------- */
  const AIM = {
    bull:  { name: "Bullseye!",   pts: 30 },
    sharp: { name: "Sharp",       pts: 15 },
    good:  { name: "On the board", pts: 5 },
    wild:  { name: "Wild throw!", pts: 10 }
  };

  /* ---- stamps ------------------------------------------------------------ */
  /* Places under a travel warning are not part of the total, because the dart
     does not go there unless you ask it to. If you have one, it still counts. */
  function album(){
    return DT.countries.filter(n => n.tags.indexOf("risk") === -1 || S().stamps[n.id]);
  }
  function found(){ return DT.countries.filter(n => S().stamps[n.id]).length; }
  function inside(n){
    const kids = n.kids.filter(id => DT.byId[id] && DT.byId[id].level === 1);
    return { got: kids.filter(id => S().stamps[id]).length, of: kids.length };
  }

  /* ---- levels ------------------------------------------------------------ */
  const RANKS = [[1, "Daydreamer"], [2, "Window-seater"], [3, "Day tripper"], [4, "Backpacker"], [5, "Wanderer"],
    [6, "Explorer"], [8, "Navigator"], [10, "Globetrotter"], [13, "Pathfinder"], [16, "Cartographer"], [20, "Living legend"]];
  function need(level){ return 200 + 120 * (level - 1); }     /* points from this level to the next */
  function level(xp){
    let l = 1, left = xp == null ? S().xp : xp;
    while (left >= need(l)){ left -= need(l); l++; }
    return { level: l, into: left, need: need(l), rank: RANKS.filter(r => r[0] <= l).pop()[1] };
  }

  /* ---- darts you can throw ---------------------------------------------- */
  const SKINS = [
    { id: "coral",  name: "The original", level: 1,  a: "#FF6B5F", b: "#D9483D", barrel: "#102A43", trail: "line" },
    { id: "lagoon", name: "Lagoon",       level: 2,  a: "#12B8B0", b: "#0A7F79", barrel: "#EAF7F6", trail: "bubbles" },
    { id: "toucan", name: "Toucan",       level: 4,  a: "#FFC857", b: "#FF6B5F", barrel: "#102A43", trail: "feathers" },
    { id: "paper",  name: "Paper plane",  level: 6,  a: "#FFFFFF", b: "#DCEDEA", barrel: "#102A43", trail: "dots", shape: "plane" },
    { id: "comet",  name: "Comet",        level: 8,  a: "#FF9A4D", b: "#FF6B5F", barrel: "#7A2E1D", trail: "fire" },
    { id: "aurora", name: "Northern lights", level: 11, a: "#43B97F", b: "#12B8B0", barrel: "#0B1F33", trail: "ribbon" },
    { id: "gold",   name: "Solid gold",   level: 15, a: "#FFD877", b: "#E0A21C", barrel: "#B57F0C", trail: "sparkle" },
    { id: "target", name: "Bullseye",     bulls: 10, a: "#FF6B5F", b: "#FFFFFF", barrel: "#102A43", trail: "line", stripes: true },
    { id: "post",   name: "Air mail",     stamps: 40, a: "#FFFFFF", b: "#FF6B5F", barrel: "#1F4E79", trail: "dots", stripes: true }
  ];
  function unlocked(k){
    if (k.level) return level().level >= k.level;
    if (k.bulls) return S().bulls >= k.bulls;
    return found() >= k.stamps;
  }
  function howTo(k){
    return k.level ? "Level " + k.level
      : k.bulls ? k.bulls + " bullseyes (" + Math.min(S().bulls, k.bulls) + " so far)"
      : k.stamps + " stamps (" + Math.min(found(), k.stamps) + " so far)";
  }
  function skin(){ return SKINS.find(k => k.id === S().skin) || SKINS[0]; }

  /* ---- missions ---------------------------------------------------------- */
  /* Three a day: one you will do anyway, one about where you land, one that
     asks for a bit of skill. Same day, same three. */
  const CONT = ["eu", "as", "af", "na", "sa", "oc"];
  const MISSIONS = {
    easy: [
      { id: "throw3", icon: "🎯", text: "Throw 3 darts", n: 3, on: "land" },
      { id: "new2",   icon: "📮", text: "Collect 2 new stamps", n: 2, on: "land", test: r => r.isNew },
      { id: "save1",  icon: "❤️", text: "Save a place to your wishlist", n: 1, on: "save" }
    ],
    land: CONT.map(c => ({ id: "c-" + c, icon: "🧭", text: "Land in " + DT_CONT(c), n: 1, on: "land", test: r => r.node.cont === c }))
      .concat([
        { id: "warm", icon: "☀️", text: "Land somewhere 25°C or warmer", n: 1, on: "land", test: r => r.temp >= 25 },
        { id: "cold", icon: "❄️", text: "Land somewhere below 10°C", n: 1, on: "land", test: r => r.temp < 10 },
        { id: "isle", icon: "🏝️", text: "Land on an island", n: 1, on: "land", test: r => DT.inRegion(r.node, "island") },
        { id: "far",  icon: "🛫", text: "Land 10 hours away or more", n: 1, on: "land", test: r => r.cost.hours >= 10 },
        { id: "near", icon: "🚲", text: "Land less than 4 hours away", n: 1, on: "land", test: r => r.cost.hours < 4 },
        { id: "cheap", icon: "💸", text: "Land somewhere under €900 a head", n: 1, on: "land", test: r => r.cost.perPerson < 900 },
        { id: "gem",  icon: "💎", text: "Find a rare or legendary place", n: 1, on: "land", test: r => tier(r.node) >= 2 }
      ]),
    skill: [
      { id: "bull",   icon: "🎯", text: "Hit a bullseye", n: 1, on: "land", test: r => r.aim === "bull" },
      { id: "sharp2", icon: "🏹", text: "Throw sharp or better, twice", n: 2, on: "land", test: r => r.aim === "bull" || r.aim === "sharp" },
      { id: "wild1",  icon: "🌪️", text: "Miss the board on purpose", n: 1, on: "land", test: r => r.aim === "wild" },
      { id: "narrow", icon: "🔍", text: "Narrow a country down to a region", n: 1, on: "land", test: r => r.node.level > 0 },
      { id: "m85",    icon: "💯", text: "Get an 85% match or better", n: 1, on: "land", test: r => r.match >= 85 },
      { id: "myst",   icon: "🕵️", text: "Solve today's mystery dart", n: 1, on: "mystery" }
    ]
  };
  function DT_CONT(c){ return { eu: "Europe", as: "Asia", af: "Africa", na: "North America", sa: "South America", oc: "Oceania" }[c]; }
  const ALL = MISSIONS.easy.concat(MISSIONS.land, MISSIONS.skill);
  const MISSION_PTS = 40;

  /* a mission you cannot finish with the filters you have set is not a mission */
  function possible(m){
    if (m.on !== "land" || !m.test) return true;
    return DT.rank().some(r => m.test(Object.assign({ aim: "bull", isNew: !S().stamps[r.node.id] }, r)) ||
                               (m.id === "wild1" || m.id === "narrow"));
  }
  function daily(){
    const key = DT.dayKey();
    if (!S().daily || S().daily.key !== key){
      const r = DT.rng(DT.dayNumber(key) * 7919 + 13);
      const choose = list => {
        const order = list.map(m => [r(), m]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
        return order.find(possible) || order[0];
      };
      S().daily = { key, list: [MISSIONS.easy, MISSIONS.land, MISSIONS.skill].map(choose).map(m => ({ id: m.id, got: 0 })), paid: false };
      DT.save();
    }
    return S().daily.list.map(x => {
      const m = ALL.find(y => y.id === x.id) || ALL[0];
      return { id: m.id, icon: m.icon, text: m.text, n: m.n, got: Math.min(x.got, m.n), done: x.got >= m.n };
    });
  }
  function event(type, data){
    daily();
    const d = S().daily, done = [];
    d.list.forEach(x => {
      const m = ALL.find(y => y.id === x.id);
      if (!m || m.on !== type || x.got >= m.n) return;
      if (m.test && !m.test(data)) return;
      x.got++;
      if (x.got >= m.n){ S().xp += MISSION_PTS; done.push(m); }
    });
    let gold = 0;
    if (!d.paid && d.list.every(x => x.got >= (ALL.find(y => y.id === x.id) || { n: 1 }).n)){
      d.paid = true; S().gold++; gold = 1;
    }
    DT.save();
    return { done, gold };
  }

  /* ---- one landing -------------------------------------------------------- */
  function points(r, aim){ return r.match + AIM[aim].pts + TIERS[tier(r.node)].pts; }

  function record(res, aim){
    const s = S(), n = res.node, before = level();
    const had = SKINS.filter(unlocked).map(k => k.id);
    const isNew = !s.stamps[n.id];
    const st = s.stamps[n.id] || (s.stamps[n.id] = { n: 0, at: DT.dayKey(), best: 0 });
    st.n++; st.best = Math.max(st.best, res.match);
    let firstOfCountry = isNew && n.level === 0;
    if (n.level > 0 && !s.stamps[n.country]){
      s.stamps[n.country] = { n: 1, at: DT.dayKey(), best: 0 };
      firstOfCountry = true;
    }

    const t = TIERS[tier(n)], lines = [{ label: res.match + "% match", pts: res.match }];
    lines.push({ label: AIM[aim].name.replace("!", ""), pts: AIM[aim].pts, aim });
    if (t.pts) lines.push({ label: t.name, pts: t.pts });
    if (isNew) lines.push({ label: "New stamp", pts: 20 });
    if (aim === "bull"){
      s.bulls++; s.bullRun++;
      if (s.bullRun > 1) lines.push({ label: s.bullRun + " in a row", pts: Math.min(50, 10 * s.bullRun) });
    } else s.bullRun = 0;

    const total = lines.reduce((a, l) => a + l.pts, 0);
    s.xp += total;
    s.bestPoints = Math.max(s.bestPoints || 0, points(res, aim));

    let gold = 0;
    const count = found();
    if (firstOfCountry && count % 10 === 0){ gold++; s.gold++; }
    const m = event("land", Object.assign({ aim, isNew }, res));
    gold += m.gold;

    const after = level();
    if (after.level > before.level){ gold += after.level - before.level; s.gold += after.level - before.level; }
    const fresh = SKINS.filter(k => unlocked(k) && had.indexOf(k.id) === -1);
    DT.save(true);
    return { isNew, firstOfCountry, tier: tier(n), aim, lines, total, points: points(res, aim), gold, count,
             before, after, levelUp: after.level > before.level, skins: fresh, missions: m.done, dailyPaid: m.gold > 0 };
  }

  /* points earned outside a throw go through here so a level is never missed */
  function grant(pts){
    const before = level(), had = SKINS.filter(unlocked).map(k => k.id);
    S().xp += pts;
    const after = level(), up = after.level - before.level;
    if (up > 0) S().gold += up;
    DT.save(true);
    return { before, after, levelUp: up > 0, gold: Math.max(0, up), missions: [], dailyPaid: false,
             skins: SKINS.filter(k => unlocked(k) && had.indexOf(k.id) === -1) };
  }

  /* ---- what a stamp looks like ------------------------------------------- */
  function flag(n, cls){
    const iso = String(n.country || "").toLowerCase();
    const icon = n.level === 0 || /^[a-z]{2}$/.test(iso) && n.flag === (DT.byId[n.country] || {}).flag;
    if (!icon) return '<span class="flg-e ' + (cls || "") + '">' + n.flag + '</span>';
    return '<img class="flg ' + (cls || "") + '" src="https://flagcdn.com/w80/' + iso + '.png" alt="" loading="lazy" ' +
      'data-e="' + n.flag + '" onerror="DT.game.noFlag(this)">';
  }
  /* no signal, no flag server: the emoji is always there */
  function noFlag(img){
    const s = document.createElement("span");
    s.className = img.className.replace("flg", "flg-e"); s.textContent = img.dataset.e;
    img.replaceWith(s);
  }
  function stamp(n, o){
    o = o || {};
    const t = TIERS[tier(n)], c = DT.byId[n.country] || n;
    const d = DT.shapePath(c.id), z = DT.SHAPE_SIZE;
    const been = DT.has(S().visited, n.id);
    return '<span class="stamp t-' + t.id + (o.cls ? " " + o.cls : "") + '"><span class="stamp-in">' +
      (d ? '<svg viewBox="-4 -4 ' + (z + 8) + ' ' + (z + 8) + '" aria-hidden="true"><path d="' + d + '"/></svg>'
         : '<span class="stamp-big">' + flag(c) + '</span>') +
      (d ? flag(n, "stamp-flag") : "") +
      '<b>' + (t.pts || 5) + '</b></span>' +
      (been ? '<i class="postmark" title="You have really been here">been</i>' : "") + '</span>';
  }

  return { TIERS, AIM, SKINS, MISSION_PTS, tier, album, found, inside, level, unlocked, howTo, skin, daily, event,
           points, record, grant, flag, noFlag, stamp };
})();

