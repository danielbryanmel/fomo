/**
 * E2 · Família de ícones de categoria do FOMO — FONTE ÚNICA (sem React): o app (react-native-svg via SvgXml),
 * os pins do mapa web (HTML), a vitrine e os testes leem daqui.
 *
 * Regras da família
 *  - Grade 24×24, área útil 2–22, traço 2 com ponta e junção arredondadas (mesma família do Lucide do resto do app).
 *  - "A forma identifica o lugar, a cor representa o movimento": ícone nunca carrega cor de categoria; a cor do pin
 *    é a da lotação. Assim categoria e lotação não disputam o mesmo canal (e daltonismo não confunde as duas).
 *  - Cada ícone tem um detalhe-assinatura no estilo letreiro (canudo, brilho do globo, baqueta, picote, lua...).
 *  - 8 desenhos vêm do protótipo aprovado na 2.1; `restaurante` é novo (categoria futura).
 */
export type GlyphKind =
  | 'bar' | 'boteco' | 'pub' | 'balada' | 'rooftop' | 'samba' | 'musica_ao_vivo' | 'casa_de_show' | 'restaurante' | 'ponto';

/** Elementos SVG de cada ícone, dentro de <svg viewBox="0 0 24 24">. */
export const GLYPH_MARKUP: Record<GlyphKind, string> = {
  bar:
    '<path d="M4 4.5h16l-8 9z"/><path d="M12 13.5V20"/><path d="M8 20h8"/><path d="M15.5 2.5 13 7"/><path d="M7.5 7.5h9"/>',
  boteco:
    '<path d="M3.5 9.5h8l-1.3 11.5H4.8z"/><path d="M4.2 14h6.6"/><path d="M6.5 14v7"/><path d="M8.5 14v7"/>' +
    '<path d="M17 2.5h2v3.2l1.5 2.3v13h-5V8l1.5-2.3z"/><path d="M15.5 12.5h5"/>',
  pub:
    '<path d="M5.5 8.5h9V19a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z"/><path d="M14.5 11h2.5a2 2 0 0 1 2 2v2.5a2 2 0 0 1-2 2h-2.5"/>' +
    '<path d="M5.5 8.5a2.5 2.5 0 0 1 1.8-4.2A3 3 0 0 1 12.6 4a2.5 2.5 0 0 1 1.9 4.5"/><path d="M8.5 12v5.5"/><path d="M11.5 12v5.5"/>',
  balada:
    '<circle cx="11" cy="13.5" r="7"/><path d="M4 13.5h14"/><path d="M11 6.5c-2.6 2-2.6 12 0 14"/><path d="M11 6.5c2.6 2 2.6 12 0 14"/>' +
    '<path d="M11 2.5v4"/><path d="M19.5 2.5v4"/><path d="M17.5 4.5h4"/>',
  rooftop:
    '<path d="M2.5 21.5h19"/><path d="M4.5 21.5V12h5v9.5"/><path d="M9.5 21.5V7.5h6v14"/><path d="M15.5 21.5V14h4v7.5"/>' +
    '<path d="M12 11v.01"/><path d="M12 15v.01"/><path d="M20.5 2.8a3.2 3.2 0 1 0 1.2 4.4 2.6 2.6 0 0 1-1.2-4.4z"/>',
  samba:
    '<ellipse cx="12" cy="9" rx="7.5" ry="2.8"/><path d="M4.5 9v8.2c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8V9"/>' +
    '<path d="m5.5 12.5 3.2 6 3.3-6 3.3 6 3.2-6"/><path d="M18.5 2 14 6.3"/>',
  musica_ao_vivo:
    '<rect x="8.5" y="2.5" width="7" height="11" rx="3.5"/><path d="M8.5 7h3"/><path d="M8.5 10h3"/><path d="M5 11a7 7 0 0 0 14 0"/>' +
    '<path d="M12 18v3.5"/><path d="M8.5 21.5h7"/>',
  casa_de_show:
    '<path d="M4.5 5h15A1.5 1.5 0 0 1 21 6.5v3a2.5 2.5 0 0 0 0 5v3a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-3a2.5 2.5 0 0 0 0-5v-3A1.5 1.5 0 0 1 4.5 5z"/>' +
    '<path d="M15.5 7.5v1"/><path d="M15.5 11.5v1"/><path d="M15.5 15.5v1"/><path d="m9.5 8.8 1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"/>',
  // novo (categoria futura): prato visto de cima com garfo e faca; assinatura = vapor em "S" do letreiro
  restaurante:
    '<circle cx="12" cy="14" r="6.5"/><circle cx="12" cy="14" r="3.2"/><path d="M3 8v4.5a1.5 1.5 0 0 0 1.5 1.5"/><path d="M4.5 8v13"/>' +
    '<path d="M6 8v4.5A1.5 1.5 0 0 1 4.5 14"/><path d="M20.5 21V8c-1.5.6-2.2 2.2-2.2 4.2V15h2.2"/><path d="M11 2.5c-1 1 1 2 0 3"/><path d="M13.5 2.5c-1 1 1 2 0 3"/>',
  ponto:
    '<path d="M12 21.5s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10.5" r="2.4"/>',
};

export const GLYPH_KINDS = Object.keys(GLYPH_MARKUP) as GlyphKind[];

/** SVG completo de um ícone (string), para HTML do mapa web e para SvgXml no app. */
export function glyphSvg(kind: GlyphKind, color: string, size = 24, stroke = 2): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPH_MARKUP[kind]}</svg>`;
}
