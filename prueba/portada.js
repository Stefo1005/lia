/* Lo común a las 3 versiones de portada en prueba (/prueba/a, b, c). Datos reales del Radar.
   Reglas: una sola razón por tarjeta y con evidencia; la rebaja que anuncia la tienda se dice como tal;
   sin fotos copiadas de las tiendas (decisión del 25/12/2026); bloques vacíos no se muestran. */
(() => {
  const { esc, get, go, seen, link } = LIA;

  const ICON = {
    laptops: '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="10" y="6" width="44" height="28" rx="3" fill="currentColor"/><rect x="14" y="10" width="36" height="20" rx="1.5" fill="#ff4a1c"/><path d="M4 38h56l-3 5H7z" fill="currentColor"/></svg>',
    smartphones: '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="21" y="2" width="22" height="44" rx="5" fill="currentColor"/><rect x="24" y="8" width="16" height="31" rx="2" fill="#ff4a1c"/><circle cx="32" cy="42.5" r="1.6" fill="#ff4a1c"/></svg>',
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
      <a class="op-pic" href="${esc(link("producto/?id=" + p.id))}" aria-hidden="true" tabindex="-1">${ICON[p.category] || ICON.laptops}<span>${esc(p.brand || p.kind)}</span></a>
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

  window.Portada = { ICON, reason, card, tiles, askLinks, searchTo, why, load, ASK };
})();
