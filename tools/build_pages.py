"""Páginas para Google: genera HTML estático con los datos del día.

Lo corre .github/workflows/paginas.yml cada 6 horas (y a mano). Lee la API pública de LIA, la misma que usa la web,
y escribe:

- laptops/, celulares/, laptops-gamer/   páginas de categoría con los precios del día
- p/<modelo>/                            una página por modelo, solo si tiene precio en soles y al menos 3 datos
                                         técnicos (las demás no se publican: una página casi vacía no ayuda a nadie)
- data/vitrina.json                      copia de la vitrina de la portada: se ve al instante aunque el servidor duerma
- sitemap.xml                            todas las páginas públicas

Reglas: solo lo que la tienda publica y LIA leyó, con la tienda y la hora; nada de "mejor" ni "oferta" que el dato
no respalde. Solo biblioteca estándar de Python.

Uso:  python tools/build_pages.py            (API publicada)
      LIA_API=http://127.0.0.1:8765 python tools/build_pages.py
"""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

API = os.environ.get("LIA_API", "https://lia-api-zl2k.onrender.com").rstrip("/")
SITE = "https://stefo1005.github.io/lia/"
ROOT = Path(__file__).resolve().parent.parent
V = "20261229e"                      # versión de los estilos y scripts compartidos
PACE = float(os.environ.get("LIA_PACE", "2.2"))   # la API acepta 30 consultas por minuto por visitante
LIMA = timezone(timedelta(hours=-5))
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre"]
e = html.escape


# ---------------------------------------------------------------- API
def get(path: str, tries: int = 12):
    """GET con paciencia: el servidor gratuito despierta en hasta un minuto; ante 429 espera y reintenta."""
    url = API + path
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "LIA-paginas/1.0 (+https://stefo1005.github.io/lia/)"})
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return None
            wait = 30 if exc.code == 429 else 10
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            wait = 10
        print(f"  reintento {i + 1} de {path} en {wait} s", file=sys.stderr)
        time.sleep(wait)
    raise RuntimeError(f"la API no respondió: {path}")


# ---------------------------------------------------------------- utilidades
def lima(iso: str) -> datetime:
    return datetime.fromisoformat(iso).astimezone(LIMA)


def day(iso: str) -> str:
    d = lima(iso)
    return f"{d.day} de {MESES[d.month - 1]} de {d.year}"


def hour(iso: str) -> str:
    d = lima(iso)
    return f"{d.hour % 12 or 12}:{d.minute:02d} {'a. m.' if d.hour < 12 else 'p. m.'}"


def slug(title: str, pid: str) -> str:
    s = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    if len(s) > 70:                       # se corta en un guion, no a media palabra
        s = s[:70].rsplit("-", 1)[0]
    return f"{s}-{pid.replace('-', '')[:6]}"


def soles(v: float) -> str:
    return f"S/ {v:,.0f}" if float(v).is_integer() else f"S/ {v:,.2f}"


def ld(obj) -> str:
    """JSON-LD seguro dentro de <script>."""
    return json.dumps(obj, ensure_ascii=False).replace("<", "\\u003c")


def https(url: str | None) -> str | None:
    return url if isinstance(url, str) and url.startswith("https://") else None


def go(offer_url: str) -> str:
    """Enlace de salida a la tienda, por el registro de clics de LIA (campaña web-seo)."""
    return f"{API}{offer_url}?f=seo"


