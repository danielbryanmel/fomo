/**
 * Cards em 1080x1920 para compartilhar no story do Instagram (ou onde quiser).
 * Desenhados num canvas com as fontes e o vetor da marca; nada sai do aparelho além do arquivo
 * que a própria pessoa escolhe compartilhar.
 */
import { getAssetByID } from 'react-native-web/dist/modules/AssetRegistry';
import { FOMO_CRESCENT, FOMO_LETTERS } from '@/components/brand/paths';
import type { PhotoSource } from '@/types/domain';

export const CARD_W = 1080;
export const CARD_H = 1920;
const INK = '#0A0A0B';
const MAGENTA = '#E0338F';
const PAPER = '#F4F1F6';
const LIME = '#D9FF42';
const BRAND = "'ArchivoExpanded-Black', 'Archivo-Black', sans-serif";
const BOLD = "'Archivo-Bold', sans-serif";
const BLACK = "'Archivo-Black', 'Archivo-Bold', sans-serif";

export type RecapCardInput = {
  username: string;
  nightTitle: string; // "Sábado, 28 de nov"
  photos: PhotoSource[];
  stats: { value: string; label: string }[];
  places: string[];
  site: string;
};
export type PostCardInput = {
  username: string;
  displayName: string;
  place: string | null;
  caption: string | null;
  rating: number | null;
  photo: PhotoSource | null;
  site: string;
};

