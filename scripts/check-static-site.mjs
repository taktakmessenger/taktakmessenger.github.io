#!/usr/bin/env node
// Verifica el sitio estático que GitHub Pages publica desde la raíz de la rama.
// No sustituye a un navegador: comprueba que los archivos existan, que las
// referencias locales resuelvan y que las configuraciones sean legibles.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = process.cwd();
const problems = [];

const fail = (message) => problems.push(message);
const read = (file) => readFileSync(join(root, file), 'utf8');

const PAGES = [
  'index.html',
  'preview.html',
  'landing/index.html',
  'taktak-app/index.html',
  'Taktak.brave/index.html',
];

const JSON_FILES = ['package.json', 'manifest.json'];
const JSONC_FILES = ['tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json'];

const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\$\{)/i;

// Los tsconfig admiten comentarios, así que no se pueden pasar a JSON.parse tal cual.
function stripJsonComments(text) {
  let out = '';
  let inString = false;
  let inLine = false;
  let inBlock = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (inLine) {
      if (char === '\n') {
        inLine = false;
        out += char;
      }
    } else if (inBlock) {
      if (char === '*' && next === '/') {
        inBlock = false;
        i += 1;
      }
    } else if (inString) {
      out += char;
      if (char === '\\') {
        out += next;
        i += 1;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
      out += char;
    } else if (char === '/' && next === '/') {
      inLine = true;
      i += 1;
    } else if (char === '/' && next === '*') {
      inBlock = true;
      i += 1;
    } else {
      out += char;
    }
  }
  return out;
}

function checkEncodingAndJson() {
  for (const file of [...JSON_FILES, ...JSONC_FILES]) {
    if (!existsSync(join(root, file))) {
      if (file === 'manifest.json') fail(`falta ${file}`);
      continue;
    }
    const raw = readFileSync(join(root, file));
    if (raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf) {
      fail(`${file} empieza con BOM UTF-8; rompe el parseo de Vite y de Node`);
    }
    if (raw.includes('\r\n')) fail(`${file} usa finales de línea CRLF`);
    try {
      const text = raw.toString('utf8').replace(/^\uFEFF/, '');
      JSON.parse(JSONC_FILES.includes(file) ? stripJsonComments(text) : text);
    } catch (error) {
      fail(`${file} no es JSON válido: ${error.message}`);
    }
  }
}

function checkSingleConfig(tool) {
  const matches = readdirSync(root).filter((name) => name.startsWith(`${tool}.config.`));
  if (matches.length === 0) fail(`falta ${tool}.config.js`);
  if (matches.length > 1) {
    fail(`hay varias configuraciones de ${tool}: ${matches.join(', ')}; Vite solo carga una`);
  }
}

function localReferences(html) {
  const refs = new Set();
  const pattern = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  for (const match of html.matchAll(pattern)) {
    const value = match[1].trim();
    if (!value || EXTERNAL.test(value)) continue;
    refs.add(value.split(/[?#]/)[0]);
  }
  return refs;
}

function checkPages() {
  for (const page of PAGES) {
    if (!existsSync(join(root, page))) {
      fail(`falta la página ${page}`);
      continue;
    }
    const html = read(page);
    if (html.length === 0) fail(`${page} está vacío`);
    for (const ref of localReferences(html)) {
      const target = ref.startsWith('/') ? join(root, ref) : resolve(root, dirname(page), ref);
      if (!existsSync(target) || statSync(target).isDirectory()) {
        fail(`${page} referencia "${ref}", que no existe en el repositorio`);
      }
    }
  }
}

function checkManifest() {
  const file = join(root, 'manifest.json');
  if (!existsSync(file)) return;
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  for (const icon of manifest.icons ?? []) {
    const src = String(icon.src ?? '').replace(/^\//, '');
    if (src && !EXTERNAL.test(src) && !existsSync(join(root, src))) {
      fail(`manifest.json declara el icono "${icon.src}", que no existe`);
    }
  }
}

function checkDist() {
  const entry = join(root, 'dist', 'index.html');
  if (!existsSync(entry)) {
    fail('falta dist/index.html; ejecuta "npm run build" antes de "npm run check"');
    return;
  }
  const html = readFileSync(entry, 'utf8');
  if (html.charCodeAt(0) === 0xfeff) fail('dist/index.html empieza con BOM');
  if (/<script[^>]+src=["']\/src\//.test(html)) {
    fail('dist/index.html apunta a /src/, que no se publica');
  }
}

checkEncodingAndJson();
checkSingleConfig('vite');
checkSingleConfig('postcss');
checkPages();
checkManifest();
checkDist();

if (problems.length > 0) {
  console.error(`Se encontraron ${problems.length} problema(s):\n`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`Sitio verificado: ${PAGES.length} páginas, referencias locales y configuraciones correctas.`);