ICON = {
    "laptops": '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="10" y="6" width="44" height="28" rx="3" fill="currentColor"/><rect x="14" y="10" width="36" height="20" rx="1.5" fill="#ff4a1c"/><path d="M4 38h56l-3 5H7z" fill="currentColor"/></svg>',
    "smartphones": '<svg viewBox="0 0 64 48" aria-hidden="true"><rect x="21" y="2" width="22" height="44" rx="5" fill="currentColor"/><rect x="24" y="8" width="16" height="31" rx="2" fill="#ff4a1c"/></svg>',
}
CATS = {
    "laptops": {"path": "laptops/", "name": "Laptops", "one": "laptop",
                "budgets": [(0, 2000, "Hasta S/ 2,000"), (2000, 3000, "De S/ 2,000 a S/ 3,000"),
                            (3000, 5000, "De S/ 3,000 a S/ 5,000"), (5000, 1e9, "Más de S/ 5,000")]},
    "smartphones": {"path": "celulares/", "name": "Celulares", "one": "celular",
                    "budgets": [(0, 1000, "Hasta S/ 1,000"), (1000, 2000, "De S/ 1,000 a S/ 2,000"),
                                (2000, 1e9, "Más de S/ 2,000")]},
    "gamer": {"path": "laptops-gamer/", "name": "Laptops gamer", "one": "laptop gamer",
              "budgets": [(0, 3500, "Hasta S/ 3,500"), (3500, 5000, "De S/ 3,500 a S/ 5,000"),
                          (5000, 1e9, "Más de S/ 5,000")]},
}
LEVEL = {"corre_bien": ("✅", "Le corre bien"), "corre": ("🟡", "Le corre, en calidad baja o media"),
         "no_corre": ("❌", "No le corre"), "no_se": ("❔", "No lo puedo asegurar")}
MARK = {"ok": "✅", "atencion": "⚠️", "problema": "❌", "no_informa": "❔"}   # los mismos del chat


# ---------------------------------------------------------------- plantilla
def page(*, path: str, title: str, desc: str, body: str, image: str | None = None, jsonld: list | None = None,
         index: bool = True) -> str:
    base = "../" * path.count("/")
    img = https(image) or SITE + "assets/og-lia.png"
    scripts = "".join(f'<script type="application/ld+json">{ld(x)}</script>\n' for x in jsonld or [])
    return f"""<!DOCTYPE html>
<html lang="es-PE">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{SITE}{path}">
{'' if index else '<meta name="robots" content="noindex">'}
<meta property="og:type" content="website">
<meta property="og:site_name" content="LIA">
<meta property="og:locale" content="es_PE">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{e(img)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ff4a1c">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='12' fill='%23ff4a1c'/%3E%3Cpath d='M11 10v20h12' stroke='%23fff' stroke-width='4.5' fill='none' stroke-linecap='round'/%3E%3Ccircle cx='28.5' cy='13.5' r='3.5' fill='%23fff'/%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Sofia+Sans+Condensed:wght@700;800&family=Instrument+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{base}assets/lia.css?v={V}">
<link rel="stylesheet" href="{base}assets/portada.css?v={V}">
<link rel="stylesheet" href="{base}assets/paginas.css?v={V}">
{scripts}</head>
<body class="lp" data-base="{base}">
<main class="wrap">
{body}
</main>
<footer class="pfoot"><div class="wrap">
  <nav aria-label="Secciones"><a href="{base}">Inicio</a><a href="{base}laptops/">Laptops</a><a href="{base}celulares/">Celulares</a><a href="{base}laptops-gamer/">Laptops gamer</a><a href="{base}radar/">Radar de precios</a><a href="{base}bajadas/">Bajaron de precio</a><a href="{base}lectura/">Cómo leo las tiendas</a><a href="{base}tiendas/">Para tiendas</a></nav>
  <p>LIA · vendedora con IA · Lima, Perú. Precios, stock y fotos según lo que publica cada tienda, con la hora en que se leyó: confírmalos en la tienda antes de pagar. Nadie paga por salir aquí.</p>
</div></footer>
<script src="{base}assets/lia.js?v={V}"></script>
<script src="{base}assets/alertas.js?v={V}" defer></script>
<script>LIA.nav(""); LIA.fab();</script>
</body>
</html>
"""


def crumbs(items: list[tuple[str, str | None]], base: str) -> tuple[str, dict]:
    links = " <span aria-hidden=\"true\">›</span> ".join(
        f'<a href="{base}{p}">{e(t)}</a>' if p is not None else f'<span aria-current="page">{e(t)}</span>' for t, p in items)
    data = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i, "name": t, **({"item": SITE + p} if p is not None else {})}
        for i, (t, p) in enumerate(items, start=1)]}
    return f'<nav class="crumbs" aria-label="Estás en">{links}</nav>', data


