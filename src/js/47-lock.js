/* ===========================================================================
   47 — THE LOCK. Pictures of a passport are exactly the thing you don't want
   someone to find by swiping through your phone, so the valuables vault sits
   behind a PIN. Where the device offers a fingerprint or face check, that is
   used instead — and if it fails for any reason, the PIN still works.
   =========================================================================== */
DT.lock = (function(){
  let sessionUntil = 0;                    /* unlocked for a few minutes at a time */
  const WINDOW = 5 * 60 * 1000;

  async function digest(pin, salt){
    if (!(window.crypto && crypto.subtle)) return "plain:" + salt + ":" + pin;
    const data = new TextEncoder().encode(salt + "|" + pin);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  function cfg(){ return DT.state.lock || (DT.state.lock = {}); }
  function isSet(){ return !!(cfg().hash && cfg().salt); }
  function fresh(){ return Date.now() < sessionUntil; }
  function hold(){ sessionUntil = Date.now() + WINDOW; }
  function forget(){ sessionUntil = 0; }

  async function bioAvailable(){
    try {
      return !!(window.PublicKeyCredential &&
        await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
    } catch (e){ return false; }
  }

  /* A local WebAuthn credential, used only as a "prove it's you" gesture. */
  async function bioEnrol(){
    try {
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Dart Traveler" },
          user: { id: crypto.getRandomValues(new Uint8Array(16)),
                  name: "valuables", displayName: "Valuables" },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
          timeout: 60000, attestation: "none"
        }
      });
      if (!cred) return false;
      cfg().bioId = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
      DT.save(true);
      return true;
    } catch (e){ return false; }
  }

  async function bioCheck(){
    if (!cfg().bioId) return false;
    try {
      const raw = Uint8Array.from(atob(cfg().bioId), ch => ch.charCodeAt(0));
      const res = await navigator.credentials.get({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          allowCredentials: [{ type: "public-key", id: raw }],
          userVerification: "required", timeout: 60000
        }
      });
      return !!res;
    } catch (e){ return false; }
  }

  /* ---- the sheets ------------------------------------------------------- */
  function pinPad(title, sub, onDone, extra){
    let entry = "";
    DT.ui.sheet.open({
      title, sub,
      body:
        '<div class="pin-dots" id="pinDots"></div>' +
        '<p class="pin-msg" id="pinMsg"></p>' +
        '<div class="pin-pad">' +
        [1,2,3,4,5,6,7,8,9].map(n => '<button data-k="' + n + '">' + n + '</button>').join("") +
        '<button class="pin-alt" data-k="clear">clear</button>' +
        '<button data-k="0">0</button>' +
        '<button class="pin-alt" data-k="back">⌫</button>' +
        '</div>' + (extra || ""),
      mount(body){
        const dots = body.querySelector("#pinDots"), msg = body.querySelector("#pinMsg");
        function paint(){
          dots.innerHTML = [0,1,2,3].map(i =>
            '<span class="' + (entry.length > i ? "on" : "") + '"></span>').join("");
        }
        paint();
        body.querySelectorAll("[data-k]").forEach(b => b.onclick = async () => {
          const k = b.dataset.k;
          DT.fx.tap();
          if (k === "clear") entry = "";
          else if (k === "back") entry = entry.slice(0, -1);
          else if (entry.length < 4) entry += k;
          paint();
          if (entry.length === 4){
            const ok = await onDone(entry);
            if (!ok){ entry = ""; paint(); msg.textContent = "That's not it. Try again."; }
          }
        });
        if (extra) body.querySelectorAll("[data-bio]").forEach(b => b.onclick = async () => {
          msg.textContent = "Waiting for your device…";
          if (await bioCheck()){ hold(); DT.ui.sheet.close(); (extra.cb || function(){})(); }
          else msg.textContent = "Device unlock didn't work — use your PIN.";
        });
      }
    });
  }

  function setUp(){
    return new Promise(res => {
      let first = null;
      const ask = () => pinPad(
        first ? "Confirm your PIN" : "Set a PIN",
        first ? "Type it once more." : "Four digits. It protects your valuables on this device only.",
        async pin => {
          if (!first){ first = pin; setTimeout(ask, 120); return true; }
          if (pin !== first){ first = null; return false; }
          const salt = Math.random().toString(36).slice(2);
          cfg().salt = salt;
          cfg().hash = await digest(pin, salt);
          DT.save(true);
          DT.ui.sheet.close();
          DT.ui.toast("PIN set");
          if (await bioAvailable()) offerBio();
          res(true);
          return true;
        });
      ask();
    });
  }

  function offerBio(){
    DT.ui.sheet.open({
      title: "Use your fingerprint?",
      sub: "Your device can unlock the vault instead of the PIN. The PIN keeps working either way.",
      foot: '<div class="btn-row"><button class="btn" onclick="DT.ui.sheet.close()">PIN only</button>' +
            '<button class="btn primary" id="bioYes">Set it up</button></div>',
      mount(body, foot){
        foot.querySelector("#bioYes").onclick = async () => {
          const ok = await bioEnrol();
          DT.ui.sheet.close();
          DT.ui.toast(ok ? "Device unlock ready" : "Device unlock unavailable — PIN it is");
        };
      }
    });
  }

  /* the only function callers need */
  async function unlock(){
    if (fresh()) return true;
    if (!isSet()) return setUp().then(() => fresh() || (hold(), true));
    return new Promise(async res => {
      const bio = !!cfg().bioId;
      if (bio && await bioCheck()){ hold(); return res(true); }
      pinPad("Enter your PIN", "To open your valuables.",
        async pin => {
          const h = await digest(pin, cfg().salt);
          if (h !== cfg().hash) return false;
          hold(); DT.ui.sheet.close(); res(true);
          return true;
        },
        bio ? '<button class="btn" style="margin-top:14px" data-bio="1">👆 Use device unlock</button>' : "");
    });
  }

  async function reset(){
    cfg().hash = null; cfg().salt = null; cfg().bioId = null;
    forget(); DT.save(true);
  }

  return { unlock, isSet, forget, reset, bioAvailable, offerBio, fresh };
})();

