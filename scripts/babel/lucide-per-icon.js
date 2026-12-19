/**
 * Babel: `import { ChevronDown, X } from 'lucide-react-native'` → um import por ícone
 * (`lucide-react-native/icons/chevron-down`). Sem isso o Metro empacota os ~1.700 ícones (≈1,6 MB de fonte)
 * e o celular gasta segundos só interpretando código que nunca roda. O mapa nome → arquivo vem do índice
 * oficial da própria biblioteca (cobre apelidos como ChevronDownIcon/LucideChevronDown).
 * Nomes que não são ícone (tipos, createLucideIcon, Icon…) ficam no import original.
 */
const { readFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

let map;
function iconMap() {
  if (map) return map;
  map = new Map();
  // require.resolve do pacote devolve dist/cjs/lucide-react-native.js; o índice ESM fica em dist/esm
  const index = readFileSync(join(dirname(require.resolve('lucide-react-native')), '..', 'esm', 'lucide-react-native.mjs'), 'utf8');
  for (const m of index.matchAll(/export \{([^}]+)\} from '\.\/icons\/([a-z0-9-]+)\.mjs';/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().match(/^default as (\w+)$/)?.[1];
      if (name) map.set(name, m[2]);
    }
  }
  return map;
}

module.exports = function lucidePerIcon({ types: t }) {
  return {
    name: 'lucide-per-icon',
    visitor: {
      ImportDeclaration(path) {
        const node = path.node;
        if (node.source.value !== 'lucide-react-native' || node.importKind === 'type') return;
        const icons = iconMap();
        const keep = [];
        const out = [];
        for (const s of node.specifiers) {
          const imported = s.type === 'ImportSpecifier' ? (s.imported.name ?? s.imported.value) : null;
          const file = imported && s.importKind !== 'type' ? icons.get(imported) : null;
          if (file) out.push(t.importDeclaration([t.importDefaultSpecifier(t.identifier(s.local.name))], t.stringLiteral(`lucide-react-native/icons/${file}`)));
          else keep.push(s);
        }
        if (!out.length) return;
        if (keep.length) out.unshift(t.importDeclaration(keep, t.stringLiteral('lucide-react-native')));
        path.replaceWithMultiple(out);
      },
    },
  };
};