def photo(p: dict, cls: str, base_href: str | None = None) -> str:
    """Foto de la tienda con su crédito; si no hay o no carga, el ícono de la categoría."""
    img = https((p.get("image") or {}).get("url"))
    icon = ICON.get(p["category"], ICON["laptops"])
    inner = (f'<img class="op-img" src="{e(img)}" alt="Foto de {e(p["title"])}" loading="lazy" decoding="async" '
             f'referrerpolicy="no-referrer" onerror="this.parentNode.classList.add(\'broken\')">{icon}'
             f'<span class="op-ill op-credit">{e(p["image"]["credit"])}</span>') if img else icon
    tag = "a" if base_href else "div"
    href = f' href="{base_href}" tabindex="-1" aria-hidden="true"' if base_href else ""
    return f'<{tag} class="{cls}{" has-img" if img else ""}"{href}>{inner}</{tag}>'


def card(p: dict, href: str, base: str) -> str:
    b, s = p["best"], p.get("spread")
    note = f'<p class="sub op-note">Mismo modelo en {s["stores"]} tiendas: de {e(s["min"])} a {e(s["max"])}.</p>' if s else ""
    return f"""<article class="op">
  {photo(p, "op-pic", href)}
  <div class="op-body">
    <h3><a href="{href}">{e(p["title"])}</a></h3>
    {f'<p class="specs">{e(p["specs"])}</p>' if p.get("specs") else ""}
    <div class="op-price"><span class="price">{e(b["price"])}</span></div>
    <p class="sub">en <b>{e(b["merchant"])}</b> · leído el {e(day(b["seen_at"]))}, {e(hour(b["seen_at"]))}</p>
    {note}
    <div class="acts"><a class="btn small" href="{href}">Ver precios por tienda</a><a class="btn small" href="{e(go(b["url"]))}" target="_blank" rel="nofollow noopener">Ir a {e(b["merchant"])} →</a></div>
  </div>
</article>"""


