/* ===========================================================================
   10 — STATE. One TripPreferences object. Every screen reads and writes this
   same object; there is deliberately no second copy of any preference.
   =========================================================================== */
DT.defaults = function(){
  return {
    prefs: {
      origins: ["AMS"],         // IATA codes you would fly from
      region: "any",            // any | eu/as/af/na/sa/oc | island
      themes: [],               // from DT.THEMES
      themeMode: "all",         // all | any — how the trip types combine
      fauna: [],                // from DT.FAUNA
      faunaMode: "any",         // any | all
      budget: 1500,             // total per traveller, EUR
      travellers: 2,
      days: 7,
      when: "flex",             // flex | month | dates
      month: null,              // 0-11 when when==="month"
      start: null, end: null,   // ISO when when==="dates"
      maxFlight: 24,            // hours
      wild: 45,                 // 0 safe pick .. 100 total chaos
      wishlistPull: 1,          // 0 none, 1 some, 2 strong
      avoidVisited: true,
      unsafePolicy: "avoid",   // avoid | allow — places under travel warnings
      minTemp: null, maxTemp: null
    },
    wishlist: [], visited: [], trips: [], journal: [],
    throws: 0, best: 0, streak: 0, lastDay: null, xp: 0, lastHit: null,
    seen: [],                   // recently thrown ids, keeps rethrows fresh
    /* ---- the game ---- */
    stamps: {},                 // id -> { n: times found, at: first day, best: match }
    gold: 1,                    // golden darts: earned, never sold
    skin: "coral", bulls: 0, bullRun: 0, bestPoints: 0,
    daily: null,                // today's missions
    mystery: null,              // today's mystery dart, plus the running record
    restDay: null,              // the last time a missed day was forgiven
    quick: false,               // true = one tap throws, no aiming
    nick: "", seen6: false,

    sound: true, level: "smart", style: "classic", dare: null,
    couples: { a: [], b: [] },
    group: [],
    installDismissed: false, onboarded: false
  };
};

DT.state = DT.defaults();

DT.load = function(){
  try {
    const raw = localStorage.getItem("dt5");
    if (raw){
      const saved = JSON.parse(raw);
      const base = DT.defaults(), basePrefs = base.prefs;
      DT.state = Object.assign(base, saved);
      /* fill in any setting an older save does not have yet */
      DT.state.prefs = Object.assign(basePrefs, saved.prefs || {});
      ["stamps"].forEach(k => { if (!DT.state[k] || typeof DT.state[k] !== "object") DT.state[k] = {}; });
      if (!(DT.state.gold >= 0)) DT.state.gold = 1;
      /* older saves stored a single city key */
      if (!Array.isArray(DT.state.prefs.origins) || !DT.state.prefs.origins.length)
        DT.state.prefs.origins = ["AMS"];
      delete DT.state.prefs.origin;
      /* a save from before there was a passport: stamp what we still know the
         dart found, so nobody who has been playing for months starts at zero */
      if (!saved.stamps){
        (saved.seen || []).concat(saved.lastHit || []).forEach(id => {
          if (DT.byId[id] && !DT.state.stamps[id]) DT.state.stamps[id] = { n: 1, at: null, best: 0 };
        });
      }
    }
  } catch (e){ /* corrupt or blocked storage: run on defaults */ }
  return DT.state;
};

let saveTimer = null;
function write(){ try { localStorage.setItem("dt5", JSON.stringify(DT.state)); } catch (e){} }
DT.save = function(now){
  clearTimeout(saveTimer);
  if (now) return write();
  saveTimer = setTimeout(write, 180);
};
window.addEventListener("pagehide", () => DT.save(true));

DT.prefs = function(){ return DT.state.prefs; };

/* ---- time ---------------------------------------------------------------
   Every animation in a throw runs on this clock, so "speed it up" works at any
   moment instead of only before the next step starts. */
DT.rate = 1;
DT.tween = function(ms, fn){
  return new Promise(res => {
    let prev = performance.now(), t = 0;
    (function step(){
      const now = performance.now();
      t += Math.min(120, now - prev) * DT.rate; prev = now;
      const k = ms > 0 ? Math.min(1, t / ms) : 1;
      if (fn) fn(k);
      if (k < 1) requestAnimationFrame(step); else res();
    })();
  });
};
/* the local calendar day: streaks, missions and the mystery all turn over at
   midnight where the player is, not at midnight in Greenwich */
DT.dayKey = function(d){
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};
DT.dayNumber = function(key){
  const p = (key || DT.dayKey()).split("-").map(Number);
  return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / 864e5);
};
/* the same number gives the same sequence on every phone */
DT.rng = function(seed){
  let a = seed >>> 0;
  return function(){
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/* ---- small shared helpers ---------------------------------------------- */
DT.originList = function(p){
  p = p || DT.state.prefs;
  const list = (p.origins || []).map(c => DT.byAirport[c]).filter(Boolean);
  return list.length ? list : [DT.byAirport.AMS || DT.AIRPORTS[0]];
};
/* the one we show when there is only room for one */
DT.origin = function(p){ return DT.originList(p)[0]; };
/* the one you would actually fly from for this destination */
DT.nearestOrigin = function(n, p){
  const list = DT.originList(p);
  let best = list[0], bestKm = Infinity;
  list.forEach(o => {
    const km = DT.km(o.lat, o.lon, n.lat, n.lon);
    if (km < bestKm){ bestKm = km; best = o; }
  });
  return { airport: best, km: bestKm };
};
DT.originLabel = function(p){
  const list = DT.originList(p);
  return list.length === 1 ? list[0].city + " (" + list[0].code + ")"
       : list.length + " airports";
};
DT.km = function(a, b, c, d){
  const R = 6371, p = Math.PI / 180;
  const dl = (c - a) * p, dg = (d - b) * p;
  const h = Math.sin(dl/2)**2 + Math.cos(a*p) * Math.cos(c*p) * Math.sin(dg/2)**2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};
DT.tempAt = function(n, m){        // m = 0-11
  const mean = (n.jan + n.jul) / 2, amp = (n.jul - n.jan) / 2;
  return Math.round(mean + amp * Math.cos(2 * Math.PI * (m - 6) / 12));
};
DT.money = function(v){
  return "€" + Math.round(v).toLocaleString("en-GB");
};
DT.clamp = function(v, a, b){ return v !== v ? a : Math.max(a, Math.min(b, v)); };
DT.pick = function(arr){ return arr[Math.floor(Math.random() * arr.length)]; };

/* which months are actually being asked about */
DT.targetMonths = function(p){
  p = p || DT.state.prefs;
  if (p.when === "month" && p.month != null) return [p.month];
  if (p.when === "dates" && p.start) return [new Date(p.start).getMonth()];
  const now = new Date().getMonth();
  return [now, (now + 1) % 12, (now + 2) % 12];
};

DT.has = function(list, id){ return list.indexOf(id) !== -1; };
DT.toggle = function(list, id){
  const i = list.indexOf(id);
  if (i === -1) list.push(id); else list.splice(i, 1);
  return list;
};

