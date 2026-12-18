/* ===========================================================================
   55 — SHARE CARDS. Two images people actually want to send: everywhere you
   have been, and one trip in particular. Both carry the link so whoever sees
   it can start their own map.
   =========================================================================== */
DT.LINK = "https://darttraveler.app";      /* swap for the real host at launch */

DT.card = (function(){
  const W = 1080, H = 1350;
  const CREAM = "#FFF9F0", NAVY = "#102A43", TURQ = "#12B8B0",
        CORAL = "#FF6B5F", SUN = "#FFC857", MAP = "#DCEDEA";
  const DISPLAY = "'Bricolage Grotesque', system-ui, sans-serif";
  const HAND = "'Caveat', 'Segoe Script', cursive";
  const BODY = "system-ui, -apple-system, sans-serif";

  function round(c, x, y, w, h, r){
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function load(src){
    return new Promise(res => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = src;
    });
  }
  /* fill a box with a photo, cropping rather than squashing */
  function cover(c, img, x, y, w, h){
    const s = Math.max(w / img.width, h / img.height);
    const dw = img.width * s, dh = img.height * s;
    c.save(); round(c, x, y, w, h, 24); c.clip();
    c.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    c.restore();
  }
  function wrap(c, text, x, y, maxW, lh, maxLines){
    const words = String(text).split(/\s+/);
    let line = "", lines = 0;
    for (let i = 0; i < words.length; i++){
      const test = line ? line + " " + words[i] : words[i];
      if (c.measureText(test).width > maxW && line){
        c.fillText(line, x, y + lines * lh);
        lines++; line = words[i];
        if (lines >= (maxLines || 3)) { c.fillText(line + "…", x, y + lines * lh); return lines + 1; }
      } else line = test;
    }
    if (line) { c.fillText(line, x, y + lines * lh); lines++; }
    return lines;
  }
  function footer(c, cta){
    c.font = "800 30px " + DISPLAY;
    const pillW = c.measureText(cta).width + 60;
    c.fillStyle = SUN;
    round(c, 72, H - 122, pillW, 66, 33); c.fill();
    c.fillStyle = NAVY;
    c.textAlign = "center";
    c.fillText(cta, 72 + pillW / 2, H - 78);
    c.textAlign = "right";
    c.fillStyle = "#5E7488";
    c.font = "600 25px " + BODY;
    c.fillText(DT.LINK.replace("https://", ""), W - 72, H - 78);
    c.textAlign = "left";
  }

  /* ---- everywhere you have been ---------------------------------------- */
  async function render(){
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    const all = DT.state.visited.map(id => DT.byId[id]).filter(Boolean);
    const visited = all.filter(n => n.level === 0);
    const states = all.filter(n => n.kind === "state");
    const conts = new Set(visited.map(n => n.cont));
    /* boundaries make the map worth painting, so fetch the states if any are marked */
    if (states.length) await DT.geo.loadStates();

    const bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0FA9A2"); bg.addColorStop(0.42, "#3FC7B4"); bg.addColorStop(1, CREAM);
    c.fillStyle = bg; c.fillRect(0, 0, W, H);

    c.textAlign = "left"; c.textBaseline = "alphabetic";
    c.fillStyle = "rgba(255,255,255,.85)";
    c.font = "700 28px " + BODY;
    c.fillText("🎯  DART TRAVELER", 72, 92);

    c.fillStyle = "#FFFFFF";
    c.font = "800 132px " + DISPLAY;
    c.fillText(String(visited.length), 72, 236);
    const numW = c.measureText(String(visited.length)).width;
    c.font = "800 46px " + DISPLAY;
    c.fillText(visited.length === 1 ? "country" : "countries", 84 + numW, 236);
    c.font = "600 34px " + BODY;
    c.fillStyle = "rgba(255,255,255,.9)";
    c.fillText("stamped so far", 84 + numW, 282);

    /* ---- the map ------------------------------------------------------
       Painted, not dotted: every country is a filled shape, and the ones you
       have been to are coral. The United States is drawn state by state, so a
       fortnight in California doesn't colour in the whole continent. */
    const mx = 72, my = 320, mw = W - 144, mh = 430;
    c.fillStyle = "rgba(255,255,255,.92)";
    round(c, mx, my, mw, mh, 30); c.fill();
    const proj = (lon, lat) => [ mx + (lon + 180) / 360 * mw, my + (84 - lat) / 142 * mh ];

    c.save();
    round(c, mx, my, mw, mh, 30); c.clip();

    const visitedIds = new Set(DT.state.visited);
    const stateIds = new Set(DT.nodes.filter(n => n.kind === "state" && visitedIds.has(n.id)).map(n => n.id));
    const painted = new Set();
    const rings = DT.geo.borders();
    const owners = DT.geo.owners();
    const stRings = DT.geo.states(), stOwners = DT.geo.stateOwners();
    const drawStates = !!(stRings && stOwners);

    /* Wrap each ring as a whole. Projecting vertex by vertex draws a line
       clean across the map whenever a country straddles the date line, which
       is where those stripes came from. */
    function tracePolys(list, ownerFor, keep){
      c.beginPath();
      let any = false;
      list.forEach((r, i) => {
        if (r.maxLat < -58) return;               /* Antarctica has no room here */
        if (r.minLat > 84) return;
        if (!keep(ownerFor(i), r)) return;
        const pts = r.pts;
        let lon = pts[0], prev = lon;
        for (let k = 0; k < pts.length; k += 2){
          if (k){
            let d = pts[k] - pts[k - 2];
            if (d > 180) d -= 360; else if (d < -180) d += 360;
            lon = prev + d;
          }
          prev = lon;
          const q = proj(lon, pts[k + 1]);
          if (k === 0) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]);
        }
        c.closePath();
        any = true;
      });
      return any;
    }

    if (rings.length){
      const ownerFor = i => owners && owners.get(i);
      /* all land, unvisited */
      if (tracePolys(rings, ownerFor, () => true)){
        c.fillStyle = "#D9E7E3"; c.fill("nonzero");
        c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 1.2; c.stroke();
      }
      /* the ones you have been to */
      if (tracePolys(rings, ownerFor, id => {
            if (!id || !visitedIds.has(id)) return false;
            if (id === "US" && drawStates) return false;     /* states handle it */
            painted.add(id);
            return true;
          })){
        c.fillStyle = "#FF6B5F"; c.fill("nonzero");
        c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 1.2; c.stroke();
      }
      if (drawStates){
        const sFor = i => stOwners.get(i);
        if (tracePolys(stRings, sFor, id => !!id)){
          c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 0.9; c.stroke();
        }
        if (tracePolys(stRings, sFor, id => {
              if (!id || !stateIds.has(id)) return false;
              painted.add(id); painted.add("US");
              return true;
            })){
          c.fillStyle = "#FF6B5F"; c.fill("nonzero");
          c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 1; c.stroke();
        }
      }
    } else {
      /* no boundary data on this device yet — the dotted world still works */
      c.fillStyle = "rgba(16,42,67,.16)";
      DT.mask.cells.forEach(cell => {
        const q = proj(cell[0], cell[1]);
        if (q[1] < my + 6 || q[1] > my + mh - 6) return;
        c.fillRect(q[0] - 1.5, q[1] - 1.5, 3, 3);
      });
    }

    /* anywhere too small to have a polygon at this scale gets a pin */
    visited.forEach(n => {
      if (painted.has(n.id)) return;
      const q = proj(n.lon, n.lat);
      if (q[1] < my || q[1] > my + mh) return;
      const g = c.createRadialGradient(q[0], q[1], 1, q[0], q[1], 20);
      g.addColorStop(0, "rgba(255,107,95,.6)"); g.addColorStop(1, "rgba(255,107,95,0)");
      c.fillStyle = g; c.beginPath(); c.arc(q[0], q[1], 20, 0, 7); c.fill();
      c.fillStyle = CORAL; c.beginPath(); c.arc(q[0], q[1], 7, 0, 7); c.fill();
      c.strokeStyle = "#fff"; c.lineWidth = 2.5;
      c.beginPath(); c.arc(q[0], q[1], 7, 0, 7); c.stroke();
    });
    c.restore();

    /* stats */
    const stats = [
      [conts.size + "/6", "continents"],
      [Math.round(visited.length / DT.countries.length * 100) + "%", "of the world"],
      states.length ? [states.length, states.length === 1 ? "US state" : "US states"]
                    : [DT.state.throws, "darts thrown"]
    ];
    const bw = (W - 144 - 2 * 18) / 3;
    stats.forEach((st, i) => {
      const x = 72 + i * (bw + 18), y = 790;
      c.fillStyle = "#fff"; round(c, x, y, bw, 140, 24); c.fill();
      c.textAlign = "center";
      c.fillStyle = TURQ; c.font = "800 54px " + DISPLAY;
      c.fillText(String(st[0]), x + bw / 2, y + 80);
      c.fillStyle = "#5E7488"; c.font = "600 24px " + BODY;
      c.fillText(st[1], x + bw / 2, y + 116);
    });
    c.textAlign = "left";

    /* the stamps */
    c.fillStyle = NAVY; c.font = "800 34px " + DISPLAY;
    c.fillText(visited.length ? "The stamps" : "No stamps yet", 72, 1002);
    if (visited.length){
      c.font = "44px " + BODY;
      let x = 72, y = 1064;
      visited.slice(0, 32).forEach(n => {
        if (x > W - 130){ x = 72; y += 60; }
        if (y > 1180) return;
        c.fillText(n.flag, x, y);
        x += 60;
      });
      if (visited.length > 32){
        c.fillStyle = "#5E7488"; c.font = "700 26px " + BODY;
        c.fillText("+" + (visited.length - 32), x, y - 12);
      }
    } else {
      c.fillStyle = "#5E7488"; c.font = "400 28px " + BODY;
      c.fillText("Mark where you have been and this fills up fast.", 72, 1052);
    }

    footer(c, visited.length ? "Beat my map →" : "Throw your own dart →");
    return cv;
  }

  /* ---- one trip --------------------------------------------------------- */
  async function tripCard(t, photoIds){
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const c = cv.getContext("2d");
    c.fillStyle = CREAM; c.fillRect(0, 0, W, H);

    const ids = (photoIds && photoIds.length ? photoIds : (t.photos || [])).slice(0, 3);
    const imgs = [];
    for (const id of ids){
      const data = await DT.photos.get(id);
      if (data){ const img = await load(data); if (img) imgs.push(img); }
    }

    const px = 72, py = 72, pw = W - 144, ph = 560;
    if (imgs.length === 1) cover(c, imgs[0], px, py, pw, ph);
    else if (imgs.length === 2){
      cover(c, imgs[0], px, py, pw, ph * 0.62 - 8);
      cover(c, imgs[1], px, py + ph * 0.62 + 8, pw, ph * 0.38 - 8);
    } else if (imgs.length >= 3){
      const lw = pw * 0.62 - 8;
      cover(c, imgs[0], px, py, lw, ph);
      cover(c, imgs[1], px + lw + 16, py, pw - lw - 16, ph / 2 - 8);
      cover(c, imgs[2], px + lw + 16, py + ph / 2 + 8, pw - lw - 16, ph / 2 - 8);
    } else {
      const g = c.createLinearGradient(px, py, px + pw, py + ph);
      g.addColorStop(0, "#12B8B0"); g.addColorStop(1, "#43B97F");
      c.fillStyle = g; round(c, px, py, pw, ph, 24); c.fill();
      c.textAlign = "center"; c.font = "180px " + BODY;
      c.fillText(t.flag || "🧳", W / 2, py + ph / 2 + 60);
      c.textAlign = "left";
    }

    c.fillStyle = TURQ; c.font = "700 26px " + BODY;
    c.fillText("A TRIP I TOOK", 72, 700);

    c.fillStyle = NAVY; c.font = "800 76px " + DISPLAY;
    c.fillText((t.flag ? t.flag + " " : "") + (t.name || "Somewhere good"), 72, 786);

    const bits = [];
    if (t.start){
      const d = new Date(t.start);
      if (!isNaN(d)) bits.push(d.toLocaleDateString("en-GB", { month: "long", year: "numeric" }));
    }
    if (t.days) bits.push(t.days + (t.days === 1 ? " day" : " days"));
    if ((t.pages || []).length) bits.push(t.pages.length + (t.pages.length === 1 ? " page" : " pages") + " written");
    c.fillStyle = "#5E7488"; c.font = "600 30px " + BODY;
    c.fillText(bits.join("  ·  "), 72, 836);

    const note = (t.notes || "").trim() ||
      ((t.pages || []).map(p => p.text).filter(Boolean)[0] || "").trim();
    if (note){
      c.fillStyle = NAVY;
      c.font = "56px " + HAND;
      wrap(c, note, 72, 930, W - 144, 62, 4);
    }

    footer(c, "Where next? →");
    return cv;
  }

  /* ---- getting them out ------------------------------------------------- */
  function blob(cv){ return new Promise(res => cv.toBlob(res, "image/png")); }

  async function download(cv, name){
    const b = await blob(cv);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = (name || "dart-traveler.png").replace(/[^\w.\-]+/g, "-");
    a.click();
    DT.ui.toast("Image saved");
  }

  async function share(cv, text){
    const b = await blob(cv);
    const file = new File([b], "dart-traveler.png", { type: "image/png" });
    const payload = text + " " + DT.LINK;
    if (navigator.canShare && navigator.canShare({ files: [file] })){
      try { await navigator.share({ files: [file], text: payload }); return; } catch (e){ return; }
    }
    if (navigator.share){
      try { await navigator.share({ text: payload }); return; } catch (e){ return; }
    }
    download(cv, "dart-traveler.png");
  }

  /* ---- the sheet -------------------------------------------------------- */
  async function open(){
    const cv = await render();
    DT.ui.sheet.open({
      title: "Places I've been",
      sub: "Send it. Watch someone else start their own map.",
      body: '<img src="' + cv.toDataURL("image/png") + '" alt="A map of every country visited" ' +
        'style="width:100%;border-radius:18px;border:1px solid var(--line);box-shadow:var(--shadow-sm)">' +
        '<p class="note">Countries come from Your journey — mark more there and the card fills up.</p>',
      foot: '<div class="btn-row"><button class="btn" id="cardSave">⬇️ Save image</button>' +
            '<button class="btn primary" id="cardShare">↗️ Share</button></div>',
      mount(body, foot){
        foot.querySelector("#cardSave").onclick = () => download(cv, "places-ive-been.png");
        foot.querySelector("#cardShare").onclick = () => share(cv,
          "I've been to " + DT.state.visited.length + " countries. Where has the dart sent you?");
      }
    });
  }

  return { render, tripCard, open, download, share };
})();