# ---------------------------------------------------------------- ficha de cada modelo
def product_page(d: dict, path: str, cat: dict, similar: list[tuple[dict, str]], stores: int) -> str:
    base = "../../"
    b, offers = d["best"], [o for o in d["offers"] if o["price_value"] is not None]
    buyable = [o for o in offers if o["stock_code"] != "out_of_stock" and o["currency"] == "PEN"]
    prices = [o["price_value"] for o in buyable]            # para el "desde" del título y la descripción
    n = len({o["merchant"] for o in buyable})               # tiendas sin "agotado" (stock confirmado o por confirmar)
    cheapest = min(buyable, key=lambda o: o["price_value"])
    # "el menor precio" solo entre ofertas en soles con stock confirmado y lectura reciente (igual que la ficha en vivo)
    ok = [o for o in offers if o["currency"] == "PEN" and o["stock_code"] == "in_stock" and o.get("freshness") == "fresh"]
    n_ok = len({o["merchant"] for o in ok})
    # la oferta principal del radar es la que tiene stock y lectura más reciente; no siempre la más barata
    if not any(o["offer_id"] == b.get("offer_id") for o in ok):
        label = "Precio publicado por " + e(b["merchant"]) + " · stock o precio por confirmar"
    elif n_ok == 1:
        label = "Precio publicado por " + e(b["merchant"])
    elif b["price_value"] == min(o["price_value"] for o in ok):
        label = f"El menor precio entre {n_ok} tiendas con stock"
    else:
        label = "Precio con stock y lectura más reciente"
    nav, bc = crumbs([("Inicio", ""), (cat["name"], cat["path"]), (d["title"], None)], base)
    rows = "".join(
        f'<tr><td><b>{e(o["merchant"])}</b></td><td class="num">{e(o["price"])}</td><td>{e(o["stock"])}</td>'
        f'<td>{e(day(o["seen_at"]))}, {e(hour(o["seen_at"]))}{"<br><span class=sub>Precio por confirmar</span>" if o.get("price_note") else ""}</td>'
        f'<td><a href="{e(go(o["url"]))}" target="_blank" rel="nofollow noopener">Ver en la tienda</a></td></tr>'
        for o in sorted(offers, key=lambda o: o["price_value"]))
    spread = d.get("spread")
    spread_txt = (f'<p>El mismo modelo está en {spread["stores"]} tiendas: en <b>{e(spread["cheapest"])}</b> cuesta '
                  f'{e(spread["diff"])} menos que en la más cara.</p>') if spread else ""
    specs = "".join(f'<div><dt>{e(s["label"])}</dt><dd>{e(s["value"])}{" (referencia de la marca)" if s.get("reference") else ""}</dd></div>'
                    for s in d["spec_table"])
    missing = (f'<p class="miss"><b>Lo que la tienda no informa:</b> {e(", ".join(d["missing"]))}. '
               f'Pregúntalo antes de pagar.</p>') if d["missing"] else ""
    peru = "".join(f'<li><span>{MARK.get(x["estado"], "·")}</span><span>{e(x["texto"])}</span></li>'
                   for x in (b.get("peru") or {}).get("items") or [])
    # primero lo que sí puedo responder; si no puedo responder nada, la sección no aparece
    known = sorted(d["compat"], key=lambda c: c["level"] == "no_se")
    if all(c["level"] == "no_se" for c in known):
        known = []
    li = [f'<li><span aria-hidden="true">{LEVEL.get(c["level"], ("·", ""))[0]}</span><span><b>{e(c["name"])}</b>: '
          f'{e(LEVEL.get(c["level"], ("", c["level"]))[1])}</span></li>' for c in known]
    compat = f'<ul class="plist">{"".join(li[:9])}</ul>' + (
        f'<details class="pmore"><summary>Ver los otros {len(li) - 9}</summary><ul class="plist">{"".join(li[9:])}</ul></details>'
        if len(li) > 9 else "")
    unverified = any(not c["verified"] for c in known)
    ch, cov = d.get("change"), d["coverage"]
    history = e(cov["text"])
    if ch:
        history += (f' Desde mi lectura anterior {"bajó" if ch["direction"] == "bajo" else "subió"} de {e(ch["from"])} '
                    f'a {e(ch["to"])} ({abs(ch["pct"])}%), el {e(day(ch["at"]))}.')
    short = d["title"].split(" (")[0][:48]
    ask = [f"¿Vale la pena el {short}?", f"Compara el {short} con otras opciones"]
    if d["category"] == "laptops":
        ask.append(f"¿Le corre Valorant al {short}?")
    sim = "".join(card(p, href, base) for p, href in similar)
    variants = [v for v in d.get("variants") or [] if v.get("href")]
    # con otras versiones del modelo, la foto puede ser de una de ellas (no hay dato que confirme el SKU exacto)
    photo_note = ("Imagen publicada por la tienda; puede ser referencial para esta versión. Verifica las especificaciones."
                  if d.get("variants") else "Foto publicada por la tienda.")
    other = ('<section class="psec"><h2>Otras versiones</h2><ul class="plinks">'
             + "".join(f'<li><a href="{v["href"]}">{e(v["title"])}</a></li>' for v in variants)
             + "</ul></section>") if variants else ""
    title = f'{d["title"]}: precio en Perú desde {soles(min(prices))}'
    desc = (f'{d["title"]} en {n} tienda{"s" if n != 1 else ""} de Perú desde {soles(cheapest["price_value"])} en {cheapest["merchant"]} '
            f'(leído el {day(cheapest["seen_at"])}). Precio en cada tienda, especificaciones y '
            + ('si le corre lo que usas.' if known else 'lo que la tienda no informa.'))
    product_ld = {"@context": "https://schema.org", "@type": "Product", "name": d["title"],
                  "description": d.get("specs") or d["title"],
                  **({"brand": {"@type": "Brand", "name": d["brand"]}} if d.get("brand") else {}),
                  **({"image": [https(d["image"]["url"])]} if d.get("image") and https(d["image"]["url"]) else {}),
                  "offers": {"@type": "AggregateOffer", "priceCurrency": "PEN", "lowPrice": f"{min(prices):.2f}",
                             "highPrice": f"{max(prices):.2f}", "offerCount": len(prices)}}
    body = f"""{nav}
<div class="pp">
  <div>
    {photo(d, "pp-pic")}
    {f'<p class="sub pp-note">{photo_note}</p>' if https((d.get("image") or {}).get("url")) else ""}
  </div>
  <div>
    <span class="kind">{e(d["kind"])}{" · " + e(d["brand"]) if d.get("brand") else ""}</span>
    <h1>{e(d["title"])}</h1>
    {f'<p class="lead">{e(d["specs"])}</p>' if d.get("specs") else ""}
    <div class="buybox">
      <div class="sub">{label}</div>
      <div class="price">{e(b["price"])}</div>
      <div class="sub">en <b>{e(b["merchant"])}</b> · {e(b["stock"])} · leído el {e(day(b["seen_at"]))}, {e(hour(b["seen_at"]))}</div>
      <div class="sub">Leo {stores} tiendas peruanas; este modelo está con stock en {n if n > 1 else "una"}.</div>
      {f'<div class="sub note">{e(b["source_note"])}: confírmalo antes de pagar.</div>' if b.get("source_note") else ""}
      <a class="btn primary" href="{e(go(b["url"]))}" target="_blank" rel="nofollow noopener">Ir a {e(b["merchant"])} →</a>
      <div data-alert-product="{e(d["id"])}"></div>
    </div>
  </div>
</div>

<section class="psec"><h2>Precio en cada tienda</h2>
  <div class="tscroll"><table class="ptable"><thead><tr><th>Tienda</th><th>Precio</th><th>Stock</th><th>Leído</th><th></th></tr></thead><tbody>{rows}</tbody></table></div>
  {spread_txt}
</section>

<section class="psec"><h2>Especificaciones</h2>
  <dl class="pspecs">{specs}</dl>
  {missing}
</section>

{f'<section class="psec"><h2>¿Le corre?</h2>{compat}<p class="sub">Lo estimo cruzando los requisitos publicados de cada juego o programa con las piezas de este equipo.{" Algunos requisitos todavía los estoy verificando." if unverified else ""}</p></section>' if known else ""}

{f'<section class="psec"><h2>Para usarlo en Perú</h2><ul class="plist">{peru}</ul><p class="sub">Según lo que publica {e(b["merchant"])}.</p></section>' if peru else ""}

<section class="psec"><h2>Historial de precio</h2>
  <p>{history}</p>
  <p><a class="more" href="{base}producto/?id={e(d["id"])}">Ver el gráfico, guardarlo o compararlo →</a></p>
</section>

<section class="psec pask"><h2>¿Dudas con este equipo? Pregúntame.</h2>
  <div class="sugs">{"".join(f'<a class="sug" href="{base}?q={e(urllib.parse.quote(q))}">{e(q)}</a>' for q in ask)}</div>
</section>

{other}

{f'<section class="psec"><h2>Parecidos de precio</h2><div class="ops">{sim}</div></section>' if sim else ""}
"""
    return page(path=path, title=title + " | LIA", desc=desc, body=body,
                image=(d.get("image") or {}).get("url"), jsonld=[product_ld, bc])


