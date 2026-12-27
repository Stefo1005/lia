/* LIA: lo común de Radar, Ficha, Comparar y Guardados (y la barra móvil de la portada).
   - API: el mismo servidor que usa el chat. GET con tiempo límite, reintentos y contador mientras Render despierta.
   - Guardados y Comparar viven en ESTE navegador (localStorage): sin cuenta y sin datos personales.
   - Insignias: el mismo significado en todas las pantallas (cumple, no cumple, no informa, no verificado,
     desactualizado). Nada se muestra como confirmado si el dato no lo respalda. */
(() => {
  const base = document.body.dataset.base || "./";
  const API = (() => {
    const q = new URLSearchParams(location.search).get("api");
    if (q) return q.replace(/\/$/, "");
    if (location.hostname.endsWith("github.io")) return "https://lia-api-zl2k.onrender.com";
    return location.protocol === "file:" ? "http://127.0.0.1:8000" : location.origin;
  })();
  const apiParam = new URLSearchParams(location.search).get("api");
  const link = (path) => base + path + (apiParam ? (path.includes("?") ? "&" : "?") + "api=" + encodeURIComponent(apiParam) : "");

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------------ red
  // Un GET con tiempo límite propio. Si el servidor duerme (Render gratis tarda ~50 s), reintenta con
  // espera creciente y avisa cada segundo cuánto lleva. Un 4xx no se reintenta.
  async function get(path, { timeout = 20000, total = 95000, onWait } = {}) {
    const t0 = Date.now();
    let tick = null, waiting = false;
    const startTick = () => {
      if (tick || !onWait) return;
      waiting = true;
      onWait(Math.round((Date.now() - t0) / 1000));
      tick = setInterval(() => onWait(Math.round((Date.now() - t0) / 1000)), 1000);
    };
    const slow = setTimeout(startTick, 3500);
    try {
      for (let i = 0; ; i++) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), timeout);
        try {
          const r = await fetch(API + path, { signal: ctl.signal });
          if (!r.ok) {
            const e = new Error("http " + r.status); e.status = r.status;
            try { e.detail = (await r.json()).detail; } catch (_) {}
            throw e;
          }
          return await r.json();
        } catch (e) {
          if ((e.status && e.status < 500) || Date.now() - t0 > total) throw e;
          startTick();
          await sleep(Math.min(1500 * 2 ** i, 8000) + Math.random() * 600);
        } finally { clearTimeout(timer); }
      }
    } finally {
      clearTimeout(slow); if (tick) clearInterval(tick);
      if (waiting && onWait) onWait(null);
    }
  }
  // despertar al servidor apenas carga la página, sin bloquear nada
  fetch(API + "/api/v1/health").catch(() => {});

  const sid = () => sessionStorage.getItem("lia_sid") || "";
  const go = (url, from) => {
    if (!url) return "#";
    if (/^https:\/\//i.test(url)) return url;
    if (!url.startsWith("/")) return "#";
    const s = sid();
    return API + url + (url.includes("?") ? "&" : "?") + new URLSearchParams({ ...(s ? { s } : {}), f: from || "" });
  };

  // ------------------------------------------------------------------ formato
  const seen = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString("es-PE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const day = (iso) => {
    const d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("es-PE", { day: "numeric", month: "short" });
  };
  const soles = (v) => v == null ? "" : "S/ " + Number(v).toLocaleString("es-PE", { maximumFractionDigits: Number.isInteger(v) ? 0 : 2 });

  // ------------------------------------------------------------------ guardados y comparar (este navegador)
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} refreshCounts(); };
  const known = new Map();           // productos vistos en esta página, para guardar su foto
  const remember = (p) => { if (p && p.id) known.set(p.id, p); return p; };

  const saved = {
    all: () => read("lia_saved", {}),
    list: () => Object.values(saved.all()).sort((a, b) => b.saved_at.localeCompare(a.saved_at)),
    has: (id) => id in saved.all(),
    add(p) {
      const all = saved.all();
      const b = p.best || {};
      all[p.id] = { id: p.id, title: p.title, category: p.category, specs: p.specs || "",
        price_value: b.price_value ?? null, price: b.price || "", merchant: b.merchant || "",
        saved_at: new Date().toISOString(), target: null };
      write("lia_saved", all);
    },
    remove(id) { const all = saved.all(); delete all[id]; write("lia_saved", all); },
    target(id, v) { const all = saved.all(); if (all[id]) { all[id].target = v > 0 ? v : null; write("lia_saved", all); } },
    clear() { write("lia_saved", {}); },
  };
  const compare = {
    ids: () => read("lia_compare", []),
    has: (id) => compare.ids().includes(id),
    toggle(id) {
      let ids = compare.ids();
      if (ids.includes(id)) { write("lia_compare", ids.filter((x) => x !== id)); return "out"; }
      if (ids.length >= 3) return "full";
      write("lia_compare", [...ids, id]); return "in";
    },
    set(ids) { write("lia_compare", ids.slice(0, 3)); },
  };

  // botones Guardar y Comparar: funcionan en cualquier página con data-save / data-compare
  const actions = (p, from) => `
    <a class="btn small" href="${esc(link("producto/?id=" + encodeURIComponent(p.id)))}">Ver ficha</a>
    <button class="btn small${saved.has(p.id) ? " on" : ""}" type="button" data-save="${esc(p.id)}" aria-pressed="${saved.has(p.id)}">${saved.has(p.id) ? "★ Guardado" : "☆ Guardar"}</button>
    <button class="btn small${compare.has(p.id) ? " on" : ""}" type="button" data-compare="${esc(p.id)}" aria-pressed="${compare.has(p.id)}">${compare.has(p.id) ? "✓ Comparando" : "+ Comparar"}</button>`;

  function paintButtons(id) {
    document.querySelectorAll(`[data-save="${CSS.escape(id)}"]`).forEach((b) => {
      const on = saved.has(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "★ Guardado" : "☆ Guardar";
    });
    document.querySelectorAll(`[data-compare="${CSS.escape(id)}"]`).forEach((b) => {
      const on = compare.has(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); b.textContent = on ? "✓ Comparando" : "+ Comparar";
    });
  }
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-save]");
    if (s) {
      const id = s.dataset.save;
      if (saved.has(id)) { saved.remove(id); toast("Lo quité de tus guardados"); }
      else if (known.has(id)) { saved.add(known.get(id)); toast("Guardado en este navegador. Te muestro si cambia su precio."); }
      paintButtons(id);
      return;
    }
    const c = e.target.closest("[data-compare]");
    if (c) {
      const r = compare.toggle(c.dataset.compare);
      if (r === "full") toast("Ya tienes 3 para comparar. Quita uno primero.");
      else if (r === "in") toastLink(compare.ids().length > 1 ? `Listo: ${compare.ids().length} para comparar` : "Elige otro para comparar", compare.ids().length > 1 ? "comparar/" : null);
      paintButtons(c.dataset.compare);
    }
  });

  // ------------------------------------------------------------------ aviso flotante
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.append(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("in");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("in"), 2800);
  }
  function toastLink(msg, path) {
    toast(msg);
    if (path) { toastEl.style.pointerEvents = "auto"; toastEl.innerHTML = `${esc(msg)} · <a href="${esc(link(path))}" style="color:inherit">Ver →</a>`; setTimeout(() => (toastEl.style.pointerEvents = "none"), 2800); }
  }

  // ------------------------------------------------------------------ insignias
  const badge = (cls, text, title) => `<span class="badge ${cls}"${title ? ` title="${esc(title)}"` : ""}>${esc(text)}</span>`;
  const trust = (t) => ({
    verificada: badge("ok", "🛡️ Tienda verificada"), parcial: badge("ok", "🛡️ Verificada en parte"),
    con_observaciones: badge("warn", "⚠️ Tienda con observaciones"),
  })[t?.level] || badge("unv", "Tienda aún sin verificar");
  const peru = (p) => {
    if (!p) return "";
    const first = (s) => (p.items.find((x) => x.estado === s) || {}).texto;
    if (p.level === "ok") return badge("ok", "✓ Lista para Perú");
    if (p.level === "atencion") return badge("warn", "⚠️ " + (first("atencion") || "Revisa antes de comprar"));
    if (p.level === "problema") return badge("bad", "⛔ " + (first("problema") || "Ojo antes de comprar"));
    return badge("unk", "? Perú: la tienda no informa");
  };
  const change = (c) => !c ? "" : c.direction === "bajo"
    ? badge("down", `▼ Bajó ${Math.abs(c.pct)}%`, `De ${c.from} a ${c.to} el ${day(c.at)}`)
    : badge("up", `▲ Subió ${c.pct}%`, `De ${c.from} a ${c.to} el ${day(c.at)}`);
  const spread = (s) => !s ? "" : badge("", `🏬 En ${s.stores} tiendas · ${s.diff} de diferencia`);
  const coverage = (c) => !c ? "" : c.status === "sufficient" ? badge("ok", `📈 ${c.days} días de historial`)
    : badge("unk", c.status === "forming" ? `⏳ Historial en formación (${c.days} d)` : `⏳ Historial: día ${c.days} de ${c.min_days}`);
  const fresh = (o) => o.freshness === "fresh" ? "" : badge("old", "Precio por confirmar");
  const stock = (o) => o.stock_code === "in_stock" ? "" : o.stock_code === "out_of_stock" ? badge("bad", "Agotado") : badge("unk", "Stock por confirmar");
  const legend = () => `<div class="legend" aria-label="Qué significa cada marca">${badge("ok", "Cumple")}${badge("bad", "No cumple")}${badge("unk", "No informa")}${badge("unv", "No verificado")}${badge("old", "Desactualizado")}</div>`;

  // ------------------------------------------------------------------ gráfico (SVG, sin librerías)
  const COLORS = ["var(--acc)", "var(--ink)", "#2f7dd1", "#8a5cd6", "#1e9e8a"];
  function chart(series, opts = {}) {
    const pts = series.flatMap((s) => s.points);
    if (!pts.length) return "";
    const W = 640, H = 220, L = 58, R = 14, T = 14, B = 28;
    const xs = pts.map((p) => +new Date(p.at)), ys = pts.map((p) => p.price);
    let x0 = Math.min(...xs, opts.since ? +new Date(opts.since) : Infinity), x1 = Math.max(...xs);
    if (x1 - x0 < 864e5) x0 = x1 - 864e5;           // al menos un día de ancho
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pad = Math.max((y1 - y0) * 0.15, y1 * 0.03, 10); y0 -= pad; y1 += pad;
    const X = (t) => L + (t - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const grid = [0, 0.5, 1].map((f) => { const v = y0 + (y1 - y0) * f; return `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(soles(Math.round(v)))}</text>`; }).join("");
    const lines = series.map((s, i) => {
      const p = s.points.map((q) => [X(+new Date(q.at)), Y(q.price)]);
      if (!p.length) return "";
      let d = `M${p[0][0]},${p[0][1]}`;
      for (let k = 1; k < p.length; k++) d += `H${p[k][0]}V${p[k][1]}`;       // escalón: el precio se mantiene hasta que cambia
      const last = p[p.length - 1];
      return `<path d="${d}" fill="none" stroke="${COLORS[i % COLORS.length]}" stroke-width="2.5" stroke-linejoin="round"/>
        <circle cx="${last[0]}" cy="${last[1]}" r="4.5" fill="${COLORS[i % COLORS.length]}"/>`;
    }).join("");
    const label = opts.label || "Evolución del precio observado";
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">${grid}
      <text x="${L}" y="${H - 6}">${esc(day(new Date(x0).toISOString()))}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">Hoy</text>${lines}</svg>
      <div class="keys">${series.map((s, i) => `<span><i style="background:${COLORS[i % COLORS.length]}"></i>${esc(s.merchant)}</span>`).join("")}</div>`;
  }

  // ------------------------------------------------------------------ navegación
  const ICON = {
    inicio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    radar: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 12l5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    comparar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="7" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><rect x="14" y="5" width="7" height="14" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    guardados: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  };
  const PAGES = [["inicio", "Inicio", ""], ["radar", "Radar", "radar/"], ["comparar", "Comparar", "comparar/"], ["guardados", "Guardados", "guardados/"]];
  const LOGO = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#ff4a1c"/><path d="M11 10v20h12" stroke="#fff" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28.5" cy="13.5" r="3.5" fill="#fff"/></svg>';
  const countOf = (k) => k === "guardados" ? Object.keys(saved.all()).length || "" : k === "comparar" ? compare.ids().length || "" : "";

  function nav(active, { top = true } = {}) {
    if (top) {
      const n = document.createElement("nav");
      n.className = "lnav"; n.setAttribute("aria-label", "Principal");
      n.innerHTML = `<div class="wrap"><a class="logo" href="${esc(link(""))}" aria-label="LIA, inicio">${LOGO}LIA</a><ul>${PAGES.map(([k, t, p]) =>
        `<li><a href="${esc(link(p))}"${k === active ? ' aria-current="page"' : ""}>${t}<span class="count" data-count="${k}">${countOf(k)}</span></a></li>`).join("")}</ul></div>`;
      document.body.prepend(n);
    }
    const b = document.createElement("nav");
    b.className = "bnav"; b.setAttribute("aria-label", "Secciones");
    b.innerHTML = PAGES.map(([k, t, p]) => `<a href="${esc(link(p))}"${k === active ? ' aria-current="page"' : ""}>${ICON[k]}<span>${t}</span><span class="count" data-count="${k}">${countOf(k)}</span></a>`).join("");
    document.body.append(b);
    document.body.classList.add("has-bnav");
  }
  function refreshCounts() { document.querySelectorAll("[data-count]").forEach((el) => (el.textContent = countOf(el.dataset.count))); }
  addEventListener("storage", () => refreshCounts());

  const face = '<svg class="face" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="#ff4a1c"/><ellipse cx="15" cy="18.5" rx="2.2" ry="3" fill="#fff"/><ellipse cx="25" cy="18.5" rx="2.2" ry="3" fill="#fff"/><path d="M15.5 25.5q4.5 3 9 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
  const fab = () => document.body.insertAdjacentHTML("beforeend", `<a class="ask-fab" href="${esc(link(""))}#chat">${face}<span>Pregúntale a LIA</span></a>`);

  // estados: cargando, esperando al servidor, error con reintento, vacío
  const waitText = (s) => s == null ? "" : s < 8 ? "Conectando con LIA…" : `Despertando el servidor… ${s} s. La primera visita del día tarda hasta un minuto.`;
  const errorState = (msg, retryId) => `<div class="state" role="alert">${face}<b>No pude conectarme</b><p>${esc(msg || "Revisa tu internet o inténtalo en un momento.")}</p><button class="btn primary" type="button" id="${retryId}">Reintentar</button></div>`;
  const emptyState = (title, text, extra = "") => `<div class="state">${face}<b>${esc(title)}</b><p>${esc(text)}</p>${extra}</div>`;

  // Foto que publica la propia tienda: se muestra desde su web con el crédito; si no carga, se quita sin romper nada.
  const imageUrl = (p) => (p && p.image && /^https:\/\//.test(p.image.url) ? p.image.url : null);
  const photo = (p, cls = "") => imageUrl(p)
    ? `<figure class="photo ${cls}"><img src="${esc(imageUrl(p))}" alt="Foto de ${esc(p.title)}" loading="lazy" decoding="async"
        referrerpolicy="no-referrer" onerror="this.parentNode.remove()"><figcaption>${esc(p.image.credit)}</figcaption></figure>` : "";

  window.LIA = { API, base, link, esc, photo, imageUrl, get, go, seen, day, soles, saved, compare, remember, actions, paintButtons, toast,
    badge, trust, peru, change, spread, coverage, fresh, stock, legend, chart, nav, fab, face, waitText, errorState, emptyState, reduce };
})();
