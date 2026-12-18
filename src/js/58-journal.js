/* ===========================================================================
   58 — THE JOURNAL. A diary rather than a database screen: today's page, one
   card per trip, a page for every day of that trip, photos, and a card you can
   send to someone. Every country you mark as visited turns up here on its own.
   =========================================================================== */
DT.journal = (function(){
  const S = () => DT.ui.sheet;

  /* ---- model ----------------------------------------------------------- */
  function uid(){ return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function normalise(t){
    t.id = t.id || uid();
    t.pages = t.pages || [];
    t.photos = t.photos || [];
    t.notes = t.notes || "";
    t.days = typeof t.days === "number" ? t.days : (t.pages.length || 1);
    return t;
  }

  /* Anywhere you have been is a trip, whether or not you wrote it down. */
  function syncVisited(){
    let added = 0;
    DT.state.visited.forEach(id => {
      const n = DT.byId[id];
      if (!n) return;
      if (DT.state.trips.some(t => t.country === id || t.id === id)) return;
      DT.state.trips.push(normalise({
        id: uid(), country: id, name: n.name, flag: n.flag,
        days: 0, travellers: DT.state.prefs.travellers, total: 0,
        month: null, added: new Date().toISOString().slice(0, 10),
        auto: true, notes: "", pages: [], photos: []
      }));
      added++;
    });
    DT.state.trips.forEach(normalise);
    if (added) DT.save(true);
    return added;
  }

  function trip(id){ return DT.state.trips.find(t => t.id === id); }

  /* A trip is upcoming while its start date is still ahead of today. Anything
     without a date, or already gone, belongs to the journal instead. */
  function daysUntil(t){
    if (!t.start) return null;
    const d = new Date(t.start + "T00:00:00");
    if (isNaN(d)) return null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return Math.round((d - today) / 86400000);
  }
  /* Strictly ahead of today. The morning a trip begins it moves into the
     journal, because from then on there is something to write about. */
  function isUpcoming(t){
    const n = daysUntil(t);
    return n != null && n > 0;
  }
  function upcoming(){
    return DT.state.trips.filter(isUpcoming).sort((a, b) => daysUntil(a) - daysUntil(b));
  }
  function past(){
    return DT.state.trips.filter(t => !isUpcoming(t));
  }
  function yearOf(t){
    const src = t.start || t.added;
    const y = src && +String(src).slice(0, 4);
    return y || null;
  }
  /* newest year first, undated last */
  function byYear(){
    const groups = new Map();
    past().forEach(t => {
      const y = yearOf(t) || 0;
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y).push(t);
    });
    return [...groups.entries()]
      .sort((a, b) => (b[0] || -1) - (a[0] || -1))
      .map(([year, list]) => ({ year: year || null, list }));
  }
  function dateLabel(iso){
    if (!iso) return "";
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }
  function todayKey(){ return new Date().toISOString().slice(0, 10); }

  /* ---- today's page ---------------------------------------------------- */
  function today(){
    const key = todayKey();
    let e = DT.state.journal.find(x => x.key === key);
    if (!e){
      e = { key, date: dateLabel(key), text: "", photos: [] };
      DT.state.journal.unshift(e);
    }
    e.photos = e.photos || [];
    return e;
  }

  /* ---- the screen ------------------------------------------------------ */
  function render(){
    syncVisited();
    const box = document.getElementById("journalBody");
    const e = today();

    box.innerHTML =
      '<div class="paper today">' +
        '<div class="paper-head"><b>Today</b><span>' + DT.esc(e.date) + '</span></div>' +
        '<textarea id="jToday" class="hand" rows="3" placeholder="What happened today?">' +
          DT.esc(e.text) + '</textarea>' +
        '<div class="photo-row" id="jTodayPhotos"></div>' +
        '<div class="btn-row" style="margin-top:12px">' +
          '<button class="btn sm" id="jTodayPhoto" style="flex:1">📷 Add photo</button>' +
          '<button class="btn sm primary" id="jTodaySave" style="flex:1">💾 Save page</button>' +
        '</div>' +
      '</div>' +

      '<div class="group-label" style="margin-top:26px">🧳 Where you\'ve been ' +
        '<span>' + past().length + '</span></div>' +
      (past().length
        ? byYear().map(g => {
            const key = "y" + (g.year || "undated");
            const open = DT.state.jOpenYear === key;
            return '<div class="year-box">' +
              '<button class="year-head" data-year="' + key + '">' +
                '<b>' + (g.year || "No date yet") + '</b>' +
                '<span>' + g.list.length + (g.list.length === 1 ? " trip" : " trips") + '</span>' +
                '<i>' + (open ? "▾" : "▸") + '</i></button>' +
              '<div class="year-body ' + (open ? "" : "hidden") + '">' +
              g.list.map(t =>
                '<button class="paper trip-card" data-trip="' + t.id + '">' +
                  '<img class="trip-cover" data-photo="' + (t.cover || "") + '" alt="">' +
                  '<div class="trip-body">' +
                    '<h4>' + t.flag + ' ' + DT.esc(t.name) + '</h4>' +
                    '<p>' + tripLine(t) + '</p>' +
                  '</div><span class="trip-go">›</span></button>').join("") +
              '</div></div>';
          }).join("")
        : '<div class="empty"><em>📖</em><p>Mark somewhere in Your journey, or finish a trip, and it will appear here.</p></div>') +

      '<button class="btn" style="margin-top:16px" id="jNew">➕ Add a trip by hand</button>' +
      '<p class="note">Photos and pages stay on this device. Nothing is uploaded.</p>';

    paintPhotoRow(document.getElementById("jTodayPhotos"), e.photos, id => {
      DT.toggle(e.photos, id); DT.save(true); render();
    });
    box.querySelectorAll(".trip-cover").forEach(img => {
      const id = img.dataset.photo;
      if (id) DT.photos.into(img, id); else img.classList.add("empty-cover");
    });

    document.getElementById("jToday").oninput = ev => { e.text = ev.target.value; };
    document.getElementById("jTodaySave").onclick = () => {
      e.text = document.getElementById("jToday").value;
      DT.save(true); DT.ui.toast("Today's page saved");
    };
    document.getElementById("jTodayPhoto").onclick = async () => {
      const ids = await DT.photos.pick(true);
      if (!ids.length) return;
      e.photos.push(...ids); DT.save(true); render();
    };
    box.querySelectorAll("[data-year]").forEach(b => b.onclick = () => {
      DT.state.jOpenYear = DT.state.jOpenYear === b.dataset.year ? null : b.dataset.year;
      DT.save(true); render(); DT.fx.tap();
    });
    box.querySelectorAll("[data-trip]").forEach(b =>
      b.onclick = () => openTrip(b.dataset.trip));
    document.getElementById("jNew").onclick = newTrip;
  }

  function tripLine(t){
    const bits = [];
    if (t.start) bits.push(dateLabel(t.start));
    if (t.days) bits.push(t.days + (t.days === 1 ? " day" : " days"));
    if (t.pages.length) bits.push(t.pages.length + (t.pages.length === 1 ? " day" : " days") + " written up");
    if (t.photos.length) bits.push(t.photos.length + " photo" + (t.photos.length === 1 ? "" : "s"));
    if (!bits.length) bits.push("Nothing written yet");
    return bits.join(" · ");
  }

  function paintPhotoRow(el, ids, onRemove){
    if (!el) return;
    el.innerHTML = ids.map(id =>
      '<span class="thumb"><img data-photo="' + id + '" alt="">' +
      (onRemove ? '<button class="thumb-x" data-rm="' + id + '">✕</button>' : '') + '</span>').join("");
    el.querySelectorAll("img[data-photo]").forEach(img => DT.photos.into(img, img.dataset.photo));
    if (onRemove) el.querySelectorAll("[data-rm]").forEach(b =>
      b.onclick = ev => { ev.stopPropagation(); onRemove(b.dataset.rm); });
  }

  /* ---- a trip ---------------------------------------------------------- */
  /* Started in the journal: a trip you have already taken. */
  function newTrip(){
    const t = normalise({ id: uid(), name: "", flag: "🧳", country: null, days: 3,
      travellers: DT.state.prefs.travellers, total: 0, month: null,
      added: todayKey(), start: todayKey(), notes: "", pages: [], photos: [], draft: true });
    DT.state.trips.unshift(t); DT.save(true);
    openTrip(t.id);
  }

  /* Started in Trips: something still ahead of you. */
  function newUpcoming(){
    const d = new Date(); d.setDate(d.getDate() + 14);
    const t = normalise({ id: uid(), name: "", flag: "🧳", country: null, days: 7,
      travellers: DT.state.prefs.travellers, total: 0, month: null,
      added: todayKey(), start: d.toISOString().slice(0, 10),
      notes: "", pages: [], photos: [], draft: true });
    DT.state.trips.unshift(t); DT.save(true);
    openTrip(t.id);
  }

  let leaving = false;      /* set when we close the sheet on purpose */

  function openTrip(id, tab){
    const t = trip(id);
    if (!t) return;
    t.valuables = t.valuables || [];
    DT.packing.build(t);
    const which = tab || "trip";

    S().open({
      title: t.name || "New trip",
      sub: DT.journal.isUpcoming(t) ? "Coming up " + untilLabel(t) : "Edit anything here, then save.",
      body:
        '<div class="tabs" id="tTabs">' +
          '<button data-tab="trip" class="' + (which === "trip" ? "on" : "") + '">Trip</button>' +
          '<button data-tab="pack" class="' + (which === "pack" ? "on" : "") + '">Packing</button>' +
          '<button data-tab="safe" class="' + (which === "safe" ? "on" : "") + '">🔒 Valuables</button>' +
        '</div><div id="tPane"></div>',
      foot:
        '<div class="btn-row">' +
          '<button class="btn" id="tShare">📸 Share card</button>' +
          '<button class="btn primary" id="tSave">💾 Save trip</button>' +
        '</div>' +
        '<button class="btn ghost sm" id="tDelete" style="width:100%;margin-top:8px">Delete this trip</button>',
      onClose(){
        if (!leaving && t.draft) askAboutDraft(t);
        leaving = false;
      },
      mount(body, foot){
        const pane = body.querySelector("#tPane");
        let current = which;

        function collect(){
          const name = body.querySelector("#tName");
          if (!name) return;                       /* not on the trip tab */
          t.name = name.value.trim() || t.name || "Untitled trip";
          t.start = body.querySelector("#tStart").value || t.start;
          t.days = Math.max(1, +body.querySelector("#tDays").value || 1);
          t.notes = body.querySelector("#tNotes").value;
          t.auto = false;
          const match = DT.nodes.find(n => n.name.toLowerCase() === t.name.toLowerCase());
          if (match){ t.flag = match.flag; t.country = match.country; }
        }

        /* ---- the trip itself ---- */
        function paintTrip(){
          pane.innerHTML =
            '<label class="fld"><span>Where</span>' +
              '<input id="tName" class="field" value="' + DT.esc(t.name) + '" placeholder="Where are you going?"></label>' +
            '<div class="row" style="gap:10px;margin-top:12px">' +
              '<label class="fld" style="flex:1"><span>Starts</span>' +
                '<input id="tStart" type="date" class="field" value="' + (t.start || "") + '"></label>' +
              '<label class="fld" style="width:110px"><span>Days</span>' +
                '<input id="tDays" type="number" min="1" max="120" class="field" value="' + (t.days || 1) + '"></label>' +
            '</div>' +
            (function(){
              /* You cannot say how a trip was before you have taken it, so an
                 upcoming trip is asked why you picked it instead. */
              const ahead = DT.journal.isUpcoming(t);
              const label = ahead
                ? "Why " + DT.esc(t.name || "there") + "?"
                : "The trip in a few words";
              const ph = ahead ? "What made you pick it?" : "How was it, really?";
              return '<label class="fld" style="margin-top:12px"><span>' + label + '</span>' +
                '<textarea id="tNotes" class="field hand" rows="3" placeholder="' + ph + '">' +
                DT.esc(t.notes) + '</textarea></label>';
            })() +
            '<div class="group-label">📷 Photos <span>tap one to make it the cover</span></div>' +
            '<div class="photo-row" id="tPhotos"></div>' +
            '<button class="btn sm" style="width:100%;margin-top:10px" id="tAddPhoto">📷 Add photos</button>' +
            '<div class="group-label">📅 Day by day</div><div id="tPages"></div>' +
            '<button class="btn sm" style="width:100%;margin-top:10px" id="tAddDay">➕ Add a day</button>';

          paintPages(); paintPhotos();
          /* the "Why …?" label follows the name as you type it */
          const nameEl = pane.querySelector("#tName");
          const notesLabel = pane.querySelector("#tNotes").closest(".fld").querySelector("span");
          if (DT.journal.isUpcoming(t)) nameEl.oninput = () => {
            notesLabel.textContent = "Why " + (nameEl.value.trim() || "there") + "?";
          };
          pane.querySelector("#tAddPhoto").onclick = async () => {
            const ids = await DT.photos.pick(true);
            if (!ids.length) return;
            t.photos.push(...ids);
            if (!t.cover) t.cover = ids[0];
            DT.save(true); paintPhotos();
          };
          pane.querySelector("#tAddDay").onclick = () => {
            collect();
            const day = t.pages.length + 1;
            const start = t.start ? new Date(t.start) : null;
            if (start) start.setDate(start.getDate() + day - 1);
            t.pages.push({ day, date: start ? start.toISOString().slice(0, 10) : null, text: "", photos: [] });
            if (t.days < t.pages.length) t.days = t.pages.length;
            DT.save(true); leaving = true;
            openDay(t.id, t.pages.length - 1);
          };
        }
        function paintPages(){
          const el = pane.querySelector("#tPages");
          if (!el) return;
          el.innerHTML = t.pages.length
            ? t.pages.map((pg, i) =>
                '<button class="paper day-card" data-day="' + i + '">' +
                  '<b>Day ' + (pg.day || i + 1) + '</b>' +
                  '<span>' + (pg.date ? dateLabel(pg.date) + " · " : "") +
                  DT.esc((pg.text || "Nothing written yet").slice(0, 70)) + '</span>' +
                  (pg.photos && pg.photos.length ? '<i>' + pg.photos.length + ' 📷</i>' : '') +
                '</button>').join("")
            : '<p class="note" style="margin:0">No days written up yet.</p>';
          el.querySelectorAll("[data-day]").forEach(b =>
            b.onclick = () => { collect(); DT.save(true); leaving = true; openDay(t.id, +b.dataset.day); });
        }
        function paintPhotos(){
          const el = pane.querySelector("#tPhotos");
          if (!el) return;
          paintPhotoRow(el, t.photos, pid => {
            DT.toggle(t.photos, pid);
            if (t.cover === pid) t.cover = t.photos[0] || null;
            DT.save(true); paintPhotos();
          });
          el.querySelectorAll("img[data-photo]").forEach(img => {
            img.parentElement.classList.toggle("cover", img.dataset.photo === t.cover);
            img.onclick = () => { t.cover = img.dataset.photo; DT.save(true); paintPhotos(); DT.ui.toast("Cover set"); };
          });
        }

        /* ---- the packing list ---- */
        function paintPack(){
          const pr = DT.packing.progress(t);
          pane.innerHTML =
            '<div class="pack-top"><b>' + pr.done + ' of ' + pr.total + ' packed</b>' +
            '<div class="bar"><i style="width:' + (pr.total ? pr.done / pr.total * 100 : 0) + '%"></i></div></div>' +
            DT.packing.grouped(t).map(g =>
              '<div class="group-label" style="margin:18px 0 8px">' + g.group + '</div>' +
              g.list.map(i =>
                '<button class="check ' + (i.done ? "on" : "") + '" data-i="' + i.id + '">' +
                '<span class="box">' + (i.done ? "✓" : "") + '</span>' +
                '<span class="txt">' + DT.esc(i.text) + '</span>' +
                (i.auto ? '' : '<span class="mine" data-rm="' + i.id + '">✕</span>') +
                '</button>').join("")).join("") +
            '<div class="row" style="gap:8px;margin-top:18px">' +
              '<input id="packNew" class="field" style="flex:1" placeholder="Add something of your own">' +
              '<button class="btn sm primary" id="packAdd" style="width:auto">Add</button></div>' +
            '<p class="note">The list is built from where you are going, when, and how long for. ' +
            'Your own items and your ticks are never overwritten.</p>';

          pane.querySelectorAll("[data-i]").forEach(b => b.onclick = ev => {
            if (ev.target.dataset.rm) return;
            const it = t.packing.find(x => x.id === b.dataset.i);
            if (!it) return;
            it.done = !it.done; DT.save(true); DT.fx.tap(); paintPack();
          });
          pane.querySelectorAll("[data-rm]").forEach(b => b.onclick = ev => {
            ev.stopPropagation();
            t.packing = t.packing.filter(x => x.id !== b.dataset.rm);
            DT.save(true); paintPack();
          });
          const input = pane.querySelector("#packNew");
          const addNow = () => {
            if (DT.packing.addItem(t, input.value)){ DT.save(true); paintPack(); }
            else if (input.value.trim()) DT.ui.toast("That's already on the list");
          };
          pane.querySelector("#packAdd").onclick = addNow;
          input.onkeydown = e => { if (e.key === "Enter") addNow(); };
        }

        /* ---- the valuables, behind the lock ---- */
        function paintSafe(unlocked){
          if (!unlocked){
            pane.innerHTML =
              '<div class="vault-shut"><em>🔒</em>' +
              '<h3>Your valuables</h3>' +
              '<p>Photos of your passport, tickets, insurance and bookings — so you always have them, ' +
              'even with no signal. They stay on this device and nothing is uploaded.</p>' +
              '<button class="btn primary" id="vOpen" style="margin-top:14px">' +
              (DT.lock.isSet() ? "🔓 Unlock" : "Set a PIN and open") + '</button></div>';
            pane.querySelector("#vOpen").onclick = async () => {
              leaving = true;
              if (await DT.lock.unlock()){ setTimeout(() => openTrip(t.id, "safe"), 260); }
              else leaving = false;
            };
            return;
          }
          pane.innerHTML =
            '<div class="vault-open"><span>🔓 Unlocked</span>' +
            '<button class="btn ghost sm" id="vLock" style="width:auto">Lock again</button></div>' +
            (t.valuables.length
              ? '<div class="vault-grid" id="vGrid"></div>'
              : '<p class="note" style="margin-top:6px">Nothing in here yet.</p>') +
            '<button class="btn" style="margin-top:14px" id="vAdd">📷 Add a document photo</button>' +
            '<p class="note">Keep the paper originals too. A photo is a backup, not a passport.</p>';

          const grid = pane.querySelector("#vGrid");
          if (grid){
            grid.innerHTML = t.valuables.map(v =>
              '<div class="vault-item"><img data-photo="' + v.id + '" alt="' + DT.esc(v.label) + '">' +
              '<b>' + DT.esc(v.label) + '</b>' +
              '<button class="thumb-x" data-rm="' + v.id + '">✕</button></div>').join("");
            grid.querySelectorAll("img[data-photo]").forEach(img => DT.photos.into(img, img.dataset.photo));
            grid.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
              await DT.photos.del(b.dataset.rm);
              t.valuables = t.valuables.filter(v => v.id !== b.dataset.rm);
              DT.save(true); paintSafe(true);
            });
          }
          pane.querySelector("#vLock").onclick = () => { DT.lock.forget(); paintSafe(false); };
          pane.querySelector("#vAdd").onclick = async () => {
            const ids = await DT.photos.pick(false);
            if (!ids.length) return;
            const label = prompt("What is it? (passport, ticket, insurance…)") || "Document";
            t.valuables.push({ id: ids[0], label: label.slice(0, 40) });
            DT.save(true); paintSafe(true);
          };
        }

        function show(tab){
          collect();
          current = tab;
          body.querySelectorAll("[data-tab]").forEach(b =>
            b.classList.toggle("on", b.dataset.tab === tab));
          if (tab === "pack") paintPack();
          else if (tab === "safe") paintSafe(DT.lock.fresh());
          else paintTrip();
        }
        body.querySelectorAll("[data-tab]").forEach(b =>
          b.onclick = () => { show(b.dataset.tab); DT.fx.tap(); });
        show(which);

        foot.querySelector("#tSave").onclick = () => {
          collect();
          if (!t.name || t.name === "Untitled trip"){ DT.ui.toast("Give it a name first"); return; }
          delete t.draft;
          leaving = true;
          DT.save(true); S().close();
          render(); DT.ui.renderTrips();
          DT.ui.toast("Trip saved");
        };
        foot.querySelector("#tShare").onclick = () => {
          collect(); DT.save(true); leaving = true; shareTrip(t.id);
        };
        foot.querySelector("#tDelete").onclick = () => {
          collect(); leaving = true;
          S().open({
            title: "Delete this trip?",
            sub: "The pages, photos and valuables in it go too. This cannot be undone.",
            foot: '<div class="btn-row"><button class="btn" onclick="DT.ui.sheet.close()">Keep it</button>' +
                  '<button class="btn primary" id="delYes">Delete</button></div>',
            mount(b2, f2){
              f2.querySelector("#delYes").onclick = () => {
                const i = DT.state.trips.findIndex(x => x.id === t.id);
                if (i > -1) DT.state.trips.splice(i, 1);
                DT.save(true); S().close(); render(); DT.ui.renderTrips();
                DT.ui.toast("Trip deleted");
              };
            }
          });
        };
      }
    });
  }

  function askAboutDraft(t){
    setTimeout(() => {
      S().open({
        title: "You didn't save this trip",
        sub: (t.name ? '"' + DT.esc(t.name) + '"' : "The new trip") + " is unsaved. Keep it or throw it away?",
        foot: '<div class="btn-row"><button class="btn" id="draftDrop">🗑️ Delete it</button>' +
              '<button class="btn primary" id="draftKeep">💾 Save it</button></div>',
        mount(body, foot){
          foot.querySelector("#draftDrop").onclick = () => {
            const i = DT.state.trips.findIndex(x => x.id === t.id);
            if (i > -1) DT.state.trips.splice(i, 1);
            DT.save(true); S().close();
            render(); DT.ui.renderTrips();
            DT.ui.toast("Trip discarded");
          };
          foot.querySelector("#draftKeep").onclick = () => {
            if (!t.name) t.name = "Untitled trip";
            delete t.draft; DT.save(true); S().close();
            render(); DT.ui.renderTrips();
            DT.ui.toast("Trip saved");
          };
        }
      });
    }, 260);
  }

  function untilLabel(t){
    const n = DT.journal.daysUntil(t);
    return n === 0 ? "today" : n === 1 ? "tomorrow" : "in " + n + " days";
  }

  /* ---- one day of a trip ------------------------------------------------ */
  function openDay(tripId, index){
    const t = trip(tripId);
    if (!t || !t.pages[index]) return;
    const pg = t.pages[index];
    pg.photos = pg.photos || [];
    S().open({
      title: "Day " + (pg.day || index + 1),
      sub: DT.esc(t.name || "Your trip") + (pg.date ? " · " + dateLabel(pg.date) : ""),
      body:
        '<label class="fld"><span>Date</span>' +
          '<input id="dDate" type="date" class="field" value="' + (pg.date || "") + '"></label>' +
        '<label class="fld" style="margin-top:12px"><span>What you did and saw</span>' +
          '<textarea id="dText" class="field hand" rows="8" placeholder="Woke up early, walked to…">' +
          DT.esc(pg.text) + '</textarea></label>' +
        '<div class="group-label">📷 Photos from this day</div>' +
        '<div class="photo-row" id="dPhotos"></div>' +
        '<button class="btn sm" style="width:100%;margin-top:10px" id="dAddPhoto">📷 Add photos</button>',
      foot:
        '<div class="btn-row">' +
          '<button class="btn" id="dBack">← Back to trip</button>' +
          '<button class="btn primary" id="dSave">💾 Save day</button></div>' +
        '<button class="btn ghost sm" id="dDelete" style="width:100%;margin-top:8px">Remove this day</button>',
      mount(body, foot){
        function paint(){
          paintPhotoRow(body.querySelector("#dPhotos"), pg.photos, pid => {
            DT.toggle(pg.photos, pid); DT.save(true); paint();
          });
        }
        paint();
        function collect(){
          pg.date = body.querySelector("#dDate").value || pg.date;
          pg.text = body.querySelector("#dText").value;
        }
        body.querySelector("#dAddPhoto").onclick = async () => {
          const ids = await DT.photos.pick(true);
          if (!ids.length) return;
          pg.photos.push(...ids);
          if (!t.cover) t.cover = ids[0];
          if (t.photos.indexOf(ids[0]) === -1) t.photos.push(...ids);
          DT.save(true); paint();
        };
        foot.querySelector("#dSave").onclick = () => {
          collect(); DT.save(true); S().close();
          setTimeout(() => openTrip(t.id), 240);
          DT.ui.toast("Day saved");
        };
        foot.querySelector("#dBack").onclick = () => {
          collect(); DT.save(true); S().close(); setTimeout(() => openTrip(t.id), 240);
        };
        foot.querySelector("#dDelete").onclick = () => {
          t.pages.splice(index, 1);
          t.pages.forEach((x, i) => { x.day = i + 1; });
          DT.save(true); S().close(); setTimeout(() => openTrip(t.id), 240);
        };
      }
    });
  }

  /* ---- a card for one trip --------------------------------------------- */
  function shareTrip(tripId){
    const t = trip(tripId);
    if (!t) return;
    const chosen = (t.photos || []).slice(0, 3);
    S().open({
      title: "Share this trip",
      sub: t.photos.length ? "Pick up to three photos for the card." : "No photos yet — the card still works.",
      body: '<div class="photo-row pickable" id="sPhotos"></div>' +
            '<div id="sPreview" style="margin-top:14px"></div>',
      foot: '<div class="btn-row"><button class="btn" id="sSave">⬇️ Save image</button>' +
            '<button class="btn primary" id="sShare">↗️ Share</button></div>',
      mount(body, foot){
        let cv = null;
        function paintPicker(){
          const el = body.querySelector("#sPhotos");
          el.innerHTML = t.photos.map(id =>
            '<span class="thumb ' + (chosen.indexOf(id) !== -1 ? "cover" : "") + '">' +
            '<img data-photo="' + id + '" alt=""></span>').join("");
          el.querySelectorAll("img[data-photo]").forEach(img => {
            DT.photos.into(img, img.dataset.photo);
            img.onclick = () => {
              const id = img.dataset.photo;
              if (chosen.indexOf(id) !== -1) chosen.splice(chosen.indexOf(id), 1);
              else { if (chosen.length >= 3) chosen.shift(); chosen.push(id); }
              paintPicker(); build();
            };
          });
        }
        async function build(){
          cv = await DT.card.tripCard(t, chosen);
          body.querySelector("#sPreview").innerHTML =
            '<img src="' + cv.toDataURL("image/png") + '" alt="Trip card" ' +
            'style="width:100%;border-radius:18px;border:1px solid var(--line);box-shadow:var(--shadow-sm)">';
        }
        paintPicker(); build();
        foot.querySelector("#sSave").onclick = () => cv && DT.card.download(cv, "trip-" + (t.name || "card") + ".png");
        foot.querySelector("#sShare").onclick = () => cv && DT.card.share(cv,
          "My trip to " + (t.name || "somewhere good") + " — mapped with Dart Traveler.");
      }
    });
  }

  return { render, openTrip, openDay, shareTrip, syncVisited, newTrip, newUpcoming,
           upcoming, past, daysUntil, isUpcoming, byYear, normalise, untilLabel };
})();

