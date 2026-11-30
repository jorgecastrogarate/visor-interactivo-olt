# Visor Interactivo (sitio Quarto)

Sitio web del Observatorio Laboral de Tarapacá con tres páginas: portada, indicadores de la
Encuesta Nacional de Empleo (ENE) y catálogo de ocupaciones CIUO-08.CL. Se genera con Quarto
y se publica como archivos estáticos en Netlify.

| Página | Archivo fuente | URL |
|---|---|---|
| Inicio | `index.qmd` | `/` |
| Indicadores ENE | `indicadores.qmd` | `/indicadores.html` |
| Ocupaciones CIUO-08 | `ocupaciones.qmd` | `/ocupaciones.html` |

## Estructura

```
Pagina web/
├── _quarto.yml              # proyecto web: pie, tema, CSS y recursos globales
├── index.qmd                # portada
├── indicadores.qmd          # módulo ENE (HTML + datos incrustados)
├── ocupaciones.qmd          # módulo CIUO-08 (HTML + datos incrustados)
├── _includes/
│   └── cabecera.html        # cabecera con logos y menú de secciones, común a todas las páginas
├── img/                     # logos de la cabecera (olt.png, cft.png)
├── assets/
│   ├── scss/visor.scss      # tema Bootstrap (colores y tipografía base) + resets acotados
│   ├── css/
│   │   ├── tokens.css       # variables CSS (colores, tipografía): única fuente de verdad
│   │   ├── components.css   # base y componentes comunes, colgados de la clase .visor
│   │   ├── cabecera.css     # cabecera con logos y menú; alto de logos en --ol-alto-obs / --ol-alto-inst
│   │   └── pages/           # estilos propios de cada página (portada, ene, ocupaciones)
│   └── js/
│       ├── core/            # utilidades compartidas: util.js (esc, $), hash.js, medir.js, export.js (xlsx, PNG, descarga)
│       └── pages/           # lógica de cada página (portada, ene + ene_anual + ene_pestanas, ocupaciones)
├── data/json/               # JSON que se incrustan en el HTML al renderizar
└── _site/                   # salida del render (no se versiona)
```

### Cómo se combinan los estilos

Orden de carga: tema Bootstrap (cosmo + `visor.scss`) → `tokens.css` → `components.css` → `cabecera.css` →
CSS de la página. La tipografía es Verdana (del sistema), sin fuentes web. Cada módulo vive dentro de un contenedor con id propio (`#pt`, `#ene`, `#cv`) y la
clase `.visor`. Los estilos comunes cuelgan de `.visor` y los de página de su id, que tiene más
especificidad y puede sobrescribir los comunes.

Los colores y la tipografía se cambian solo en `assets/css/tokens.css`.

### Cómo se combinan los scripts

Son scripts clásicos (sin módulos ES). Los de `core/` cuelgan del espacio de nombres global `OLT`
(`OLT.util`, `OLT.hash`, `OLT.medir`, `OLT.export`). Cada página los carga antes de su propio script, al final del
contenido, después de los bloques de datos:

```html
<script src="assets/js/core/util.js"></script>
<script src="assets/js/core/hash.js"></script>
<script src="assets/js/core/medir.js"></script>
<script src="assets/js/core/export.js"></script>
<script src="assets/js/pages/ene.js"></script>
<script src="assets/js/pages/ene_anual.js"></script>
<script src="assets/js/pages/ene_pestanas.js"></script>
```

El orden importa: los scripts de `core/` van siempre antes que el de la página. `export.js` genera archivos sin
librerías: `OLT.export.xlsx(hojas)`, `OLT.export.svgAPng(svg, ancho, alto)` y `OLT.export.descargarBlob(blob, nombre)`;
lo usa solo el módulo de indicadores, y ocupaciones no lo carga.

## Requisitos

- [Quarto](https://quarto.org/docs/get-started/) (probado con 1.11.9).

## Flujo de trabajo

```bash
quarto preview     # servidor local con recarga automática (http://localhost:4747 con --port 4747)
quarto render      # genera el sitio completo en _site/
```

- Los JSON de `data/json/` se incrustan en el HTML con `{{< include data/json/X.json >}}`.
- `assets/js/**` e `img/**` se declaran como recursos en `_quarto.yml` para que Quarto los copie a `_site/`.
- Añadir una página: crear el `.qmd`, agregarlo a `render:` en `_quarto.yml` y añadir su enlace en `_includes/cabecera.html`.
  Si lleva CSS o JS propio, declarar el CSS en su YAML (`format: html: css:`) y el script con un
  `<script src>` al final.
- Al editar un módulo, comprobar que sus estilos sigan acotados a su contenedor para no chocar con Bootstrap.
  Evitar etiquetas que Quarto restilice (por ejemplo `<aside>`, que Quarto manda a la columna lateral).

### Datos

Los JSON de la sección **Indicadores ENE** se generan fuera de este repositorio. El detalle se encuentra en el [repositorio original](https://github.com/jorgecastrogarate/procesamiento-ene).
Para actualizar datos: regenerar los JSON allí, copiarlos a `data/json/`, renderizar y publicar.

| JSON | Usado en |
|---|---|
| `ene_indicadores.json`, `ene_indicadores_anuales.json` | indicadores (pestañas «Trimestrales» y «Anuales») |
| `gran_grupo`, `subgrupo_ppal`, `subgrupo`, `primario`, `chilevalora`, `SABE`, `ENADEL`, `ciuo_casen`, `ciuo_enadel` | ocupaciones |

## Despliegue

Manual en hosting *Netlify*. Se actualiza llevando carpeta `_site/` con HTML actualizados al dashboard de la cuenta.

## Autor

[Jorge Castro Gárate](https://github.com/jorgecastrogarate) - Desarrollado para el Observatorio Laboral de Tarapacá, ejecutado por el CFT Estatal de Tarapacá.