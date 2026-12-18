/* ===========================================================================
   36 — THE STAGE. A second canvas above the map for everything physical: the
   board you aim at, the dart in your hand, its trail, the bits that fly off on
   impact. It only runs while something is moving, so it costs nothing at rest.
   =========================================================================== */
DT.stage = (function(){
  let cv, c, W = 0, H = 0, raf = 0, last = 0;
  let aim = null, darts = [], bits = [], rays = null;
  const reduce = () => DT.map.reduce;

  function bind(){
    cv = document.getElementById("fx"); c = cv.getContext("2d");
    fit(); window.addEventListener("resize", fit);
  }
  function fit(){
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function wake(){ if (!raf){ last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now){
    const dt = Math.min(60, now - last) / 1000 * DT.rate; last = now;
    c.clearRect(0, 0, W, H);
    if (rays) drawRays(now, dt);
    if (aim) drawAim(now);
    drawBits(dt);
    darts.forEach(d => drawOne(d, now, dt));
    if (aim || darts.length || bits.length || rays) raf = requestAnimationFrame(frame);
    else { raf = 0; c.clearRect(0, 0, W, H); }
  }

  /* ---- the dart, drawn --------------------------------------------------- */
  /* Tip at the origin, body behind it, pointing along +x. `roll` turns it about
     its own axis: the two pairs of fins trade places as it spins. */
  function dart(ctx, x, y, angle, len, roll, k){
    k = k || DT.game.skin();
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    const L = len, r = Math.abs(Math.cos(roll)), q = Math.abs(Math.sin(roll));
    if (k.shape === "plane"){
      const wing = L * (0.16 + 0.2 * r);
      ctx.lineJoin = "round";
      ctx.fillStyle = k.b;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.86, wing); ctx.lineTo(-L * 0.7, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = k.a;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.86, -wing); ctx.lineTo(-L * 0.7, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(16,42,67,.22)";
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.78, L * 0.09); ctx.lineTo(-L * 0.7, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(16,42,67,.7)"; ctx.lineWidth = Math.max(0.8, L * 0.008);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.86, wing); ctx.lineTo(-L * 0.7, 0); ctx.lineTo(-L * 0.86, -wing);
      ctx.closePath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.7, 0); ctx.stroke();
      ctx.restore(); return;
    }
    /* flights: the pair facing away first, then the pair facing you */
    const fin = (h, col, side) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-L * 0.64, 0); ctx.lineTo(-L * 0.76, side * h); ctx.lineTo(-L * 0.97, side * h);
      ctx.lineTo(-L * 1.0, side * h * 0.72); ctx.lineTo(-L * 0.93, 0); ctx.closePath(); ctx.fill();
      if (k.stripes){
        ctx.save(); ctx.clip();
        ctx.fillStyle = k.id === "post" ? (side > 0 ? "#1F4E79" : "#FF6B5F") : k.b;
        for (let i = 0; i < 3; i++){
          const x0 = -L * (0.70 + i * 0.11);
          ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x0 - L * 0.05, 0);
          ctx.lineTo(x0 - L * 0.12, side * h); ctx.lineTo(x0 - L * 0.07, side * h); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }
      if (L > 60){ ctx.strokeStyle = "rgba(16,42,67,.28)"; ctx.lineWidth = 1; ctx.stroke(); }
    };
    const span = L * 0.17;
    fin(span * q, k.b, 1); fin(span * q, k.b, -1);
    fin(span * r, k.a, 1); fin(span * r, k.stripes ? k.a : k.b === "#FFFFFF" ? k.a : k.a, -1);
    /* shaft */
    ctx.strokeStyle = k.barrel; ctx.lineCap = "round"; ctx.lineWidth = Math.max(1, L * 0.022);
    ctx.beginPath(); ctx.moveTo(-L * 0.5, 0); ctx.lineTo(-L * 0.92, 0); ctx.stroke();
    /* barrel, lit from above */
    const bw = L * 0.032, g = ctx.createLinearGradient(0, -bw, 0, bw);
    g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.35, k.barrel); g.addColorStop(1, k.barrel);
    ctx.fillStyle = k.barrel;
    const body = () => { ctx.beginPath(); ctx.moveTo(-L * 0.17, -bw * 0.5); ctx.lineTo(-L * 0.23, -bw); ctx.lineTo(-L * 0.48, -bw);
      ctx.lineTo(-L * 0.53, -bw * 0.5); ctx.lineTo(-L * 0.53, bw * 0.5); ctx.lineTo(-L * 0.48, bw); ctx.lineTo(-L * 0.23, bw);
      ctx.lineTo(-L * 0.17, bw * 0.5); ctx.closePath(); };
    body(); ctx.fill(); ctx.globalAlpha = 0.55; ctx.fillStyle = g; body(); ctx.fill(); ctx.globalAlpha = 1;
    if (L > 70){
      ctx.strokeStyle = "rgba(255,255,255,.3)"; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++){ const x0 = -L * (0.28 + i * 0.032); ctx.beginPath(); ctx.moveTo(x0, -bw); ctx.lineTo(x0, bw); ctx.stroke(); }
    }
    /* the point */
    ctx.fillStyle = "#8FA3B3";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-L * 0.18, -L * 0.009 - 0.5); ctx.lineTo(-L * 0.18, L * 0.009 + 0.5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ---- aiming ------------------------------------------------------------ */
  /* A compass rose that happens to be a dartboard. */
  function board(x, y, R, alpha, hot){
    c.save(); c.globalAlpha = alpha; c.translate(x, y);
    c.shadowColor = "rgba(16,42,67,.35)"; c.shadowBlur = 24; c.shadowOffsetY = 8;
    c.fillStyle = "rgba(255,249,240,.94)"; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetY = 0;
    for (let i = 0; i < 16; i++){
      const a = i * Math.PI / 8 - Math.PI / 16;
      c.fillStyle = i % 2 ? "rgba(18,184,176,.13)" : "rgba(255,200,87,.13)";
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, a, a + Math.PI / 8); c.closePath(); c.fill();
    }
    /* compass points */
    for (let i = 0; i < 8; i++){
      const a = i * Math.PI / 4, far = i % 2 ? R * 0.7 : R * 0.94, w = R * (i % 2 ? 0.1 : 0.13);
      for (const s of [1, -1]){
        c.fillStyle = s > 0 ? "rgba(16,42,67,.2)" : "rgba(16,42,67,.09)";
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * far, Math.sin(a) * far);
        c.lineTo(Math.cos(a + s * 0.5) * w * 1.6, Math.sin(a + s * 0.5) * w * 1.6); c.closePath(); c.fill();
      }
    }
    c.strokeStyle = "#102A43"; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
    c.strokeStyle = "#12B8B0"; c.lineWidth = hot === "sharp" ? 5 : 3; c.beginPath(); c.arc(0, 0, R * ZONE.sharp, 0, 7); c.stroke();
    c.fillStyle = hot === "bull" ? "#FFC857" : "#FF6B5F"; c.beginPath(); c.arc(0, 0, R * ZONE.bull, 0, 7); c.fill();
    c.strokeStyle = "#FFFFFF"; c.lineWidth = 2.5; c.stroke();
    c.fillStyle = "#102A43"; c.font = "800 13px 'Bricolage Grotesque', system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]].forEach(p => c.fillText(p[0], p[1] * (R + 15), p[2] * (R + 15)));
    c.restore();
  }
  const ZONE = { bull: 0.18, sharp: 0.52, good: 1 };
  const spot = () => ({ x: W / 2, y: Math.round(H * 0.40), R: Math.min(112, W * 0.29, H * 0.15) });
  const hand = () => ({ x: W / 2, y: Math.min(H * 0.40 + spot().R + 250, H - 40) });

  function drawAim(now){
    const s = spot(), a = aim;
    const m = a.at();
    board(s.x, s.y, s.R * a.grow, a.alpha, a.hot);
    if (a.alpha <= 0.02) return;
    const x = s.x + m.x * s.R, y = s.y + m.y * s.R;
    c.save(); c.globalAlpha = a.alpha;
    if (!a.stuck){
      /* the wobble ring shows how steady your hand is */
      c.strokeStyle = "rgba(255,107,95,.35)"; c.lineWidth = 2;
      c.beginPath(); c.arc(x, y, 15 + m.shake * 26, 0, 7); c.stroke();
      c.strokeStyle = "#FF6B5F"; c.lineWidth = 3;
      c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke();
      c.lineWidth = 2; c.beginPath();
      c.moveTo(x - 19, y); c.lineTo(x - 6, y); c.moveTo(x + 6, y); c.lineTo(x + 19, y);
      c.moveTo(x, y - 19); c.lineTo(x, y - 6); c.moveTo(x, y + 6); c.lineTo(x, y + 19); c.stroke();
    } else {
      c.fillStyle = "#102A43"; c.beginPath(); c.arc(x, y, 4.5, 0, 7); c.fill();
      c.strokeStyle = "#fff"; c.lineWidth = 2; c.stroke();
    }
    c.restore();
    if (!a.stuck){
      const h = hand(), pull = a.pull || 0;
      const len = Math.min(230, H * 0.27);
      const hx = h.x + m.x * 26, tipY = h.y - len + pull * 26;
      dart(c, hx, tipY, Math.atan2(y - h.y, x - hx), len, 0.5 + Math.sin(now / 900) * 0.12);
    }
  }

  /* ---- flight ------------------------------------------------------------ */
  function drawOne(d, now, dt){
    if (d.follow){                                  /* stuck in the map, quivering */
      const p = DT.mapPx(d.follow.lon, d.follow.lat);
      d.age += dt; d.x = p[0]; d.y = p[1];
      const q = Math.exp(-d.age * 5) * Math.sin(d.age * 42) * 0.16;
      c.save(); c.globalAlpha = d.alpha;
      c.fillStyle = "rgba(16,42,67,.22)"; c.beginPath(); c.ellipse(d.x + 10, d.y + 3, 14, 4, 0.2, 0, 7); c.fill();
      dart(c, d.x, d.y, -Math.PI / 2 - 0.42 + q, d.len, 0.6, d.skin);
      c.restore(); return;
    }
    drawTrail(d);
    c.save(); c.globalAlpha = d.alpha;
    dart(c, d.x, d.y, d.a, d.len, d.roll, d.skin);
    c.restore();
  }
  function drawTrail(d){
    const t = d.trail, kind = d.skin.trail; if (t.length < 2) return;
    c.lineCap = "round";
    const col = d.tint || d.skin.a;
    if (kind === "dots"){
      c.fillStyle = "rgba(16,42,67,.45)";
      for (let i = 0; i < t.length; i += 4){ c.globalAlpha = i / t.length; c.beginPath(); c.arc(t[i][0], t[i][1], 2.6, 0, 7); c.fill(); }
      c.globalAlpha = 1;
    } else {
      const bands = kind === "ribbon" ? [["#43B97F", -6], ["#12B8B0", 0], ["#8E7CE8", 6]] : [[col, 0]];
      bands.forEach(b => {
        for (let i = 1; i < t.length; i++){
          const f = i / t.length;
          c.globalAlpha = f * (kind === "fire" ? 0.8 : 0.55);
          c.strokeStyle = b[0]; c.lineWidth = 1 + f * (kind === "fire" ? 13 : 6) * Math.min(1, t[i][2] / 90 + 0.25);
          c.beginPath(); c.moveTo(t[i-1][0] + b[1], t[i-1][1]); c.lineTo(t[i][0] + b[1], t[i][1]); c.stroke();
        }
      });
      c.globalAlpha = 1;
    }
    if (!reduce() && bits.length < 160 && Math.random() < 0.7){
      const p = t[0 | Math.random() * t.length];
      if (kind === "bubbles") bits.push({ x: p[0], y: p[1], vx: (Math.random() - .5) * 30, vy: -20 - Math.random() * 30, r: 2 + Math.random() * 4, life: 0.7, max: 0.7, kind: "ring", col: "#12B8B0" });
      if (kind === "sparkle") bits.push({ x: p[0], y: p[1], vx: (Math.random() - .5) * 50, vy: (Math.random() - .5) * 50, r: 3 + Math.random() * 4, life: 0.6, max: 0.6, kind: "star", col: "#FFC857" });
      if (kind === "feathers") bits.push({ x: p[0], y: p[1], vx: (Math.random() - .5) * 60, vy: 20 + Math.random() * 50, r: 5, life: 0.9, max: 0.9, kind: "chip", col: DT.pick(["#FFC857", "#FF6B5F", "#12B8B0", "#43B97F"]), g: 60, spin: Math.random() * 6 });
      if (kind === "fire") bits.push({ x: p[0], y: p[1], vx: (Math.random() - .5) * 40, vy: 30 + Math.random() * 30, r: 2 + Math.random() * 3, life: 0.5, max: 0.5, kind: "dot", col: DT.pick(["#FFC857", "#FF9A4D", "#FF6B5F"]) });
    }
  }

  /* ---- bits -------------------------------------------------------------- */
  function drawBits(dt){
    for (let i = bits.length - 1; i >= 0; i--){
      const b = bits[i]; b.life -= dt;
      if (b.life <= 0){ bits.splice(i, 1); continue; }
      b.vy += (b.g || 0) * dt; b.vx *= 1 - dt * (b.drag || 0.6); b.x += b.vx * dt; b.y += b.vy * dt; b.rot = (b.rot || 0) + (b.spin || 0) * dt;
      c.save(); c.globalAlpha = Math.min(1, b.life / b.max * 1.6); c.translate(b.x, b.y); c.rotate(b.rot);
      c.fillStyle = b.col;
      if (b.kind === "chip") c.fillRect(-b.r * 0.5, -b.r * 0.9, b.r, b.r * 1.8 * Math.abs(Math.cos(b.rot * 1.7)) + 1);
      else if (b.kind === "star"){ c.beginPath(); for (let s = 0; s < 8; s++){ const rr = s % 2 ? b.r * 0.35 : b.r; c.lineTo(Math.cos(s * Math.PI / 4) * rr, Math.sin(s * Math.PI / 4) * rr); } c.closePath(); c.fill(); }
      else if (b.kind === "ring"){ c.strokeStyle = b.col; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.stroke(); }
      else { c.beginPath(); c.arc(0, 0, b.r, 0, 7); c.fill(); }
      c.restore();
    }
  }
  function burst(x, y, tier){
    if (reduce()) return;
    const n = [22, 30, 46, 90][tier], cols = [["#12B8B0", "#FFFFFF", "#DCEDEA"], ["#43B97F", "#12B8B0", "#FFFFFF"],
      ["#FF6B5F", "#FFC857", "#FFFFFF"], ["#FFC857", "#FF6B5F", "#12B8B0", "#FFFFFF"]][tier];
    for (let i = 0; i < n; i++){
      const a = Math.random() * Math.PI * 2, v = 110 + Math.random() * (190 + tier * 90);
      const life = 0.7 + Math.random() * (0.5 + tier * 0.3);
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, g: 340, drag: 1.1, r: 4 + Math.random() * 6, life, max: life,
                  kind: Math.random() < 0.65 ? "chip" : tier > 1 ? "star" : "dot", col: DT.pick(cols), spin: (Math.random() - .5) * 14 });
    }
    wake();
  }
  function confetti(n){
    if (reduce()) return;
    for (let i = 0; i < (n || 90); i++){
      const life = 2 + Math.random() * 1.4;
      bits.push({ x: Math.random() * W, y: -20 - Math.random() * H * 0.4, vx: (Math.random() - .5) * 60, vy: 120 + Math.random() * 150, g: 60, drag: 0.1,
                  r: 5 + Math.random() * 6, life, max: life, kind: "chip", col: DT.pick(["#12B8B0", "#FF6B5F", "#FFC857", "#43B97F"]), spin: (Math.random() - .5) * 10 });
    }
    wake();
  }
  function drawRays(now){
    const p = DT.mapPx(rays.lon, rays.lat);
    c.save(); c.translate(p[0], p[1]); c.rotate(now / 5200); c.globalAlpha = rays.alpha;
    for (let i = 0; i < 14; i++){
      c.rotate(Math.PI * 2 / 14);
      const g = c.createLinearGradient(0, 0, H * 0.8, 0);
      g.addColorStop(0, rays.col); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.beginPath(); c.moveTo(0, 0); c.lineTo(H * 0.8, -H * 0.06); c.lineTo(H * 0.8, H * 0.06); c.closePath(); c.fill();
    }
    c.restore();
  }

  /* shake the whole map, briefly, like someone hit the table */
  function shake(px, ms){
    if (reduce()) return;
    const el = document.getElementById("stage");
    DT.tween(ms || 320, k => {
      const f = (1 - k) * (1 - k) * px;
      el.style.transform = k < 1 ? "translate(" + (Math.random() - .5) * 2 * f + "px," + (Math.random() - .5) * 2 * f + "px) scale(" + (1 + f / 900) + ")" : "";
    });
  }

  return {
    bind, dart, spot, hand, ZONE, burst, confetti, shake, wake,
    aimOn(a){ aim = a; wake(); }, aimOff(){ aim = null; },
    rays(node, col){ rays = node ? { lat: node.lat, lon: node.lon, col, alpha: 0.5 } : null; if (node) wake(); },

    /* the dart leaves your hand. `to()` is asked for the landing point every
       frame, because the world is still turning underneath. */
    fly(o){
      const k = o.skin || DT.game.skin(), h = o.from || hand(), len0 = o.len || Math.min(230, H * 0.27), len1 = o.small || 62;
      const d = { x: h.x, y: h.y - len0, a: -Math.PI / 2, len: len0, roll: 0.5, alpha: 1, trail: [], skin: k, tint: null };
      darts.push(d); wake();
      const bend = o.bend || 0, start = { x: d.x, y: d.y };
      let told = false;
      return DT.tween(reduce() ? 420 : o.ms, t => {
        const p = o.to();
        /* drawn back, thrown, a long glide, then the plunge */
        const e = t < 0.06 ? -0.05 * Math.sin(t / 0.06 * Math.PI)
          : t < 0.8 ? 0.7 * (1 - Math.pow(1 - (t - 0.06) / 0.74, 2.2))
          : 0.7 + 0.3 * Math.pow((t - 0.8) / 0.2, 2);
        const x = start.x + (p[0] - start.x) * e + Math.sin(Math.PI * Math.max(0, e)) * bend;
        const y = start.y + (p[1] - start.y) * e - Math.sin(Math.PI * Math.max(0, e)) * H * 0.07;
        const vx = x - d.x, vy = y - d.y;
        if (t > 0.07 && Math.hypot(vx, vy) > 0.6){
          let da = Math.atan2(vy, vx) - d.a; da = Math.atan2(Math.sin(da), Math.cos(da));
          d.a += da * 0.22;
        }
        if (t > 0.8) d.a += ((-Math.PI / 2 - 0.42) - d.a) * (t - 0.8) * 1.2;
        d.x = x; d.y = y; d.roll += 0.26 * DT.rate;
        d.len = len0 + (len1 * 1.5 - len0) * Math.pow(Math.max(0, Math.min(1, (t - 0.04) / 0.76)), 0.6);
        if (t > 0.8) d.len = len1 * 1.5 + (len1 - len1 * 1.5) * ((t - 0.8) / 0.2);
        if (t > 0.12) d.trail.push([x - Math.cos(d.a) * d.len * 0.8, y - Math.sin(d.a) * d.len * 0.8, d.len]);
        if (d.trail.length > 26) d.trail.shift();
        if (!told && o.tell && t > 0.6){ told = true; d.tint = o.tell; }
        if (o.tick) o.tick(t);
      }).then(() => d);
    },
    stick(d, node){ d.follow = { lat: node.lat, lon: node.lon }; d.age = 0; d.trail = []; wake(); },
    fade(d, ms){ return DT.tween(ms || 300, k => { d.alpha = 1 - k; }).then(() => { darts = darts.filter(x => x !== d); }); },
    clear(){ darts = []; aim = null; rays = null; }
  };
})();

