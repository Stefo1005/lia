// Alertas de precio por correo. Solo aparecen si la API dice que están activas (/api/v1/alerts/status):
// mientras falte lo legal (política, titular, inscripción ANPD, dominio para enviar), no se muestra nada.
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

  const form = (s) => `<details class="alert-box"><summary>🔔 Avísame si baja</summary>
    <form class="alert-form" novalidate>
      <p class="sub">Dime cuánto quieres pagar y te aviso por correo si lo veo a ese precio o menos. Leo las tiendas una vez al día. No necesitas cuenta.</p>
      <label>Tu correo<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
      <label>Avísame si llega a (opcional; si lo dejas vacío, te aviso con cualquier bajada)<input type="number" name="target" min="1" step="1" inputmode="numeric" placeholder="S/"></label>
      <label class="ck"><input type="checkbox" name="accept"><span>${esc(s.texts.alerts)}</span></label>
      <label class="ck"><input type="checkbox" name="promos"><span>Opcional: ${esc(s.texts.promos)}</span></label>
      <p class="sub">Tu correo no pasa por la IA ni se usa para nada más. <a href="${esc(link("privacidad/"))}">Privacidad</a></p>
      <button class="btn primary" type="submit">Crear alerta</button>
      <p class="alert-msg" role="status" aria-live="polite"></p>
    </form></details>`;

  function bind(el) {
    const f = el.querySelector("form"), msg = f.querySelector(".alert-msg"), btn = f.querySelector("button");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      msg.className = "alert-msg";
      if (!f.accept.checked) { msg.textContent = "Marca la casilla de la alerta para poder avisarte."; msg.classList.add("bad"); return; }
      btn.disabled = true; msg.textContent = "Enviando…";
      try {
        const out = await post("/api/v1/alerts", { email: f.email.value.trim(), product_id: el.dataset.alertProduct,
          target_price: f.target.value ? Number(f.target.value) : null, accept_alerts: true, promos: f.promos.checked });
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
    if (!s.enabled) return;
    for (const el of slots) { el.dataset.ready = "1"; el.innerHTML = form(s); bind(el); }
  }

  window.LIAAlerts = { mount, post, getStatus };
  mount();
})();
