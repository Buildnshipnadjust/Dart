/* ===========================================================================
   45 — PHOTOS. Trip pictures are far too big for local storage, so they live
   in IndexedDB, downscaled on the way in. Everything stays on the device.
   =========================================================================== */
DT.photos = (function(){
  const DB = "dart-traveler", STORE = "photos", VERSION = 1;
  const memory = new Map();          /* fallback when IndexedDB is unavailable */
  let dbp = null;

  function open(){
    if (dbp) return dbp;
    dbp = new Promise(res => {
      if (!window.indexedDB) return res(null);
      let req;
      try { req = indexedDB.open(DB, VERSION); } catch (e){ return res(null); }
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(null);
    });
    return dbp;
  }

  async function tx(mode, fn){
    const db = await open();
    if (!db) return null;
    return new Promise(res => {
      let t;
      try { t = db.transaction(STORE, mode); } catch (e){ return res(null); }
      const store = t.objectStore(STORE);
      const req = fn(store);
      if (req) { req.onsuccess = () => res(req.result); req.onerror = () => res(null); }
      else t.oncomplete = () => res(true);
    });
  }

  /* a 12 megapixel phone photo is 4MB; 1400px on the long edge is plenty for a
     card and for the screen, and keeps a trip's worth of pictures manageable */
  function shrink(file, max){
    return new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onerror = () => rej(new Error("could not read that file"));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => rej(new Error("that file is not an image"));
        img.onload = () => {
          const lim = max || 1400;
          const scale = Math.min(1, lim / Math.max(img.width, img.height));
          const cv = document.createElement("canvas");
          cv.width = Math.round(img.width * scale);
          cv.height = Math.round(img.height * scale);
          cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
          res(cv.toDataURL("image/jpeg", 0.82));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  async function add(file){
    const data = await shrink(file);
    const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    memory.set(id, data);
    await tx("readwrite", st => st.put(data, id));
    return id;
  }

  async function get(id){
    if (memory.has(id)) return memory.get(id);
    const v = await tx("readonly", st => st.get(id));
    if (v) memory.set(id, v);
    return v || null;
  }

  async function del(id){
    memory.delete(id);
    await tx("readwrite", st => st.delete(id));
  }

  /* paint a photo into an <img> that is already on screen */
  async function into(el, id){
    const data = await get(id);
    if (data) el.src = data; else el.classList.add("missing");
  }

  /* a file picker that hands back the new photo ids */
  function pick(multiple){
    return new Promise(res => {
      const input = document.createElement("input");
      input.type = "file"; input.accept = "image/*";
      if (multiple) input.multiple = true;
      input.onchange = async () => {
        const files = Array.from(input.files || []);
        const ids = [];
        for (const f of files){
          try { ids.push(await add(f)); }
          catch (e){ DT.ui.toast(e.message || "That photo would not open"); }
        }
        res(ids);
      };
      input.click();
    });
  }

  return { add, get, del, into, pick, shrink };
})();