# ---------------------------------------------------------------- categorías
GUIDE = {
    "laptops": ("Antes de comprar una laptop en Perú", [
        "<b>Teclado:</b> muchas laptops importadas traen teclado en inglés. Si necesitas la ñ y las tildes, confírmalo con la tienda.",
        "<b>Garantía:</b> pregunta si es garantía de la marca en Perú o solo de la tienda, y por cuánto tiempo.",
        "<b>Memoria:</b> 8 GB alcanzan para lo básico; con 16 GB tienes margen para la universidad, el trabajo y varias pestañas abiertas.",
        "<b>Almacenamiento:</b> que sea SSD. 512 GB es un buen punto de partida.",
        "<b>Para jugar o diseñar en 3D:</b> busca tarjeta de video dedicada (por ejemplo, NVIDIA RTX).",
    ], ["Laptop para la universidad hasta S/ 2,500", "Laptop para arquitectura hasta S/ 4,000", "Laptop liviana para trabajar"]),
    "smartphones": ("Antes de comprar un celular en Perú", [
        "<b>Si es importado:</b> confirma que su IMEI se pueda registrar para usarlo con tu operador.",
        "<b>Red:</b> revisa que funcione con el 4G o 5G de tu operador.",
        "<b>Garantía:</b> pregunta si es garantía de la marca en Perú o solo de la tienda.",
        "<b>Almacenamiento:</b> 128 GB se llenan rápido con fotos y videos; 256 GB te dan más margen.",
    ], ["Celular con buena cámara hasta S/ 1,500", "Celular con buena batería hasta S/ 1,000", "Compara el Galaxy A57 con el Redmi Note 15"]),
    "gamer": ("Antes de comprar una laptop gamer", [
        "<b>Tarjeta de video:</b> es lo que más pesa en los juegos. Mira el modelo exacto (por ejemplo, RTX 4050 o RTX 5060).",
        "<b>Memoria:</b> 16 GB es lo recomendable hoy para jugar; con 8 GB algunos juegos se quedan cortos.",
        "<b>Pantalla:</b> 144 Hz o más se nota en juegos competitivos.",
        "<b>Temperatura y ruido:</b> las laptops gamer se calientan; una base con ventilación ayuda.",
    ], ["¿Qué laptop le corre Valorant hasta S/ 3,500?", "Laptop gamer con RTX hasta S/ 5,000", "¿Le corre Fortnite a una laptop de S/ 3,000?"]),
}


