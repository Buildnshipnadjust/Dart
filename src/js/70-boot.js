/* ===========================================================================
   70 — BOOT.
   =========================================================================== */
(function(){
  DT.load();
  DT.ui.init();
  DT.dart.bind();
  DT.stage.bind();
  DT.aim.bind();
  DT.board.bind();
  DT.map.init(document.getElementById("map"));
  DT.ui.renderHome();
  DT.map.home(0);
  DT.ui.scrimFor("home");

  /* the real map, once — after that it is in local storage */
  DT.geo.load().then(ok => { if (ok) DT.map.redraw(); });
  DT.map.prebuffer();                    /* the whole world, before you need it */

  /* the flag from your last throw is still standing when you come back */
  if (DT.state.lastHit && DT.byId[DT.state.lastHit]) DT.map.plant(DT.byId[DT.state.lastHit]);

  /* credit the tile source as soon as tiles actually appear */
  const attrib = document.getElementById("attrib");
  const attribTimer = setInterval(() => {
    if (!DT.map.tiles()) return;
    attrib.textContent = DT.map.attribution();
    attrib.classList.add("on");
    clearInterval(attribTimer);
  }, 900);
  setTimeout(() => clearInterval(attribTimer), 30000);

  /* nav */
  document.querySelectorAll("#nav button").forEach(b =>
    b.addEventListener("click", () => DT.ui.go(b.dataset.go)));

  /* the one button that matters. Hold it and you are already aiming. */
  DT.aim.holdable(document.getElementById("throwBtn"), () => DT.modes.throwNow());

  document.getElementById("advBtn").addEventListener("click", () => DT.modes.adventure());
  document.getElementById("surpriseBtn").addEventListener("click", () => DT.modes.surprise());
  document.getElementById("styleBtn").addEventListener("click", () => DT.modes.styles());

  /* shake the world — optional, never required */
  let lastShake = 0;
  window.addEventListener("devicemotion", e => {
    const a = e.accelerationIncludingGravity; if (!a) return;
    const g = Math.abs(a.x || 0) + Math.abs(a.y || 0) + Math.abs(a.z || 0);
    if (g > 34 && Date.now() - lastShake > 2600 && !DT.dart.busy() && !DT.ui.sheet.isOpen()){
      lastShake = Date.now();
      if (document.getElementById("home").classList.contains("on")){
        DT.fx.buzz(24); DT.ui.toast("Shaking the world…");
        setTimeout(() => DT.modes.surprise(), 380);
      }
    }
  });

  /* install prompt: waits until the game has been played, then asks quietly */
  let deferred = null;
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault(); deferred = e;
    if (DT.state.throws >= 2 && !DT.state.installDismissed)
      document.getElementById("install").classList.add("on");
  });
  document.getElementById("installYes").onclick = () => {
    document.getElementById("install").classList.remove("on");
    if (deferred){ deferred.prompt(); deferred = null; }
  };
  document.getElementById("installNo").onclick = () => {
    document.getElementById("install").classList.remove("on");
    DT.state.installDismissed = true; DT.save();
  };

  /* offline shell. Only where the app is hosted: sw.js sits next to
     index.html. A blob worker, which v5 tried, is not allowed by browsers. */
  if ("serviceWorker" in navigator && location.protocol === "https:")
    navigator.serviceWorker.register("sw.js").catch(() => {});

  /* first run: one sentence, then get out of the way */
  if (!DT.state.onboarded){
    DT.state.onboarded = true; DT.save();
    setTimeout(() => {
      DT.ui.sheet.open({
        title: "Throw a dart at the world",
        sub: "Then let it argue for the place it picked.",
        body: '<div class="card"><h3>How it works</h3><p>Press and hold the button. Your hand steadies, ' +
          'then it starts to tire — let go when the crosshair crosses the middle. A bullseye sends the dart ' +
          'to your best matches. Miss the board and it goes somewhere wild.</p></div>' +
          '<div class="card"><h3>Fill your passport</h3><p>Every place the dart finds becomes a stamp. Rare ones ' +
          'are worth more. Three missions a day, a mystery country to guess, and friends to challenge.</p></div>' +
          '<div class="card"><h3>It is not random</h3><p>Behind the throw, every destination is scored ' +
          'on weather, season, budget, flight time, what you like and where you have already been. ' +
          'The dart then picks from the good ones. You just see the number.</p></div>' +
          '<div class="card"><h3>Where are you flying from?</h3>' +
          '<p>Pick your home airports — you can add more later.</p>' +
          '<button class="btn" style="margin-top:12px" id="obOrig">✈️ Choose airports</button></div>',
        foot: '<button class="btn primary" id="obGo">🎯 Throw my first dart</button>',
        mount(body, foot){
          body.querySelector("#obOrig").onclick = () => {
            DT.ui.sheet.close(); setTimeout(() => DT.modes.origins(), 240);
          };
          foot.querySelector("#obGo").onclick = () => {
            DT.ui.sheet.close(); setTimeout(() => DT.modes.discover("smart"), 300);
          };
          DT.state.seen6 = true;
        }
      });
    }, 700);
  }

  /* a shared invite link drops you straight into the group sheet */
  const routed = DT.social.route();
  if (!routed && location.hash.indexOf("invite") !== -1) setTimeout(() => DT.modes.group(), 500);

  /* people who played v5 get one sheet that says what changed, once */
  else if (!routed && !DT.state.seen6 && DT.state.throws > 0){
    DT.state.seen6 = true; DT.save();
    setTimeout(() => DT.ui.sheet.open({
      title: "New in Dart Traveler 6",
      sub: "Same dart. Now it's a game.",
      body: '<div class="card"><h3>🎯 You aim it now</h3><p>Hold the button, steady your hand, let go. ' +
        'Bullseyes go to your best matches; a wild miss goes somewhere nobody goes.</p></div>' +
        '<div class="card"><h3>🛂 A passport to fill</h3><p>Every place the dart finds is a stamp — ' + DT.game.found() +
        ' are already in yours from your earlier throws. Rare places score more.</p></div>' +
        '<div class="card"><h3>🕵️ Daily mystery, missions, challenges</h3><p>Guess the country of the day, ' +
        'finish three missions for a golden dart, and send your score to a friend to beat.</p></div>',
      foot: '<button class="btn primary" onclick="DT.ui.sheet.close()">Let\'s throw</button>'
    }), 800);
  }
  /* the streak turns over at midnight even if the app stayed open */
  document.addEventListener("visibilitychange", () => { if (!document.hidden && DT.ui) DT.ui.renderHome(); });

  if (DT.degraded) DT.ui.toast("Destination data failed to load");
})();
