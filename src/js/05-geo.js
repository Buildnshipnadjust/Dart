/* ===========================================================================
   05 — REAL WORLD GEOMETRY.
   The coastlines are Natural Earth 1:110m, the same public-domain dataset
   behind most maps you have ever seen on the web. It is fetched once, decoded
   from TopoJSON and kept in local storage, so it only costs one download ever
   and the app still works on a plane afterwards. Until it arrives (or if the
   device is offline and has never had it), the built-in low-resolution
   outline is drawn instead.
   =========================================================================== */
DT.geo = (function(){
  const KEY = "dt5-ne110m-v2";
  /* countries-110m carries both collections: land for the fill, countries for
     the borders. Borders matter - zoomed in on a landlocked country, a plain
     land fill tells you nothing about where you are. */
  const SOURCES = [
    "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
    "https://unpkg.com/world-atlas@2/countries-110m.json",
    "https://cdn.jsdelivr.net/npm/world-atlas@1/world/110m.json",
    "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json"
  ];

  let rings = null;            // land rings, filled
  let borders = null;          // country rings, drawn as hairlines
  let source = "outline";      // "natural-earth" or "outline"

  /* --- TopoJSON, decoded by hand: it is 30 lines, and a CDN script tag is
         one more thing that can fail offline --- */
  function decode(topo){
    const tr = topo.transform;
    const arcs = topo.arcs.map(arc => {
      const out = []; let x = 0, y = 0;
      for (let i = 0; i < arc.length; i++){
        if (tr){ x += arc[i][0]; y += arc[i][1];
          out.push(x * tr.scale[0] + tr.translate[0], y * tr.scale[1] + tr.translate[1]);
        } else out.push(arc[i][0], arc[i][1]);
      }
      return out;
    });
    function collect(obj){
      const out = [];
      function ring(idxs){
        const pts = [];
        idxs.forEach(i => {
          const a = arcs[i < 0 ? ~i : i];
          if (i < 0){ for (let k = a.length - 2; k >= 0; k -= 2) pts.push(a[k], a[k + 1]); }
          else       { for (let k = 0; k < a.length; k += 2)     pts.push(a[k], a[k + 1]); }
        });
        if (pts.length >= 8) out.push(pts);
      }
      function geom(g){
        if (g.type === "Polygon") g.arcs.forEach(ring);
        else if (g.type === "MultiPolygon") g.arcs.forEach(poly => poly.forEach(ring));
        else if (g.geometries) g.geometries.forEach(geom);
      }
      geom(obj);
      return out;
    }
    const O = topo.objects;
    const area = O.land || O.countries || O.states;
    const parts = O.countries || O.states;
    if (!area) throw new Error("no land, countries or states collection");
    return { land: collect(area), borders: parts ? collect(parts) : [] };
  }

  function box(pts){
    let a = 180, b = -180, c = 90, d = -90;
    for (let i = 0; i < pts.length; i += 2){
      if (pts[i] < a) a = pts[i]; if (pts[i] > b) b = pts[i];
      if (pts[i+1] < c) c = pts[i+1]; if (pts[i+1] > d) d = pts[i+1];
    }
    return { pts, minLon: a, maxLon: b, minLat: c, maxLat: d };
  }

  const round = pts => pts.map(v => Math.round(v * 100) / 100);
  function adopt(raw){
    rings = raw.land.map(pts => box(round(pts)));
    borders = (raw.borders || []).map(pts => box(round(pts)));
    source = "natural-earth";
    return rings;
  }

  function fromCache(){
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.land || parsed.land.length < 20) return false;
      adopt(parsed);
      return true;
    } catch (e){ return false; }
  }

  async function fetchOnce(){
    for (const url of SOURCES){
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 12000);
        const r = await fetch(url, { signal: ctl.signal, mode: "cors" });
        clearTimeout(timer);
        if (!r.ok) continue;
        const topo = await r.json();
        const raw = decode(topo);
        if (raw.land.length < 20) continue;
        adopt(raw);
        try { localStorage.setItem(KEY, JSON.stringify(
          { land: raw.land.map(round), borders: raw.borders.map(round) })); }
        catch (e){ /* over quota: fine, we just re-download next time */ }
        return true;
      } catch (e){ /* try the next mirror */ }
    }
    return false;
  }

  /* the built-in outline, used until the real thing lands */
  function fallbackDots(){ return DT.mask.cells; }

  /* ---- who owns which polygon -------------------------------------------
     The TopoJSON we fetch has no country codes we can trust across versions,
     so instead of shipping a numeric-code lookup we test our own destination
     coordinates against each polygon. Self-correcting, and it works the same
     way for US states. */
  function inRing(pts, lon, lat){
    let inside = false;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2){
      const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if ((yi > lat) !== (yj > lat) &&
          lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function ownerMap(ringList, places){
    const map = new Map();          /* ring index -> place id */
    places.forEach(pl => {
      for (let i = 0; i < ringList.length; i++){
        const r = ringList[i];
        if (pl.lon < r.minLon - 0.2 || pl.lon > r.maxLon + 0.2) continue;
        if (pl.lat < r.minLat - 0.2 || pl.lat > r.maxLat + 0.2) continue;
        if (!inRing(r.pts, pl.lon, pl.lat)) continue;
        if (!map.has(i)) map.set(i, pl.id);
      }
    });
    return map;
  }

  let countryOwners = null;
  function owners(){
    if (countryOwners || !borders) return countryOwners;
    countryOwners = ownerMap(borders, DT.countries);
    return countryOwners;
  }

  /* ---- US states, fetched only when someone actually needs them ---------- */
  const SKEY = "dt5-us-states-v1";
  const SSOURCES = [
    "https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json",
    "https://unpkg.com/us-atlas@3/states-10m.json"
  ];
  let stateRings = null, stateOwners = null, statesTried = false;

  function adoptStates(raw){
    stateRings = raw.map(pts => box(round(pts)));
    stateOwners = ownerMap(stateRings, DT.nodes.filter(n => n.kind === "state"));
    return stateRings;
  }
  async function loadStates(){
    if (stateRings) return true;
    if (statesTried) return false;
    statesTried = true;
    try {
      const cached = localStorage.getItem(SKEY);
      if (cached){ adoptStates(JSON.parse(cached)); return true; }
    } catch (e){}
    for (const url of SSOURCES){
      try {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 15000);
        const r = await fetch(url, { signal: ctl.signal, mode: "cors" });
        clearTimeout(timer);
        if (!r.ok) continue;
        const topo = await r.json();
        const raw = decode(topo);
        const list = raw.borders.length ? raw.borders : raw.land;
        if (list.length < 20) continue;
        adoptStates(list);
        try { localStorage.setItem(SKEY, JSON.stringify(list.map(round))); } catch (e){}
        return true;
      } catch (e){ /* next mirror */ }
    }
    return false;
  }

  return {
    rings: () => rings,
    borders: () => borders || [],
    owners,
    inRing,
    loadStates,
    states: () => stateRings,
    stateOwners: () => stateOwners,
    source: () => source,
    ready: () => !!rings,
    fallbackDots,
    async load(onReady){
      if (fromCache()){ onReady && onReady("cache"); return true; }
      const ok = await fetchOnce();
      if (ok) onReady && onReady("network");
      return ok;
    }
  };
})();

