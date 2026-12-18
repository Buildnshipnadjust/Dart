/* ===========================================================================
   25 — LIVE DATA AND LINKS.

   Everything above this line works with no internet and no accounts. This file
   is the seam where real data and affiliate links plug in. Until you paste keys
   into DT.API below, every function here quietly falls back to the app's own
   estimate, and every link is an ordinary search URL with no tracking on it.

   Read README-APIS.md before changing anything in here.
   =========================================================================== */

DT.API = {
  /* ---- put your keys between the quotes ---- */
  amadeus:   { id: "", secret: "" },   /* live flight times and prices */
  affiliate: {
    skyscanner:    "",                 /* your Skyscanner / Travelpayouts marker */
    booking:       "",                 /* your Booking.com affiliate id (aid=) */
    getyourguide:  "",                 /* your GetYourGuide partner id */
    travelpayouts: ""                  /* your Travelpayouts marker, if you use it */
  },
  /* ---- leave these alone unless you know why you're changing them ---- */
  cacheMinutes: 180,
  timeoutMs: 9000
};

DT.api = (function(){
  const CACHE = "dt5-api-cache";
  let token = null, tokenUntil = 0;

  function configured(){ return !!(DT.API.amadeus.id && DT.API.amadeus.secret); }

  /* ---- a small cache, so one lookup per route per few hours ---- */
  function store(){
    try { return JSON.parse(localStorage.getItem(CACHE) || "{}"); } catch (e){ return {}; }
  }
  function cacheGet(key){
    const c = store()[key];
    if (!c) return null;
    if (Date.now() - c.at > DT.API.cacheMinutes * 60000) return null;
    return c.value;
  }
  function cacheSet(key, value){
    try {
      const all = store();
      all[key] = { at: Date.now(), value };
      localStorage.setItem(CACHE, JSON.stringify(all));
    } catch (e){}
  }

  async function fetchJSON(url, opts){
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), DT.API.timeoutMs);
    try {
      const r = await fetch(url, Object.assign({ signal: ctl.signal }, opts || {}));
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  /* ---- Amadeus: get a token, then ask for the cheapest offer ---- */
  async function auth(){
    if (token && Date.now() < tokenUntil) return token;
    const body = "grant_type=client_credentials&client_id=" +
      encodeURIComponent(DT.API.amadeus.id) + "&client_secret=" +
      encodeURIComponent(DT.API.amadeus.secret);
    const j = await fetchJSON("https://api.amadeus.com/v1/security/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });
    token = j.access_token;
    tokenUntil = Date.now() + (j.expires_in || 1500) * 1000 - 30000;
    return token;
  }

  /* ISO 8601 duration, e.g. PT13H45M, into hours */
  function hoursFromISO(d){
    const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(d || "");
    if (!m) return null;
    return (+(m[1] || 0)) * 24 + (+(m[2] || 0)) + (+(m[3] || 0)) / 60;
  }

  /* The nearest airport to a destination, from the list the app already has. */
  function airportNear(node){
    let best = null, bestKm = Infinity;
    DT.AIRPORTS.forEach(a => {
      const km = DT.km(a.lat, a.lon, node.lat, node.lon);
      if (km < bestKm){ bestKm = km; best = a; }
    });
    return bestKm < 900 ? best : null;
  }

  /* ---- the one function the rest of the app calls -------------------------
     Always resolves. source is "live" when it came from a provider and
     "estimate" when it came from the app's own model. */
  async function flight(node, prefs){
    const p = prefs || DT.state.prefs;
    const modelled = DT.engine.tripCost(node, p, DT.targetMonths(p)[0]);
    const fallback = {
      source: "estimate", hours: modelled.hours,
      price: modelled.flight, from: modelled.from, to: null
    };
    if (!configured()) return fallback;

    const from = DT.nearestOrigin(node, p).airport;
    const to = airportNear(node);
    if (!from || !to) return fallback;

    const date = p.start || (function(){
      const d = new Date(); d.setDate(d.getDate() + 45);
      return d.toISOString().slice(0, 10);
    })();
    const key = "f:" + from.code + ":" + to.code + ":" + date + ":" + p.travellers;
    const hit = cacheGet(key);
    if (hit) return hit;

    try {
      const t = await auth();
      const url = "https://api.amadeus.com/v2/shopping/flight-offers" +
        "?originLocationCode=" + from.code +
        "&destinationLocationCode=" + to.code +
        "&departureDate=" + date +
        "&adults=" + Math.max(1, p.travellers) +
        "&currencyCode=EUR&nonStop=false&max=5";
      const j = await fetchJSON(url, { headers: { Authorization: "Bearer " + t } });
      const offers = (j && j.data) || [];
      if (!offers.length) return fallback;
      let best = null;
      offers.forEach(o => {
        const price = parseFloat(o.price && o.price.grandTotal);
        const dur = hoursFromISO(o.itineraries && o.itineraries[0] && o.itineraries[0].duration);
        if (!isFinite(price) || !dur) return;
        if (!best || price < best.price) best = { price, hours: Math.round(dur * 10) / 10 };
      });
      if (!best) return fallback;
      const out = { source: "live", hours: best.hours,
                    price: Math.round(best.price / Math.max(1, p.travellers)),
                    from, to };
      cacheSet(key, out);
      return out;
    } catch (e){
      return fallback;                       /* a provider being down is not an error here */
    }
  }

  /* ---- links out -------------------------------------------------------
     Each one works with no account at all. When an affiliate id is set it is
     added to the URL, which is how a booking sends money back to you. */
  function flightLink(node, prefs){
    const p = prefs || DT.state.prefs;
    const from = DT.nearestOrigin(node, p).airport;
    const to = airportNear(node);
    const m = DT.API.affiliate.skyscanner || DT.API.affiliate.travelpayouts;
    if (to && from){
      const d = (p.start || "").replace(/-/g, "").slice(2) || "";
      const base = "https://www.skyscanner.net/transport/flights/" +
        from.code.toLowerCase() + "/" + to.code.toLowerCase() + "/" + d + "/";
      return base + (m ? "?associateid=" + encodeURIComponent(m) : "");
    }
    return "https://www.skyscanner.net/transport/flights-to/" +
      encodeURIComponent(node.countryName || node.name) + "/" +
      (m ? "?associateid=" + encodeURIComponent(m) : "");
  }

  function stayLink(node, prefs){
    const p = prefs || DT.state.prefs;
    const aid = DT.API.affiliate.booking;
    const q = encodeURIComponent(node.name + (node.level ? ", " + node.countryName : ""));
    let url = "https://www.booking.com/searchresults.html?ss=" + q +
      "&group_adults=" + Math.max(1, p.travellers);
    if (p.start) url += "&checkin=" + p.start;
    if (aid) url += "&aid=" + encodeURIComponent(aid);
    return url;
  }

  function doLink(node){
    const pid = DT.API.affiliate.getyourguide;
    const q = encodeURIComponent(node.name);
    return "https://www.getyourguide.com/s/?q=" + q +
      (pid ? "&partner_id=" + encodeURIComponent(pid) : "");
  }

  function status(){
    return {
      live: configured(),
      affiliates: Object.keys(DT.API.affiliate).filter(k => !!DT.API.affiliate[k])
    };
  }

  return { flight, flightLink, stayLink, doLink, status, configured, airportNear, hoursFromISO };
})();