function srcUri(src: PhotoSource): string {
  if (typeof src === 'number') {
    const a = getAssetByID(src) as { httpServerLocation: string; name: string; type: string; scales: number[] } | undefined;
    if (!a) return '';
    const sc = a.scales?.[0] && a.scales[0] !== 1 ? `@${a.scales[0]}x` : '';
    return `${a.httpServerLocation}/${a.name}${sc}.${a.type}`;
  }
  return src.uri;
}
async function bitmap(src: PhotoSource): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(srcUri(src), { mode: 'cors' });
    return await createImageBitmap(await res.blob());
  } catch {
    return null;
  }
}
async function fontsReady() {
  try {
    await Promise.all([
      document.fonts.load(`100px ${BRAND}`), document.fonts.load(`40px ${BOLD}`), document.fonts.load(`40px ${BLACK}`),
    ]);
  } catch {
    /* sem a fonte da marca, o canvas usa a do sistema */
  }
}
function canvas() {
  const c = document.createElement('canvas');
  c.width = CARD_W;
  c.height = CARD_H;
  return [c, c.getContext('2d')!] as const;
}
function rounded(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
/** Desenha a imagem cobrindo a caixa (como object-fit: cover), com cantos arredondados. */
function cover(ctx: CanvasRenderingContext2D, img: ImageBitmap | null, x: number, y: number, w: number, h: number, r: number, empty: string) {
  ctx.save();
  rounded(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = empty;
  ctx.fillRect(x, y, w, h);
  if (img) {
    const s = Math.max(w / img.width, h / img.height);
    const dw = img.width * s, dh = img.height * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  ctx.restore();
}
/** Lua + FOMO (vetores do manual). `h` = altura das letras. */
function lockup(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: string) {
  const k = h / 726;
  ctx.save();
  ctx.translate(x + 10 * k, y + 20 * k);
  ctx.scale(k, k);
  ctx.fillStyle = color;
  ctx.save();
  ctx.translate(343, 343);
  ctx.scale(3.43, 3.43);
  ctx.fill(new Path2D(FOMO_CRESCENT));
  ctx.restore();
  ctx.translate(812, 0);
  for (const d of FOMO_LETTERS) ctx.fill(new Path2D(d));
  ctx.restore();
  return 4728 * k; // largura
}
/** Quebra o texto em linhas que cabem em `max` px. */
function lines(ctx: CanvasRenderingContext2D, text: string, max: number, limit: number) {
  const out: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/)) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= max || !cur) cur = t;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  if (out.length > limit) {
    const cut = out.slice(0, limit);
    let last = cut[limit - 1]!;
    while (last && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1);
    cut[limit - 1] = `${last.trimEnd()}…`;
    return cut;
  }
  return out;
}
/** Só o endereço do site (sem caminho): cabe no card e é fácil de digitar. */
const host = (url: string) => url.replace(/^https?:\/\//, '').split('/')[0] ?? url;
function toBlob(c: HTMLCanvasElement) {
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Não foi possível gerar a imagem.'))), 'image/png'));
}

/** Retrospectiva da noite no formato de story. */
export async function renderRecapCard(d: RecapCardInput): Promise<Blob> {
  await fontsReady();
  const imgs = await Promise.all(d.photos.slice(0, 4).map(bitmap));
  const [c, ctx] = canvas();
  ctx.fillStyle = MAGENTA;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const L = 72, W = CARD_W - L * 2;

  lockup(ctx, L, 96, 64, INK);
  ctx.fillStyle = INK;
  ctx.font = `44px ${BLACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(`@${d.username}`, CARD_W - L, 148);
  ctx.textAlign = 'left';

  ctx.font = `40px ${BOLD}`;
  ctx.fillText('A noite de', L, 280);
  ctx.font = `112px ${BRAND}`;
  const title = lines(ctx, `${d.nightTitle}.`.toUpperCase(), W, 2);
  title.forEach((t, i) => ctx.fillText(t, L, 400 + i * 116));
  const ruleY = 400 + (title.length - 1) * 116 + 50;
  ctx.fillRect(L, ruleY, W, 6);

  // mosaico: 1 foto grande, 2 lado a lado, 3 (uma larga em cima) ou 4 em grade
  // altura do mosaico: o que sobra depois de números, lugares e rodapé (nada encosta no rodapé)
  const nPlaces = Math.min(3, d.places.length);
  const below = 64 + 180 + (nPlaces ? 74 + nPlaces * 60 : 0) + 40;
  const top = ruleY + 44, g = 14, r = 36;
  const H = Math.max(420, Math.min(820, CARD_H - 190 - below - top));
  const n = imgs.length;
  if (n === 1) cover(ctx, imgs[0]!, L, top, W, H, r, INK);
  else if (n === 2) imgs.forEach((im, i) => cover(ctx, im, L + i * (W + g) / 2, top, (W - g) / 2, H, r, INK));
  else if (n === 3) {
    cover(ctx, imgs[0]!, L, top, W, (H - g) / 2, r, INK);
    imgs.slice(1).forEach((im, i) => cover(ctx, im, L + i * (W + g) / 2, top + (H + g) / 2, (W - g) / 2, (H - g) / 2, r, INK));
  } else if (n >= 4) imgs.forEach((im, i) => cover(ctx, im, L + (i % 2) * (W + g) / 2, top + Math.floor(i / 2) * (H + g) / 2, (W - g) / 2, (H - g) / 2, r, INK));
  if (!n) {
    // sem fotos: a lua da marca ocupa o espaço, grande e recortada pela borda
    ctx.save();
    ctx.translate(CARD_W - 190, 1260);
    ctx.scale(3.4, 3.4);
    ctx.fill(new Path2D(FOMO_CRESCENT));
    ctx.restore();
  }
  const after = n ? top + H + 64 : top + 40;

  // números
  const col = W / d.stats.length;
  d.stats.forEach((s, i) => {
    ctx.font = `88px ${BRAND}`;
    ctx.fillText(s.value, L + i * col, after + 70);
    ctx.font = `34px ${BOLD}`;
    ctx.fillText(s.label, L + i * col, after + 120);
  });
  let y = after + 180;
  if (d.places.length) {
    ctx.fillRect(L, y, W, 6);
    ctx.font = `44px ${BLACK}`;
    d.places.slice(0, 3).forEach((p, i) => ctx.fillText(lines(ctx, `${i + 1}. ${p}`, W, 1)[0]!, L, y + 74 + i * 60));
    y += 74 + Math.min(3, d.places.length) * 60;
  }

  ctx.font = `34px ${BOLD}`;
  ctx.fillText('Bora junto? Os rolês de hoje tão no FOMO', L, CARD_H - 130);
  ctx.font = `34px ${BLACK}`;
  ctx.fillText(host(d.site), L, CARD_H - 80);
  return toBlob(c);
}

/** Uma publicação no formato de story: foto grande, quem postou, onde e a nota. */
export async function renderPostCard(d: PostCardInput): Promise<Blob> {
  await fontsReady();
  const img = d.photo ? await bitmap(d.photo) : null;
  const [c, ctx] = canvas();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const L = 72, W = CARD_W - L * 2;

  lockup(ctx, L, 96, 56, PAPER);
  // foto
  const top = 220, H = 1180;
  cover(ctx, img, L, top, W, H, 44, '#1C1A20');
  if (!img) {
    ctx.save();
    ctx.translate(CARD_W / 2, top + H / 2);
    ctx.scale(2.4, 2.4);
    ctx.fillStyle = MAGENTA;
    ctx.fill(new Path2D(FOMO_CRESCENT));
    ctx.restore();
  }
  // selo do lugar sobre a foto
  if (d.place) {
    ctx.font = `38px ${BOLD}`;
    const label = lines(ctx, d.place, W - 140, 1)[0]!;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = INK;
    rounded(ctx, L + 28, top + 28, tw + 92, 72, 36);
    ctx.fill();
    ctx.fillStyle = LIME;
    ctx.beginPath();
    ctx.arc(L + 64, top + 64, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAPER;
    ctx.fillText(label, L + 90, top + 77);
  }

  let y = top + H + 90;
  ctx.fillStyle = PAPER;
  ctx.font = `52px ${BLACK}`;
  ctx.fillText(`@${d.username}`, L, y);
  if (d.rating != null) {
    ctx.font = `52px ${BLACK}`;
    ctx.fillStyle = MAGENTA;
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${String(d.rating).replace('.', ',')}`, CARD_W - L, y);
    ctx.textAlign = 'left';
  }
  if (d.caption) {
    ctx.fillStyle = PAPER;
    ctx.font = `40px ${BOLD}`;
    lines(ctx, d.caption, W, 3).forEach((t, i) => ctx.fillText(t, L, y + 70 + i * 54));
  }
  ctx.fillStyle = MAGENTA;
  rounded(ctx, L, CARD_H - 170, W, 104, 52);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `38px ${BLACK}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Veja o rolê no FOMO · ${host(d.site)}`, CARD_W / 2, CARD_H - 105);
  ctx.textAlign = 'left';
  return toBlob(c);
}

