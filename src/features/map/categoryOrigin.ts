/**
 * Categoria IMPORTADA × CONFIRMADA (E1: só o rótulo do cartão de base; a regra completa é da E2).
 * Importada = suposição da fonte aberta: sempre "segundo a base"; "music_venue" não vira "Música ao vivo".
 */
const IMPORTED_LABEL: Record<string, string> = {
  bar: 'Bar', pub: 'Pub', balada: 'Balada', casa_de_show: 'Casa de show', musica_ao_vivo: 'Casa com palco',
};

export function importedCategoryLabel(kind: string): string {
  return `${IMPORTED_LABEL[kind] ?? 'Lugar'} · segundo a base`;
}