def category_page(key: str, items: list[dict], hrefs: dict, stores: int, read: str) -> str:
    cat = CATS[key]
    path, base = cat["path"], "../"
    nav, bc = crumbs([("Inicio", ""), (cat["name"], None)], base)
    secs = []
    for lo, hi, label in cat["budgets"]:
        group = sorted([p for p in items if lo <= p["best"]["price_value"] < hi], key=lambda p: p["best"]["price_value"])
        if group:
            secs.append(f'<section class="psec"><h2>{e(label)} <span class="count-n">{len(group)}</span></h2>'
                        f'<div class="ops">{"".join(card(p, hrefs[p["id"]], base) for p in group)}</div></section>')
    gtitle, tips, asks = GUIDE[key]
    low = min(p["best"]["price_value"] for p in items)
    others = " · ".join(f'<a href="{base}{c["path"]}">{e(c["name"])}</a>' for k, c in CATS.items() if k != key)
    title = f'{cat["name"]} en Perú: precios de hoy en {stores} tiendas'
    desc = (f'{len(items)} {cat["name"].lower()} en tiendas peruanas desde {soles(low)}, con el precio de cada tienda y la hora '
            f'en que lo leí ({day(read)}). Ordenados por presupuesto.')
    body = f"""{nav}
<header class="phead">
  <h1>{e(cat["name"])} en tiendas peruanas</h1>
  <p class="lead">Precios que leí el {e(day(read))} en {stores} tiendas de Perú: {len(items)} modelos desde {e(soles(low))}, ordenados por presupuesto. Cada modelo dice en cuántas tiendas lo encontré con stock y a qué hora leí el precio.</p>
  <p class="sub">También: {others}</p>
</header>
{"".join(secs)}
<section class="psec pguide"><h2>{e(gtitle)}</h2><ul>{"".join(f"<li>{t}</li>" for t in tips)}</ul></section>
<section class="psec pask"><h2>¿No sabes cuál elegir? Pregúntame.</h2>
  <p class="sub">Cuéntame para qué lo quieres y cuánto quieres gastar: comparo, descarto lo que no te sirve y te explico por qué.</p>
  <div class="sugs">{"".join(f'<a class="sug" href="{base}?q={e(urllib.parse.quote(q))}">{e(q)}</a>' for q in asks)}</div>
</section>
"""
    return page(path=path, title=title + " | LIA", desc=desc, body=body, jsonld=[bc])