export type RankingCardInput = {
  nightTitle: string; // "Sábado, 28 de nov"
  items: { title: string; venueName: string | null; people: number | null; heat: string | null }[];
  site: string;
};

/** Top 3 da noite no formato de story: pódio grande, tipografia da marca. */
export async function renderRankingCard(d: RankingCardInput): Promise<Blob> {
  await fontsReady();
  const [c, ctx] = canvas();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const L = 72, W = CARD_W - L * 2;
  // lua grande ao fundo
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.translate(CARD_W - 120, 360);
  ctx.scale(6, 6);
  ctx.fillStyle = MAGENTA;
  ctx.fill(new Path2D(FOMO_CRESCENT));
  ctx.restore();

  lockup(ctx, L, 96, 56, PAPER);
  ctx.fillStyle = LIME;
  ctx.font = `40px ${BOLD}`;
  ctx.fillText(d.nightTitle.toUpperCase(), L, 300);
  ctx.fillStyle = PAPER;
  ctx.font = `120px ${BRAND}`;
  ctx.fillText('TOP 3', L, 430);
  ctx.font = `120px ${BRAND}`;
  ctx.fillStyle = MAGENTA;
  ctx.fillText('DA NOITE', L, 560);

  const colorsRank = [LIME, MAGENTA, PAPER];
  let y = 680;
  d.items.slice(0, 3).forEach((it, i) => {
    const h = 300;
    ctx.fillStyle = '#17151B';
    rounded(ctx, L, y, W, h, 44);
    ctx.fill();
    ctx.fillStyle = colorsRank[i]!;
    ctx.font = `150px ${BRAND}`;
    ctx.fillText(String(i + 1), L + 40, y + 200);
    const tx = L + 200, tw = W - 240;
    ctx.fillStyle = PAPER;
    ctx.font = `56px ${BLACK}`;
    lines(ctx, it.title, tw, 2).forEach((t, k) => ctx.fillText(t, tx, y + 100 + k * 64));
    ctx.fillStyle = '#A9A3B2';
    ctx.font = `36px ${BOLD}`;
    const sub = [it.venueName, it.people ? `${it.people} check-ins` : null, it.heat].filter(Boolean).join(' · ');
    if (sub) ctx.fillText(lines(ctx, sub, tw, 1)[0]!, tx, y + h - 50);
    y += h + 32;
  });

  ctx.fillStyle = MAGENTA;
  rounded(ctx, L, CARD_H - 170, W, 104, 52);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = `38px ${BLACK}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Onde a noite bomba agora · ${host(d.site)}`, CARD_W / 2, CARD_H - 105);
  ctx.textAlign = 'left';
  return toBlob(c);
}

