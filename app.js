// Will's GTA 6 map v2. Coordinates = GTA VI in-game X/Y (metres): same grid as map.gtadb.org tiles, gta6gps.com, gta6.dexo.gg.
(function () {
  "use strict";
  const COMMIT = "7c64dae0f7ca1a7487b4ef0655b0efafbc2b98c1"; // pinned gtadb.org repo commit (tiles CC BY 4.0)
  const TILE_CDN = `https://cdn.jsdelivr.net/gh/rolux/gtadb.org@${COMMIT}/maps/tiles/6/day`;
  const TILE_RAW = `https://raw.githubusercontent.com/rolux/gtadb.org/${COMMIT}/maps/tiles/6/day`;
  const ICON_ZOOM = 4.5;   // below: fast canvas dots; at/above: SVG icon markers for pins in view
  const LABEL_ZOOM = 6.5;  // permanent name labels
  const ICON_CAP = 900;
  const LS = "gta6map.v2.";

  // inline SVG symbols (24x24), no external icon CDN
  const SVG = {
    car: '<path d="M5 11l1.6-4.6A2 2 0 0 1 8.5 5h7a2 2 0 0 1 1.9 1.4L19 11h.5A1.5 1.5 0 0 1 21 12.5V17h-2v2h-3v-2H8v2H5v-2H3v-4.5A1.5 1.5 0 0 1 4.5 11zm2.2 0h9.6l-1-3.1a1 1 0 0 0-1-.7H9.2a1 1 0 0 0-1 .7zM6.5 15.2a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8zm11 0a1.4 1.4 0 1 0 0-2.8 1.4 1.4 0 0 0 0 2.8z"/>',
    money: '<path d="M9 2.5h6l-1.6 3.2h-2.8zM10 6.6h4c3.3 2 6.5 6 6.5 9.6 0 3.7-3.4 5.3-8.5 5.3s-8.5-1.6-8.5-5.3C3.5 12.6 6.7 8.6 10 6.6z"/><text x="12" y="18.6" text-anchor="middle" font-size="10" font-weight="900" font-family="Arial" fill="#fff">$</text>',
    gun: '<path d="M2.5 7h18v4.2h-2.2l-.9.9h-5.2l-1.2 1.2v1.2a1 1 0 0 1-1 1H9.4L8.3 20H4.4l1.7-7.3L2.5 10.2zM20.5 6h1v2h-1z"/>',
    card: '<path d="M6 2.5h12a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2zm6 4.2-1.5 3.1-3.4.4 2.5 2.3-.7 3.4 3.1-1.7 3.1 1.7-.7-3.4 2.5-2.3-3.4-.4z"/>',
    star: '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"/>',
    house: '<path d="M12 2.8l9.5 8.4h-2.8v9.3h-5v-6h-3.4v6h-5v-9.3H2.5z"/>',
    flag: '<path d="M5 2.5h2v19H5zM8 3.5h11l-2.6 4.2L19 12H8z"/>',
    question: '<path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8.5L6 22v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><text x="12" y="15.2" text-anchor="middle" font-size="12" font-weight="900" font-family="Arial" fill="#fff">?</text>',
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${SVG[k] || SVG.star}</svg>`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BADGE = { verified: "✅ Verified", "single-source": "⚠️ Single-source", conflict: "❌ Conflict", conflicting: "❌ Conflict", unchecked: "◌ Unchecked" };

  // ---------- persisted state ----------
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(LS + k)); return v ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} };
  const S = {
    found: new Set(load("found", [])), showFound: load("showFound", true), hl: new Set(load("hl", [])),
    hiddenSubs: new Set(load("hiddenSubs", [])), chapter: load("chapter", null), excl: load("excl", {}),
    route: load("route", []), hideDim: load("hideDim", false), revealed: new Set(),
  };
  const persist = () => { save("found", [...S.found]); save("showFound", S.showFound); save("hl", [...S.hl]); save("hiddenSubs", [...S.hiddenSubs]);
    save("chapter", S.chapter); save("excl", S.excl); save("route", S.route); save("hideDim", S.hideDim); };

  // ---------- map ----------
  const CRS = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1 / 32, 512, -1 / 32, 512) });
  const ll = (x, y) => L.latLng(y, x);
  const map = L.map("map", { crs: CRS, minZoom: 1, maxZoom: 9, zoomSnap: 0.25, zoomDelta: 0.5, zoomControl: false, preferCanvas: false,
    maxBounds: L.latLngBounds(ll(-13000, -11000), ll(6200, 13000)), maxBoundsViscosity: 0.8, tap: true });
  L.control.zoom({ position: "bottomright" }).addTo(map);
  L.control.scale({ imperial: true, metric: true, position: "bottomleft" }).addTo(map);
  const tiles = L.tileLayer(TILE_CDN + "/{z}/{z},{y},{x}.jpg", {
    tileSize: 256, minZoom: 1, maxZoom: 9, maxNativeZoom: 6, noWrap: true,
    bounds: L.latLngBounds(ll(-12032, -10112), ll(5120, 12032)),
    attribution: 'Tiles: <a href="https://map.gtadb.org" target="_blank" rel="noopener">GTA VI Map Tiles (CC BY 4.0) — map.gtadb.org</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">license</a>; shown darkened via CSS). Pins: <a href="https://gta6gps.com" target="_blank" rel="noopener">gta6gps.com</a>, <a href="https://gta6.dexo.gg" target="_blank" rel="noopener">gta6.dexo.gg</a> (GTABase/gtadb data), map.gtadb.org'
  }).addTo(map);
  tiles.on("tileerror", e => { const s = e.tile.src; if (s.startsWith(TILE_CDN)) e.tile.src = s.replace(TILE_CDN, TILE_RAW); });
  const V0 = load("view", null);
  if (V0 && isFinite(V0.x) && isFinite(V0.y) && isFinite(V0.z)) map.setView(ll(V0.x, V0.y), V0.z);
  else map.fitBounds(L.latLngBounds(ll(-10200, -8300), ll(3000, 9500)));

  const dotRenderer = L.canvas({ padding: 0.3, tolerance: 10 });
  const dotLayer = L.layerGroup().addTo(map), iconLayer = L.layerGroup().addTo(map), routeLayer = L.layerGroup().addTo(map);
  let popup = null;
  let D, PINS = [], BYID = {}, SEC = {}, popPin = null;

  // ---------- visibility ----------
  const myChapter = () => S.chapter || (D && D.current_chapter) || 3;
  const isDim = p => S.hl.size > 0 && !S.hl.has(p.section);
  // filters: field -> {label, scope (section or null = all)}; values a guide doesn't give are "unknown"
  const FILTERS = {
    tracker_type: { label: "Cars · tracker", scope: "cars" }, tool_needed: { label: "Cars · tool needed", scope: "cars" },
    payout_band: { label: "Cars · payout", scope: "cars" }, speed: { label: "Money · speed", scope: "money" },
    repeatable: { label: "Money · repeatable / one-time", scope: "money" }, heat_risk: { label: "All · heat / wanted risk", scope: null },
    content_tag: { label: "All · content (base / online / GTA+ / edition)", scope: null },
    marker_offset: { label: "All · pin accuracy (marker offset)", scope: null },
  };
  const firstDollar = v => { const m = String(v || "").match(/\$\s?([\d,]+(?:\.\d+)?)\s*([kKmM])?/); if (!m) return null;
    let n = parseFloat(m[1].replace(/,/g, "")); if (/k/i.test(m[2] || "")) n *= 1e3; if (/m/i.test(m[2] || "")) n *= 1e6; return n; };
  const payoutBand = p => { const n = firstDollar(p.payout); return n == null ? "unknown" : n < 10000 ? "under $10k" : n < 25000 ? "$10k–25k" : "$25k+"; };
  // filter chips use short buckets of the guide's own wording (the popup shows the full text)
  const BUCKET = {
    tracker_type: v => /^(advanced|standard|none|n\/a|unknown)$/i.test(v) ? v.toLowerCase() : "other (see pin)",
    tool_needed: v => /winch/i.test(v) ? "Winch" : /key cloner/i.test(v) ? "Key Cloner" : /^none/i.test(v) ? "none" : /cut/i.test(v) ? "Cutting tool" : /^(n\/a|unknown)$/i.test(v) ? v.toLowerCase() : "other (see pin)",
    heat_risk: v => /wanted|star/i.test(v) ? "wanted level" : /alarm is active|alarm active/i.test(v) ? "alarm active" : /no alarm|alarm is deactivated|alarm deactivated/i.test(v) ? "no alarm" : /^unknown$/i.test(v) ? "unknown" : "other (see pin)",
    repeatable: v => /^repeat/i.test(v) ? "repeatable" : /one[- ]time|once/i.test(v) ? "one-time" : /^n\/a$/i.test(v) ? "n/a" : "unknown",
    speed: (v, p) => p.speed_minutes != null ? (p.speed_minutes <= 10 ? "≤10 min" : p.speed_minutes <= 30 ? "10–30 min" : "30+ min") : /^n\/a$/i.test(v) ? "n/a" : /^unknown$/i.test(v) ? "unknown" : "stated (see pin)",
  };
  const fval = (p, k) => k === "payout_band" ? p._band : k === "marker_offset" ? (p.marker_offset ? "📍 offset 15–40 m" : "exact (≤15 m or single-source)") : (BUCKET[k] ? BUCKET[k](String(p[k] ?? "unknown"), p) : String(p[k] ?? "unknown"));
  const passFilters = p => { for (const k in S.excl) { const f = FILTERS[k]; if (!f || (f.scope && f.scope !== p.section)) continue;
    if ((S.excl[k] || []).includes(fval(p, k))) return false; } return true; };
  const isVisible = p => passFilters(p) && !S.hiddenSubs.has(p.section + "|" + p.subcategory) && !(S.found.has(p.id) && !S.showFound) && !(S.hideDim && isDim(p));

  function dotStyle(p) {
    const dim = isDim(p), f = S.found.has(p.id), z = map.getZoom(), r = z < 2.5 ? 3 : z < 3.5 ? 4 : 5.5;
    return { radius: S.hl.has(p.section) ? r + 1.5 : r, color: f ? "#2ecc71" : "#05080b", weight: f ? 2 : 1, fillColor: SEC[p.section].color,
      fillOpacity: dim ? 0.12 : (f ? 0.35 : 0.95), opacity: dim ? 0.15 : 0.9 };
  }
  // Fan out pins that share a published point (sorting-review.md: card+meteorite, garage+meteorite, card+safe, The Vault x3).
  // Stored x/y stay exact; only the drawn position moves, in screen pixels, so each icon is tappable at high zoom.
  function metresForPixels(px) {
    const ppm = Math.pow(2, map.getZoom()) / 32; // gtadb CRS: 2^z / 32 px per game metre
    return ppm > 0 ? px / ppm : 0;
  }
  function displayLL(p) { return p._llFan || p._ll; }
  function assignFans() {
    const groups = new Map();
    PINS.forEach(p => {
      p._llFan = null;
      const k = Math.round(p.x) + "," + Math.round(p.y);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(p);
    });
    const r = metresForPixels(30);
    groups.forEach(g => {
      if (g.length < 2) return;
      g.sort((a, b) => a.id.localeCompare(b.id));
      g.forEach((p, i) => {
        const a = (2 * Math.PI * i) / g.length - Math.PI / 2;
        p._llFan = ll(p.x + r * Math.cos(a), p.y + r * Math.sin(a));
      });
    });
  }
  function refreshDots() {
    assignFans();
    PINS.forEach(p => {
      const vis = isVisible(p);
      if (vis) { p._dot.setLatLng(displayLL(p)); p._dot.setStyle(dotStyle(p)); if (!dotLayer.hasLayer(p._dot)) dotLayer.addLayer(p._dot); }
      else if (dotLayer.hasLayer(p._dot)) dotLayer.removeLayer(p._dot);
    });
    // highlighted sections on top
    if (S.hl.size) PINS.forEach(p => { if (S.hl.has(p.section) && dotLayer.hasLayer(p._dot)) p._dot.bringToFront(); });
  }
  function iconFor(p) {
    const ri = S.route.indexOf(p.id);
    const cls = ["mk", isDim(p) ? "dim" : "", S.hl.has(p.section) ? "hl" : "", S.found.has(p.id) ? "found" : ""].join(" ");
    return L.divIcon({ className: "", iconSize: [48, 48], iconAnchor: [24, 24], popupAnchor: [0, -18],
      html: `<div class="${cls}" style="--c:${SEC[p.section].color}"><i>${svg(SEC[p.section].icon)}</i>${S.found.has(p.id) ? '<b class="chk">✓</b>' : ""}${ri >= 0 ? `<b class="rt">${ri + 1}</b>` : ""}</div>` });
  }
  function refreshIcons() {
    iconLayer.clearLayers();
    const z = map.getZoom();
    if (z < ICON_ZOOM) return;
    const b = map.getBounds().pad(0.15);
    let list = PINS.filter(p => isVisible(p) && b.contains(displayLL(p)));
    list.sort((a, c) => (isDim(a) - isDim(c)));
    list = list.slice(0, ICON_CAP);
    let labels = 0;
    list.forEach(p => {
      const m = L.marker(displayLL(p), { icon: iconFor(p), title: p.name, keyboard: true, zIndexOffset: isDim(p) ? -500 : (S.hl.has(p.section) ? 500 : 0) });
      m.on("click", () => openPin(p));
      if (z >= LABEL_ZOOM && !isDim(p) && labels++ < 160) m.bindTooltip(p.name, { permanent: true, direction: "right", offset: [20, 0], className: "lbl" });
      iconLayer.addLayer(m);
    });
  }
  const refresh = () => { refreshDots(); refreshIcons(); renderLegendState(); updateFoundCount(); };

  // ---------- popup ----------
  function popupHtml(p) {
    const s = SEC[p.section], ch = p.chapter, later = ch && ch > myChapter();
    let h = `<div class="pp"><h3>${esc(p.name)}</h3><div class="chips">`;
    h += `<span class="chip sec" style="--c:${s.color};background:${s.color}">${svg(s.icon)}${esc(s.label)}</span>`;
    h += `<span class="chip">${esc(p.subcategory)}${p.set ? " · " + esc(p.set) : ""}</span>`;
    h += `<span class="chip">${ch ? "Chapter " + ch + (later ? " (later)" : "") : "Any chapter"}</span>`;
    h += `<span class="chip b-${esc(p.badge)}" title="${esc(p.badge_by || "")}">${BADGE[p.badge] || BADGE.unchecked}</span>`;
    if (p.marker_offset) {
      const m = p.marker_offset_m ?? p.max_disagreement_m;
      h += `<span class="chip offset">📍 marker offset${m != null ? " " + esc(m) + " m" : ""}</span>`;
    }
    if (p.name_differs) h += `<span class="chip name-diff">name differs</span>`;
    h += `</div><dl>`;
    h += `<dt>Coords</dt><dd>X ${p.x}, Y ${p.y}</dd>`;
    if (p.region) h += `<dt>Area</dt><dd>${esc(p.region)}</dd>`;
    h += `<dt>Money</dt><dd>${p.money_value ? esc(p.money_value) : "—"}</dd>`;
    h += `<dt>Time</dt><dd>${p.time_of_day ? esc(p.time_of_day) : "Any time (no guide gives a day/night note)"}</dd>`;
    const U = v => (v == null || v === "") ? "unknown" : esc(v);
    if (p.section === "cars") h += `<dt>Tracker</dt><dd>${U(p.tracker_type)}</dd><dt>Tool</dt><dd>${U(p.tool_needed)}</dd><dt>Payout</dt><dd>${U(p.payout)}</dd>`;
    if (p.section === "money") h += `<dt>Speed</dt><dd>${U(p.speed)}${p.speed_minutes != null ? " (~" + esc(p.speed_minutes) + " min)" : ""}</dd><dt>Repeat</dt><dd>${U(p.repeatable)}</dd>`;
    h += `<dt>Heat risk</dt><dd>${U(p.heat_risk)}</dd><dt>Content</dt><dd>${U(p.content_tag)}</dd>`;
    h += `<dt>Photo</dt><dd>${p.photo_url ? `<a href="${esc(p.photo_url)}" target="_blank" rel="noopener">📷 Guide page photo</a>` : "unknown"}</dd>`;
    if (p.max_disagreement_m != null) h += `<dt>Spread</dt><dd>Sources up to ${esc(p.max_disagreement_m)} m apart</dd>`;
    h += `<dt>Clip</dt><dd>${p.clip_url ? `<a href="${esc(p.clip_url)}" target="_blank" rel="noopener">▶ ${esc(p.clip_label || "Watch clip")}</a>` : "—"}</dd></dl>`;
    if (p.notes) h += `<div class="note">${esc(p.notes)}</div>`;
    if (p.spoiler_text) {
      const blur = later && !S.revealed.has(p.id);
      h += `<div class="spoiler${blur ? " blur" : ""}" data-act="reveal" role="button" tabindex="0"><span class="tx">${esc(p.spoiler_text)}</span></div>`;
    }
    if (p.match_note) h += `<div class="hint">${esc(p.match_note)}</div>`;
    if (p.check_note) h += `<div class="hint">Check: ${esc(p.check_note)}</div>`;
    h += `<div class="src"><b>Sources</b> <span class="hint">(${esc(p.badge_by || "")})</span><ul>` +
      (p.sources || []).map(x => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.name)}</a></li>`).join("") + `</ul></div>`;
    const f = S.found.has(p.id), r = S.route.includes(p.id);
    h += `<div class="acts"><button data-act="found" class="${f ? "on" : ""}">${f ? "✓ Found" : "Mark found"}</button><button data-act="route" class="${r ? "on" : ""}">${r ? "− Route" : "+ Route"}</button></div></div>`;
    return h;
  }
  function openPin(p) {
    map.closePopup();
    popPin = p;
    const pw = Math.min(380, window.innerWidth - 96);
    popup = L.popup({ maxWidth: pw, minWidth: Math.min(260, pw), autoPanPadding: [24, 90], className: "pinpop" });
    popup.setLatLng(displayLL(p)).setContent(popupHtml(p)).openOn(map);
    history.replaceState(null, "", "#pin=" + encodeURIComponent(p.id));
  }
  map.on("popupopen", e => {
    const el = e.popup.getElement(); if (!el || !popPin) return;
    el.querySelectorAll("[data-act]").forEach(b => {
      const act = () => {
        const p = popPin, a = b.dataset.act;
        if (a === "found") toggleFound(p.id);
        else if (a === "route") toggleRoute(p.id);
        else if (a === "reveal") { S.revealed.add(p.id); b.classList.remove("blur"); return; }
        popup.setContent(popupHtml(p)); map.fire("popupopen", { popup });
      };
      L.DomEvent.on(b, "click", ev => { L.DomEvent.stop(ev); act(); });
      if (b.dataset.act === "reveal") L.DomEvent.on(b, "keydown", ev => { if (ev.key === "Enter" || ev.key === " ") act(); });
    });
  });
  map.on("popupclose", e => { if (e.popup !== popup) return; popPin = null; history.replaceState(null, "", location.pathname + location.search); });

  // ---------- found ----------
  function toggleFound(id) { S.found.has(id) ? S.found.delete(id) : S.found.add(id); persist(); refresh(); }
  function updateFoundCount() { document.getElementById("foundCount").textContent = `${S.found.size} found`; }

  // ---------- route ----------
  function toggleRoute(id) { const i = S.route.indexOf(id); i >= 0 ? S.route.splice(i, 1) : S.route.push(id); persist(); drawRoute(); refreshIcons(); }
  function drawRoute() {
    S.route = S.route.filter(id => BYID[id]);
    routeLayer.clearLayers();
    const pts = S.route.map(id => BYID[id]._ll);
    if (pts.length > 1) {
      L.polyline(pts, { color: "#000", weight: 9, opacity: .55, interactive: false }).addTo(routeLayer);
      L.polyline(pts, { color: "#ff4f9a", weight: 5, dashArray: "10 8", interactive: false }).addTo(routeLayer);
    }
    let m = 0; for (let i = 1; i < pts.length; i++) m += Math.hypot(pts[i].lng - pts[i - 1].lng, pts[i].lat - pts[i - 1].lat);
    document.getElementById("routeDist").textContent = pts.length > 1 ? `${(m / 1000).toFixed(2)} km · ${(m / 1609.34).toFixed(2)} mi (straight)` : "";
    const ol = document.getElementById("routeList");
    ol.innerHTML = S.route.map((id, i) => `<li data-id="${esc(id)}"><span>${esc(BYID[id].name)}</span>` +
      `<button data-r="up" aria-label="Move up" ${i ? "" : "disabled"}>▲</button><button data-r="down" aria-label="Move down" ${i < S.route.length - 1 ? "" : "disabled"}>▼</button><button data-r="del" aria-label="Remove">✕</button></li>`).join("") ||
      `<li class="hint" style="list-style:none">No stops yet.</li>`;
  }
  document.getElementById("routeList").addEventListener("click", e => {
    const li = e.target.closest("li[data-id]"); if (!li) return;
    const id = li.dataset.id, i = S.route.indexOf(id), r = e.target.dataset.r;
    if (r === "up" && i > 0) [S.route[i - 1], S.route[i]] = [S.route[i], S.route[i - 1]];
    else if (r === "down" && i < S.route.length - 1) [S.route[i + 1], S.route[i]] = [S.route[i], S.route[i + 1]];
    else if (r === "del") S.route.splice(i, 1);
    else if (!r) { focusPin(id); return; }
    persist(); drawRoute(); refreshIcons();
  });
  const fitRoute = () => { if (S.route.length) { closeDrawer(); map.flyToBounds(L.latLngBounds(S.route.map(id => BYID[id]._ll)).pad(0.25), { duration: .6, maxZoom: 6 }); } };
  document.getElementById("routeFit").onclick = fitRoute;
  document.getElementById("routeClear").onclick = () => { S.route = []; persist(); drawRoute(); refreshIcons(); };
  document.getElementById("routePreset").onclick = () => {
    const r = D.routes && D.routes["wishlist-pickups"]; if (!r) return;
    S.route = r.pins.filter(id => BYID[id]); persist(); drawRoute(); refreshIcons(); fitRoute();
  };

  // ---------- legend ----------
  const legend = document.getElementById("legend"), open = new Set();
  function buildLegend() {
    legend.innerHTML = Object.entries(D.sections).map(([k, s]) => `
      <div class="secwrap" data-sec="${k}" style="--c:${s.color}">
        <div class="secrow"><button class="sec" data-hl="${k}" aria-pressed="false"><span class="ico" style="--c:${s.color}">${svg(s.icon)}</span><span class="lbl">${esc(s.label)}<br><span class="n">${s.count} pins</span></span></button>
        <button class="exp" data-exp="${k}" aria-label="Sub-filters for ${esc(s.label)}">▾</button></div>
        <div class="subs" hidden>${Object.entries(s.subcategories).map(([sub, n]) =>
          `<label><input type="checkbox" data-sub="${esc(k + "|" + sub)}"><span>${esc(sub)}</span><em>${n}</em></label>`).join("")}
          <div class="row"><button class="btn ghost" data-all="${k}">All</button><button class="btn ghost" data-none="${k}">None</button></div></div>
      </div>`).join("");
  }
  function renderLegendState() {
    legend.querySelectorAll(".secwrap").forEach(w => {
      const k = w.dataset.sec;
      w.classList.toggle("on", S.hl.has(k)); w.classList.toggle("off", S.hl.size > 0 && !S.hl.has(k));
      w.querySelector(".sec").setAttribute("aria-pressed", S.hl.has(k));
      w.querySelector(".subs").hidden = !open.has(k);
      w.querySelector(".exp").textContent = open.has(k) ? "▴" : "▾";
    });
    legend.querySelectorAll("[data-sub]").forEach(c => c.checked = !S.hiddenSubs.has(c.dataset.sub));
    document.getElementById("clearHl").hidden = S.hl.size === 0;
  }
  legend.addEventListener("click", e => {
    const t = e.target.closest("button"); if (!t) return;
    if (t.dataset.hl) { const k = t.dataset.hl; S.hl.has(k) ? S.hl.delete(k) : S.hl.add(k); }
    else if (t.dataset.exp) { const k = t.dataset.exp; open.has(k) ? open.delete(k) : open.add(k); renderLegendState(); return; }
    else if (t.dataset.all) Object.keys(D.sections[t.dataset.all].subcategories).forEach(s => S.hiddenSubs.delete(t.dataset.all + "|" + s));
    else if (t.dataset.none) Object.keys(D.sections[t.dataset.none].subcategories).forEach(s => S.hiddenSubs.add(t.dataset.none + "|" + s));
    persist(); refresh();
  });
  legend.addEventListener("change", e => { const c = e.target; if (!c.dataset.sub) return; c.checked ? S.hiddenSubs.delete(c.dataset.sub) : S.hiddenSubs.add(c.dataset.sub); persist(); refresh(); });
  document.getElementById("clearHl").onclick = () => { S.hl.clear(); persist(); refresh(); };
  const bindTog = (id, key, after) => { const el = document.getElementById(id); el.checked = !!S[key]; el.onchange = () => { S[key] = el.checked; persist(); after && after(); refresh(); }; };
  bindTog("hideDim", "hideDim"); bindTog("showFound", "showFound");
  document.getElementById("resetFound").onclick = () => { if (confirm(`Clear all ${S.found.size} found marks on this device?`)) { S.found.clear(); persist(); refresh(); } };
  function buildChapters() {
    const c = document.getElementById("chapters");
    c.innerHTML = [1, 2, 3, 4, 5].map(n => `<button data-ch="${n}" aria-pressed="${n === myChapter()}" class="${n === myChapter() ? "on" : ""}">${n}</button>`).join("");
    c.onclick = e => { const b = e.target.closest("[data-ch]"); if (!b) return; S.chapter = +b.dataset.ch; S.revealed.clear(); persist(); buildChapters(); if (popPin) openPin(popPin); };
  }

  // ---------- filters ----------
  function buildFilters() {
    const box = document.getElementById("filters");
    box.innerHTML = Object.entries(FILTERS).map(([k, f]) => {
      const cnt = {}; PINS.forEach(p => { if (!f.scope || f.scope === p.section) { const v = fval(p, k); cnt[v] = (cnt[v] || 0) + 1; } });
      if (!cnt.unknown) cnt.unknown = 0;
      const vals = Object.keys(cnt).sort((a, b) => (a === "unknown") - (b === "unknown") || cnt[b] - cnt[a]);
      return `<div class="fgrp"><div class="fl">${esc(f.label)}</div><div class="chipsel">${vals.map(v =>
        `<button data-f="${k}" data-v="${esc(v)}" class="${(S.excl[k] || []).includes(v) ? "off" : ""}" aria-pressed="${!(S.excl[k] || []).includes(v)}">${esc(v)} <small>${cnt[v]}</small></button>`).join("")}</div></div>`;
    }).join("");
    document.getElementById("clearFilters").hidden = !Object.values(S.excl).some(a => a && a.length);
  }
  document.getElementById("filters").addEventListener("click", e => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    const k = b.dataset.f, v = b.dataset.v, a = S.excl[k] || (S.excl[k] = []);
    const i = a.indexOf(v); i >= 0 ? a.splice(i, 1) : a.push(v);
    persist(); buildFilters(); refresh();
  });
  document.getElementById("clearFilters").onclick = () => { S.excl = {}; persist(); buildFilters(); refresh(); };
  const SPEED = { fast: 0, fastest: 0, quick: 0, medium: 1, moderate: 1, slow: 2 };
  document.getElementById("moneyFast").onclick = () => {
    const list = PINS.filter(p => p.section === "money" && isVisible(p)).sort((a, b) =>
      ((a.speed_minutes ?? 1e9) - (b.speed_minutes ?? 1e9)) || ((SPEED[String(a.speed).toLowerCase()] ?? 9) - (SPEED[String(b.speed).toLowerCase()] ?? 9)) || ((firstDollar(b.money_value) || 0) - (firstDollar(a.money_value) || 0))).slice(0, 80);
    sOut.innerHTML = `<div class="none">Money, fastest first (guide-stated minutes first; “unknown” speed sorts last, then by stated value):</div>` + list.map(resultRow).join("");
    sOut.hidden = false; sOut.scrollIntoView({ block: "nearest" });
  };
  const resultRow = p => `<button data-id="${esc(p.id)}"><span class="ico" style="--c:${SEC[p.section].color}">${svg(SEC[p.section].icon)}</span><span>${esc(p.name)}<small>${esc(p.subcategory)}${p.region ? " · " + esc(p.region) : ""} · ${p.chapter ? "Ch " + p.chapter : "any ch"}${p.section === "money" ? " · " + esc(fval(p, "speed")) + " · " + esc(fval(p, "repeatable")) + (p.money_value ? " · " + esc(String(p.money_value).slice(0, 40)) : "") : ""}${S.found.has(p.id) ? " · ✓ found" : ""}</small></span></button>`;

  // ---------- search ----------
  const sIn = document.getElementById("search"), sOut = document.getElementById("results");
  const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ");
  function doSearch() {
    const q = fold(sIn.value).trim();
    if (!q) { sOut.hidden = true; sOut.innerHTML = ""; return; }
    const words = q.split(" ");
    const hits = [];
    for (const p of PINS) {
      if (words.every(w => p._q.includes(w))) { hits.push(p); if (hits.length >= 60) break; }
    }
    hits.sort((a, b) => (fold(a.name).startsWith(q) ? 0 : 1) - (fold(b.name).startsWith(q) ? 0 : 1));
    sOut.innerHTML = hits.length ? hits.map(resultRow).join("")
      : `<div class="none">No pins match “${esc(sIn.value)}”.</div>`;
    sOut.hidden = false;
  }
  sIn.addEventListener("input", doSearch);
  sOut.addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) focusPin(b.dataset.id); });
  function focusPin(id) {
    const p = BYID[id]; if (!p) return;
    closeDrawer(); sIn.blur();
    map.flyTo(p._ll, Math.max(map.getZoom(), 6.5), { duration: .7 });
    map.once("moveend", () => openPin(p));
  }

  // ---------- drawer (phone) ----------
  const openDrawer = () => document.body.classList.add("drawer");
  const closeDrawer = () => document.body.classList.remove("drawer");
  document.getElementById("openPanel").onclick = openDrawer;
  document.getElementById("closePanel").onclick = closeDrawer;

  // tap-to-read coordinates
  // nearest pins to a tapped point (visible pins only)
  const near = document.getElementById("nearby"), nearList = document.getElementById("nearList");
  let nearMark = null;
  function showNearest(x, y) {
    const list = PINS.filter(isVisible).map(p => [Math.hypot(p.x - x, p.y - y), p]).sort((a, b) => a[0] - b[0]).slice(0, 8);
    document.getElementById("nearXY").textContent = `X ${Math.round(x)}, Y ${Math.round(y)} · nearest pins`;
    nearList.innerHTML = list.map(([d, p]) => resultRow(p).replace("</small>", ` · ${d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km"}</small>`)).join("") || `<div class="none hint" style="padding:12px">No visible pins.</div>`;
    near.hidden = false;
    if (nearMark) map.removeLayer(nearMark);
    nearMark = L.circleMarker(ll(x, y), { radius: 9, color: "#fff", weight: 3, fillColor: "#ff4f9a", fillOpacity: 1, interactive: false }).addTo(map);
  }
  const hideNearest = () => { near.hidden = true; if (nearMark) { map.removeLayer(nearMark); nearMark = null; } };
  nearList.addEventListener("click", e => { const b = e.target.closest("[data-id]"); if (b) { hideNearest(); focusPin(b.dataset.id); } });
  document.getElementById("nearClose").onclick = hideNearest;
  map.on("click", e => { closeDrawer(); showNearest(e.latlng.lng, e.latlng.lat); });
  // reopen where he left off
  map.on("moveend", () => { const c = map.getCenter(); save("view", { x: Math.round(c.lng), y: Math.round(c.lat), z: map.getZoom() }); });
  map.on("moveend", refreshIcons); map.on("zoomend", () => { refreshDots(); refreshIcons(); });

  // ---------- build ----------
  function build(d) {
    D = d; SEC = d.sections;
    // lean pins.json: keys equal to d.defaults are omitted, sources are indexes into d.src
    const DEF = d.defaults || {}, SRC = d.src || [];
    (d.pins || []).forEach(p => {
      for (const k in DEF) if (!(k in p)) p[k] = DEF[k];
      p.sources = (p.sources || []).map(i => typeof i === "number" ? { name: SRC[i].n, url: SRC[i].u } : { name: i.name || i.n, url: i.url || i.u });
    });
    PINS = (d.pins || []).filter(p => typeof p.x === "number" && typeof p.y === "number" && SEC[p.section]);
    PINS.forEach(p => {
      BYID[p.id] = p; p._ll = ll(p.x, p.y);
      p._band = payoutBand(p);
      p._q = fold([p.name, p.subcategory, p.set, p.region, SEC[p.section].label, p.notes].join(" "));
      p._dot = L.circleMarker(p._ll, Object.assign({ renderer: dotRenderer, bubblingMouseEvents: false }, dotStyle(p)));
      p._dot.on("click", () => openPin(p));
    });
    buildLegend(); buildChapters(); buildFilters(); drawRoute(); refresh();
    document.getElementById("dataInfo").textContent = `${PINS.length} pins · data built ${String(d.generated || "").slice(0, 16).replace("T", " ")} · coords: ${d.coord_system_desc || d.coord_system}`;
    const m = location.hash.match(/pin=([^&]+)/);
    if (m && BYID[decodeURIComponent(m[1])]) focusPin(decodeURIComponent(m[1]));
  }
  fetch("pins.json", { cache: "no-cache" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(build)
    .catch(e => { document.getElementById("dataInfo").textContent = "Could not load pins.json: " + e; console.error("pins.json", e); });
  window.gtaMap = { map, S, get pins() { return PINS; }, get data() { return D; }, openPin: id => openPin(BYID[id]), focusPin, showNearest, toggleFound, toggleRoute, refresh };
})();
