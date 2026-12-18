/* ===========================================================================
   48 — PACKING. The list starts from what the trip actually is: how warm it
   will be, how long you are gone, how far you are flying and what you said
   you were going there to do. Then you add whatever it missed.
   =========================================================================== */
DT.packing = (function(){
  function itemId(){ return "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

  /* what the trip looks like, from whatever the trip knows about itself */
  function shape(t){
    const node = t.country ? DT.byId[t.country] : null;
    const month = t.start ? new Date(t.start + "T00:00:00").getMonth()
                : t.month ? DT.MONTHS.indexOf(t.month) : new Date().getMonth();
    const temp = node ? DT.tempAt(node, month < 0 ? 0 : month) : 20;
    const inSeason = node ? node.best[month < 0 ? 0 : month] === "1" : true;
    const hours = node ? DT.engine.tripCost(node, DT.state.prefs, Math.max(0, month)).hours : 3;
    return {
      tags: node ? node.tags : [],
      temp, inSeason, hours,
      days: t.days || 3,
      abroad: !node || node.cont !== "eu" || true
    };
  }

  function suggest(t){
    const s = shape(t);
    const has = tag => s.tags.indexOf(tag) !== -1;
    const out = [];
    const add = (group, text) => out.push({ group, text });

    add("Documents", "Passport or ID");
    add("Documents", "Boarding passes");
    add("Documents", "Travel insurance details");
    add("Documents", "Card that works abroad");
    if (s.hours > 4) add("Documents", "Anything the border needs (visa, forms)");

    add("Essentials", "Phone and charger");
    add("Essentials", "Plug adapter");
    add("Essentials", "Toothbrush and toiletries");
    add("Essentials", "Any medication you take");
    add("Essentials", "Reusable water bottle");
    if (s.days > 7) add("Essentials", "Small first-aid kit");

    if (s.temp >= 24){
      add("Clothes", "Swimwear");
      add("Clothes", "Light shirts and shorts");
      add("Clothes", "Sandals");
      add("Clothes", "Sun hat");
      add("Kit", "High-factor sunscreen");
      add("Kit", "Insect repellent");
    } else if (s.temp <= 10){
      add("Clothes", "Warm coat");
      add("Clothes", "Thermal layers");
      add("Clothes", "Gloves and hat");
      add("Clothes", "Waterproof boots");
      add("Kit", "Lip balm and hand cream");
    } else {
      add("Clothes", "Layers you can add and remove");
      add("Clothes", "Light waterproof jacket");
      add("Clothes", "Comfortable walking shoes");
    }
    if (!s.inSeason) add("Kit", "Proper rain jacket — this is not the dry season");

    if (has("beach")) { add("Kit", "Beach towel"); add("Clothes", "Flip flops"); }
    if (has("dive")) {
      add("Kit", "Mask and snorkel");
      add("Kit", "Reef-safe sunscreen");
      add("Documents", "Dive certification card");
      add("Kit", "Dry bag for the boat");
    }
    if (has("surf")) { add("Kit", "Rash vest"); add("Kit", "Zinc and wax"); }
    if (has("ski")) { add("Kit", "Goggles"); add("Clothes", "Ski socks"); add("Kit", "Helmet or hire voucher"); }
    if (has("adventure") || has("nature")) {
      add("Clothes", "Hiking boots"); add("Kit", "Daypack"); add("Kit", "Head torch");
    }
    if (has("wildlife")) { add("Kit", "Binoculars"); add("Clothes", "Neutral-coloured clothes"); }
    if (has("city")) add("Clothes", "One outfit you'd wear to dinner");
    if (has("culture")) add("Clothes", "Something that covers shoulders and knees");
    if (has("romance")) add("Kit", "Camera, not just the phone");
    if (has("roadtrip")) { add("Kit", "Phone mount"); add("Documents", "Driving licence"); }
    if (has("island")) add("Kit", "Dry bag");

    if (s.hours >= 6){
      add("Flight", "Neck pillow");
      add("Flight", "Eye mask and earplugs");
      add("Flight", "Snacks for the plane");
      if (s.hours >= 9) add("Flight", "Compression socks");
    }
    if (s.days > 10){ add("Essentials", "Laundry bag"); add("Essentials", "Washing powder sachets"); }

    /* de-duplicate, keep the order they were added in */
    const seen = new Set();
    return out.filter(i => {
      const k = i.text.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k); return true;
    });
  }

  /* Merge suggestions into a trip without ever losing a tick or a custom line */
  function build(t){
    t.packing = t.packing || [];
    const have = new Set(t.packing.map(i => i.text.toLowerCase()));
    suggest(t).forEach(i => {
      if (have.has(i.text.toLowerCase())) return;
      t.packing.push({ id: itemId(), text: i.text, group: i.group, done: false, auto: true });
    });
    return t.packing;
  }

  function addItem(t, text, group){
    t.packing = t.packing || [];
    const clean = String(text || "").trim();
    if (!clean) return null;
    if (t.packing.some(i => i.text.toLowerCase() === clean.toLowerCase())) return null;
    const item = { id: itemId(), text: clean, group: group || "Mine", done: false, auto: false };
    t.packing.push(item);
    return item;
  }

  const ORDER = ["Documents", "Essentials", "Clothes", "Kit", "Flight", "Mine"];
  function grouped(t){
    const groups = new Map();
    (t.packing || []).forEach(i => {
      const g = i.group || "Mine";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(i);
    });
    return [...groups.entries()]
      .sort((a, b) => (ORDER.indexOf(a[0]) + 99) % 99 - (ORDER.indexOf(b[0]) + 99) % 99)
      .map(([group, list]) => ({ group, list }));
  }

  function progress(t){
    const list = t.packing || [];
    return { done: list.filter(i => i.done).length, total: list.length };
  }

  return { suggest, build, addItem, grouped, progress, itemId };
})();