export type YearCardInput = { year: number; username: string; stats: { value: string; label: string }[]; topPlace: string | null; badge: string | null; site: string };

/** Retrospectiva do ano no formato de story: números grandes, tipografia da marca. */
export async function renderYearCard(d: YearCardInput): Promise<Blob> {
  await fontsReady();
  const [c, ctx] = canvas();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  const L = 80, W = CARD_W - L * 2;
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.translate(CARD_W - 60, 220);
  ctx.scale(5.5, 5.5);
  ctx.fillStyle = MAGENTA;
  ctx.fill(new Path2D(FOMO_CRESCENT));
  ctx.restore();
  lockup(ctx, L, 96, 56, PAPER);
  ctx.fillStyle = LIME;
  ctx.font = `40px ${BOLD}`;
  ctx.fillText(`@${d.username}`.toUpperCase(), L, 300);
  ctx.fillStyle = PAPER;
  ctx.font = `150px ${BRAND}`;
  ctx.fillText(String(d.year), L, 460);
  ctx.fillStyle = MAGENTA;
  ctx.font = `78px ${BRAND}`;
  ctx.fillText('NO ROLÊ', L, 560);
  // grade 2x3 de números
  const cols = 2, gw = (W - 32) / cols, gh = 230;
  d.stats.slice(0, 6).forEach((st, i) => {
    const x = L + (i % cols) * (gw + 32), y = 640 + Math.floor(i / cols) * (gh + 28);
    ctx.fillStyle = '#17151B';
    rounded(ctx, x, y, gw, gh, 40);
    ctx.fill();
    ctx.fillStyle = i === 0 ? LIME : PAPER;
    ctx.font = `110px ${BRAND}`;
    ctx.fillText(st.value, x + 40, y + 140);
    ctx.fillStyle = '#A9A3B2';
    ctx.font = `36px ${BOLD}`;
    ctx.fillText(lines(ctx, st.label, gw - 80, 1)[0] ?? '', x + 40, y + 200);
  });
  let y = 640 + 3 * (gh + 28) + 20;
  if (d.topPlace) {
    ctx.fillStyle = '#A9A3B2';
    ctx.font = `36px ${BOLD}`;
    ctx.fillText('LUGAR DO ANO', L, y);
    ctx.fillStyle = PAPER;
    ctx.font = `56px ${BLACK}`;
    ctx.fillText(lines(ctx, d.topPlace, W, 1)[0] ?? '', L, y + 66);
    y += 110;
  }
  if (d.badge) {
    ctx.font = `38px ${BLACK}`;
    ctx.fillStyle = MAGENTA;
    rounded(ctx, L, y, Math.min(W, ctx.measureText(d.badge).width + 120), 80, 40);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = `38px ${BLACK}`;
    ctx.fillText(d.badge, L + 40, y + 54);
  }
  ctx.fillStyle = '#A9A3B2';
  ctx.font = `34px ${BOLD}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Sua retrospectiva no ${host(d.site)}`, CARD_W / 2, CARD_H - 90);
  ctx.textAlign = 'left';
  return toBlob(c);
}

/**
 * Abre o compartilhamento do sistema com a imagem (no iPhone/Android dá para escolher Instagram › Story).
 * Sem suporte a arquivos, baixa a imagem.
 */
export async function shareImage(blob: Blob, filename: string, text: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text });
      return 'shared';
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'downloaded';
}

export const storyCardsSupported = () => typeof document !== 'undefined' && typeof createImageBitmap === 'function';
