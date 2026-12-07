# Visor Interactivo (sitio Quarto)

Sitio web del Observatorio Laboral de Tarapacá con información del mercado laboral regional y nacional. Contiene indicadores de la Encuesta Nacional de Empleo (ENE) y el catálogo de ocupaciones del clasificador CIUO-08.CL. Se genera con Quarto y se publica como archivos estáticos en Netlify.

|Página|Archivo fuente|URL|
|-|-|-|
|Inicio|`index.qmd`|`/`|
|Indicadores ENE|`indicadores.qmd`|`/indicadores.html`|
|Ocupaciones CIUO-08|`ocupaciones.qmd`|`/ocupaciones.html`|

## Requisitos

* [Quarto](https://quarto.org/docs/get-started/) (probado con 1.11.9).

## Estructura

```
Pagina web/
├── \\\_quarto.yml              # proyecto web: pie, tema, CSS y recursos globales
├── index.qmd                # portada
├── indicadores.qmd          # módulo ENE (HTML + datos incrustados)
├── ocupaciones.qmd          # módulo CIUO-08 (HTML + datos incrustados)
├── \\\_includes/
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
│       └── pages/           # lógica de cada página (portada, ene + ene\\\_anual + ene\\\_pestanas, ocupaciones)
├── data/json/               # JSON que se incrustan en el HTML al renderizar
└── \\\_site/                   # salida del render (no se versiona)
```

### Cómo se combinan los estilos

Orden de carga: tema Bootstrap (cosmo + `visor.scss`) → `tokens.css` → `components.css` → `cabecera.css` → CSS de la página.

La tipografía es Verdana (del sistema), sin fuentes web. Cada módulo vive dentro de un contenedor con id propio (`#pt`, `#ene`, `#cv`) y la clase `.visor`. Los estilos comunes cuelgan de `.visor` y los de cada página, de su id, que tiene mayor especificidad y puede sobrescribir los comunes.

Los colores y la tipografía se cambian solo en `assets/css/tokens.css`.

### Cómo se combinan los scripts

Son scripts clásicos (sin módulos ES). Los de `core/` cuelgan del espacio de nombres global `OLT` (`OLT.util`, `OLT.hash`, `OLT.medir`, `OLT.export`). Cada página los carga antes de su propio script, al final del contenido y después de los bloques de datos:

```html
<script src="assets/js/core/util.js"></script>
<script src="assets/js/core/hash.js"></script>
<script src="assets/js/core/medir.js"></script>
<script src="assets/js/core/export.js"></script>
<script src="assets/js/pages/ene.js"></script>
<script src="assets/js/pages/ene\\\_anual.js"></script>
<script src="assets/js/pages/ene\\\_pestanas.js"></script>
```

El orden importa: los scripts de `core/` van siempre antes que el de la página.

`export.js` genera archivos sin librerías externas: `OLT.export.xlsx(hojas)`, `OLT.export.svgAPng(svg, ancho, alto)` y `OLT.export.descargarBlob(blob, nombre)`. Lo usa solo el módulo de indicadores; ocupaciones no lo carga.

## Flujo de trabajo

```bash
quarto preview     # servidor local con recarga automática (http://localhost:4747 con --port 4747)
quarto render      # genera el sitio completo en \\\_site/
```

* Los JSON de `data/json/` se incrustan en el HTML con `{{< include data/json/X.json >}}`.
* `assets/js/\\\*\\\*` e `img/\\\*\\\*` se declaran como recursos en `\\\_quarto.yml` para que Quarto los copie a `\\\_site/`.
* Para añadir una página: crear el `.qmd`, agregarlo a `render:` en `\\\_quarto.yml` y añadir su enlace en `\\\_includes/cabecera.html`. Si lleva CSS o JS propio, declarar el CSS en su YAML (`format: html: css:`) y el script con un `<script src>` al final.
* Al editar un módulo, comprobar que sus estilos sigan acotados a su contenedor para no chocar con Bootstrap. Evitar etiquetas que Quarto restilice (por ejemplo `<aside>`, que Quarto envía a la columna lateral).

## Datos

Los JSON de la sección **Indicadores ENE** se generan fuera de este repositorio. El detalle se encuentra en el [repositorio original](https://github.com/jorgecastrogarate/procesamiento-ene/tree/procesamiento-ENE).

Para actualizar los datos: regenerar los JSON allí, copiarlos a `data/json/`, renderizar y publicar.

|JSON|Usado en|
|-|-|
|`ene\\\_indicadores.json`, `ene\\\_indicadores\\\_anuales.json`|Indicadores (pestañas «Trimestrales» y «Anuales»)|
|`gran\\\_grupo`, `subgrupo\\\_ppal`, `subgrupo`, `primario`, `chilevalora`, `SABE`, `ENADEL`, `ciuo\\\_casen`, `ciuo\\\_enadel`|Ocupaciones|

## Identidad gráfica

El visor sigue, en lo que corresponde a una página web, el *Manual de Normas Gráficas* de la Red de Observatorios Laborales (2024).

### Paleta de colores

Se usan los colores de la sección «Aplicaciones color» del manual (p. 8), definidos como variables CSS en `assets/css/tokens.css`.

|Color|HEX|Variable CSS|Uso en el visor|
|-|-|-|-|
|Azul principal|`#0076B7`|`--lito`|Botón de Ocupaciones, acentos, marcadores, tarjetas ENADEL|
|Azul medio|`#005691`|`--marino`|Botón de ENE, pestañas y controles activos, tarjetas CASEN|
|Azul noche|`#002A51`|`--marino-oscuro`|Textos, títulos, estados *hover*, fondo del encabezado|
|Celeste|`#64C3D2`|`--lito-claro` (tinte `#dcf1f5`)|Solo fondos suaves|
|Rojo del logo|`#E22C3E`|–|Franja superior del encabezado|

### Tipografía

Se adoptó **Verdana**, la tipografía de marca del manual (p. 19), con pila de respaldo `Verdana, Geneva, "DejaVu Sans", sans-serif`.

## Despliegue

El despliegue es manual en el hosting Netlify: se actualiza subiendo la carpeta `\\\_site/`, con los HTML actualizados, al panel de control de la cuenta.

## Declaración de uso de inteligencia artificial generativa

Este proyecto se desarrolló con la asistencia de un modelo de lenguaje de IA generativa:

* **Herramienta:** Claude Sonnet 5.5 (Anthropic), usado mediante la interfaz de chat de Claude.
* **Período de uso:** 2026.
* **Alcance:** Los cambios adaptados con ayuda de la IA fueron, en resumen:

  * **Migración de los tres módulos originales** (portada, indicadores y ocupaciones) a páginas Quarto, sin dependencia de R ni de Shiny: se eliminó el `postMessage` al shell Shiny y los botones de la portada enlazan directamente a `indicadores.html` y `ocupaciones.html`.
  * **Estilos:** separación del CSS en `tokens.css`, `components.css`, `cabecera.css` y archivos por página; adopción de la paleta del manual y de Verdana como tipografía (se dejó de usar Google Fonts).
  * **Cabecera:** nueva cabecera con logos y menú de secciones (`\\\_includes/cabecera.html`) en reemplazo del navbar de Quarto, con ancho común (`--ancho-visor`) para evitar desplazamientos al cambiar de sección.
  * **Indicadores:** módulo con dos pestañas (trimestral y anual) y script dividido en `ene.js`, `ene\\\_anual.js` y `ene\\\_pestanas.js`; se añadieron tooltip apilado, filtros plegables, aviso de calidad y orden en pantallas pequeñas.
  * **Utilidades compartidas:** exportación a Excel sin librerías (con estilo de advertencia y encabezado congelado configurable), manejo de hash y medición de texto con Verdana.
  * **Ocupaciones:** corrección del buscador (`<aside>` reemplazado por `<div role="complementary">`).
  * **Verificación:** `quarto render` sin errores, revisión con eslint y pruebas en jsdom de las tres páginas (hash, cambio de pestaña y exportaciones a Excel). No se probó en un navegador real ni con los datos anuales reales.
* **Supervisión humana:** el autor definió la interfaz y la adopción del manual de marca del observatorio; la interactividad de los gráficos (qué información mostrar, los tipos de gráfico y el contenido de los tooltips); y las alertas por fiabilidad de las estimaciones. Además, revisó en general el código generado, en especial el código JavaScript, y es responsable de su contenido y de los resultados.

## Autor

[Jorge Castro Gárate](https://github.com/jorgecastrogarate). Desarrollado para el Observatorio Laboral de Tarapacá, ejecutado por el CFT Estatal de Tarapacá.

