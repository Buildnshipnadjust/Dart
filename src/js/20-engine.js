/* ===========================================================================
   20 — DECISION ENGINE. Kept completely separate from the dart presentation.
   It may know the answer well before the user does; it never renders anything.
   =========================================================================== */
DT.engine = (function(){

  /* ---- cost ------------------------------------------------------------ */
  function flightCost(km, month, n){
    let c = 42 + km * 0.055;
    if (km > 6000) c *= 0.93;                       // long-haul per-km taper
    const peak = [.02,0,.03,.05,.07,.15,.27,.29,.11,.04,.01,.13][month] || 0;
    c *= 1 + peak;                                  // school-holiday pressure
    if (n.cont === "oc") c *= 1.12;
    return Math.round(c);
  }
  /* high season, shoulder or off season — shoulder months are the ones worth
     knowing about, so the model has to be able to tell them apart */
  function season(n, m){
    if (n.best[m] !== "1") return "off";
    const prev = n.best[(m + 11) % 12], next = n.best[(m + 1) % 12];
    return (prev === "1" && next === "1") ? "peak" : "shoulder";
  }
  DT.season = season;

  function tripCost(n, p, month){
    const near = DT.nearestOrigin(n, p);
    const km = near.km;
    const fl = flightCost(km, month, n);
    const sn = season(n, month);
    const seasonal = sn === "peak" ? 1.14 : sn === "shoulder" ? 1.0 : 0.9;
    const ground = n.daily * p.days * seasonal;
    const perPerson = fl + ground + 22;             // + basic insurance
    return {
      km, from: near.airport, hours: Math.round((km / 800 + 1.1) * 10) / 10,
      flight: fl, ground: Math.round(ground), insurance: 22,
      perPerson: Math.round(perPerson),
      total: Math.round(perPerson * p.travellers)
    };
  }

  /* ---- scoring --------------------------------------------------------- */
  /* Seven facets, weighted. The user never sees these as controls — they see
     one number. Facets return 0..1. */
  function facets(n, p, month){
    const cost = tripCost(n, p, month);
    const t = DT.tempAt(n, month);
    const f = {};

    /* budget: comfortably under is perfect, a little over is survivable */
    const ratio = cost.perPerson / Math.max(120, p.budget);
    f.budget = ratio <= 0.72 ? 1 : ratio <= 1 ? 1 - (ratio - 0.72) * 0.7
             : Math.max(0, 0.8 - (ratio - 1) * 1.6);

    /* weather: against explicit limits if set, otherwise a pleasant band */
    if (p.minTemp != null || p.maxTemp != null){
      const lo = p.minTemp != null ? p.minTemp : -60, hi = p.maxTemp != null ? p.maxTemp : 60;
      f.weather = t >= lo && t <= hi ? 1
        : Math.max(0, 1 - (t < lo ? lo - t : t - hi) / 12);
    } else {
      const want = p.themes.includes("ski") ? 0 : p.themes.includes("beach") ? 28 : 22;
      f.weather = Math.max(0, 1 - Math.abs(t - want) / 18);
    }

    /* season: is this actually a good month to be there */
    f.season = n.best[month] === "1" ? 1 : 0.35;

    /* travel: flight time against the ceiling */
    f.travel = cost.hours <= p.maxFlight
      ? DT.clamp(1 - cost.hours / (p.maxFlight * 1.9), 0.25, 1) : 0;

    /* themes */
    if (!p.themes.length) f.theme = 0.62;
    else {
      const hit = p.themes.filter(x => n.tags.includes(x)).length;
      f.theme = hit / p.themes.length;
      if (hit === p.themes.length && p.themes.length > 1) f.theme = 1;
    }

    /* wildlife */
    if (!p.fauna.length) f.fauna = 0.6;
    else {
      const hit = p.fauna.filter(x => n.fauna.includes(x)).length;
      f.fauna = p.faunaMode === "all"
        ? (hit === p.fauna.length ? 1 : hit / p.fauna.length * 0.35)
        : (hit ? DT.clamp(0.65 + hit * 0.2, 0, 1) : 0.06);
    }

    /* personal: wishlist pull, novelty, region fit */
    let personal = 0.55;
    const onList = DT.has(DT.state.wishlist, n.id) || DT.has(DT.state.wishlist, n.country);
    if (onList) personal += [0, 0.22, 0.45][p.wishlistPull];
    if (DT.has(DT.state.visited, n.country)) personal -= p.avoidVisited ? 0.42 : 0.1;
    f.personal = DT.clamp(personal, 0, 1);

    return { f, cost, temp: t };
  }

  const W = { budget: 24, weather: 16, season: 12, travel: 14, theme: 18, fauna: 8, personal: 8 };
  const WSUM = Object.values(W).reduce((a, b) => a + b, 0);

  function score(n, p, month){
    p = p || DT.state.prefs;
    /* "I'm flexible" means the dart picks the best of the next three months for
       that place, rather than quietly pricing everything for this month */
    if (month == null){
      let best = null;
      DT.targetMonths(p).forEach(m => {
        const r = score(n, p, m);
        if (!best || r.match > best.match) best = r;
      });
      return best;
    }
    const r = facets(n, p, month);
    let s = 0;
    for (const k in W) s += W[k] * r.f[k];
    return { match: Math.round(s / WSUM * 100), ...r, month, node: n };
  }
  DT.score = score;

  /* ---- pools ----------------------------------------------------------- */
  function candidates(scope, p){
    if (!scope){
      /* Somewhere with an active war is not a holiday suggestion. They stay in
         the app — you can mark them visited, wish for them, look them up — but
         the dart does not send you there unless you ask it to. */
      if (!p || p.unsafePolicy !== "allow")
        return DT.countries.filter(n => n.tags.indexOf("risk") === -1);
      return DT.countries;
    }
    const node = DT.byId[scope];
    if (!node || !node.kids.length) return [];
    return node.kids.map(id => DT.byId[id]);
  }

  /* Picking "Island" and "Diving" means island AND diving. Scoring them softly
     let a merely-good island outrank a place that actually had both, which is
     not what anyone means when they tick two boxes. */
  function themeOk(n, p){
    if (!p.themes || !p.themes.length) return true;
    const has = n.offers || n.tags;
    if (p.themeMode === "any") return p.themes.some(t => has.indexOf(t) !== -1);
    return p.themes.every(t => has.indexOf(t) !== -1);
  }
  DT.themeOk = themeOk;

  /* "Where" is a decision, not a hint. If the user says Oceania, the dart is
     not allowed to land in Rwanda because Rwanda scored better on everything
     else. Soft-weighting this was wrong. */
  function inRegion(n, region){
    if (!region || region === "any") return true;
    if (region === "island") return n.kind === "island" || n.tags.indexOf("island") !== -1;
    return n.cont === region;
  }
  DT.inRegion = inRegion;

  /* Rank everything, then choose with controlled randomness. Low chaos picks
     from the top handful; high chaos opens the field right up. This is the
     "smart randomness" — never a plain top-1, never a plain random. */
  function rank(opts){
    opts = opts || {};
    const p = opts.prefs || DT.state.prefs;
    const month = opts.month != null ? opts.month : null;
    const monthFor = n => month != null ? month : score(n, p).month;
    const all = candidates(opts.scope, p);
    /* a hard filter that empties the world is worse than no filter — fall back
       and let the caveats on the result card own up to it */
    const themed = all.filter(n => themeOk(n, p));
    const base = themed.length ? themed : all;
    const hard = opts.filter ? base.filter(n => opts.filter(n, p, monthFor(n))) : base;
    const pool = hard.length ? hard : base;
    /* a scoped throw is already inside a country, so the region no longer applies */
    const regioned = opts.scope ? pool : pool.filter(n => inRegion(n, p.region));
    const list = (regioned.length ? regioned : pool)
      .map(n => score(n, p, month))
      .sort((a, b) => b.match - a.match);
    if (!regioned.length && p.region !== "any" && !opts.scope) list.regionMissed = true;
    if (opts.filter && !hard.length) list.filterMissed = true;
    if (p.themes.length && !themed.length) list.themesMissed = true;
    return list;
  }
  DT.rank = rank;

  /* Where the dart landed on the board decides how much of that list is in play.
       bull   your best matches only
       sharp  a tighter pool than usual
       good   exactly what your "How wild" slider says
       wild   the whole field, tilted towards places few people ever go
     Your filters hold in every case: region, trip type and warnings are never
     loosened by a bad throw. */
  function choose(opts){
    opts = opts || {};
    const ranked = rank(opts);
    if (!ranked.length) return null;
    const p = opts.prefs || DT.state.prefs;
    const aim = opts.aim || "good";
    const slider = opts.chaos != null ? opts.chaos : p.wild;
    const chaos = aim === "bull" ? slider * 0.25 : aim === "sharp" ? slider * 0.65 : slider;
    const stamped = r => !!DT.state.stamps[r.node.id];

    /* pool size grows with chaos: 3 at zero, ~40% of the field at full */
    const size = aim === "wild" ? ranked.length
      : Math.max(1, Math.round(3 + (ranked.length * 0.4 - 3) * (chaos / 100)));
    let pool = ranked.slice(0, Math.min(size, ranked.length));

    /* once you have found everything in the pool, let in the next best places
       you have not — there is always somewhere new within reach */
    const missing = 3 - pool.filter(r => !stamped(r)).length;
    if (missing > 0)
      pool = pool.concat(ranked.slice(pool.length).filter(r => !stamped(r)).slice(0, missing));

    /* don't serve the same place twice in a row if there is any alternative */
    if (!opts.allowRepeat){
      const fresh = pool.filter(r => !DT.has(DT.state.seen.slice(-6), r.node.id));
      if (fresh.length) pool = fresh;
    }
    if (opts.fresh){
      const unseen = ranked.filter(r => !stamped(r));
      if (unseen.length) pool = unseen.slice(0, Math.max(3, Math.min(10, pool.length)));
    }
    if (opts.not){
      const other = pool.filter(r => opts.not.indexOf(r.node.id) === -1);
      if (other.length) pool = other;
    }
    /* weight by match so good places still win more often at high chaos, and by
       novelty so the passport keeps filling up */
    const weights = pool.map(r => {
      const w = Math.pow(Math.max(4, r.match), aim === "wild" ? 0.7 : 2.1) * (stamped(r) ? 1 : 2.4);
      return aim === "wild" ? w * [1, 1.5, 2.0, 1.25][DT.game.tier(r.node)] : w;
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total;
    for (let i = 0; i < pool.length; i++){
      roll -= weights[i];
      if (roll <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }
  DT.choose = choose;

  /* ---- make it cheaper -------------------------------------------------- */
  /* Every option is measured against the same cost model, one change at a
     time, so the savings shown are the savings you actually get. */
  function cheaper(res){
    const p = DT.state.prefs, n = res.node, out = [];
    const base = tripCost(n, p, res.month).total;

    /* a cheaper month, keeping the same length of trip */
    let bestM = null;
    for (let m = 0; m < 12; m++){
      if (m === res.month) continue;
      if (n.best[m] !== "1") continue;
      const c = tripCost(n, p, m).total;
      if (!bestM || c < bestM.cost) bestM = { m, cost: c };
    }
    if (bestM && base - bestM.cost > 25)
      out.push({ id:"month", icon:"📅", label:"Go in " + DT.MONTHS[bestM.m] + " instead",
        save: base - bestM.cost, note: "moves your dates to " + DT.MONTHS[bestM.m],
        apply: () => { p.when = "month"; p.month = bestM.m; } });

    /* two fewer nights */
    if (p.days > 4){
      const q = Object.assign({}, p, { days: p.days - 2 });
      const c = tripCost(n, q, res.month).total;
      if (base - c > 20) out.push({ id:"days", icon:"✂️", label:"Make it " + (p.days - 2) + " days",
        save: base - c, note: "changes the length of your trip",
        apply: () => { p.days -= 2; } });
    }

    /* a cheaper airport for the same destination */
    const home = DT.origin(p);
    let bestO = null;
    DT.AIRPORTS.forEach(alt => {
      if ((p.origins || []).indexOf(alt.code) !== -1) return;
      if (DT.km(home.lat, home.lon, alt.lat, alt.lon) > 420) return;   // realistically drivable
      const q = Object.assign({}, p, { origins: [alt.code] });
      const save = base - tripCost(n, q, res.month).total;
      if (save > 30 && (!bestO || save > bestO.save)) bestO = { alt, save };
    });
    if (bestO) out.push({ id:"origin", icon:"✈️", label:"Fly from " + bestO.alt.city,
      save: bestO.save, note: "adds " + bestO.alt.code + " to your departure airports",
      apply: () => { p.origins = [bestO.alt.code]; } });

    /* a nearby place in the same country that costs less */
    const c0 = DT.byId[n.country];
    const sibs = (n.level === 0 ? c0.kids : (DT.byId[n.parent] || c0).kids || [])
      .map(id => DT.byId[id]).filter(x => x && x.id !== n.id);
    let bestS = null;
    sibs.forEach(s => {
      const c = tripCost(s, p, res.month).total;
      if (base - c > 40 && (!bestS || c < bestS.cost)) bestS = { s, cost: c };
    });
    if (bestS) out.push({ id:"where", icon:"📍", label:"Stay in " + bestS.s.name + " instead",
      save: base - bestS.cost, note: "the dart throws again, at " + bestS.s.name, node: bestS.s });

    /* simpler beds — a real lever, applied to the ground portion only */
    const simpler = Math.round(tripCost(n, p, res.month).ground * 0.26 * p.travellers);
    if (simpler > 40) out.push({ id:"beds", icon:"🛏️", label:"Guesthouses over hotels",
      save: simpler, note: "roughly a quarter off the on-the-ground cost" });

    return { base, options: out.sort((a, b) => b.save - a.save) };
  }
  DT.cheaper = cheaper;

  /* ---- flexible dates --------------------------------------------------- */
  function byMonth(n){
    const p = DT.state.prefs;
    return DT.MONTHS.map((label, m) => {
      const s = score(n, p, m);
      return { m, label, match: s.match, cost: s.cost.total, temp: s.temp,
               good: n.best[m] === "1", season: season(n, m) };
    });
  }
  DT.byMonth = byMonth;

  /* The dart always comes back with somewhere — it is a game, not a search
     box. What it must never do is quietly ignore a constraint it broke. */
  function caveats(res){
    const p = DT.state.prefs, n = res.node, out = [];
    const over = res.cost.perPerson - p.budget;
    if (over > 20) out.push("About " + DT.money(over) + " a head over your budget.");
    if (res.cost.hours > p.maxFlight + 0.5)
      out.push(res.cost.hours + "h in the air, longer than the " + p.maxFlight + "h you asked for.");
    if (n.best[res.month] !== "1")
      out.push(DT.MONTHS[res.month] + " is not the season for it — check the months before booking.");
    if (p.fauna.length){
      const miss = p.fauna.filter(f => !n.fauna.includes(f));
      if (miss.length && p.faunaMode === "all")
        out.push("No " + miss.map(f => (DT.FAUNA.find(x => x[0] === f) || [,f])[1].toLowerCase()).join(" or ") + " here.");
    }
    if (DT.has(DT.state.visited, n.country)) out.push("You have already been to " + DT.byId[n.country].name + ".");
    if (n.tags.indexOf("risk") !== -1)
      out.push("There are active travel warnings here — read your government's advice first.");
    if (n.level === 0 && !inRegion(n, p.region))
      out.push("Not in " + (DT.REGIONS.find(r => r[0] === p.region) || [, p.region])[1] +
               " — nothing there fitted the rest of what you asked for.");
    if (p.themes.length){
      const has = n.offers || n.tags;
      const miss = p.themes.filter(t => has.indexOf(t) === -1);
      const name = t => (DT.THEMES.find(x => x[0] === t) || [, t])[1].toLowerCase();
      if (p.themeMode === "any"){
        if (miss.length === p.themes.length)
          out.push("Not really a " + p.themes.map(name).join(" or ") + " destination.");
      } else if (miss.length){
        out.push("No " + miss.map(name).join(" or ") + " here — nowhere matched every box you ticked.");
      }
    }
    return out;
  }
  DT.caveats = caveats;

  DT.tripCost = tripCost;
  return { score, rank, choose, cheaper, tripCost, byMonth, caveats, season, inRegion };
})();

/* ---- dares --------------------------------------------------------------
   A dare is a real constraint on the same engine, not a different product. */
DT.DARES = [
  { id:"broke",  icon:"💸", title:"You have €750",        line:"Total, per person. Where can you actually go?",
    apply:p => { p.budget = 750; },
    filter:(n, p, m) => DT.engine.tripCost(n, p, m).perPerson <= 780 },
  { id:"noeu",   icon:"🌏", title:"Anywhere but Europe",  line:"The continent is closed. Pick a side of the world.",
    filter:n => n.cont !== "eu" },
  { id:"hot",    icon:"🔥", title:"30°C or hotter",       line:"No compromises on the temperature.",
    apply:p => { p.minTemp = 30; },
    filter:(n, p, m) => DT.tempAt(n, m) >= 28 },
  { id:"new",    icon:"🆕", title:"Somewhere you've never been", line:"No repeats. The dart has a long memory.",
    apply:p => { p.avoidVisited = true; },
    filter:n => !DT.has(DT.state.visited, n.country) },
  { id:"close",  icon:"⏱️", title:"Under 3 hours away",   line:"Close enough to leave on Friday night.",
    apply:p => { p.maxFlight = 3; },
    filter:(n, p, m) => DT.engine.tripCost(n, p, m).hours <= 3.2 },
  { id:"wild",   icon:"🐾", title:"Wildlife only",        line:"If nothing lives there, it doesn't count.",
    apply:p => { p.themes = ["wildlife"]; } },
  { id:"island", icon:"🏝️", title:"It has to be an island", line:"Surrounded by water. No exceptions.",
    apply:p => { p.region = "island"; },
    filter:n => DT.inRegion(n, "island") },
  { id:"cold",   icon:"🥶", title:"Below 10°C",           line:"Pack the coat. Embrace it.",
    apply:p => { p.maxTemp = 10; },
    filter:(n, p, m) => DT.tempAt(n, m) <= 12 },
  { id:"long",   icon:"🛫", title:"At least 8 hours away", line:"If it isn't far, it isn't the dare.",
    filter:(n, p, m) => DT.engine.tripCost(n, p, m).hours >= 8 },
  { id:"gem",    icon:"💎", title:"Nowhere famous",       line:"Somewhere your friends can't pronounce.",
    apply:p => { p.themes = ["hiddengem"]; p.wild = 88; } }
];

/* ---- couples & group ----------------------------------------------------
   Two people, one score. The combined score can never exceed what either
   person actually feels about the place — a compromise is not an upgrade. */
DT.pairScore = function(n, aThemes, bThemes, month){
  const p = DT.state.prefs;
  const a = DT.score(n, Object.assign({}, p, { themes: aThemes }), month).match;
  const b = DT.score(n, Object.assign({}, p, { themes: bThemes }), month).match;
  const combined = Math.round((a + b) / 2 - Math.abs(a - b) * 0.35);
  return { a, b, match: Math.min(combined, a, b) };
};
DT.groupScore = function(n, people, month){
  const p = DT.state.prefs;
  const each = people.map(pr => DT.score(n, Object.assign({}, p, { themes: pr.themes }), month).match);
  const min = Math.min(...each);
  const avg = each.reduce((x, y) => x + y, 0) / each.length;
  return { each, match: Math.round(Math.min(avg * 0.55 + min * 0.45, min + 6)) };
};

