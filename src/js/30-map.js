/* ===========================================================================
   30 — MAP. The stage. Draws the world as a dot chart, moves a camera over it,
   and flies the dart. Knows nothing about destinations or scoring.
   =========================================================================== */
DT.map = (function(){
  let cv, ctx, W = 0, H = 0, dpr = 1;
  const cam = { lon: 10, lat: 14, zoom: 1, oy: 0 };  // zoom = px per degree of longitude
  const MAXLAT = 84, DEG = 180 / Math.PI;
  /* Web Mercator — the projection every online map uses, so the shapes match
     what people already recognise. */
  function mercY(lat){
    const l = Math.max(-MAXLAT, Math.min(MAXLAT, lat));
    return Math.log(Math.tan(Math.PI / 4 + l * Math.PI / 360));
  }
  let drift = true, driftDir = 1;
  const marks = [];                              // {lon,lat,r,life,kind}
  let target = null, flash = 0;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fit(){
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function worldZoom(){ return Math.min(W / 360, H / 345); }

  function norm(d){ while (d > 180) d -= 360; while (d < -180) d += 360; return d; }
  function px(lon, lat){
    return [ W / 2 + norm(lon - cam.lon) * cam.zoom,
             H / 2 + cam.oy - (mercY(lat) - mercY(cam.lat)) * cam.zoom * DEG ];
  }
  DT.mapPx = px;

  /* ---- drawing --------------------------------------------------------- */

  /* ------------------------------------------------------------------
     Real map tiles. v3.25 used Leaflet with Esri imagery; the tiles are
     the part that matters, not the library, so we draw them ourselves on
     the same canvas the dart flies over. Same Web Mercator maths, no
     second renderer to keep in sync, and the vector coastlines stay
     underneath as the offline fallback.
     ------------------------------------------------------------------ */
  const TILE = {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/",
    attribution: "Tiles \u00A9 Esri \u2014 National Geographic, DeLorme, NAVTEQ, USGS",
    size: 256, max: 12,
    cache: new Map(), order: [], ok: 0, fails: 0, on: true, want: new Set()
  };
  function tileImg(z, x, y){
    const key = z + "/" + x + "/" + y;
    let img = TILE.cache.get(key);
    if (img) return img;
    img = new Image();
    img.crossOrigin = "anonymous";
    img.__ok = false;
    img.onload = () => { img.__ok = true; TILE.ok++; if (TILE.ok === 1) onTiles(); };
    img.onerror = () => { TILE.fails++; if (!TILE.ok && TILE.fails > 8) TILE.on = false; };
    img.src = TILE.url + z + "/" + y + "/" + x;      /* Esri orders z/y/x */
    TILE.cache.set(key, img); TILE.order.push(key);
    if (TILE.order.length > 900) TILE.cache.delete(TILE.order.shift());
    return img;
  }
  let onTiles = () => {};

  /* A zoomed-out tile stretched over the gap is far better than a blank hole,
     and it is what stops the map disappearing mid-flight. */
  function bestAvailable(z, x, y){
    for (let dz = 0; dz <= 6; dz++){
      const zz = z - dz;
      if (zz < 0) break;
      const xx = x >> dz, yy = y >> dz;
      const img = TILE.cache.get(zz + "/" + xx + "/" + yy);
      if (img && img.__ok) return { img, dz, x: xx, y: yy };
    }
    return null;
  }

  /* Ask for the tiles a camera move is about to need, before it needs them. */
  function prefetch(lat, lon, zoom, pad){
    if (!TILE.on) return;
    const tz = DT.clamp(Math.round(Math.log2(zoom * 360 / TILE.size)), 0, TILE.max);
    const n = Math.pow(2, tz);
    const cx = Math.floor((lon + 180) / 360 * n);
    const cyT = Math.floor((1 - mercY(lat) / Math.PI) / 2 * n);
    const r = pad == null ? 2 : pad;
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++){
        const y = cyT + dy;
        if (y < 0 || y >= n) continue;
        tileImg(tz, ((cx + dx) % n + n) % n, y);
      }
    if (tz > 0) prefetch(lat, lon, zoom / 2, 1);   /* and the level above it */
  }

  /* The whole world at low detail, downloaded once at startup. 85 tiles, and
     after that no camera move can ever land on nothing. */
  function prebuffer(){
    if (!TILE.on) return;
    for (let z = 0; z <= 3; z++){
      const n = Math.pow(2, z);
      for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) tileImg(z, x, y);
    }
  }

  function drawTiles(){
    if (!TILE.on) return false;
    const tz = DT.clamp(Math.round(Math.log2(cam.zoom * 360 / TILE.size)), 0, TILE.max);
    const n = Math.pow(2, tz);
    const scale = cam.zoom * 360 / (TILE.size * n);
    const k = cam.zoom * DEG, cy = mercY(cam.lat);
    const lonL = cam.lon - (W / 2) / cam.zoom, lonR = cam.lon + (W / 2) / cam.zoom;
    let x0 = Math.floor((lonL + 180) / 360 * n), x1 = Math.floor((lonR + 180) / 360 * n);
    if (x1 - x0 > 40) x1 = x0 + 40;
    const yOf = my => Math.floor((1 - my / Math.PI) / 2 * n);
    const y0 = DT.clamp(yOf(cy + (H / 2 + cam.oy) / k), 0, n - 1);
    const y1 = DT.clamp(yOf(cy + (cam.oy - H / 2) / k), 0, n - 1);
    const size = TILE.size * scale + 1;
    let drew = 0, sharp = 0;
    for (let x = x0; x <= x1; x++){
      const sx = W / 2 + (x / n * 360 - 180 - cam.lon) * cam.zoom;
      const xw = ((x % n) + n) % n;
      for (let y = y0; y <= y1; y++){
        const sy = H / 2 + cam.oy - (Math.PI * (1 - 2 * y / n) - cy) * k;
        tileImg(tz, xw, y);                       /* always ask for the sharp one */
        const use = bestAvailable(tz, xw, y);     /* draw whatever we already have */
        if (!use) continue;
        try {
          if (use.dz === 0){ ctx.drawImage(use.img, sx, sy, size, size); sharp++; }
          else {
            const span = 1 << use.dz, sub = TILE.size / span;
            ctx.drawImage(use.img,
              (xw - (use.x << use.dz)) * sub, (y - (use.y << use.dz)) * sub, sub, sub,
              sx, sy, size, size);
          }
          drew++;
        } catch (e){}
      }
    }
    TILE.lastDrew = drew; TILE.lastSharp = sharp;
    if (drew){
      /* beyond the poles there is no map, so show the page rather than fake sea */
      const top = H / 2 + cam.oy - (Math.PI - cy) * k;
      const bot = H / 2 + cam.oy + (Math.PI + cy) * k;
      ctx.fillStyle = "#FFF9F0";
      if (top > 0) ctx.fillRect(0, 0, W, Math.ceil(top));
      if (bot < H) ctx.fillRect(0, Math.floor(bot), W, H - bot);
      ctx.fillStyle = "rgba(255,249,240,.04)";   /* the faintest warm wash */
      ctx.fillRect(0, Math.max(0, top), W, Math.min(H, bot) - Math.max(0, top));
    }
    return drew > 0;
  }


  /* Regional-indicator emoji render as bare letters ("HR") on Windows and most
     desktop browsers, so the flag on the pole is a real image with the emoji
     kept only as a last resort. */
  const FLAG = new Map();
  function flagImg(iso){
    const k = String(iso || "").toLowerCase();
    if (!k) return null;
    let img = FLAG.get(k);
    if (img) return img;
    img = new Image(); img.crossOrigin = "anonymous"; img.__ok = false;
    img.onload = () => { img.__ok = true; };
    img.onerror = () => { img.__bad = true; };
    img.src = "https://flagcdn.com/w40/" + k + ".png";
    FLAG.set(k, img);
    return img;
  }

  /* A set of smaller flagpoles — used to fly your wishlist on the map. */
  let pinned = [];
  function drawPins(){
    for (let i = 0; i < pinned.length; i++){
      const n = pinned[i];
      const p = px(n.lon, n.lat);
      if (p[0] < -60 || p[0] > W + 60 || p[1] < -60 || p[1] > H + 40) continue;
      const g = ctx.createRadialGradient(p[0], p[1], 1, p[0], p[1], 26);
      g.addColorStop(0, "rgba(255,200,87,.5)");
      g.addColorStop(1, "rgba(255,200,87,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p[0], p[1], 26, 0, 7); ctx.fill();

      ctx.strokeStyle = "#102A43"; ctx.lineWidth = 2; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 30); ctx.stroke();
      ctx.fillStyle = "#12B8B0";
      ctx.beginPath(); ctx.arc(p[0], p[1], 3.5, 0, 7); ctx.fill();

      const img = flagImg(n.iso);
      if (img && img.__ok){
        ctx.fillStyle = "#fff";
        ctx.fillRect(p[0] + 1, p[1] - 31, 25, 18);
        ctx.drawImage(img, p[0] + 2, p[1] - 30, 23, 16);
      } else {
        ctx.textAlign = "left"; ctx.textBaseline = "middle";
        ctx.font = "15px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'";
        ctx.fillText(n.flag || "", p[0] + 3, p[1] - 22);
      }
    }
  }

  /* the country the dart last hit stays flagged, even back on the home screen */
  let planted = null;
  function drawPlant(){
    if (!planted) return;
    const p = px(planted.lon, planted.lat);
    if (p[0] < -90 || p[0] > W + 90) return;

    const r = 54;
    const g = ctx.createRadialGradient(p[0], p[1], 2, p[0], p[1], r);
    g.addColorStop(0, "rgba(255,200,87,.62)");
    g.addColorStop(0.55, "rgba(255,200,87,.24)");
    g.addColorStop(1, "rgba(255,200,87,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();

    const rise = DT.clamp((performance.now() - planted.at) / 420, 0, 1), up = 1 - Math.pow(1 - rise, 3);
    const poleH = 52 * up;
    ctx.strokeStyle = "#102A43"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - poleH); ctx.stroke();
    ctx.fillStyle = "#FF6B5F";
    ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 7); ctx.stroke();

    const img = flagImg(planted.iso);
    const fw = 34, fh = 23, fx = p[0] + 2, fy = p[1] - poleH - 2;
    if (img && img.__ok){
      ctx.save();
      ctx.shadowColor = "rgba(16,42,67,.35)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = 1;
      ctx.fillStyle = "#fff";
      ctx.fillRect(fx - 1.5, fy - 1.5, fw + 3, fh + 3);
      ctx.restore();
      ctx.drawImage(img, fx, fy, fw, fh);
    } else {
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.font = "22px system-ui, 'Apple Color Emoji', 'Segoe UI Emoji'";
      ctx.fillText(planted.flag, fx, fy + fh / 2);
    }

    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    ctx.font = "700 12px system-ui, sans-serif";
    const w = ctx.measureText(planted.name).width;
    ctx.fillStyle = "rgba(255,255,255,.92)";
    ctx.fillRect(p[0] + 2, p[1] - 24, w + 12, 18);
    ctx.fillStyle = "#102A43";
    ctx.fillText(planted.name, p[0] + 8, p[1] - 15);
  }

  function draw(){
    ctx.clearRect(0, 0, W, H);

    /* ocean */
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#E3F1EE"); g.addColorStop(1, "#C2DED9");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    if (DT.geo.ready()) drawCoast(); else drawDots();
    const onTile = drawTiles();

    /* graticule, only when there is no real map underneath it */
    if (onTile) { drawOverlay(); return; }
    const gs = cam.zoom < 2 ? 20 : cam.zoom < 6 ? 10 : cam.zoom < 16 ? 5 : cam.zoom < 40 ? 2 : 1;
    ctx.strokeStyle = "rgba(16,42,67,.07)"; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lat = -80; lat <= 80; lat += gs){
      const y = px(cam.lon, lat)[1];
      if (y > -5 && y < H + 5){ ctx.moveTo(0, y); ctx.lineTo(W, y); }
    }
    for (let lon = -180; lon < 180; lon += gs){
      const x = px(lon, cam.lat)[0];
      if (x > -5 && x < W + 5){ ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    }
    ctx.stroke();

    drawOverlay();
  }

  function drawOverlay(){
    drawPins();
    drawPlant();

    /* saved markers */
    marks.forEach(m => {
      const p = px(m.lon, m.lat);
      if (m.kind === "impact"){
        const t = 1 - m.life;
        ctx.strokeStyle = "rgba(255,107,95," + (0.9 * m.life) + ")";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p[0], p[1], 8 + t * 78, 0, 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(p[0], p[1], 8 + t * 40, 0, 7); ctx.stroke();
      } else {
        ctx.fillStyle = m.kind === "wish" ? "#FFC857" : "rgba(16,42,67,.32)";
        ctx.beginPath(); ctx.arc(p[0], p[1], m.kind === "wish" ? 3.4 : 2.4, 0, 7); ctx.fill();
      }
    });

    /* the pin where the dart landed */
    if (target){
      const p = px(target.lon, target.lat);
      const pulse = 1 + Math.sin(Date.now() / 420) * 0.12;
      ctx.fillStyle = "rgba(255,107,95,.24)";
      ctx.beginPath(); ctx.arc(p[0], p[1], 22 * pulse, 0, 7); ctx.fill();
      ctx.fillStyle = "#FF6B5F";
      ctx.beginPath(); ctx.arc(p[0], p[1], 6, 0, 7); ctx.fill();
      ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, 7); ctx.stroke();
    }

    if (flash > 0){
      ctx.fillStyle = "rgba(255,255,255," + (flash * 0.6) + ")";
      ctx.fillRect(0, 0, W, H);
    }
  }

  /* Natural Earth rings, filled with the even-odd rule so lakes stay lakes.
     Drawn three times over so the map stays continuous across the date line. */
  function tracePath(rings, off, step){
      ctx.beginPath();
      let drew = false;
      for (let r = 0; r < rings.length; r++){
        const ring = rings[r];
        if (ring.maxLat < -60) continue;        /* Antarctica: Mercator can't show it */
        const span = ring.maxLon - ring.minLon;
        if (span < 90){                     /* wide rings wrap, so never cull those */
          const x0 = W / 2 + norm(ring.minLon + off - cam.lon) * cam.zoom;
          if (x0 + span * cam.zoom < -20 || x0 > W + 20) continue;
        }
        const yTop = H / 2 + cam.oy - (mercY(ring.maxLat) - mercY(cam.lat)) * cam.zoom * DEG;
        const yBot = H / 2 + cam.oy - (mercY(ring.minLat) - mercY(cam.lat)) * cam.zoom * DEG;
        if (yBot < -20 || yTop > H + 20) continue;
        /* Wrap the ring as a whole, never point by point: normalising each
           vertex on its own is what draws those long horizontal streaks
           across the map when a shape straddles the date line. */
        const pts = ring.pts;
        let lon = norm(pts[0] + off - cam.lon), prev = lon;
        for (let i = 0; i < pts.length; i += 2 * step){
          if (i){
            let d = pts[i] - pts[i - 2 * step];
            if (d > 180) d -= 360; else if (d < -180) d += 360;
            lon = prev + d;
          }
          prev = lon;
          const x = W / 2 + lon * cam.zoom;
          const y = H / 2 + cam.oy - (mercY(pts[i + 1]) - mercY(cam.lat)) * cam.zoom * DEG;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        drew = true;
      }
      return drew;
  }

  function drawCoast(){
    const step = cam.zoom < 1.6 ? 2 : 1;            // one vertex per pixel is plenty
    for (const off of [-360, 0, 360]){
      if (!tracePath(DT.geo.rings(), off, step)) continue;
      ctx.fillStyle = "#FFF9F0";
      ctx.fill("evenodd");
      ctx.strokeStyle = "rgba(18,184,176,.85)";
      ctx.lineWidth = 1;
      ctx.stroke();
      /* borders appear only once you are close enough for them to mean something */
      if (cam.zoom > 2.2 && DT.geo.borders().length){
        tracePath(DT.geo.borders(), off, 1);
        ctx.strokeStyle = "rgba(16,42,67," + DT.clamp((cam.zoom - 2.2) / 14, 0, 0.34) + ")";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  function drawDots(){
    const s = DT.clamp(cam.zoom * 1.8, 2.2, 7);
    const cells = DT.geo.fallbackDots();
    ctx.fillStyle = "rgba(18,184,176," + DT.clamp(0.75 - cam.zoom / 26, 0.4, 0.75) + ")";
    for (let i = 0; i < cells.length; i++){
      const p = px(cells[i][0], cells[i][1]);
      if (p[0] < -14 || p[0] > W + 14 || p[1] < -14 || p[1] > H + 14) continue;
      ctx.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
    }
  }

  /* ---- loop ------------------------------------------------------------ */
  let last = 0;
  function loop(t){
    const dt = Math.min(60, t - last) / 1000; last = t;
    if (spin && !reduce) cam.lon = norm(cam.lon + spin * dt);
    else if (drift && !reduce) cam.lon = norm(cam.lon + 1.6 * dt * driftDir);
    for (let i = marks.length - 1; i >= 0; i--){
      if (marks[i].life != null){
        marks[i].life -= dt * 0.75;
        if (marks[i].life <= 0) marks.splice(i, 1);
      }
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 3);
    draw();
    requestAnimationFrame(loop);
  }

  /* ---- camera ---------------------------------------------------------- */
  const ease = x => x < 0.5 ? 4*x*x*x : 1 - Math.pow(-2*x+2, 3) / 2;
  let spin = 0;                     /* degrees a second while someone is aiming */
  let move = 0;                     /* the newest camera move always wins */
  function moveTo(to, ms){
    const mine = ++move;
    spin = 0;
    return new Promise(res => {
      if (reduce) ms = Math.min(ms, 220);
      const from = { lon: cam.lon, lat: cam.lat, zoom: cam.zoom, oy: cam.oy };
      const toOy = to.oy == null ? 0 : to.oy;
      let dLon = norm(to.lon - from.lon);
      const t0 = performance.now();
      drift = false;
      prefetch(to.lat, to.lon, to.zoom);
      if (!(ms > 0)){                       /* snap: a zero-length tween is a NaN factory */
        cam.lon = norm(to.lon); cam.lat = to.lat; cam.zoom = to.zoom; cam.oy = toOy;
        return res();
      }
      (function step(){
        if (mine !== move) return res();
        const k = DT.clamp((performance.now() - t0) / ms, 0, 1), e = ease(k);
        cam.lon = norm(from.lon + dLon * e);
        cam.lat = from.lat + (to.lat - from.lat) * e;
        cam.zoom = from.zoom * Math.pow(to.zoom / from.zoom, e);   // zoom feels linear in log space
        cam.oy = from.oy + (toOy - from.oy) * e;
        if (k < 1) requestAnimationFrame(step); else res();
      })();
    });
  }

  /* ---- public ---------------------------------------------------------- */
  return {
    init(canvas){
      cv = canvas; ctx = cv.getContext("2d");
      fit(); window.addEventListener("resize", fit);
      cam.zoom = worldZoom(); requestAnimationFrame(loop);
    },
    reduce,
    world(ms, oy){ target = null;
      return moveTo({ lon: cam.lon, lat: 14, zoom: worldZoom(), oy: oy || 0 }, ms == null ? 900 : ms); },
    /* put a place at a given height on screen — used to keep the landing
       spot above the result card instead of hidden behind it */
    focus(lat, lon, zoom, frac, ms){
      return moveTo({ lat, lon, zoom, oy: H * (frac == null ? 0.18 : frac) - H / 2 },
                    ms == null ? 800 : ms);
    },
    /* The pole and flag stand above the pin, so the tap area has to lean
       upwards — aiming at the flag was landing outside a box centred on the
       base, which is why it felt like it needed a long press. */
    hitTest(lat, lon, x, y){
      const p = px(lon, lat);
      return x > p[0] - 62 && x < p[0] + 110 && y > p[1] - 86 && y < p[1] + 34;
    },
    /* frame the whole world into a band of the screen, e.g. the strip between
       a screen's header and its footer */
    fitWorld(lat, lon, frac, ms){
      return moveTo({ lat: lat == null ? 14 : lat, lon: lon == null ? cam.lon : lon,
                      zoom: worldZoom(), oy: H * (frac == null ? 0.5 : frac) - H / 2 },
                    ms == null ? 700 : ms);
    },
    home(ms){ return moveTo({ lon: cam.lon, lat: 14, zoom: worldZoom(), oy: H * 0.04 }, ms == null ? 700 : ms); },
    to(lat, lon, zoom, ms){ return moveTo({ lat, lon, zoom }, ms == null ? 900 : ms); },
    /* how much of the world should fill the screen at each level */
    zoomFor(level, wide){
      const across = [46, 20, 9];
      const i = DT.clamp(level, 0, 2), lo = Math.floor(i), hi = Math.min(2, lo + 1), f = i - lo;
      const deg = across[lo] * Math.pow(across[hi] / across[lo], f) * (wide || 1);
      return Math.max(worldZoom(), W / deg);
    },
    drift(on){ drift = on; },
    redraw(){ draw(); },
    tiles(){ return TILE.on && TILE.ok > 0; },
    stats(){ return { drew: TILE.lastDrew || 0, sharp: TILE.lastSharp || 0, cached: TILE.cache.size }; },
    prebuffer,
    prefetch,
    attribution(){ return TILE.attribution; },
    plant(node){
      planted = node ? { lat: node.lat, lon: node.lon, flag: node.flag,
                         name: node.name, iso: node.country,
                         at: planted && planted.lat === node.lat && planted.lon === node.lon ? planted.at : performance.now() } : null;
      if (node) flagImg(node.country);
    },
    unplant(){ planted = null; },
    pins(list){
      pinned = (list || []).map(n => ({ lat: n.lat, lon: n.lon, iso: n.country, flag: n.flag, name: n.name }));
      pinned.forEach(n => flagImg(n.iso));
    },
    pinAt(x, y){
      for (let i = 0; i < pinned.length; i++){
        const p = px(pinned[i].lon, pinned[i].lat);
        if (x > p[0] - 40 && x < p[0] + 60 && y > p[1] - 56 && y < p[1] + 22) return pinned[i];
      }
      return null;
    },
    planted(){ return planted; },
    setTarget(lat, lon){ target = { lat, lon }; },
    clearTarget(){ target = null; },
    marks: {
      clear(){ marks.length = 0; },
      add(lat, lon, kind){ marks.push({ lat, lon, kind: kind || "dot" }); }
    },

    /* The world fills the screen and turns under the board. It spins fast enough
       that nobody thinks they are aiming at a country, because they are not. */
    whirl(scoped, ms){
      const mine = ++move;
      const from = { lat: cam.lat, zoom: cam.zoom, oy: cam.oy };
      const to = { lat: 22, zoom: Math.max(W / 360, H / 285), oy: 0 };
      target = null; drift = false; spin = 0;
      if (scoped) return Promise.resolve();
      return DT.tween(reduce ? 200 : ms || 520, k => {
        if (mine !== move) return;
        const e = ease(k);
        cam.lat = from.lat + (to.lat - from.lat) * e;
        cam.zoom = from.zoom * Math.pow(to.zoom / from.zoom, e);
        cam.oy = from.oy + (to.oy - from.oy) * e;
        spin = 64 * e;
      });
    },
    /* The wheel slows down. At least most of one more turn, then it settles on
       the place the dart is falling towards, closing in over the last half. */
    roll(lat, lon, zoom, frac, ms, scoped){
      const mine = ++move;
      const from = { lon: cam.lon, lat: cam.lat, zoom: cam.zoom, oy: cam.oy };
      let d = norm(lon - from.lon);
      if (!scoped && !reduce){ d = (d + 360) % 360; if (d < 190) d += 360; }
      const oy = H * frac - H / 2;
      spin = 0; drift = false;
      prefetch(lat, lon, zoom);
      return DT.tween(reduce ? 420 : ms, k => {
        if (mine !== move) return;
        const e = 1 - Math.pow(1 - k, 2.7), z = ease(DT.clamp((k - 0.4) / 0.6, 0, 1)), l = ease(DT.clamp((k - 0.2) / 0.8, 0, 1));
        cam.lon = norm(from.lon + d * e);
        cam.lat = from.lat + (lat - from.lat) * l;
        cam.zoom = from.zoom * Math.pow(zoom / from.zoom, z);
        cam.oy = from.oy + (oy - from.oy) * l;
      });
    },
    stop(){ spin = 0; move++; },
    size(){ return { W, H }; },

    impact(lat, lon){
      marks.push({ lat, lon, kind: "impact", life: 1 });
      target = { lat, lon };
      flash = 0.55;
    }
  };
})();

