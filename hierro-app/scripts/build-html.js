// Convierte web/hierro.html (copia del artefacto Hierro) en src/hierroHtml.ts,
// aplicando unos pocos ajustes de texto para la versión de teléfono.
// Uso: npm run build:html  (se ejecuta solo antes de start/android/ios).
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
let html = fs.readFileSync(path.join(root, "web", "hierro.html"), "utf8");

const patches = [
  // Evita que iOS haga zoom automático al tocar un campo de texto.
  [
    '<meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover">',
    '<meta name=viewport content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover">',
  ],
  // En la app los datos viven en el teléfono: no hace falta el aviso de "sin nube".
  [
    'S.note="Sin conexión a la nube: los datos se guardan solo en este navegador.";',
    'S.note="";',
  ],
  [
    "El chat con IA solo funciona cuando abres la app dentro de Claude.",
    "El coach con IA todavía no está disponible en la app del teléfono. Para usarlo, abre Hierro dentro de Claude.",
  ],
];

for (const [from, to] of patches) {
  if (!html.includes(from)) {
    console.error("build-html: no encontré este texto en web/hierro.html:\n  " + from);
    process.exit(1);
  }
  html = html.replace(from, to);
}

const out =
  "// Archivo generado por scripts/build-html.js. No lo edites a mano: cambia web/hierro.html.\n" +
  "export const HIERRO_HTML: string = " + JSON.stringify(html) + ";\n";
fs.writeFileSync(path.join(root, "src", "hierroHtml.ts"), out);
console.log("build-html: src/hierroHtml.ts listo (" + html.length + " caracteres)");
