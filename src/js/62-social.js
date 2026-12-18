/* ===========================================================================
   62 — PLAYING TOGETHER, WITHOUT A SERVER. Two things travel by link:

   The mystery dart. Every day the dart lands somewhere overnight. Everyone who
   opens the app that day gets the same country, worked out from the date, so
   friends can compare without an account. Six guesses.

   Challenges. Throw, then send the score as a link. Whoever opens it gets one
   dart to beat it, and a link to send back. All of it lives in the address.
   =========================================================================== */
DT.social = (function(){
  const S = () => DT.state;
  const DAY0 = DT.dayNumber("2026-12-18");
  const BASE = () => location.origin && location.origin !== "null"
    ? location.origin + location.pathname : DT.LINK + "/";

  /* ---- the mystery --------------------------------------------------------- */
  /* Small dots in the ocean are no fun as a silhouette, and a war zone is no
     fun as a destination, so the pool is everywhere the shape says something. */
  const SKIP = "MV MH CC CX TK VG KI TV NR PN NU WF MP FM AS AI BL MF SX".split(" ");
  function pool(){
    return DT.countries.filter(n => DT.SHAPES[n.id] && n.tags.indexOf("risk") === -1 && SKIP.indexOf(n.id) === -1)
      .sort((a, b) => a.id < b.id ? -1 : 1);
  }
  function puzzle(key){
    key = key || DT.dayKey();
    const P = pool(), day = DT.dayNumber(key);
    /* shuffle once with a fixed seed, then walk through it a day at a time,
       so nothing repeats until every country has had its day */
    const r = DT.rng(2026), order = P.map(n => [r(), n]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const i = ((day - DAY0) % order.length + order.length) % order.length;
    return { key, no: day - DAY0 + 1, node: order[i] };
  }
  function today(){
    const p = puzzle();
    const m = S().mystery || (S().mystery = { played: 0, wins: 0, run: 0, best: 0, last: null });
    if (m.key !== p.key){
      /* a missed day ends a mystery streak; only the play streak forgives */
      if (m.last && DT.dayNumber(p.key) - DT.dayNumber(m.last) > 1) m.run = 0;
      m.key = p.key; m.guesses = []; m.done = false; m.won = false;
    }
    return Object.assign(p, { m });
  }
  function bearing(a, b){
    const r = Math.PI / 180, y = Math.sin((b.lon - a.lon) * r) * Math.cos(b.lat * r);
    const x = Math.cos(a.lat * r) * Math.sin(b.lat * r) - Math.sin(a.lat * r) * Math.cos(b.lat * r) * Math.cos((b.lon - a.lon) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  const ARROWS = ["⬆️", "↗️", "➡️", "↘️", "⬇️", "↙️", "⬅️", "↖️"];
  function judge(guess, answer){
    const km = Math.round(DT.km(guess.lat, guess.lon, answer.lat, answer.lon));
    const near = Math.max(0, Math.round(100 - km / 200));
    return { km, near, arrow: guess.id === answer.id ? "🎯" : ARROWS[Math.round(bearing(guess, answer) / 45) % 8],
             square: guess.id === answer.id ? "🟩" : near > 80 ? "🟨" : near > 50 ? "🟧" : "🟥" };
  }
  const CLUES = [
    null,
    a => "It's in " + DT.CONT_NAME[a.cont] + ".",
    a => "July is about " + a.jul + "°C there, January about " + a.jan + "°C.",
    a => "“" + a.why + "”",
    a => "It starts with " + a.name[0] + " and has " + a.name.replace(/[^A-Za-zÀ-ÿ]/g, "").length + " letters.",
    a => "Last chance. Known for: " + a.tags.slice(0, 3).map(t => DT.ui.label(DT.TAGS, t).toLowerCase()).join(", ") + "."
  ];
  const TRIES = 6;

  function open(){
    const p = today(), m = p.m, a = p.node, z = DT.SHAPE_SIZE;
    DT.ui.sheet.open({
      title: "Mystery dart #" + p.no,
      sub: m.done ? (m.won ? "Solved — come back tomorrow for the next one." : "Not this time. A new one lands at midnight.")
                  : "The dart landed somewhere overnight. Same place for everyone today.",
      body:
        '<div class="myst-shape' + (m.done ? " done" : "") + '"><svg viewBox="-4 -4 ' + (z + 8) + ' ' + (z + 8) + '">' +
          '<path d="' + DT.shapePath(a.id) + '"/></svg>' +
          (m.done ? '<b>' + DT.game.flag(a) + ' ' + DT.esc(a.name) + '</b>' : '<b>?</b>') + '</div>' +
        '<div id="mClue"></div><div id="mRows" class="myst-rows"></div>' +
        (m.done ? "" :
          '<div class="myst-in"><input id="mIn" class="field" placeholder="Type a country" autocomplete="off" ' +
          'autocapitalize="words" spellcheck="false"><div id="mList" class="myst-list"></div></div>') +
        '<div class="myst-stats"><span><b>' + m.played + '</b> played</span><span><b>' +
          (m.played ? Math.round(m.wins / m.played * 100) : 0) + '%</b> solved</span><span><b>' +
          m.run + '</b> in a row</span></div>',
      foot: m.done
        ? '<div class="btn-row"><button class="btn" id="mShare">↗️ Share</button>' +
          '<button class="btn primary" id="mGo">' + (m.won && a.kids.length ? "🎯 Throw into " : "📍 See ") + DT.esc(a.name) + '</button></div>'
        : '<p class="note" style="margin:0;text-align:center">' + (TRIES - m.guesses.length) + ' guesses left · arrows point towards it</p>',
      mount(body, foot){
        function rows(){
          body.querySelector("#mRows").innerHTML = m.guesses.map(id => {
            const g = DT.byId[id], j = judge(g, a);
            return '<div class="myst-row ' + (id === a.id ? "hit" : "") + '"><span>' + DT.game.flag(g) + ' ' + DT.esc(g.name) + '</span>' +
              '<i>' + (id === a.id ? "" : j.km.toLocaleString("en-GB") + " km") + '</i><b>' + j.arrow + '</b><u style="--n:' + j.near + '%">' + j.near + '%</u></div>';
          }).join("");
          const wrong = m.guesses.filter(id => id !== a.id).length;
          const clue = m.done ? "" : CLUES[Math.min(wrong, CLUES.length - 1)];
          body.querySelector("#mClue").innerHTML = clue ? '<div class="why"><b>Clue ' + wrong + '</b><p>' + DT.esc(clue(a)) + '</p></div>' : "";
        }
        rows();
        if (!m.done){
          const input = body.querySelector("#mIn"), list = body.querySelector("#mList");
          const names = DT.countries.slice().sort((x, y) => x.name.localeCompare(y.name));
          const fold = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          function paint(){
            const q = fold(input.value.trim());
            const hits = q ? names.filter(n => fold(n.name).indexOf(q) !== -1 && m.guesses.indexOf(n.id) === -1)
              .sort((x, y) => (fold(x.name).indexOf(q) === 0 ? 0 : 1) - (fold(y.name).indexOf(q) === 0 ? 0 : 1)).slice(0, 6) : [];
            list.innerHTML = hits.map(n => '<button data-g="' + n.id + '">' + DT.game.flag(n) + ' ' + DT.esc(n.name) + '</button>').join("");
            list.querySelectorAll("[data-g]").forEach(b => b.onclick = () => guess(b.dataset.g));
          }
          input.oninput = paint;
          input.onkeydown = e => { if (e.key === "Enter"){ const b = list.querySelector("[data-g]"); if (b) guess(b.dataset.g); } };
          function guess(id){
            if (m.done || m.guesses.indexOf(id) !== -1) return;
            m.guesses.push(id); DT.fx.tap();
            const won = id === a.id;
            if (won || m.guesses.length >= TRIES) finish(won);
            else { DT.save(); input.value = ""; paint(); rows(); DT.fx.buzz(20);
              foot.querySelector(".note").textContent = (TRIES - m.guesses.length) + " guesses left · arrows point towards it"; }
          }
        }
        if (m.done){
          foot.querySelector("#mShare").onclick = () => share(p);
          foot.querySelector("#mGo").onclick = () => {
            DT.ui.sheet.close();
            setTimeout(() => {
              if (m.won && a.kids.length) DT.modes.narrow(DT.score(a));
              else { DT.ui.go("home"); DT.ui.showResult(DT.score(a), { badge: "today's mystery" });
                     DT.map.focus(a.lat, a.lon, DT.map.zoomFor(0), 0.2, 800); }
            }, 280);
          };
        }
      }
    });
  }

  function finish(won){
    const p = today(), m = p.m;
    m.done = true; m.won = won; m.played++; m.last = p.key;
    if (won){ m.wins++; m.run++; m.best = Math.max(m.best, m.run); }
    DT.save(true);
    DT.ui.sheet.close();
    if (won){
      const pts = 120 - 15 * (m.guesses.length - 1);
      const isNew = !S().stamps[p.node.id];
      if (isNew) S().stamps[p.node.id] = { n: 1, at: DT.dayKey(), best: 0 };
      const ev = DT.game.event("mystery", {});
      const g = DT.game.grant(pts + (isNew ? 20 : 0));
      DT.stage.confetti(110); DT.fx.fanfare();
      DT.ui.toast("🕵️ Solved in " + m.guesses.length + " · +" + (pts + (isNew ? 20 : 0)) + " points" + (isNew ? " · new stamp" : ""));
      ev.done.forEach(x => DT.ui.toast("✅ " + x.text + " · +" + DT.game.MISSION_PTS));
      if (ev.gold) DT.ui.toast("✨ All three missions — golden dart earned");
      if (g.levelUp) setTimeout(() => DT.ui.party(g), 600);
    } else DT.ui.toast("It was " + p.node.name + ". Tomorrow's is already waiting.");
    DT.ui.renderHome();
    setTimeout(open, 450);
  }

  function share(p){
    p = p || today();
    const m = p.m, a = p.node;
    const line = m.guesses.map(id => judge(DT.byId[id], a).square).join("");
    const text = "🕵️ Dart Traveler mystery #" + p.no + "  " + (m.won ? m.guesses.length : "X") + "/" + TRIES + "\n" + line +
      "\nCan you find it? " + BASE() + "#mystery";
    send(text);
  }

  /* ---- challenges ---------------------------------------------------------- */
  const b64 = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const unb64 = s => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))));

  function link(res){
    const o = { v: 1, n: (S().nick || "A friend").slice(0, 20), i: res.node.id, p: res.game.points, a: res.aim, m: res.match };
    if (res.vs) o.r = { n: res.vs.name, p: res.vs.theirs };
    return BASE() + "#vs=" + b64(JSON.stringify(o));
  }
  function read(hash){
    const m = /#vs=([A-Za-z0-9_-]+)/.exec(hash || "");
    if (!m) return null;
    try {
      const o = JSON.parse(unb64(m[1]));
      if (!o || !DT.byId[o.i] || !(o.p > 0) || o.p > 400) return null;
      return { name: String(o.n || "A friend").slice(0, 20), id: o.i, points: Math.round(o.p), aim: DT.game.AIM[o.a] ? o.a : "good",
               match: Math.round(o.m || 0), reply: o.r && o.r.p ? { name: String(o.r.n).slice(0, 20), points: Math.round(o.r.p) } : null };
    } catch (e){ return null; }
  }

  function challenge(res){
    if (!res.game){ DT.ui.toast("Throw a dart first, then send the score"); return; }
    DT.ui.sheet.open({
      title: "Challenge a friend",
      sub: "They get one dart to beat " + res.game.points + " points. No app needed — the link is the game.",
      body: '<label class="fld"><span>Your name, so they know who to beat</span>' +
        '<input id="vsNick" class="field" maxlength="20" value="' + DT.esc(S().nick || "") + '" placeholder="Your first name"></label>' +
        '<div class="card"><h3>' + DT.game.flag(res.node) + ' ' + DT.esc(res.node.name) + '</h3>' +
        '<p>' + res.game.points + ' points · ' + DT.game.AIM[res.aim].name.replace("!", "") + ' · ' + res.match + '% match</p></div>',
      foot: '<button class="btn primary" id="vsSend">⚔️ Send the challenge</button>',
      mount(body, foot){
        foot.querySelector("#vsSend").onclick = () => {
          S().nick = body.querySelector("#vsNick").value.trim().slice(0, 20); DT.save(true);
          const who = S().nick || "Someone";
          send(who + " threw a dart and scored " + res.game.points + " points in " + res.node.name + ". You get one dart to beat it 🎯 " + link(res));
          DT.ui.sheet.close();
        };
      }
    });
  }

  /* someone opened a challenge link */
  function incoming(c){
    const n = DT.byId[c.id];
    if (c.reply){
      const theyWon = c.points > c.reply.points, tie = c.points === c.reply.points;
      DT.ui.sheet.open({
        title: tie ? "Dead heat with " + c.name : theyWon ? c.name + " beat your score" : "You're still ahead",
        sub: c.name + " scored " + c.points + " in " + n.name + ". You had " + c.reply.points + ".",
        body: '<div class="vs-board"><div class="' + (theyWon ? "lose" : "") + '"><b>' + c.reply.points + '</b><span>You</span></div><i>vs</i>' +
          '<div class="' + (theyWon || tie ? "" : "lose") + '"><b>' + c.points + '</b><span>' + DT.esc(c.name) + '</span></div></div>',
        foot: '<button class="btn primary" id="vsAgain">🎯 ' + (theyWon || tie ? "Throw again to win it back" : "Throw again anyway") + '</button>',
        mount(b, f){ f.querySelector("#vsAgain").onclick = () => { accept(c); }; }
      });
      return;
    }
    DT.ui.sheet.open({
      title: c.name + " challenges you",
      sub: "One dart. Beat " + c.points + " points.",
      body: '<div class="card"><h3>' + DT.game.flag(n) + ' ' + DT.esc(n.name) + '</h3><p>' +
        DT.esc(c.name) + ' landed here with a ' + DT.game.AIM[c.aim].name.replace("!", "").toLowerCase() + ' and a ' + c.match + '% match.</p></div>' +
        '<div class="card"><h3>How points work</h3><p>Your match, plus up to 30 for a bullseye, plus up to 60 for landing ' +
        'somewhere rare, plus 20 for a stamp you did not have. Hold the button to steady your hand, let go to throw.</p></div>',
      foot: '<button class="btn primary" id="vsGo">⚔️ Take the challenge</button>',
      mount(b, f){ f.querySelector("#vsGo").onclick = () => accept(c); }
    });
  }
  function accept(c){
    S().vs = { name: c.name, points: c.points, id: c.id };
    DT.save(true); DT.ui.sheet.close(); DT.ui.go("home"); DT.ui.renderHome();
    DT.ui.toast("Hold the dart. " + c.points + " to beat.");
  }

  /* called on every landing: if a challenge is open, this throw answers it */
  function settle(res, g){
    const c = S().vs;
    if (!c) return null;
    S().vs = null;
    const win = g.points > c.points, diff = Math.abs(g.points - c.points);
    return { name: c.name, theirs: c.points, mine: g.points, win,
             line: win ? "You beat " + c.name + " by " + diff + "!" : diff === 0 ? "A dead heat with " + c.name + "." : c.name + " wins by " + diff + ". So close." };
  }

  async function send(text){
    if (navigator.share){ try { await navigator.share({ text }); return; } catch (e){ if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); DT.ui.toast("Copied — paste it in a chat"); }
    catch (e){
      DT.ui.sheet.open({ title: "Copy this", body: '<textarea class="field" rows="5" readonly>' + DT.esc(text) + '</textarea>' });
    }
  }

  /* links that open straight into something */
  function route(){
    const h = location.hash;
    let handled = false;
    const c = read(h);
    if (c){ setTimeout(() => incoming(c), 600); handled = true; }
    else if (/#mystery/.test(h)){ setTimeout(open, 600); handled = true; }
    if (handled && history.replaceState) history.replaceState(null, "", location.pathname + location.search);
    return handled;
  }

  return { today, puzzle, open, share, judge, challenge, link, read, incoming, settle, route, send, pool };
})();

