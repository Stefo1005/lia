/* La vitrina de la portada (index.html) y de las versiones en /prueba. Datos reales del Radar.
   Reglas: una sola razón por tarjeta y con evidencia; la rebaja que anuncia la tienda se dice como tal;
   foto: la que publica la tienda, mostrada desde su web con crédito (decisión del 27/12/2026), o una ilustración;
   bloques vacíos no se muestran. */
(() => {
  const { esc, get, go, seen, link } = LIA;

  const ICON = {
    laptops: '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="10" y="6" width="44" height="28" rx="3" fill="currentColor"/><rect x="14" y="10" width="36" height="20" rx="1.5" fill="#ff4a1c"/><path d="M4 38h56l-3 5H7z" fill="currentColor"/></svg>',
    smartphones: '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="21" y="2" width="22" height="44" rx="5" fill="currentColor"/><rect x="24" y="8" width="16" height="31" rx="2" fill="#ff4a1c"/><circle cx="32" cy="42.5" r="1.6" fill="#ff4a1c"/></svg>',
  };

  // Ilustración propia de cada equipo (no es foto de la tienda): forma según el tipo, color por marca,
  // la marca y el tamaño de pantalla en la pantalla, y aspecto gamer si tiene tarjeta de video dedicada.
  const PALETTE = [["#ff6a3d", "#ffb547"], ["#5b5bf7", "#b06cf2"], ["#0fa39a", "#5ad1b6"], ["#ef476f", "#ff9fb2"],
    ["#1f6feb", "#58c4ff"], ["#7c4dff", "#ff5fa2"], ["#159a4b", "#9bd84a"], ["#0077b6", "#00b4d8"]];
  const hue = (brand) => PALETTE[[...String(brand || "").toLowerCase()].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % PALETTE.length];
  function art(p) {
    const brand = String(p.brand || p.kind || "").slice(0, 12), [c1, c2] = p.gaming ? ["#2a0f4a", "#ff2e88"] : hue(p.brand);
    const inch = ((p.specs || "").match(/(\d{1,2}(?:\.\d)?)"/) || [])[1], id = "g" + String(p.id).replace(/[^a-z0-9]/gi, "").slice(0, 12);
    const grad = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>`;
    const wave = (x, y, w, h) => `<path d="M${x} ${y + h * .62} q${w * .25} ${-h * .3} ${w * .5} 0 t${w * .5} 0 V${y + h} H${x}z" fill="#fff" opacity=".16"/>`;
    const label = (x, y, fs) => `<text x="${x}" y="${y}" text-anchor="middle" font-family="Sofia Sans Condensed,sans-serif" font-weight="800" font-size="${fs}" fill="#fff">${esc(brand.toUpperCase())}</text>`;
    if (p.category === "smartphones") {
      const fs = Math.min(15, 86 / Math.max(brand.length, 1));
      return `<svg viewBox="0 0 200 130" role="img" aria-label="Ilustración de celular ${esc(brand)}">${grad}
        <g transform="rotate(9 128 66)"><rect x="104" y="8" width="54" height="112" rx="12" fill="url(#${id})"/><rect x="104" y="8" width="54" height="112" rx="12" fill="#000" opacity=".22"/>
          <rect x="111" y="15" width="24" height="30" rx="7" fill="#1c1715"/><circle cx="117.5" cy="23" r="4.2" fill="#3b3330"/><circle cx="128.5" cy="23" r="4.2" fill="#3b3330"/><circle cx="117.5" cy="36" r="4.2" fill="#3b3330"/></g>
        <rect x="58" y="4" width="60" height="122" rx="13" fill="#1c1715"/><rect x="62" y="8" width="52" height="114" rx="10" fill="url(#${id})"/>${wave(62, 8, 52, 114)}
        <rect x="80" y="13" width="16" height="5" rx="2.5" fill="#1c1715"/>${label(88, 68, fs)}${inch ? `<text x="88" y="84" text-anchor="middle" font-family="Instrument Sans,sans-serif" font-weight="600" font-size="9" fill="#fff" opacity=".85">${esc(inch)}″</text>` : ""}</svg>`;
    }
    const fs = Math.min(24, 190 / Math.max(brand.length, 1));
    return `<svg viewBox="0 0 200 130" role="img" aria-label="Ilustración de laptop ${esc(brand)}${p.gaming ? " gamer" : ""}">${grad}
      <rect x="30" y="6" width="140" height="94" rx="8" fill="#1c1715"/><rect x="36" y="12" width="128" height="82" rx="3" fill="url(#${id})"/>${wave(36, 12, 128, 82)}
      ${p.gaming ? `<path d="M36 80 L164 52 V58 L36 86z" fill="#22e3ff" opacity=".55"/><text x="44" y="26" font-family="Instrument Sans,sans-serif" font-weight="700" font-size="8.5" fill="#fff" opacity=".9">GAMER</text>` : ""}
      ${label(100, 56, fs)}${inch ? `<text x="100" y="72" text-anchor="middle" font-family="Instrument Sans,sans-serif" font-weight="600" font-size="10" fill="#fff" opacity=".88">${esc(inch)}″</text>` : ""}
      <path d="M10 102 H190 L180 116 Q178 119 174 119 H26 Q22 119 20 116z" fill="#2b2421"/><rect x="86" y="102" width="28" height="3.5" rx="1.75" fill="#4a3f3a"/>
      ${p.gaming ? `<rect x="22" y="117" width="156" height="2" rx="1" fill="#ff2e88" opacity=".8"/>` : ""}</svg>`;
  }
  const tint = (p) => { const [c1] = p.gaming ? ["#7c3aed"] : hue(p.brand); return `background:linear-gradient(160deg,color-mix(in srgb,${c1} 16%,var(--card)),color-mix(in srgb,${c1} 5%,var(--card)))`; };

  // con foto de la tienda si la publica; si no hay o no carga, la ilustración
  const pic = (p) => {
    const href = esc(link("producto/?id=" + p.id)), img = LIA.imageUrl(p);
    return img
      ? `<a class="op-pic has-img" href="${href}" aria-hidden="true" tabindex="-1"><img class="op-img" src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')">${art(p)}<span class="op-ill op-credit">${esc(p.image.credit)}</span><span class="op-ill op-fallback">Ilustración</span></a>`
      : `<a class="op-pic" href="${href}" aria-hidden="true" tabindex="-1" style="${tint(p)}">${art(p)}<span class="op-ill">Ilustración</span></a>`;
  };

  // la única razón que muestra la tarjeta, en orden de fuerza de la evidencia
  function reason(p) {
    const c = p.change, s = p.spread, a = p.best.announced;
    if (c && c.direction === "bajo") return { kind: "bajo", cls: "down", text: `▼ Bajó ${LIA.soles(c.from_value - c.to_value)} (${Math.abs(c.pct)}%)`, note: `Antes lo vi a ${c.from}, el ${LIA.day(c.at)}.` };
    if (s) return { kind: "tiendas", cls: "", text: `🏬 ${s.diff} menos que en otra tienda`, note: `Mismo modelo en ${s.stores} tiendas: de ${s.min} a ${s.max}.` };
    if (a) return { kind: "anunciada", cls: "unv", text: `🏷️ La tienda anuncia −${a.pct}%`, note: a.store_wide
      ? `Dice que antes costaba ${a.before}. Ojo: esta tienda muestra “precio antes” en casi todo su catálogo.`
      : `Dice que antes costaba ${a.before}. Aún no lo verifico con mi historial.` };
    if (c) return { kind: "subio", cls: "up", text: `▲ Subió ${Math.abs(c.pct)}%`, note: `Antes lo vi a ${c.from}.` };
    return null;
  }

  function card(p, { from = "inicio", compact = false } = {}) {
    LIA.remember(p);
    const r = reason(p), b = p.best;
    return `<article class="op${compact ? " compact" : ""}">
      ${pic(p)}
      <div class="op-body">
        ${r ? `<span class="badge ${r.cls}">${esc(r.text)}</span>` : ""}
        <h3><a href="${esc(link("producto/?id=" + p.id))}">${esc(p.title)}</a></h3>
        ${p.specs ? `<p class="specs">${esc(p.specs)}</p>` : ""}
        <div class="op-price"><span class="price">${esc(b.price)}</span>${r && r.kind === "anunciada" ? `<s class="sub">${esc(b.announced.before)}</s>` : ""}</div>
        <p class="sub">en <b>${esc(b.merchant)}</b> · leído el ${esc(seen(b.seen_at))}</p>
        ${r ? `<p class="sub op-note">${esc(r.note)}</p>` : ""}
        <div class="acts">${LIA.actions(p, from)}</div>
      </div>
    </article>`;
  }

  // bloques para explorar: solo los que tienen equipos
  function tiles(f) {
    const L = f.laptops || { total: 0, under: {}, gaming: 0 }, S = f.smartphones || { total: 0, under: {}, gaming: 0 };
    const t = [
      ["💻", "Laptops", L.total, "radar/?cat=laptops"],
      ["📱", "Celulares", S.total, "radar/?cat=smartphones"],
      ["🎮", "Laptops gamer", L.gaming, "radar/?cat=laptops&gaming=1"],
      ["📱", "Celulares hasta S/ 1,000", S.under["1000"], "radar/?cat=smartphones&max=1000"],
      ["💻", "Laptops hasta S/ 2,000", L.under["2000"], "radar/?cat=laptops&max=2000"],
      ["💻", "Laptops hasta S/ 3,000", L.under["3000"], "radar/?cat=laptops&max=3000"],
      ["📱", "Celulares hasta S/ 2,000", S.under["2000"], "radar/?cat=smartphones&max=2000"],
    ].filter((x) => x[2] > 0);
    return t.map(([ic, name, n, path]) => `<a class="tile" href="${esc(link(path))}"><span class="ic" aria-hidden="true">${ic}</span><b>${esc(name)}</b><span class="sub">${n} equipo${n === 1 ? "" : "s"}</span></a>`).join("");
  }

  const ASK = ["Laptop para la universidad hasta S/ 2,500", "Celular con buena cámara hasta S/ 1,500", "¿Qué laptop me sirve para Valorant?", "Compara el Galaxy A17 con el A57"];
  const askLinks = (list = ASK) => list.map((q) => `<a class="sug" href="${esc(link("?q=" + encodeURIComponent(q)))}">${esc(q)}</a>`).join("");
  const searchTo = (form) => form.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = form.querySelector("input").value.trim();
    location.href = link(q ? "?q=" + encodeURIComponent(q) : "");
  });

  const WHY = [
    ["🏬", "El mismo modelo en varias tiendas", "Junto la misma versión aunque cada tienda la llame distinto, y te digo dónde cuesta menos."],
    ["🕒", "Precio con tienda y hora", "Cada precio dice dónde y cuándo lo leí. Confírmalo en la tienda antes de pagar."],
    ["❔", "Te digo lo que falta", "Si la tienda no informa la garantía o el peso, lo marco. No lo invento."],
    ["🎮", "¿Le corre lo que usas?", "Cruzo tus juegos y programas con las piezas de cada equipo."],
    ["🚫", "Nadie paga por salir primero", "El orden sale de una fórmula fija. Las tiendas no compran posiciones."],
    ["🛒", "Compras en la tienda", "Te llevo a su web. Yo no cobro ni recibo tu pago."],
  ];
  const why = () => WHY.map(([ic, t, p]) => `<div class="why"><span class="ic" aria-hidden="true">${ic}</span><h3>${esc(t)}</h3><p>${esc(p)}</p></div>`).join("");

  async function load(onWait) {
    const [all, ann, health] = await Promise.all([
      get("/api/v1/radar?limit=60&facets=true", { onWait }),
      get("/api/v1/radar?change=anunciada&limit=6", { onWait }),
      get("/api/v1/health", { onWait }).catch(() => ({})),
    ]);
    return shape(all, ann, health);
  }

  // Copia de la vitrina que se publica con la web cada pocas horas (tools/build_pages.py): se ve al instante
  // aunque el servidor esté dormido; luego load() la reemplaza con lo último. Si no está, no pasa nada.
  async function snapshot() {
    try {
      const r = await fetch(LIA.base + "data/vitrina.json", { cache: "no-cache" });
      if (!r.ok) return null;
      const s = await r.json();
      return shape(s.all, s.ann, s.health || {});
    } catch (_) { return null; }
  }

  function shape(all, ann, health) {
    const items = all.items;
    const groups = {
      bajo: items.filter((p) => p.change && p.change.direction === "bajo"),
      tiendas: items.filter((p) => p.spread).sort((a, b) => b.spread.diff_value - a.spread.diff_value),
      anunciada: ann.items.filter((p) => !p.best.announced.store_wide).concat(ann.items.filter((p) => p.best.announced.store_wide)),
    };
    // lo destacado: primero bajadas, luego diferencias entre tiendas, luego rebajas anunciadas; sin repetir
    const seenIds = new Set(), top = [];
    for (const p of [...groups.bajo, ...groups.tiendas, ...groups.anunciada]) if (!seenIds.has(p.id)) { seenIds.add(p.id); top.push(p); }
    // "hoy" solo si la lectura es de hoy: la tarea diaria a veces corre con horas de retraso
    const read = all.observed_until ? new Date(all.observed_until) : null;
    const dayKey = (d) => d.toLocaleDateString("es-PE");
    const yesterday = new Date(Date.now() - 864e5);
    const when = !read ? "en mi última lectura" : dayKey(read) === dayKey(new Date()) ? "hoy"
      : dayKey(read) === dayKey(yesterday) ? "ayer" : "el " + read.toLocaleDateString("es-PE", { day: "numeric", month: "long" });
    const hour = read ? read.toLocaleTimeString("es-PE", { hour: "numeric", minute: "2-digit" }) : "";
    return { all, groups, top, facets: all.facets || {}, stores: health.stores, total: all.counts.productos,
      when, Whence: when.charAt(0).toUpperCase() + when.slice(1), hour, coverage: all.coverage };
  }

  window.Portada = { ICON, art, reason, card, tiles, askLinks, searchTo, why, load, snapshot, ASK };
})();
