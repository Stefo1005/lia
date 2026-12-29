// Alertas de precio por correo. El formulario solo aparece si la API dice que están activas (/api/v1/alerts/status).
// Mientras estén apagadas se muestra "Avísame si baja · Próximamente": el clic se cuenta de forma anónima
// (solo el producto; sin correo, sin IP, sin cookie) para saber si vale la pena encenderlas.
// Uso: <div data-alert-product="<id del producto>"></div> y LIAAlerts.mount().
(() => {
  const { esc, get, API, link } = LIA;
  let status = null;
  const getStatus = () => (status ||= get("/api/v1/alerts/status").catch(() => ({ enabled: false })));

  async function post(path, body) {
    const r = await fetch(API + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    let d = {};
    try { d = await r.json(); } catch (_) {}
    if (!r.ok) throw new Error(typeof d.detail === "string" ? d.detail : "Revisa los datos e inténtalo de nuevo.");
    return d;
  }

  const form = (s, id) => `<details class="alert-box"><summary>🔔 Avísame si baja</summary>
    <form class="alert-form" novalidate>
      <p class="sub">Dime cuánto quieres pagar y te aviso por correo si lo veo a ese precio o menos. Leo las tiendas una vez al día. No necesitas cuenta.</p>
      <label>Tu correo<input type="email" name="email" required maxlength="254" autocomplete="email" aria-describedby="${id}-msg"></label>
      <label>Avísame si llega a (opcional; si lo dejas vacío, te aviso con cualquier bajada)<input type="number" name="target" min="1" max="100000" step="1" inputmode="numeric" placeholder="S/" aria-describedby="${id}-msg"></label>
      <label class="ck"><input type="checkbox" name="accept" aria-describedby="${id}-msg"><span>${esc(s.texts.alerts)}</span></label>
      <p class="sub alert-notice">${esc(s.notice)} <a href="${esc(s.policy_url)}" target="_blank" rel="noopener">Política de privacidad</a>.</p>
      <p class="sub">Tu correo no se envía a la IA. Se usa para gestionar esta alerta y enviarte los mensajes que pidas.${s.promos_enabled ? " Las promociones son aparte y opcionales: te las ofrezco después de confirmar." : ""}</p>
      <button class="btn primary" type="submit">Solicitar alerta</button>
      <p class="alert-msg" id="${id}-msg" role="status" aria-live="polite"></p>
    </form></details>`;

  const soon = () => `<div class="alert-box alert-soon">
    <button class="soon-btn" type="button">🔔 Avísame si baja <span class="soon-tag">Próximamente</span></button>
    <p class="alert-msg" role="status" aria-live="polite"></p></div>`;

  function bindSoon(el) {
    const btn = el.querySelector("button"), msg = el.querySelector(".alert-msg"), key = "lia_interes_" + el.dataset.alertProduct;
    btn.addEventListener("click", () => {
      btn.disabled = true;
      let counted = false;
      try { counted = localStorage.getItem(key) === "1"; localStorage.setItem(key, "1"); } catch (_) {}
      if (!counted) post("/api/v1/alerts/interest", { product_id: el.dataset.alertProduct,
        source: location.pathname.includes("/p/") ? "seo" : "ficha" }).catch(() => {});      // un clic por equipo y navegador
      msg.textContent = "¡Gracias! Estoy preparando los avisos de precio por correo y tu clic me dice que te sirven. Mientras tanto, guarda el modelo y te muestro si cambia de precio.";
    });
  }

  function bind(el) {
    const f = el.querySelector("form"), msg = f.querySelector(".alert-msg"), btn = f.querySelector("button");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.className = "alert-msg";
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(f.email.value.trim())) { msg.textContent = "Ese correo no parece válido. Revísalo, por favor."; msg.classList.add("bad"); f.email.focus(); return; }
      const target = f.target.value ? Number(f.target.value) : null;
      if (target !== null && !(target > 0 && target <= 100000)) { msg.textContent = "El precio objetivo debe ser un monto en soles mayor que cero."; msg.classList.add("bad"); f.target.focus(); return; }
      if (!f.accept.checked) { msg.textContent = "Marca la casilla de la alerta para poder avisarte."; msg.classList.add("bad"); return; }
      btn.disabled = true; msg.textContent = "Enviando…";
      try {
        const out = await post("/api/v1/alerts", { email: f.email.value.trim(), product_id: el.dataset.alertProduct,
          target_price: target, accept_alerts: true,
          source: location.pathname.includes("/p/") ? "seo" : "ficha" });
        msg.textContent = out.message; msg.classList.add("ok"); f.reset();
      } catch (err) {
        msg.textContent = err.message; msg.classList.add("bad");
      }
      btn.disabled = false;
    });
  }

  async function mount(root = document) {
    const slots = [...root.querySelectorAll("[data-alert-product]:not([data-ready])")];
    if (!slots.length) return;
    const s = await getStatus();
    const on = s.enabled === true && !!s.notice;     // apagadas o sin aviso legal: solo el "Próximamente"
    slots.forEach((el, i) => {
      el.dataset.ready = "1";
      if (on) { el.innerHTML = form(s, "alerta" + i); bind(el); } else { el.innerHTML = soon(); bindSoon(el); }
    });
  }

  window.LIAAlerts = { mount, post, getStatus };
  mount();
})();