# ---------------------------------------------------------------- todo
def main() -> None:
    print(f"API: {API}")
    radar = get("/api/v1/radar?limit=300&facets=true")
    ann = get("/api/v1/radar?change=anunciada&limit=6")
    health = get("/api/v1/health") or {}
    # solo lo que se puede comprar hoy: una página que promete "desde S/ X" para algo agotado atrae clics en falso.
    # Si vuelve el stock, su página vuelve en la siguiente corrida.
    items = [p for p in radar["items"] if p["best"].get("price_value") is not None and p["best"].get("currency") == "PEN"
             and p["best"].get("stock_code") != "out_of_stock"]
    read = radar.get("observed_until") or datetime.now(timezone.utc).isoformat()
    stores = health.get("stores") or len({p["best"]["merchant"] for p in items})
    print(f"{len(radar['items'])} productos; {len(items)} con precio en soles y stock")

    details: dict[str, dict] = {}
    for i, p in enumerate(items, start=1):
        time.sleep(PACE)
        d = get(f"/api/v1/products/{p['id']}")
        if d and len(d.get("spec_table") or []) >= 3:
            details[p["id"]] = d
        if i % 20 == 0:
            print(f"  {i}/{len(items)} fichas leídas")
    print(f"{len(details)} modelos con datos suficientes para su página")

    # se reescribe todo lo generado: un modelo que ya no se vende deja de tener página
    for folder in ("p", "laptops", "celulares", "laptops-gamer"):
        shutil.rmtree(ROOT / folder, ignore_errors=True)
    paths = {pid: f"p/{slug(d['title'], pid)}/" for pid, d in details.items()}

    for pid, d in details.items():
        key = "gamer" if d["category"] == "laptops" and d.get("gaming") else d["category"]
        near = sorted((x for x in items if x["id"] in details and x["id"] != pid and x["category"] == d["category"]),
                      key=lambda x: abs(x["best"]["price_value"] - d["best"]["price_value"]))[:3]
        for v in d.get("variants") or []:
            if v["id"] in paths:
                v["href"] = "../../" + paths[v["id"]]
        html_ = product_page(d, paths[pid], CATS[key], [(x, "../../" + paths[x["id"]]) for x in near], stores)
        out = ROOT / paths[pid] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html_, encoding="utf-8", newline="\n")

    # en las categorías, un modelo sin página propia enlaza a la ficha dinámica
    href = lambda pid: "../" + paths[pid] if pid in paths else f"../producto/?id={pid}"
    groups = {"laptops": [p for p in items if p["category"] == "laptops"],
              "smartphones": [p for p in items if p["category"] == "smartphones"],
              "gamer": [p for p in items if p["category"] == "laptops" and p.get("gaming")]}
    for key, group in groups.items():
        if not group:
            continue
        out = ROOT / CATS[key]["path"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(category_page(key, group, {p["id"]: href(p["id"]) for p in group}, stores, read),
                       encoding="utf-8", newline="\n")

    # copia de la vitrina: la portada la muestra al instante y luego la actualiza con el servidor
    (ROOT / "data").mkdir(exist_ok=True)
    snap = {"all": {**radar, "items": radar["items"][:60]}, "ann": ann, "health": health,
            "pages": {pid: path for pid, path in paths.items()}}
    (ROOT / "data" / "vitrina.json").write_text(json.dumps(snap, ensure_ascii=False, separators=(",", ":")),
                                                encoding="utf-8", newline="\n")

    lastmod = lima(read).date().isoformat()
    urls = ["", "radar/", "bajadas/", "comparar/", "lectura/", "tiendas/"] + [CATS[k]["path"] for k, g in groups.items() if g] \
        + sorted(paths.values())
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "".join(f"  <url><loc>{SITE}{u}</loc><lastmod>{lastmod}</lastmod></url>\n" for u in urls)
        + "</urlset>\n", encoding="utf-8", newline="\n")
    print(f"listo: {len(paths)} fichas, {sum(1 for g in groups.values() if g)} categorías, sitemap con {len(urls)} páginas")


if __name__ == "__main__":
    main()
