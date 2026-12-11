import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Un icono usado sin importar no rompe la compilación: Vite no se queja de un
// identificador libre y el fallo aparece en el móvil como "IconCoin is not
// defined" con la pantalla entera en blanco. Este test recorre los componentes y
// comprueba que cada <IconX> tiene su import.

const COMPONENTS = path.join(import.meta.dirname, '..', 'src', 'components');

function componentFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.jsx') && entry.name !== 'icons.jsx') out.push(full);
    }
  };
  walk(COMPONENTS);
  return out;
}

function usedIcons(source) {
  const used = new Set();
  for (const match of source.matchAll(/<(Icon[A-Za-z]+)[\s/>]/g)) used.add(match[1]);
  return used;
}

function importedIcons(source) {
  const imported = new Set();
  for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']*icons';/g)) {
    for (const name of match[1].split(',')) {
      const clean = name.trim();
      if (clean) imported.add(clean);
    }
  }
  return imported;
}

test('todo icono usado está importado en su componente', () => {
  const missing = [];
  for (const file of componentFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    const imported = importedIcons(source);
    for (const icon of usedIcons(source)) {
      if (!imported.has(icon)) missing.push(`${path.basename(file)}: ${icon}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('los iconos importados existen en icons.jsx', () => {
  const library = fs.readFileSync(path.join(COMPONENTS, 'icons.jsx'), 'utf8');
  const exported = new Set([...library.matchAll(/export function (Icon[A-Za-z]+)/g)].map((m) => m[1]));
  const unknown = [];
  for (const file of componentFiles()) {
    const source = fs.readFileSync(file, 'utf8');
    for (const icon of importedIcons(source)) {
      if (!exported.has(icon)) unknown.push(`${path.basename(file)}: ${icon}`);
    }
  }
  assert.deepEqual(unknown, []);
});
