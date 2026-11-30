(() => {
  "use strict";
  const { $, esc } = OLT.util;
  const { envolver } = OLT.medir;
  const { xlsx, descargarBlob, ESTILO } = OLT.export;
  const U = window.ENE_UTIL;
  if (!U) {
    $("ene-tp-anual").innerHTML = `<p class="aviso">No se pudo iniciar la vista anual porque falló la carga del módulo trimestral.</p>`;
    return;
  }
  const { nf0, nf1, nfEje, esTasa, ticksNice, ordenar, fmtValor, fmtDif, redond, difRed, TXT_ADV, URL_ADV, TXT_ADV_PLANO, pintarAviso,
          COLORES, COLORES_TXT, COLOR_OTRO, ORDEN_SERIES, ORDEN_TERR, ORDEN_IND, FUENTE_IMAGEN } = U;

  /* ---------- Configuración (edita aquí) ---------- */
  // Nombres de los indicadores trimestrales (se reutilizan) más los de distribución.
  const NOMBRES = {
    ...U.NOMBRES,
    cat_ocup: "Distribución de ocupados por categoría ocupacional (CISO-18)",
    act_econ: "Distribución de ocupados por actividad económica (CAENES)",
    nivel_edu: "Distribución de ocupados por nivel educacional (CINE 2011)",
    ciuo_1d: "Distribución de ocupados por grupo ocupacional (CIUO-08, 1 dígito)",
    cat_ocup_total: "Ocupados por categoría ocupacional (CISO-18)",
    act_econ_total: "Ocupados por actividad económica (CAENES)",
    nivel_edu_total: "Ocupados por nivel educacional (CINE 2011)",
    ciuo_1d_total: "Ocupados por grupo ocupacional (CIUO-08, 1 dígito)"
  };
  const ORDEN_IND_A = [...ORDEN_IND,
    "cat_ocup_total", "act_econ_total", "nivel_edu_total", "ciuo_1d_total",
    "cat_ocup", "act_econ", "nivel_edu", "ciuo_1d"];
  // Filtros de período, en años hacia atrás desde el último dato (solo indicadores de totales y tasas)
  const PERIODOS = [
    { id: "5", anos: 5, etq: "5 años" },
    { id: "10", anos: 10, etq: "10 años" },
    { id: "todo", anos: Infinity, etq: "Serie completa" }
  ];
  const PERIODO_INICIAL = "10";
  // Gráfico: «apilada» divide la barra Total en hombres y mujeres; «agrupada» dibuja una barra por serie
  const VISTAS = [{ id: "apilada", etq: "Serie" }, { id: "agrupada", etq: "Por año" }];
  // Colores de las categorías en las barras apiladas al 100% (en el orden en que se apilan).
  // No incluye los colores de sexo y no se reciclan: las categorías que exceden la paleta van en gris («Otras»).
  const PALETA = ["#E69F00", "#009E73", "#CC79A7", "#56B4E9", "#D55E00", "#8C564B", "#7F3C8D", "#BCBD22", "#332288"];
  const COLOR_DESTACADO = "#D55E00";
  const COLOR_RESIDUAL = "#aab6bd";
  // Personalización de las barras por año: frecuencia de etiquetas del eje X y de valores sobre las barras, en años
  const PASOS = [["auto", "Automática"], [1, "Cada año"], [2, "Cada 2 años"], [3, "Cada 3 años"], [5, "Cada 5 años"], [10, "Cada 10 años"]];
  // Valores por defecto de la personalización (el botón «Restablecer» vuelve a ellos)
  const PERS0 = { paso: "auto", ancla: "fin", vals: "no", bvals: "brecha", titulo: "" };
  // Valores en los gráficos de brecha: la brecha (columna de la derecha), los valores de cada punto, o ambos
  const BVALS = [["no", "Ninguno"], ["brecha", "Brecha"], ["puntos", "Puntos"], ["todos", "Todos"]];
  const POBS = [{ id: "total", etq: "Total" }, { id: "sexo", etq: "Por sexo" }];
  const ETQS = [{ id: "pct", etq: "Porcentaje" }, { id: "total", etq: "Personas" }, { id: "ambos", etq: "Ambos" }];
  const IND_INICIAL = "t_des";
  const TERR_NAC = "nacional";   // territorio contra el que se compara (solo en tasas)
  // Categorías "residuales": van siempre al final cuando las categorías se ordenan por valor
  const RESIDUAL = /^(sin informaci|no sabe|no responde|sin dato|sin clasifica|otr[ao]s (categor|sectores))/i;
  const FAM = "'Verdana', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";

  /* ---------- Utilidades ---------- */
  const nombreInd = (ind) => NOMBRES[ind] ?? ind;
  const colorDe = (cat) => COLORES[cat] ?? COLOR_OTRO;
  const colorTxt = (cat) => COLORES_TXT[cat] ?? COLORES[cat] ?? COLOR_OTRO;
  const clave = (cat, grupo, ano) => `${cat}|${grupo ?? ""}|${ano}`;
  const f1 = (n) => n.toFixed(1);
  const ctx = document.createElement("canvas").getContext?.("2d") ?? null;
  const medir = (t, px, peso = 400) => {
    if (!ctx) return String(t).length * px * 0.55;
    ctx.font = `${peso} ${px}px ${FAM}`;
    return ctx.measureText(t).width;
  };
  function lineasEtq(texto, ancho, px, max = 3) {
    let l = envolver(texto, ancho, (t) => medir(t, px));
    if (l.length > max) { l = l.slice(0, max); l[max - 1] = l[max - 1].replace(/.{0,2}$/, "") + "…"; }
    return l;
  }
  const colorTexto = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62 ? "#002A51" : "#ffffff";
  };

  /* ---------- Datos ---------- */
  let crudo = [];
  try { crudo = JSON.parse($("d-ene-anual").textContent); } catch (e) { console.error("JSON anual inválido", e); }
  if (!Array.isArray(crudo)) crudo = [];

  // datos: indicador -> { tipo, variable, terr: Map(territorio -> { filas, idx, grupos, anos, cats }) }
  const datos = new Map(), nombreTerr = new Map();
  for (const r of crudo) {
    if (!datos.has(r.indicador)) {
      datos.set(r.indicador, { tipo: r.tipo || (r.grupo == null ? "serie" : r.indicador.endsWith("_total") ? "total_cat" : "distribucion"), variable: r.variable ?? null, terr: new Map() });
    }
    const d = datos.get(r.indicador);
    if (!d.terr.has(r.territorio)) d.terr.set(r.territorio, { filas: [], idx: new Map(), grupos: new Map() });
    const t = d.terr.get(r.territorio);
    nombreTerr.set(r.territorio, r.territorio_nombre || r.territorio);
    const f = { ano: Number(r.ano), cat: r.categoria, grupo: r.grupo ?? null, v: r.estimacion ?? null, flag: r.flag ?? null };
    t.filas.push(f);
    t.idx.set(clave(f.cat, f.grupo, f.ano), f);
    if (f.grupo != null && !t.grupos.has(f.grupo)) {
      t.grupos.set(f.grupo, { grupo: f.grupo, nombre: r.grupo_nombre ?? String(f.grupo), orden: r.orden ?? null });
    }
  }
  for (const d of datos.values()) for (const t of d.terr.values()) {
    t.anos = [...new Set(t.filas.map((f) => f.ano))].sort((a, b) => a - b);
    t.cats = ordenar([...new Set(t.filas.map((f) => f.cat))], ORDEN_SERIES);
  }
  const territorios = ordenar([...nombreTerr.keys()], ORDEN_TERR);
  // Las distribuciones (%) ya no se listan: sus datos se integran como etiquetas en «Ocupados por…»
  const indicadores = ordenar([...datos.keys()].filter((i) => datos.get(i).tipo !== "distribucion"), ORDEN_IND_A);

  /* ---------- Referencias y estado ---------- */
  const elInd = $("ea-ind"), elTerr = $("ea-terr"), elPer = $("ea-per"), elVista = $("ea-vista");
  const elAno = $("ea-ano"), elSexo = $("ea-sexo"), elEtq = $("ea-etq");
  const gPer = $("ea-g-per"), gVista = $("ea-g-vista"), gAno = $("ea-g-ano"), gEtq = $("ea-g-etq");
  const elTitulo = $("ea-titulo"), elSub = $("ea-sub"), elLey = $("ea-ley");
  const elComp = $("ea-comp"), gComp = $("ea-g-comp"), gBrecha = $("ea-g-brecha"), elBrecha = $("ea-brecha");
  const elD0 = $("ea-d0"), elD1 = $("ea-d1"), gD0 = $("ea-g-d0"), gD1 = $("ea-g-d1");
  const elGraf = $("ea-graf"), elPista = $("ea-pista"), elLive = $("ea-live"), elTabla = $("ea-tabla");
  const btnXlsx = $("ea-xlsx"), btnPng = $("ea-png"), elCal = $("ea-cal");

  if (!indicadores.length) {
    $("ene-tp-anual").querySelector(".panel").innerHTML =
      `<p class="aviso">No se encontraron datos anuales. Revisa que exista data/json/ene_indicadores_anuales.json y vuelve a renderizar el documento.</p>`;
    $("ene-tp-anual").querySelector(".ene-ind").hidden = true;
    return;
  }

  const state = { destacar: null, brecha: true, ind: null, terr: null, per: PERIODO_INICIAL, vista: "apilada", pob: "total", etq: "pct", ano: null, d0: null, d1: null, comp: false, ...PERS0, ocultas: new Set(), cur: null };
  let geo = null, tip = null, cursorG = null, svgEl = null;

  /* ---------- Orden de categorías ---------- */
  // Si TODAS las categorías tienen `orden`, se respeta (variables ordinales: nivel educacional,
  // grupo ocupacional). Si alguna no lo tiene, se ordenan por valor (de mayor a menor)
  // y las categorías "residuales" van al final.
  function ordenarGrupos(t, valor) {
    const gs = [...t.grupos.values()];
    const ordinal = gs.every((g) => g.orden != null);
    const porNombre = (a, b) => a.nombre.localeCompare(b.nombre, "es");
    return gs.sort((a, b) => {
      if (ordinal) return a.orden - b.orden || porNombre(a, b);
      const ra = RESIDUAL.test(a.nombre), rb = RESIDUAL.test(b.nombre);
      if (ra !== rb) return ra ? 1 : -1;
      return valor(b) - valor(a) || porNombre(a, b);
    });
  }
  /* ---------- Contexto ---------- */
  // Porcentaje de una categoría: viene de la distribución (indicador sin «_total»); si falta, se calcula con los totales
  function pctReg(c, cat, grupo, ano) {
    const p = c.dist?.idx.get(clave(cat, grupo, ano))?.v;
    if (p != null) return p;
    const v = c.t.idx.get(clave(cat, grupo, ano))?.v;
    if (v == null) return null;
    let s = 0;
    for (const g of c.t.grupos.keys()) s += c.t.idx.get(clave(cat, g, ano))?.v ?? 0;
    return s > 0 ? v / s : null;
  }
  // Texto de la etiqueta según la opción elegida (personas, porcentaje o ambos)
  function etiqTxt(c, cat, grupo, ano = c.ano) {
    const r = c.t.idx.get(clave(cat, grupo, ano));
    if (!r || r.v == null) return "";
    const p = pctReg(c, cat, grupo, ano);
    const tp = nf0.format(r.v), pp = p == null ? "s/d" : `${nf1.format(p * 100)}%`;
    return c.etq === "pct" ? pp : c.etq === "ambos" ? `${tp} (${pp})` : tp;
  }

  // Fiabilidad: el total (personas) y el porcentaje tienen criterios propios y pueden diferir.
  // fT viene del indicador *_total; fP del indicador de distribución (si no existe, se hereda la del total).
  const SEV = { "Poco fiable": 1, "No fiable": 2 };
  const peor = (a, b) => (a == null ? b : b == null ? a : (SEV[b] ?? 0) > (SEV[a] ?? 0) ? b : a);
  function flagsCat(c, cat, grupo, ano = c.ano) {
    const fT = c.t.idx.get(clave(cat, grupo, ano))?.flag ?? null;
    const rp = c.dist?.idx.get(clave(cat, grupo, ano));
    return { fT, fP: rp ? (rp.flag ?? null) : fT };
  }
  // Fiabilidad que corresponde a lo que muestra la etiqueta (con «Ambos», la peor de las dos)
  function flagEf(c, cat, grupo, ano = c.ano) {
    const { fT, fP } = flagsCat(c, cat, grupo, ano);
    return c.etq === "pct" ? fP : c.etq === "ambos" ? peor(fT, fP) : fT;
  }
  // Texto de fiabilidad para la tabla
  function flagTxt(c, cat, grupo, ano = c.ano) {
    const { fT, fP } = flagsCat(c, cat, grupo, ano);
    const marca = (t) => `<span class="fl${t === "No fiable" ? " nf" : ""}">\u26A0 `;
    if (c.etq === "total") return fT ? `${marca(fT)}${esc(fT)}</span>` : "";
    if (c.etq === "pct") return fP ? `${marca(fP)}${esc(fP)}</span>` : "";
    if (fT && fT === fP) return `${marca(fT)}${esc(fT)}</span>`;
    return (fT ? `${marca(fT)}n°: ${esc(fT)}</span>` : "") + (fP ? `${marca(fP)}%: ${esc(fP)}</span>` : "");
  }

  function contexto() {
    const d = datos.get(state.ind), t = d?.terr.get(state.terr);
    if (!t) return null;
    const cat = d.tipo === "total_cat";
    const c = { d, t, cat, anos: t.anos, cats: t.cats, pct: esTasa(state.ind), etq: state.etq };

    // Series a dibujar: «Total» (barra simple) o «Por sexo» (barras agrupadas de hombres y mujeres)
    const hayHM = t.cats.includes("Hombres") && t.cats.includes("Mujeres");
    const items = [];
    // En las barras apiladas al 100% solo existe «Total»
    const apil = cat && state.vista === "apilada" && t.anos.length > 1;
    if (state.pob === "sexo" && hayHM && !apil) for (const k of ["Hombres", "Mujeres"]) items.push({ nombre: k, cat: k });
    else if (t.cats.includes("Total")) items.push({ nombre: "Total", cat: "Total" });
    if (!items.length) items.push({ nombre: t.cats[0], cat: t.cats[0] });
    // «Por sexo» (barras): la leyenda permite ocultar una de las dos series; siempre queda al menos una visible
    c.itemsAll = items;
    let vis = items;
    if (!cat && state.pob === "sexo" && items.length === 2) {
      vis = items.filter((it) => !state.ocultas.has(it.cat));
      if (!vis.length) vis = [items[0]];
    }
    c.items = vis;
    c.catsUsadas = t.cats.filter((k) => vis.some((it) => it.cat === k));
    c.legCats = c.catsUsadas;
    // Comparación con el nivel nacional: solo tasas, otra región distinta de Nacional
    c.tn = state.comp && !cat && c.pct && state.terr !== TERR_NAC ? d.terr.get(TERR_NAC) ?? null : null;
    c.catsN = c.tn ? c.catsUsadas.filter((k) => c.tn.cats.includes(k)) : [];
    c.nColsAll = c.itemsAll.reduce((n, it) => n + 1 + (c.tn && c.tn.cats.includes(it.cat) ? 1 : 0), 0);
    // Rango de años elegido con Desde / Hasta
    const rango = () => {
      let a0 = state.d0 ?? t.anos[0], a1 = state.d1 ?? t.anos[t.anos.length - 1];
      if (a0 > a1) [a0, a1] = [a1, a0];
      const r = t.anos.filter((a) => a >= a0 && a <= a1);
      return r.length ? r : t.anos;
    };

    if (!cat) {
      const p = PERIODOS.find((x) => x.id === state.per);   // sin coincidencia = rango personalizado (Desde/Hasta)
      c.kind = "barras";
      c.anosVis = p ? (p.anos === Infinity ? t.anos : t.anos.slice(-p.anos)) : rango();
      c.nCols = colsDe(c).length;   // la vista «Brecha» solo existe cuando se comparan exactamente dos series visibles
      c.brechaPosible = c.nColsAll === 2;
      if (state.brecha && c.nCols === 2 && c.items.length === c.itemsAll.length) c.kind = "brecha";
      // Leyenda interactiva: solo en las barras «Por sexo» (no en la brecha)
      c.leyInter = state.pob === "sexo" && c.itemsAll.length === 2 && c.kind === "barras";
      if (c.leyInter) c.legCats = c.itemsAll.map((it) => it.cat);
    } else {
      c.kind = apil ? "apil100" : "horiz";
      c.nCols = c.items.length;
      c.brechaPosible = !apil && c.itemsAll.length === 2;   // Hombres y Mujeres: brecha (mancuerna) o barras agrupadas
      if (c.brechaPosible && state.brecha) c.kind = "horizBrecha";
      if (apil) c.anosVis = state.per === "custom" ? rango() : t.anos;
      c.ano = t.anos.includes(state.ano) ? state.ano : t.anos[t.anos.length - 1];
      const dd = datos.get(state.ind.replace(/_total$/, ""));
      c.dist = dd && dd.tipo === "distribucion" ? dd.terr.get(state.terr) : null;
      const ref = t.cats.includes("Total") ? "Total" : t.cats[0];
      // Orden por valor del año elegido (agrupadas) o por el promedio de todos los años (apiladas)
      const valor = apil
        ? (g) => { const v = t.anos.map((a) => t.idx.get(clave(ref, g.grupo, a))?.v).filter((x) => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : -1; }
        : (g) => t.idx.get(clave(ref, g.grupo, c.ano))?.v ?? -1;
      c.grupos = ordenarGrupos(t, valor);
      if (apil) {
        c.colorG = new Map(); c.otras = new Set();
        let i = 0;
        for (const g of c.grupos) {
          if (RESIDUAL.test(g.nombre)) c.colorG.set(g.grupo, COLOR_RESIDUAL);
          else if (i >= PALETA.length) { c.colorG.set(g.grupo, COLOR_RESIDUAL); c.otras.add(g.grupo); }
          else c.colorG.set(g.grupo, PALETA[i++]);
        }
        // Resaltado: solo la categoría elegida en la leyenda conserva color; el resto pasa a gris
        const dest = state.destacar == null ? null : c.grupos.find((g) => String(g.grupo) === state.destacar);
        if (dest) {
          const base = new Map(c.colorG);
          for (const g of c.grupos) c.colorG.set(g.grupo, g === dest ? (base.get(g.grupo) === COLOR_RESIDUAL ? COLOR_DESTACADO : base.get(g.grupo)) : COLOR_RESIDUAL);
        }
      }
    }
    return c;
  }

  /* ---------- Tooltip (contenido) ---------- */
  const celdaDif = (d) => d ? `<td>${d.txt}${d.sub ? `<small>${d.sub}</small>` : ""}</td>` : `<td class="nd">s/d</td>`;
  // Si las filas traen `p` se agrega la columna de porcentaje
  // Etiqueta cada celda con su encabezado (en pantallas pequeñas la tabla del tooltip se apila)
  function etiquetarTip(el) {
    const cab = [...el.querySelectorAll("thead th")].map((h) => h.textContent);
    for (const tr of el.querySelectorAll("tbody tr:not(.fl)")) [...tr.querySelectorAll("td")].forEach((td, i) => td.setAttribute("data-l", cab[i + 1] ?? ""));
  }
  function tipHtml(t1, t2, colSerie, colVal, filas, pct) {
    const conP = filas.some((f) => "p" in f);
    return `<span class="t1">${esc(t1)}</span><span class="t2">${esc(t2)}</span>` +
      `<table><thead><tr><th scope="col">${esc(colSerie)}</th><th scope="col">${esc(colVal)}</th>` +
      (conP ? `<th scope="col">Porcentaje</th>` : "") + `<th scope="col">Var. anual</th></tr></thead><tbody>` +
      filas.map((f) => {
        // Con porcentaje, la fiabilidad se marca en cada valor (personas: f.flag; porcentaje: f.flagP)
        const fv = (fl) => fl ? `<span class="fv${fl === "No fiable" ? " nf" : ""}">\u26A0 ${esc(fl)}</span>` : "";
        return `<tr><th scope="row"><span class="sw" style="--c:${f.color}"></span>${esc(f.nombre)}</th>` +
          (f.v == null ? `<td class="nd">s/d</td>` : `<td>${fmtValor(f.v, pct)}${conP ? fv(f.flag) : ""}</td>`) +
          (conP ? (f.p == null ? `<td class="nd">s/d</td>` : `<td>${nf1.format(f.p * 100)}%${fv(f.flagP)}</td>`) : "") +
          celdaDif(f.d) + `</tr>` +
          (!conP && f.flag ? `<tr class="fl${f.flag === "No fiable" ? " nf" : ""}"><td colspan="3">\u26A0 ${esc(f.flag)}</td></tr>` : "");
      }).join("") + `</tbody></table>`;
  }
  function liveTxt(titulo, filas, pct) {
    const dic = (d) => (d ? `${d.txt}${d.sub ? " (" + d.sub + ")" : ""}` : "sin dato");
    return `${titulo}. ` + filas.map((f) =>
      `${f.nombre}: ${fmtValor(f.v, pct)}, respecto del año anterior ${dic(f.d)}` +
      ("p" in f
        ? (f.flag ? `, personas ${f.flag.toLowerCase()}` : "") + (f.flagP ? `, porcentaje ${f.flagP.toLowerCase()}` : "")
        : (f.flag ? `, dato ${f.flag.toLowerCase()}` : ""))
    ).join(". ");
  }

  /* ---------- Dibujo ---------- */
  // Rayado de «poco fiable / no fiable»: blanco sobre fondos oscuros y oscuro sobre fondos claros
  const DEFS = `<defs>` + [["ea-rayas", "#ffffff"], ["ea-rayas-osc", "#002A51"]].map(([id, col]) =>
    `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<line x1="0" y1="0" x2="0" y2="6" stroke="${col}" stroke-width="2.4"/></pattern>`).join("") + `</defs>`;
  // Barra rectangular; si el dato es poco fiable o no fiable se superpone un rayado
  function barra(x, y, w, h, col, flag, borde) {
    if (!(w > 0) || !(h > 0)) return "";
    const a = `x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}"`;
    return `<rect ${a} fill="${col}"${borde ? ` stroke="#fff" stroke-width="1"` : ""}/>` +
      (flag ? `<rect ${a} fill="url(#${colorTexto(col) === "#ffffff" ? "ea-rayas" : "ea-rayas-osc"})"/>` : "");
  }

  // Columnas: un grupo de barras por año (totales y tasas)
  function construirBarras(c, W, H) {
    const conVals = state.vals !== "no";
    // Columnas de cada año: la serie y, si se compara, su equivalente nacional al lado
    const cols = colsDe(c);
    const k = cols.length;
    const m = { t: conVals ? (k > 1 ? 38 : 26) : 14, r: 12, b: 40, l: W < 560 ? 54 : 66 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const anos = c.anosVis, n = anos.length;
    const reg = (cat, a, nac) => (nac ? c.tn : c.t).idx.get(clave(cat, null, a));
    const todos = [];
    for (const a of anos) for (const x of cols) { const v = reg(x.it.cat, a, x.nac)?.v; if (v != null) todos.push(v); }
    if (!todos.length) return null;
    const yMin = Math.min(0, ...todos), yMax = Math.max(...todos);
    const yt = ticksNice(yMin, yMax > yMin ? yMax : yMin + 1);
    const y0 = yt[0], y1 = yt[yt.length - 1];
    const Y = (v) => m.t + ih - ((v - y0) / (y1 - y0)) * ih;
    const slot = iw / n, gw = Math.min(slot * 0.82, k * 46), bw = gw / k;
    const fmtEje = (v) => (c.pct ? `${nfEje.format(v * 100)}%` : nf0.format(v));

    let marcas = DEFS;
    for (const v of yt) {
      const y = Y(v);
      marcas += `<line x1="${m.l}" x2="${W - m.r}" y1="${y}" y2="${y}" stroke="#e1e8eb" stroke-width="1"/>` +
        `<text x="${m.l - 8}" y="${y + 4}" text-anchor="end" font-size="14" fill="#51636f">${fmtEje(v)}</text>`;
    }
    marcas += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(0)}" y2="${Y(0)}" stroke="#9fb0b9" stroke-width="1"/>`;
    // Etiquetas del eje X y valores sobre las barras: «Automática» evita solapes; se cuentan desde el primer o el último año
    const paso = Number(state.paso) || Math.max(1, Math.ceil(46 / slot));
    const desde = (i) => (state.ancla === "ini" ? i : n - 1 - i);
    const txtV = (v) => fmtValor(v, c.pct);
    const kv = conVals ? Number(state.vals) || Math.max(1, Math.ceil((Math.max(...todos.map((v) => medir(txtV(v), 13, 600))) + 8) / slot)) : 1;
    anos.forEach((a, i) => {
      const cx = m.l + slot * (i + 0.5);
      if (desde(i) % paso === 0) {
        marcas += `<line x1="${cx}" x2="${cx}" y1="${m.t + ih}" y2="${m.t + ih + 5}" stroke="#9fb0b9"/>` +
          `<text x="${cx}" y="${m.t + ih + 20}" text-anchor="middle" font-size="14" fill="#51636f">${a}</text>`;
      }
      cols.forEach(({ it, nac }, j) => {
        const x = m.l + slot * i + (slot - gw) / 2 + j * bw;
        const r = reg(it.cat, a, nac);
        if (!r || r.v == null) return;
        const ya = Y(r.v), yb = Y(0);
        if (nac) {   // nacional: barra clara con borde del color de la serie
          const col = colorDe(it.cat);
          const rc = `x="${f1(x + 1)}" y="${f1(Math.min(ya, yb))}" width="${f1(Math.max(1, bw - 2))}" height="${f1(Math.abs(yb - ya))}"`;
          marcas += `<rect ${rc} fill="${col}" fill-opacity=".25" stroke="${col}" stroke-width="1.5"/>` +
            (r.flag ? `<rect ${rc} fill="url(#ea-rayas-osc)" opacity=".5"/>` : "");
        } else marcas += barra(x + 1, Math.min(ya, yb), Math.max(1, bw - 2), Math.abs(yb - ya), colorDe(it.cat), r.flag);
        if (conVals && desde(i) % kv === 0) {
          // Con varias barras por año los valores se escalonan en altura para no pisarse
          const ty = r.v >= 0 ? ya - 6 - (k > 1 && j % 2 ? 15 : 0) : ya + 14 + (k > 1 && j % 2 ? 15 : 0);
          marcas += `<text x="${f1(x + bw / 2)}" y="${f1(ty)}" text-anchor="middle" font-size="13" font-weight="600" fill="${colorTxt(it.cat)}" ` +
            `stroke="#fff" stroke-width="3" paint-order="stroke">${esc(txtV(r.v))}</text>`;
        }
      });
    });

    const info = (i) => {
      const a = anos[i];
      const fila = (s, nac) => {
        const r = reg(s, a, nac), v = r?.v ?? null;
        return { color: colorDe(s), nombre: nac ? `${s} (Nacional)` : s, v, flag: r?.flag ?? null, d: fmtDif(v, reg(s, a - 1, nac)?.v ?? null, c.pct) };
      };
      const filas = [...c.catsUsadas.map((s) => fila(s, false)), ...c.catsN.map((s) => fila(s, true))];
      return { html: tipHtml("Año", String(a), "Serie", c.pct ? "Tasa" : "Total", filas, c.pct), live: liveTxt(`Año ${a}`, filas, c.pct) };
    };
    return { marcas, H, geo: {
      eje: "x", W, H, m, n, info,
      slotDe: (px) => Math.min(n - 1, Math.max(0, Math.floor((px - m.l) / slot))),
      banda: (i) => ({ x: m.l + slot * i, y: m.t, w: slot, h: ih }),
      ancla: (i) => m.l + slot * (i + 0.5),
      capa: { x: m.l, y: m.t, w: iw, h: ih }
    } };
  }

  // Barras horizontales: una fila por categoría; barra Total o barras agrupadas por sexo.
  // Cada barra lleva una etiqueta con personas, porcentaje o ambos.
  function construirHoriz(c, W) {
    const px = W < 560 ? 13 : 14;
    const lblW = Math.round(W < 560 ? W * 0.46 : Math.min(330, W * 0.32));
    const m = { t: 8, r: 30, b: 34, l: lblW + 10 };
    const items = c.items, k = items.length, bh = k === 1 ? 20 : (W < 560 ? 12 : 14), gap = 3;
    const hBarras = k * bh + (k - 1) * gap;
    const reg = (cat, g) => c.t.idx.get(clave(cat, g, c.ano));
    const finalTxt = (it, g) => etiqTxt(c, it.cat, g);
    const filas = [];
    let y = m.t;
    for (const g of c.grupos) {
      const lin = lineasEtq(g.nombre, lblW - 6, px, W < 560 ? 5 : 3);
      const h = Math.max(hBarras + 14, lin.length * (px + 3) + 10);
      filas.push({ g, lin, y, h });
      y += h;
    }
    const H = Math.ceil(y + m.b);
    const todos = [];
    let maxEtq = 0;
    for (const f of filas) for (const it of items) {
      const v = reg(it.cat, f.g.grupo)?.v;
      if (v != null) todos.push(v);
      maxEtq = Math.max(maxEtq, medir(finalTxt(it, f.g.grupo), 13));
    }
    if (!todos.length) return null;
    m.r = Math.max(30, Math.ceil(maxEtq) + 14);
    const iw = W - m.l - m.r;
    const xt = ticksNice(0, Math.max(...todos) || 1);
    const x0 = xt[0], x1 = xt[xt.length - 1];
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * iw;

    let marcas = DEFS;
    for (const v of xt) {
      const x = X(v);
      marcas += `<line x1="${x}" x2="${x}" y1="${m.t}" y2="${y}" stroke="#e1e8eb" stroke-width="1"/>` +
        `<text x="${x}" y="${y + 18}" text-anchor="middle" font-size="14" fill="#51636f">${nf0.format(v)}</text>`;
    }
    for (const f of filas) {
      marcas += `<line x1="0" x2="${W}" y1="${f.y + f.h}" y2="${f.y + f.h}" stroke="#edf1f3" stroke-width="1"/>`;
      const ty = f.y + (f.h - f.lin.length * (px + 3)) / 2 + px;
      marcas += f.lin.map((l, i) =>
        `<text x="${m.l - 8}" y="${f1(ty + i * (px + 3))}" text-anchor="end" font-size="${px}" fill="#002A51">${esc(l)}</text>`).join("");
      const top = f.y + (f.h - hBarras) / 2;
      items.forEach((it, j) => {
        const by = top + j * (bh + gap);
        const r = reg(it.cat, f.g.grupo);
        if (!r || r.v == null) return;
        marcas += barra(X(0), by, X(r.v) - X(0), bh, colorDe(it.cat), flagEf(c, it.cat, f.g.grupo));
        const tf = finalTxt(it, f.g.grupo);
        if (tf) marcas += `<text x="${f1(X(r.v) + 4)}" y="${f1(by + bh / 2 + 4)}" font-size="13" fill="#51636f">${esc(tf)}</text>`;
      });
    }
    marcas += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${y}" stroke="#9fb0b9" stroke-width="1"/>`;

    const info = (i) => {
      const f = filas[i], a = c.ano;
      const lista = c.catsUsadas.map((cat) => {
        const r = reg(cat, f.g.grupo), v = r?.v ?? null;
        const { fT, fP } = flagsCat(c, cat, f.g.grupo, a);
        return { color: colorDe(cat), nombre: cat, v, p: pctReg(c, cat, f.g.grupo, a), flag: fT, flagP: fP,
          d: fmtDif(v, c.t.idx.get(clave(cat, f.g.grupo, a - 1))?.v ?? null, false) };
      });
      return { html: tipHtml(`Año ${a}`, f.g.nombre, "Serie", "Personas", lista, false), live: liveTxt(f.g.nombre, lista, false) };
    };
    return { marcas, H, geo: {
      eje: "y", W, H, m, n: filas.length, info,
      slotDe: (_px, py) => { const i = filas.findIndex((f) => py < f.y + f.h); return i < 0 ? filas.length - 1 : i; },
      banda: (i) => ({ x: 0, y: filas[i].y, w: W, h: filas[i].h }),
      ancla: (i) => filas[i].y + filas[i].h / 2,
      capa: { x: 0, y: m.t, w: W, h: y - m.t }
    } };
  }

  // Barras horizontales apiladas al 100%: serie completa (solo Total), una barra por año
  function construirApil100(c, W) {
    const m = { t: 8, r: 14, b: 34, l: 50 };
    const iw = W - m.l - m.r;
    const rowH = W < 560 ? 26 : 30, bh = rowH - 8, sep = 0;
    const filas = [];
    let y = m.t;
    for (const a of c.anosVis) { filas.push({ a, it: c.items[0], y, h: rowH }); y += rowH; }
    const yFin = y;
    const H = Math.ceil(yFin + m.b);
    const X = (v) => m.l + v * iw;
    const reg = (cat, g, a) => c.t.idx.get(clave(cat, g, a));
    let marcas = DEFS, hay = false;
    for (const v of [0, 0.25, 0.5, 0.75, 1]) {
      marcas += `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${yFin}" stroke="#e1e8eb" stroke-width="1"/>` +
        `<text x="${X(v)}" y="${yFin + 18}" text-anchor="middle" font-size="14" fill="#51636f">${v * 100}%</text>`;
    }
    for (const f of filas) {
      marcas += `<text x="${m.l - 8}" y="${f1(f.y + rowH / 2 + 4)}" text-anchor="end" font-size="14" fill="#51636f">${f.a}</text>`;
      let acum = 0;
      for (const g of c.grupos) {
        const p = pctReg(c, f.it.cat, g.grupo, f.a);
        if (p == null || p <= 0) continue;
        hay = true;
        const col = c.colorG.get(g.grupo), w = p * iw;
        marcas += barra(X(acum), f.y + 4, w, bh, col, flagEf(c, f.it.cat, g.grupo, f.a), true);
        // Etiqueta: letra de 13 a 9 px según el ancho del segmento; con una categoría resaltada solo se etiqueta esa
        const t = state.destacar == null || String(g.grupo) === state.destacar ? etiqTxt(c, f.it.cat, g.grupo, f.a) : "";
        let fs = 0;
        if (t) for (const sz of [13, 12, 11, 10, 9]) if (medir(t, sz, 600) + 4 <= w) { fs = sz; break; }
        if (fs) {
          marcas += `<text x="${f1(X(acum) + w / 2)}" y="${f1(f.y + 4 + bh / 2 + fs * 0.32)}" text-anchor="middle" font-size="${fs}" font-weight="600" ` +
            `fill="${colorTexto(col)}">${esc(t)}</text>`;
        }
        acum += p;
      }
    }
    if (!hay) return null;

    const info = (i) => {
      const f = filas[i];
      const lista = c.grupos.map((g) => {
        const r = reg(f.it.cat, g.grupo, f.a), v = r?.v ?? null;
        const { fT, fP } = flagsCat(c, f.it.cat, g.grupo, f.a);
        return { color: c.colorG.get(g.grupo), nombre: g.nombre, v, p: pctReg(c, f.it.cat, g.grupo, f.a), flag: fT, flagP: fP,
          d: fmtDif(v, reg(f.it.cat, g.grupo, f.a - 1)?.v ?? null, false) };
      });
      return { html: tipHtml(f.it.nombre, `Año ${f.a}`, "Categoría", "Personas", lista, false), live: liveTxt(`${f.it.nombre}, año ${f.a}`, lista, false) };
    };
    return { marcas, H, geo: {
      eje: "y", W, H, m, n: filas.length, info,
      slotDe: (_px, py) => { const i = filas.findIndex((f) => py < f.y + f.h); return i < 0 ? filas.length - 1 : i; },
      banda: (i) => ({ x: 0, y: filas[i].y, w: W, h: filas[i].h }),
      ancla: (i) => filas[i].y + filas[i].h / 2,
      capa: { x: 0, y: m.t, w: W, h: yFin - m.t }
    } };
  }

  // Columnas que se comparan en cada año: la serie y, si se compara, su equivalente nacional
  function colsDe(c) {
    return c.items.flatMap((it) => [{ it, nac: false }, ...(c.catsN.includes(it.cat) ? [{ it, nac: true }] : [])]);
  }
  const nomCol = (c, x) => (x.nac ? "Nacional" : x.it.cat === "Total" && c.tn ? (nombreTerr.get(state.terr) ?? state.terr) : x.it.cat);

  // Opciones de «Valores en el gráfico» para las brechas
  const verBv = () => ({ brecha: state.bvals === "brecha" || state.bvals === "todos", pts: state.bvals === "puntos" || state.bvals === "todos" });
  // Valores de los dos puntos de una fila: el menor a la izquierda y el mayor a la derecha
  function etqPts(X, cy, p1, p2) {
    const ps = [p1, p2].filter((p) => p && p.v != null && p.txt).sort((x, y) => x.v - y.v);
    const lbl = (p, lado) => `<text x="${(X(p.v) + (lado > 0 ? 10 : -10)).toFixed(1)}" y="${(cy + 4.5).toFixed(1)}" text-anchor="${lado > 0 ? "start" : "end"}" ` +
      `font-size="13" font-weight="600" fill="${p.col}" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(p.txt)}</text>`;
    if (!ps.length) return "";
    if (ps.length === 1 || ps[0].txt === ps[1].txt) return lbl(ps[ps.length - 1], 1);
    return lbl(ps[0], -1) + lbl(ps[1], 1);
  }
  const puntoDum = (cx, cy, col, colT, flag) => flag
    ? `<circle cx="${cx}" cy="${cy}" r="6" fill="#fff" stroke="${colT}" stroke-width="2.5"/>`
    : `<circle cx="${cx}" cy="${cy}" r="6" fill="${col}"/>`;

  // Brecha entre dos series: una fila por año, dos puntos unidos por una línea (gráfico de mancuerna).
  // La brecha se calcula con los valores ya redondeados, igual que los que se ven en el tooltip.
  function construirBrecha(c, W) {
    const [A, B] = colsDe(c);
    const { brecha: verB, pts: verP } = verBv();
    const rowH = W < 560 ? 28 : 32;
    const reg = (x, a) => (x.nac ? c.tn : c.t).idx.get(clave(x.it.cat, null, a));
    const todos = [];
    for (const a of c.anosVis) for (const x of [A, B]) { const v = reg(x, a)?.v; if (v != null) todos.push(v); }
    if (!todos.length) return null;
    const mw = verP ? Math.ceil(Math.max(...todos.map((v) => medir(fmtValor(v, c.pct), 13, 600)))) + 12 : 0;
    const m = { t: verB ? 24 : 10, r: (verB ? (W < 560 ? 70 : 90) : 14) + mw, b: 34, l: 54 + mw };
    const iw = W - m.l - m.r;
    const filas = c.anosVis.map((a, i) => ({ a, y: m.t + i * rowH, h: rowH }));
    const yFin = m.t + filas.length * rowH, H = Math.ceil(yFin + m.b);
    const xt = ticksNice(0, Math.max(...todos) || 1);
    const x0 = xt[0], x1 = xt[xt.length - 1];
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * iw;
    const fmtEje = (v) => (c.pct ? `${nfEje.format(v * 100)}%` : nf0.format(v));
    let marcas = DEFS;
    for (const v of xt) {
      marcas += `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${yFin}" stroke="#e1e8eb" stroke-width="1"/>` +
        `<text x="${X(v)}" y="${yFin + 20}" text-anchor="middle" font-size="14" fill="#51636f">${fmtEje(v)}</text>`;
    }
    if (verB) marcas += `<text x="${W - 4}" y="${m.t - 8}" text-anchor="end" font-size="14" font-weight="600" fill="#002A51">Brecha</text>`;
    // Relleno = serie; círculo vacío = dato poco fiable; el nivel nacional se dibuja siempre como anillo
    const punto = (x, v, flag, cy) => {
      const col = colorDe(x.it.cat), cx = X(v).toFixed(1);
      if (x.nac) return `<circle cx="${cx}" cy="${cy}" r="6" fill="#fff" stroke="${col}" stroke-width="2.5"${flag ? ` stroke-dasharray="3 2"` : ""}/>`;
      return puntoDum(cx, cy, col, colorTxt(x.it.cat), flag);
    };
    for (const f of filas) {
      const cy = f.y + f.h / 2, ra = reg(A, f.a), rb = reg(B, f.a);
      marcas += `<text x="46" y="${(cy + 5).toFixed(1)}" text-anchor="end" font-size="14" fill="#51636f">${f.a}</text>`;
      if (ra?.v != null && rb?.v != null) {
        marcas += `<line x1="${X(ra.v).toFixed(1)}" x2="${X(rb.v).toFixed(1)}" y1="${cy}" y2="${cy}" stroke="#9fb0b9" stroke-width="3" stroke-linecap="round"/>`;
        const d = difRed(ra.v, rb.v, c.pct);
        if (verB && d) marcas += `<text x="${W - 4}" y="${(cy + 5).toFixed(1)}" text-anchor="end" font-size="13" font-weight="600" fill="#002A51">${esc(d.txt)}</text>`;
      }
      for (const [x, r] of [[B, rb], [A, ra]]) if (r?.v != null) marcas += punto(x, r.v, r.flag, cy);
      if (verP) marcas += etqPts(X, cy, ...[[A, ra], [B, rb]].map(([x, r]) => ({ v: r?.v ?? null, txt: r?.v == null ? "" : fmtValor(r.v, c.pct), col: colorTxt(x.it.cat) })));
    }
    const info = (i) => {
      const a = filas[i].a;
      const fila = (x) => {
        const r = reg(x, a), v = r?.v ?? null;
        return { color: colorDe(x.it.cat), nombre: nomCol(c, x), v, flag: r?.flag ?? null, d: fmtDif(v, reg(x, a - 1)?.v ?? null, c.pct) };
      };
      const lista = [fila(A), fila(B)];
      return { html: tipHtml("Año", String(a), "Serie", c.pct ? "Tasa" : "Total", lista, c.pct), live: liveTxt(`Año ${a}`, lista, c.pct) };
    };
    return { marcas, H, geo: {
      eje: "y", W, H, m, n: filas.length, info,
      slotDe: (_px, py) => { const i = filas.findIndex((f) => py < f.y + f.h); return i < 0 ? filas.length - 1 : i; },
      banda: (i) => ({ x: 0, y: filas[i].y, w: W, h: filas[i].h }),
      ancla: (i) => filas[i].y + filas[i].h / 2,
      capa: { x: 0, y: m.t, w: W, h: yFin - m.t }
    } };
  }

  // Brecha por categoría (ocupados por…): una fila por categoría, Hombres y Mujeres unidos por una línea, en el año elegido
  function construirHorizBrecha(c, W) {
    const [A, B] = c.items;
    const { brecha: verB, pts: verP } = verBv();
    const modoPct = c.etq === "pct", ambos = c.etq === "ambos";
    const px = W < 560 ? 13 : 14;
    const lblW = Math.round(W < 560 ? W * 0.4 : Math.min(300, W * 0.3));
    const val = (it, g) => {
      const r = c.t.idx.get(clave(it.cat, g.grupo, c.ano));
      if (!r || r.v == null) return null;
      return modoPct ? pctReg(c, it.cat, g.grupo, c.ano) : r.v;
    };
    const fv = (v) => (modoPct ? `${nf1.format(v * 100)}%` : nf0.format(v));
    const ptxt = (it, g) => (ambos ? etiqTxt(c, it.cat, g.grupo) : val(it, g) == null ? "" : fv(val(it, g)));
    // Brecha Hombres − Mujeres con valores redondeados; en «Ambos» se agrega la brecha en puntos porcentuales
    const gapTxt = (g) => {
      const d = difRed(val(A, g), val(B, g), modoPct);
      if (!d) return "";
      if (!ambos) return d.txt;
      const dp = difRed(pctReg(c, A.cat, g.grupo, c.ano), pctReg(c, B.cat, g.grupo, c.ano), true);
      return dp ? `${d.txt} (${dp.txt})` : d.txt;
    };
    const todos = [];
    let mwTxt = 0, mwGap = 0;
    for (const g of c.grupos) for (const it of c.items) {
      const v = val(it, g);
      if (v != null) todos.push(v);
      if (verP) mwTxt = Math.max(mwTxt, medir(ptxt(it, g), 13, 600));
    }
    if (!todos.length) return null;
    if (verB) for (const g of c.grupos) mwGap = Math.max(mwGap, medir(gapTxt(g), 13, 600));
    const mw = verP ? Math.ceil(mwTxt) + 12 : 0;
    const m = { t: verB ? 24 : 10, r: (verB ? Math.max(W < 560 ? 70 : 90, Math.ceil(mwGap) + 10) : 14) + mw, b: 34, l: lblW + 10 + mw };
    const filas = [];
    let y = m.t;
    for (const g of c.grupos) {
      const lin = lineasEtq(g.nombre, lblW - 6, px, W < 560 ? 5 : 3);
      const h = Math.max(34, lin.length * (px + 3) + 10);
      filas.push({ g, lin, y, h });
      y += h;
    }
    const H = Math.ceil(y + m.b);
    const iw = W - m.l - m.r;
    const xt = ticksNice(0, Math.max(...todos) || 1);
    const x0 = xt[0], x1 = xt[xt.length - 1];
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * iw;
    const fmtEje = (v) => (modoPct ? `${nfEje.format(v * 100)}%` : nf0.format(v));
    let marcas = DEFS;
    for (const v of xt) {
      marcas += `<line x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${y}" stroke="#e1e8eb" stroke-width="1"/>` +
        `<text x="${X(v)}" y="${y + 18}" text-anchor="middle" font-size="14" fill="#51636f">${fmtEje(v)}</text>`;
    }
    if (verB) marcas += `<text x="${W - 4}" y="${m.t - 8}" text-anchor="end" font-size="14" font-weight="600" fill="#002A51">Brecha</text>`;
    for (const f of filas) {
      marcas += `<line x1="0" x2="${W}" y1="${f.y + f.h}" y2="${f.y + f.h}" stroke="#edf1f3" stroke-width="1"/>`;
      const ty = f.y + (f.h - f.lin.length * (px + 3)) / 2 + px;
      marcas += f.lin.map((l, i) => `<text x="${lblW + 2}" y="${f1(ty + i * (px + 3))}" text-anchor="end" font-size="${px}" fill="#002A51">${esc(l)}</text>`).join("");
      const cy = f.y + f.h / 2, va = val(A, f.g), vb = val(B, f.g);
      if (va != null && vb != null) {
        marcas += `<line x1="${X(va).toFixed(1)}" x2="${X(vb).toFixed(1)}" y1="${cy}" y2="${cy}" stroke="#9fb0b9" stroke-width="3" stroke-linecap="round"/>`;
        if (verB && gapTxt(f.g)) marcas += `<text x="${W - 4}" y="${(cy + 5).toFixed(1)}" text-anchor="end" font-size="13" font-weight="600" fill="#002A51">${esc(gapTxt(f.g))}</text>`;
      }
      for (const [it, v] of [[B, vb], [A, va]]) if (v != null) marcas += puntoDum(X(v).toFixed(1), cy, colorDe(it.cat), colorTxt(it.cat), flagEf(c, it.cat, f.g.grupo));
      if (verP) marcas += etqPts(X, cy, ...[[A, va], [B, vb]].map(([it, v]) => ({ v, txt: ptxt(it, f.g), col: colorTxt(it.cat) })));
    }
    marcas += `<line x1="${X(0)}" x2="${X(0)}" y1="${m.t}" y2="${y}" stroke="#9fb0b9" stroke-width="1"/>`;

    const info = (i) => {
      const f = filas[i], a = c.ano;
      const lista = c.catsUsadas.map((cat) => {
        const r = c.t.idx.get(clave(cat, f.g.grupo, a)), v = r?.v ?? null;
        const { fT, fP } = flagsCat(c, cat, f.g.grupo, a);
        return { color: colorDe(cat), nombre: cat, v, p: pctReg(c, cat, f.g.grupo, a), flag: fT, flagP: fP,
          d: fmtDif(v, c.t.idx.get(clave(cat, f.g.grupo, a - 1))?.v ?? null, false) };
      });
      return { html: tipHtml(`Año ${a}`, f.g.nombre, "Serie", "Personas", lista, false), live: liveTxt(f.g.nombre, lista, false) };
    };
    return { marcas, H, geo: {
      eje: "y", W, H, m, n: filas.length, info,
      slotDe: (_px, py) => { const i = filas.findIndex((f) => py < f.y + f.h); return i < 0 ? filas.length - 1 : i; },
      banda: (i) => ({ x: 0, y: filas[i].y, w: W, h: filas[i].h }),
      ancla: (i) => filas[i].y + filas[i].h / 2,
      capa: { x: 0, y: m.t, w: W, h: y - m.t }
    } };
  }

  // Proporción de estimaciones poco fiables o no fiables en el cuadro de datos filtrado
  // (en «Ocupados por…» cada categoría cuenta dos veces: personas y porcentaje)
  function calidadDe(c, anosCat) {
    let n = 0, m = 0;
    const cuenta = (r) => { if (r && r.v != null) { n++; if (r.flag) m++; } };
    if (c.kind === "barras" || c.kind === "brecha") {
      // Solo «Total», o Hombres y Mujeres (aunque una serie esté oculta en la leyenda); sin «Total» y sin el nivel nacional
      for (const a of c.anosVis) for (const it of c.itemsAll) cuenta(c.t.idx.get(clave(it.cat, null, a)));
    } else {
      const anos = anosCat ?? (c.kind === "apil100" ? c.anosVis : [c.ano]);
      for (const a of anos) for (const k of c.catsUsadas) for (const g of c.grupos) {
        const r = c.t.idx.get(clave(k, g.grupo, a));
        const { fT, fP } = flagsCat(c, k, g.grupo, a);
        if (r && r.v != null) { n++; if (fT) m++; }
        if (pctReg(c, k, g.grupo, a) != null) { n++; if (fP) m++; }
      }
    }
    return { n, m, alerta: n > 0 && m / n >= 0.5 };
  }

  const construir = (c, W, Hbarras) =>
    c.kind === "brecha" ? construirBrecha(c, W)
    : c.kind === "barras" ? construirBarras(c, W, Hbarras ?? (W < 560 ? 290 : 380))
    : c.kind === "apil100" ? construirApil100(c, W) : c.kind === "horizBrecha" ? construirHorizBrecha(c, W) : construirHoriz(c, W);

  function subtitulo(c) {
    const nt = nombreTerr.get(state.terr) ?? state.terr;
    if (c.kind === "brecha") {
      const [a, b] = colsDe(c), a0 = c.anosVis[0], a1 = c.anosVis[c.anosVis.length - 1];
      return `${nt}. ${c.pct ? "Porcentaje" : "Personas"}. Brecha: ${nomCol(c, a)} menos ${nomCol(c, b)}. ${a0 === a1 ? `Año ${a0}` : `Años ${a0} a ${a1}`}.`;
    }
    if (c.kind === "barras") {
      const a0 = c.anosVis[0], a1 = c.anosVis[c.anosVis.length - 1];
      return `${nt}${c.tn ? " y nivel nacional (barras claras)" : ""}. ${c.pct ? "Porcentaje" : "Personas"}. ${a0 === a1 ? `Año ${a0}` : `Años ${a0} a ${a1}`}.`;
    }
    if (c.kind === "apil100") return `${nt}. Distribución por categoría y año. Cada barra suma 100%.`;
    if (c.kind === "horizBrecha") {
      const [a, b] = c.items, unidad = c.etq === "pct" ? "Porcentaje (distribución dentro de cada sexo)" : c.etq === "ambos" ? "Personas y porcentaje (brecha en personas y pp)" : "Personas";
      return `${nt}. ${unidad}. Brecha: ${a.cat} menos ${b.cat}, ${c.ano}.`;
    }
    return `${nt}. Personas ocupadas por categoría y su distribución porcentual, ${c.ano}.`;
  }
  const itemsLeyenda = (c) => c.kind === "apil100"
    ? [...c.grupos.filter((g) => !c.otras.has(g.grupo)).map((g) => ({ nombre: g.nombre, color: c.colorG.get(g.grupo), g: g.grupo })),
       ...(c.otras.size ? [{ nombre: "Otras categorías (ver tooltip)", color: COLOR_RESIDUAL }] : [])]
    : [...c.legCats.map((k) => ({ nombre: k, color: colorDe(k), s: c.leyInter ? k : null, off: !!c.leyInter && state.ocultas.has(k) })),
       ...(c.tn ? [{ nombre: `Total ${nombreTerr.get(TERR_NAC)}`, color: "#51636f", hueco: true }] : [])];
  const leyendaHtml = (c) => itemsLeyenda(c).map((it) => it.s != null
    ? `<button type="button" data-serie="${esc(it.s)}" aria-pressed="${!it.off}" style="--c:${it.color}"><span class="sw"></span>${esc(it.nombre)}</button>`
    : it.g != null
    ? `<button type="button" data-g="${esc(String(it.g))}" aria-pressed="${state.destacar == null || state.destacar === String(it.g)}" style="--c:${it.color}"><span class="sw"></span>${esc(it.nombre)}</button>`
    : `<span class="it" style="--c:${it.color}"><span class="sw"${it.hueco ? ` style="background:#fff"` : ""}></span>${esc(it.nombre)}</span>`).join("");

  function dibujar() {
    const c = contexto();
    btnXlsx.disabled = btnPng.disabled = !c;
    elTitulo.textContent = state.titulo.trim() || nombreInd(state.ind);
    $("ea-fil-res").textContent = [nombreTerr.get(state.terr) ?? state.terr,
      !c ? null : c.cat ? (c.kind === "apil100" ? "Serie completa" : `Año ${c.ano}`) : (PERIODOS.find((x) => x.id === state.per)?.etq ?? "Rango personalizado"),
      c?.tn ? "vs. Nacional" : null].filter(Boolean).join(" · ");
    elLey.innerHTML = ""; elTabla.innerHTML = ""; elGraf.innerHTML = ""; elPista.textContent = "";
    elCal.hidden = true;
    tip = cursorG = svgEl = geo = null;
    if (!c) {
      elSub.textContent = "";
      elGraf.innerHTML = `<p class="vacio">No hay datos de este indicador para ${esc(nombreTerr.get(state.terr) ?? state.terr)}.</p>`;
      return;
    }
    elSub.textContent = subtitulo(c);
    pintarAviso(elCal, calidadDe(c));
    elLey.innerHTML = itemsLeyenda(c).length > 1 ? leyendaHtml(c) : "";   // sin leyenda si hay una sola serie
    elGraf.setAttribute("aria-label", c.kind === "brecha" ? "Gráfico de brecha entre dos series por año. Usa las flechas del teclado para recorrer los años." : c.kind === "barras"
      ? "Gráfico de barras por año. Usa las flechas del teclado para recorrer los años."
      : c.kind === "apil100"
        ? "Gráfico de barras apiladas al 100% por año. Usa las flechas del teclado para recorrer las barras."
        : "Gráfico de barras por categoría. Usa las flechas del teclado para recorrer las categorías.");

    const W = Math.max(300, Math.floor(elGraf.clientWidth || 820));
    const g = construir(c, W);
    if (!g) {
      elGraf.innerHTML = `<p class="vacio">No hay datos para las series seleccionadas.</p>`;
      btnXlsx.disabled = btnPng.disabled = true;
      renderTabla(c);
      return;
    }
    geo = g.geo;
    const { capa } = geo;
    elGraf.innerHTML =
      `<div class="gsc"><svg viewBox="0 0 ${W} ${g.H}" width="${W}" height="${g.H}" aria-hidden="true" focusable="false">${g.marcas}` +
      `<g id="ea-cursor"></g><rect id="ea-capa" x="${capa.x}" y="${capa.y}" width="${capa.w}" height="${capa.h}" fill="transparent" style="cursor:pointer"/></svg></div>` +
      `<div class="tip" id="ea-tip" hidden></div>`;
    svgEl = elGraf.querySelector("svg"); cursorG = $("ea-cursor"); tip = $("ea-tip");
    const que = c.kind === "horiz" || c.kind === "horizBrecha" ? "cada categoría" : c.kind === "apil100" ? "cada barra" : "cada año";
    elPista.innerHTML = `Pasa el cursor sobre el gráfico, tócalo o usa las flechas del teclado para ver ${que}. ` +
      (c.kind === "apil100" ? "Haz clic en una categoría de la leyenda para resaltarla. " : "") +
      (c.leyInter ? "Haz clic en una serie de la leyenda para ocultarla o mostrarla. " : "") +
      (c.kind === "brecha" || c.kind === "horizBrecha" ? `Los círculos vacíos <span class="hueco"></span> marcan un dato poco fiable o no fiable.`
        : `Las barras rayadas <span class="rayado"></span> marcan un dato poco fiable o no fiable.`);
    renderTabla(c);
    if (state.cur != null && state.cur < geo.n) mostrar(state.cur); else state.cur = null;
  }

  function mostrar(i) {
    if (!geo) return;
    i = Math.min(geo.n - 1, Math.max(0, i));
    state.cur = i;
    const b = geo.banda(i);
    cursorG.innerHTML = `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#005691" fill-opacity=".08" pointer-events="none"/>`;
    const { html, live } = geo.info(i);
    tip.innerHTML = html;
    etiquetarTip(tip);
    tip.hidden = false;
    const aw = tip.offsetWidth || 0, ah = tip.offsetHeight || 0;
    if (geo.eje === "x") {
      let left = geo.ancla(i) + 14;
      if (left + aw > geo.W - 4) left = geo.ancla(i) - 14 - aw;
      tip.style.left = `${Math.max(4, left)}px`; tip.style.top = "10px";
    } else {
      let top = b.y + b.h + 6;
      if (top + ah > geo.H) top = b.y - ah - 6;
      top = Math.max(4, Math.min(top, geo.H - ah - 4));
      tip.style.top = `${top}px`;
      tip.style.left = `${Math.max(4, Math.min(geo.W - aw - 4, geo.m.l + 10))}px`;
    }
    elLive.textContent = live;
  }
  function ocultarTip() {
    state.cur = null;
    if (tip) tip.hidden = true;
    if (cursorG) cursorG.innerHTML = "";
  }
  function slotDesdePuntero(ev) {
    const r = svgEl.getBoundingClientRect();
    const px = (ev.clientX - r.left) * (geo.W / (r.width || geo.W));
    const py = (ev.clientY - r.top) * (geo.H / (r.height || geo.H));
    return geo.slotDe(px, py);
  }

  /* ---------- Tabla alternativa ---------- */
  function renderTabla(c) {
    const fl = (r) => r?.flag ? `<span class="fl${r.flag === "No fiable" ? " nf" : ""}">\u26A0 ${esc(r.flag)}</span>` : "";
    const cab = (primera, cols) => `<table><thead><tr><th scope="col">${esc(primera)}</th>` +
      cols.map((x) => `<th scope="col" class="num">${esc(x)}</th>`).join("") + `</tr></thead><tbody>`;
    let h = "";
    if (c.kind === "barras" || c.kind === "brecha") {
      const cs = [...c.catsUsadas.map((k) => ({ k, t: c.t, etq: k })), ...c.catsN.map((k) => ({ k, t: c.tn, etq: `${k} (Nacional)` }))];
      h = cab("Año", cs.map((x) => x.etq));
      for (const a of [...c.anosVis].reverse()) {
        h += `<tr><th scope="row">${a}</th>` + cs.map((x) => {
          const r = x.t.idx.get(clave(x.k, null, a));
          return `<td class="num">${fl(r)}${fmtValor(r?.v ?? null, c.pct)}</td>`;
        }).join("") + `</tr>`;
      }
    } else if (c.kind === "apil100") {
      h = cab("Año", c.grupos.map((g) => g.nombre));
      const it = c.items[0];
      for (const a of [...c.anosVis].reverse()) {
        h += `<tr><th scope="row">${a}</th>` + c.grupos.map((g) =>
          `<td class="num">${flagTxt(c, it.cat, g.grupo, a)}${esc(etiqTxt(c, it.cat, g.grupo, a) || "s/d")}</td>`).join("") + `</tr>`;
      }
    } else {
      h = cab(`Categoría (${c.ano})`, c.catsUsadas);
      for (const g of c.grupos) {
        h += `<tr><th scope="row">${esc(g.nombre)}</th>` + c.catsUsadas.map((k) => {
          return `<td class="num">${flagTxt(c, k, g.grupo)}${esc(etiqTxt(c, k, g.grupo) || "s/d")}</td>`;
        }).join("") + `</tr>`;
      }
    }
    elTabla.innerHTML = h + `</tbody></table>`;
  }

  /* ---------- Exportar a Excel ---------- */
  const nombreArchivo = (ext) => `ene_anual_${state.ind}_${state.terr}${state.comp && esTasa(state.ind) && state.terr !== TERR_NAC ? "_vs-nacional" : ""}.${ext}`;
  function exportarExcel() {
    const c = contexto();
    if (!c) return;
    const cats = c.catsUsadas;
    if (!cats.length) return;
    const nombreT = nombreTerr.get(state.terr) ?? state.terr;
    const est = c.pct ? ESTILO.porcentaje : ESTILO.entero;
    const pre = c.cat ? ["Año", "Categoría"] : ["Año"];
    const grupos = c.cat ? c.grupos : [null];
    const anos = c.kind === "horiz" || c.kind === "horizBrecha" ? c.anos : c.anosVis;

    const pcts = c.cat ? cats : [];   // en «Ocupados por…» se agrega el porcentaje de cada categoría
    const cols = [...cats.map((k) => ({ k, t: c.t, etq: k })), ...(c.cat ? [] : c.catsN).map((k) => ({ k, t: c.tn, etq: `${k} (Nacional)` }))];
    const enc = [...pre, ...cols.map((x) => x.etq), ...pcts.map((k) => `% ${k}`), ...cols.map((x) => `Fiabilidad ${c.cat ? "personas " : ""}${x.etq}`),
      ...pcts.map((k) => `Fiabilidad % ${k}`)];
    const cal = calidadDe(c, c.cat && c.kind !== "apil100" ? c.anos : null), off = cal.alerta ? 1 : 0;
    const filas = [];
    if (off) filas.push([{ v: "\u26A0 " + TXT_ADV_PLANO, est: ESTILO.advertencia }]);
    filas.push(enc.map((v) => ({ v, est: ESTILO.encabezado })));
    const nCol = pre.length + 2 * cols.length + 2 * pcts.length;
    for (const a of anos) for (const g of grupos) {
      const fila = new Array(nCol).fill(null);
      fila[0] = a;
      if (g) fila[1] = g.nombre;
      cols.forEach((x, j) => {
        const cat = x.k;
        const r = x.t.idx.get(clave(cat, g ? g.grupo : null, a));
        if (r && r.v != null) fila[pre.length + j] = { v: r.v, est };
        if (c.cat) {
          const p = pctReg(c, cat, g.grupo, a);
          if (p != null) fila[pre.length + cols.length + j] = { v: p, est: ESTILO.porcentaje };
        }
        if (r && r.flag) fila[pre.length + cols.length + pcts.length + j] = r.flag;
        if (c.cat) {
          const fP = flagsCat(c, cat, g.grupo, a).fP;
          if (fP) fila[pre.length + 2 * cols.length + pcts.length + j] = fP;
        }
      });
      filas.push(fila);
    }
    const hojaDatos = {
      nombre: "Datos", filas, congelarEncabezado: 1 + off,
      anchos: [8, ...(c.cat ? [46] : []), ...cols.map(() => 14), ...pcts.map(() => 12), ...cols.map(() => 20), ...pcts.map(() => 20)]
    };

    const info = [
      ...(cal.alerta ? [["ADVERTENCIA", `\u26A0 ${TXT_ADV_PLANO}`, 5]] : []),
      ["Indicador", nombreInd(state.ind)],
      ["Código del indicador", state.ind],
      ["Región", nombreT + (c.tn ? " y nivel nacional" : "")],
      ["Unidad", c.pct ? "Porcentaje (los valores se guardan como proporción y se muestran en %)" : "Personas"],
      ["Años exportados", `${anos[0]} a ${anos[anos.length - 1]}`],
      ["Series incluidas", cols.map((x) => x.etq).join(", ")],
      ["Filas", c.cat ? "Una fila por año y categoría; valores en personas y porcentaje de cada categoría dentro de su serie (las categorías de un mismo año y serie suman 100%)." : "Un año por fila, en orden cronológico."],
      ["Fiabilidad", "Las columnas «Fiabilidad» indican los datos poco fiables o no fiables; si están vacías, el dato no tiene marca."],
      ["Exportado el", new Date().toLocaleString("es-CL")]
    ];
    const hojaInfo = {
      nombre: "Información", anchos: [24, 90],
      filas: info.map(([k, v, e]) => [{ v: k, est: ESTILO.encabezado }, e ? { v, est: e } : v])
    };

    const nombre = nombreArchivo("xlsx");
    descargarBlob(xlsx([hojaDatos, hojaInfo]), nombre);
    elLive.textContent = `Se generó el archivo ${nombre}.`;
  }
  btnXlsx.addEventListener("click", exportarExcel);

  /* ---------- Descargar imagen (PNG) ---------- */
  function exportarPng() {
    const c = contexto();
    if (!c) return;
    const W = 1100, mg = 28;
    const g = construir(c, W, 400);
    if (!g) return;
    let y = mg, capa = "";
    for (const l of envolver(state.titulo.trim() || nombreInd(state.ind), W - 2 * mg, (t) => medir(t, 22, 700))) {
      capa += `<text x="${mg}" y="${y + 22}" font-size="22" font-weight="700" fill="#002A51">${esc(l)}</text>`;
      y += 28;
    }
    y += 4;
    capa += `<text x="${mg}" y="${y + 14}" font-size="14" fill="#51636f">${esc(subtitulo(c))}</text>`;
    y += 30;
    let x = mg;
    for (const it of (itemsLeyenda(c).length > 1 ? itemsLeyenda(c).filter((q) => !q.off) : [])) {
      const w = 18 + medir(it.nombre, 14) + 26;
      if (x > mg && x + w > W - mg) { x = mg; y += 22; }
      capa += `<circle cx="${x + 6}" cy="${y + 8}" r="6" fill="${it.hueco ? "#fff" : it.color}" stroke="${it.color}" stroke-width="2"/>` +
        `<text x="${x + 18}" y="${y + 13}" font-size="14" fill="#002A51">${esc(it.nombre)}</text>`;
      x += w;
    }
    y += 30;
    capa += `<g transform="translate(0 ${y})">${g.marcas}</g>`;
    y += g.H;
    const cal = calidadDe(c);
    if (cal.alerta) {
      y += 6;
      for (const l of envolver("\u26A0 " + TXT_ADV_PLANO, W - 2 * mg, (t) => medir(t, 13, 700))) {
        capa += `<text x="${mg}" y="${y + 13}" font-size="13" font-weight="700" fill="#a8281f">${esc(l)}</text>`;
        y += 18;
      }
      y += 6;
    }
    if ((c.kind === "brecha" || c.kind === "horizBrecha") && cal.m > 0) {
      capa += `<circle cx="${mg + 5}" cy="${y + 12}" r="4" fill="#fff" stroke="#002A51" stroke-width="2"/>` +
        `<text x="${mg + 16}" y="${y + 16}" font-size="14" fill="#51636f">Dato poco fiable o no fiable</text>`;
    }
    if (/url\(#ea-rayas/.test(g.marcas)) {
      capa += `<rect x="${mg}" y="${y + 5}" width="12" height="12" fill="#51636f"/>` +
        `<rect x="${mg}" y="${y + 5}" width="12" height="12" fill="url(#ea-rayas)"/>` +
        `<text x="${mg + 18}" y="${y + 16}" font-size="14" fill="#51636f">Dato poco fiable o no fiable</text>`;
    }
    capa += `<text x="${W - mg}" y="${y + 16}" text-anchor="end" font-size="14" fill="#51636f">${esc(FUENTE_IMAGEN)}</text>`;
    const H = y + 32;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FAM}">` +
      `<rect width="${W}" height="${H}" fill="#ffffff"/>${capa}</svg>`;
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas");
      cv.width = W * 2; cv.height = H * 2;
      const cx = cv.getContext("2d");
      cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob((blob) => {
        if (!blob) { elLive.textContent = "No se pudo generar la imagen."; return; }
        const nombre = nombreArchivo("png");
        descargarBlob(blob, nombre);
        elLive.textContent = `Se generó la imagen ${nombre}.`;
      }, "image/png");
    };
    img.onerror = () => { elLive.textContent = "No se pudo generar la imagen."; };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  btnPng.addEventListener("click", exportarPng);

  /* ---------- Controles ---------- */
  function llenarIndicadores() {
    const ser = indicadores.filter((i) => datos.get(i).tipo === "serie");
    const grupos = [
      ["Personas", ser.filter((i) => !esTasa(i))],
      ["Tasas", ser.filter(esTasa)],
      ["Ocupados por categoría", indicadores.filter((i) => datos.get(i).tipo === "total_cat")]
    ];
    elInd.innerHTML = grupos.filter(([, l]) => l.length).map(([tit, l]) =>
      `<optgroup label="${tit}">` + l.map((i) => `<option value="${esc(i)}">${esc(nombreInd(i))}</option>`).join("") + `</optgroup>`).join("");
  }

  function pintarControles() {
    elInd.value = state.ind;
    const d = datos.get(state.ind), cat = d.tipo === "total_cat", t = d.terr.get(state.terr);
    elTerr.innerHTML = territorios.map((x) =>
      `<button type="button" data-terr="${esc(x)}" aria-pressed="${x === state.terr}"${d.terr.has(x) ? "" : ` disabled title="Sin datos de este indicador"`}>${esc(nombreTerr.get(x))}</button>`).join("");
    gPer.hidden = cat;
    gVista.hidden = !cat;
    // Comparación con el nivel nacional: solo para tasas
    const tasaInd = !cat && esTasa(state.ind);
    const hayNac = tasaInd && state.terr !== TERR_NAC && d.terr.has(TERR_NAC);
    gComp.hidden = !tasaInd;
    elComp.innerHTML = `<button type="button" aria-pressed="${state.comp && hayNac}"${hayNac ? "" : ` disabled title="Disponible al elegir una región distinta de Nacional"`}>Nivel nacional</button>`;
    // «Por sexo» no existe en las barras apiladas al 100%
    elSexo.closest(".grupo").hidden = cat && state.vista === "apilada" && !!t && t.anos.length > 1;
    gAno.hidden = !(cat && (state.vista === "agrupada" || !t || t.anos.length < 2));
    gEtq.hidden = !cat;
    elPer.innerHTML = PERIODOS.map((p) =>
      `<button type="button" data-per="${p.id}" aria-pressed="${p.id === state.per}">${p.etq}</button>`).join("");
    elSexo.innerHTML = POBS.map((p) =>
      `<button type="button" data-pob="${p.id}" aria-pressed="${p.id === state.pob}">${p.etq}</button>`).join("");
    const unAno = !t || t.anos.length < 2;
    elVista.innerHTML = VISTAS.map((v) =>
      `<button type="button" data-vista="${v.id}" aria-pressed="${v.id === state.vista}"${v.id === "apilada" && unAno ? ` disabled title="Se necesita más de un año"` : ""}>${v.etq}</button>`).join("");
    elEtq.innerHTML = ETQS.map((e) =>
      `<button type="button" data-etq="${e.id}" aria-pressed="${e.id === state.etq}">${e.etq}</button>`).join("");
    // Desde / Hasta (solo barras por año): reflejan siempre el rango que se está mostrando
    const c = contexto();
    const conRango = !!c?.anosVis;   // barras por año y apiladas al 100%
    // «Brecha» solo con exactamente dos series (sexo, o región vs nacional); en «Ocupados por…» solo con «Por sexo» y «Por año»
    gBrecha.hidden = !(c && c.brechaPosible);
    $("ea-lbl-brecha").textContent = cat ? "Tipo de gráfico" : "Gráfico";
    const esBr = c?.kind === "brecha" || c?.kind === "horizBrecha";
    elBrecha.innerHTML = [["brecha", "Brecha"], ["barras", "Barras"]].map(([id, etq]) =>
      `<button type="button" data-brecha="${id}" aria-pressed="${(id === "brecha") === esBr}"${id === "brecha" && c && c.nCols !== 2 ? ` disabled title="Se necesitan dos series visibles"` : ""}>${etq}</button>`).join("");
    for (const [g, el, v] of [[gD0, elD0, c?.anosVis?.[0]], [gD1, elD1, c?.anosVis?.[c.anosVis.length - 1]]]) {
      g.hidden = !conRango;
      $("ea-g-rango").hidden = !conRango;
      el.innerHTML = "";
      if (conRango) { for (const a of t.anos) el.add(new Option(a, a)); el.value = v; }
    }
    // Frecuencia de etiquetas y valores: solo aplica a las barras por año
    for (const g of persBarras) g.hidden = cat || esBr;
    persBrecha.hidden = !esBr;
    if (cat && t) {
      const ref = t.anos.includes(state.ano) ? state.ano : t.anos[t.anos.length - 1];
      elAno.innerHTML = [...t.anos].reverse().map((a) => `<option value="${a}"${a === ref ? " selected" : ""}>${a}</option>`).join("");
    }
  }

  function elegirIndicador(ind, { actualizarHash = true } = {}) {
    if (!datos.has(ind)) return;
    state.ind = ind;
    const d = datos.get(ind);
    if (!state.terr || !d.terr.has(state.terr)) state.terr = territorios.find((x) => d.terr.has(x));
    state.cur = null; state.destacar = null; state.ocultas = new Set();
    if (actualizarHash) OLT.hash.set("a-" + ind);
    pintarControles();
    dibujar();
  }

  elInd.addEventListener("change", () => elegirIndicador(elInd.value));
  elTerr.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-terr]");
    if (!b || b.disabled) return;
    state.terr = b.dataset.terr; state.cur = null; pintarControles(); dibujar();
  });
  elPer.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-per]");
    if (!b) return;
    state.per = b.dataset.per; state.cur = null; pintarControles(); dibujar();
  });
  elVista.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-vista]");
    if (!b || b.disabled) return;
    state.vista = b.dataset.vista; state.cur = null; pintarControles(); dibujar();
  });
  /* ---------- Rango y personalización ---------- */
  const alRango = (ev) => {
    let a = Number(elD0.value), b = Number(elD1.value);
    if (a > b) { if (ev.target === elD0) b = a; else a = b; }
    state.per = "custom"; state.d0 = a; state.d1 = b; state.cur = null; pintarControles(); dibujar();
  };
  elD0.addEventListener("input", alRango); elD1.addEventListener("input", alRango);

  const campo = (id, etq, ops, val) => `<div class="grupo"><label for="${id}">${etq}</label><select id="${id}">` +
    ops.map(([v, t]) => `<option value="${v}"${String(v) === val ? " selected" : ""}>${t}</option>`).join("") + `</select></div>`;
  const MAPA = [["ea-paso", "paso"], ["ea-ancla", "ancla"], ["ea-vals", "vals"], ["ea-bvals", "bvals"], ["ea-tit", "titulo"]];
  $("ea-pers").insertAdjacentHTML("beforeend",
    campo("ea-paso", "Etiquetas eje X (años)", PASOS, state.paso) +
    campo("ea-ancla", "Contar etiquetas desde", [["fin", "El último dato"], ["ini", "El primer dato"]], state.ancla) +
    campo("ea-vals", "Valores sobre las barras", [["no", "Ninguno"], ...PASOS], state.vals) +
    campo("ea-bvals", "Valores en el gráfico", BVALS, state.bvals) +
    `<div class="grupo"><label for="ea-tit">Título del gráfico</label><input type="text" id="ea-tit" placeholder="Ej: Tasa de desocupación, años 2015 - 2025"></div>` +
    `<div class="grupo"><span>&nbsp;</span><button type="button" class="btn" id="ea-reset">Restablecer</button></div>`);
  const persBarras = ["ea-paso", "ea-ancla", "ea-vals"].map((id) => $(id).closest(".grupo"));
  const persBrecha = $("ea-bvals").closest(".grupo");
  for (const [id, k] of MAPA) $(id).addEventListener("input", (ev) => { state[k] = ev.target.value; state.cur = null; dibujar(); });
  $("ea-reset").addEventListener("click", () => {
    Object.assign(state, PERS0, { per: PERIODO_INICIAL, d0: null, d1: null });
    for (const [id, k] of MAPA) $(id).value = state[k];
    pintarControles(); dibujar();
  });

  elComp.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    state.comp = !state.comp; state.cur = null; pintarControles(); dibujar();
  });
  elBrecha.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-brecha]");
    if (!b || b.disabled) return;
    state.brecha = b.dataset.brecha === "brecha"; state.cur = null; pintarControles(); dibujar();
  });
  elLey.addEventListener("click", (ev) => {   // ocultar / mostrar una serie (barras «Por sexo»)
    const bs = ev.target.closest("button[data-serie]");
    if (!bs) return;
    const k = bs.dataset.serie, c = contexto();
    if (state.ocultas.has(k)) state.ocultas.delete(k);
    else if (c && c.items.length > 1) state.ocultas.add(k);   // siempre queda al menos una serie
    state.cur = null; pintarControles(); dibujar();
  });
  elLey.addEventListener("click", (ev) => {   // resaltar una categoría en las barras apiladas al 100%
    const b = ev.target.closest("button[data-g]");
    if (!b) return;
    state.destacar = state.destacar === b.dataset.g ? null : b.dataset.g;
    state.cur = null; dibujar();
  });
  elAno.addEventListener("change", () => { state.ano = Number(elAno.value); state.cur = null; dibujar(); });
  elSexo.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-pob]");
    if (!b) return;
    state.pob = b.dataset.pob; state.cur = null; state.ocultas = new Set(); pintarControles(); dibujar();
  });
  elEtq.addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-etq]");
    if (!b) return;
    state.etq = b.dataset.etq; state.cur = null; pintarControles(); dibujar();
  });

  elGraf.addEventListener("pointermove", (ev) => {
    if (!geo || !ev.target.closest("#ea-capa")) return;
    mostrar(slotDesdePuntero(ev));
  });
  elGraf.addEventListener("pointerdown", (ev) => {
    if (!geo || !ev.target.closest("#ea-capa")) return;
    mostrar(slotDesdePuntero(ev));
  });
  elGraf.addEventListener("pointerleave", (ev) => { if (ev.pointerType !== "touch") ocultarTip(); });
  elGraf.addEventListener("blur", () => { if (document.activeElement !== elGraf) ocultarTip(); });
  elGraf.addEventListener("keydown", (ev) => {
    if (!geo) return;
    const paso = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[ev.key];
    if (paso) { ev.preventDefault(); mostrar((state.cur ?? (paso > 0 ? -1 : geo.n)) + paso); }
    else if (ev.key === "Home") { ev.preventDefault(); mostrar(0); }
    else if (ev.key === "End") { ev.preventDefault(); mostrar(geo.n - 1); }
    else if (ev.key === "Escape") { ocultarTip(); }
  });

  let anchoPrevio = 0;
  const alRedimensionar = () => {
    const w = elGraf.clientWidth;
    if (w && w !== anchoPrevio) { anchoPrevio = w; dibujar(); }
  };
  if (window.ResizeObserver) new ResizeObserver(alRedimensionar).observe(elGraf);
  else window.addEventListener("resize", alRedimensionar);

  OLT.hash.onChange((h) => {
    if (h.startsWith("a-") && h.slice(2) !== state.ind && indicadores.includes(h.slice(2))) elegirIndicador(h.slice(2), { actualizarHash: false });
  });

  /* ---------- Inicio ---------- */
  $("ea-pie").textContent =
    "Cada barra corresponde a un año calendario. La variación anual compara con el año anterior; en las tasas las diferencias se expresan en puntos porcentuales (pp). " +
    "Las barras o segmentos rayados corresponden a datos poco fiables o no fiables (\u26A0). Las categorías sin orden natural se ordenan de mayor a menor valor. " +
    "En los indicadores «Ocupados por…» las etiquetas muestran porcentaje (distribución dentro de cada serie), totales o ambos. " +
    "Las brechas se calculan con los valores ya redondeados (1 decimal en porcentajes, enteros en personas).";
  llenarIndicadores();
  const h0 = OLT.hash.get();
  elegirIndicador(h0.startsWith("a-") && indicadores.includes(h0.slice(2)) ? h0.slice(2)
    : indicadores.includes(IND_INICIAL) ? IND_INICIAL : indicadores[0], { actualizarHash: false });
})();
