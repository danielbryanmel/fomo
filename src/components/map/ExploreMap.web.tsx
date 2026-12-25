/**
 * Mapa Web: MapLibre GL + tiles vetoriais gratuitos do OpenFreeMap, com o estilo "Noite FOMO"
 * (fomoMapStyle.ts). Sem chave, sem cobrança, sem limite de uso.
 *
 * Camadas, de baixo para cima:
 *  1. cidade em violeta-grafite (cenário, quase invisível);
 *  2. "calor da noite": heatmap dos rolês acontecendo agora, pesado pela lotação, que respira devagar;
 *  3. pins (mesmo desenho do MapPin nativo) com entrada animada;
 *  4. você: ponto azul + círculo de precisão.
 * O app nativo usa react-native-maps (ExploreMap.tsx).
 */
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl, { type GeoJSONSource, type Map as MLMap, type Marker } from 'maplibre-gl';
import { Minus, Plus } from 'lucide-react-native';
import { useEffect, useImperativeHandle, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Region } from '@/lib/geo';
import { CROWD_LABEL } from '@/config/live';
import type { LiveVenueItem } from '@/features/explore/useLiveVenues';
import { ageLabel } from '@/features/live/freshness';
import { liveA11y, liveTitle } from '@/features/live/liveText';
import { colors, controlHeight, heatScale, radius, spacing, themeMode, useThemeMode } from '@/theme';
import type { GeoPoint, MapEvent, Venue } from '@/types/domain';
import type { ExploreMapProps } from './ExploreMap.types';
import { BASE_LAYER, toGeoJSON, visibleBase, type Anchor, type BasePlace } from '@/features/map/baseLayer';
import { darkColors, lightColors } from '@/theme/palette';
import { lab } from '@/config/env';
import { glyphSvg } from '@/features/categories/glyphs';
import { glyphFor } from '@/components/icons/CategoryGlyph';
import { pinSpec } from '@/features/map/pinSpec';
import { applyMapTheme, BASE_ATTRIBUTION, FOMO_MAP_STYLE, MAP_ATTRIBUTION } from './fomoMapStyle';

export type { ExploreMapHandle, ExploreMapProps } from './ExploreMap.types';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const STYLE_ID = 'fomo-map-style';
function injectCss() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = `
    .fomo-map { background: ${colors.background}; }
    .fomo-map .maplibregl-ctrl-attrib { background: ${colors.glass} !important; color: ${colors.textMuted}; font-size: 10px; }
    .fomo-map .maplibregl-ctrl-attrib a { color: ${colors.textSecondary}; }
    .fomo-map .maplibregl-ctrl-attrib-button { filter: invert(1) opacity(.55); }
    .fomo-map .maplibregl-ctrl-top-left { margin-top: var(--fomo-top, 120px); }
    .fomo-pin-wrap { display: flex; align-items: center; gap: 5px; cursor: pointer; transform-origin: 12px 50%;
      animation: fomoPinIn .5s cubic-bezier(.2,1.4,.4,1) both; -webkit-tap-highlight-color: transparent; }
    .fomo-pin-box { position: relative; display: flex; align-items: center; justify-content: center; flex: none; }
    .fomo-pin-founder { position: absolute; border-radius: 999px; padding: 2px; box-sizing: border-box;
      background: conic-gradient(from 0deg, #FF2E93, #8A3FFC, #C6F432, #FF2E93);
      -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px));
              mask: radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 2px));
      animation: fomoSpin 6s linear infinite; }
    @keyframes fomoSpin { to { transform: rotate(360deg) } }
    .fomo-pin-halo { position: absolute; border-radius: 999px; animation: fomoPulse 2.4s ease-out infinite; }
    .fomo-pin-dot { border-radius: 999px; box-sizing: border-box; transition: transform .25s cubic-bezier(.2,1.4,.4,1); }
    .fomo-pin-wrap:hover .fomo-pin-dot { transform: scale(1.2); }
    .fomo-pin-label { box-sizing: border-box; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 4px 9px;
      border-radius: ${radius.chip}px; background: ${colors.glass}; color: ${colors.text}; border: 1px solid ${colors.borderSubtle}; font: 700 13px/1.25 Archivo-Bold, Archivo, system-ui, sans-serif;
      animation: fomoLabelIn .3s ease both; }
    .fomo-pin-label.sel { border-color: rgba(255,255,255,.28); }
    /* Lugares sem rolê: camada de fundo. Somem de longe, viram um pontinho de perto, nome só bem de perto. */
    .fomo-venue { display: none; align-items: center; gap: 6px; cursor: pointer; padding: 7px; margin: -7px; -webkit-tap-highlight-color: transparent; }
    .fomo-map.z14 .fomo-venue { display: flex; }
    .fomo-venue i { width: 6px; height: 6px; border-radius: 999px; background: ${colors.textMuted}; flex: none; transition: transform .2s; }
    .fomo-venue span { display: none; font: 600 11px/1.2 Archivo-SemiBold, Archivo, system-ui, sans-serif; color: ${colors.textMuted}; white-space: nowrap; text-shadow: 0 1px 2px ${colors.background}, 0 0 6px ${colors.background}; }
    .fomo-map.z16 .fomo-venue span { display: inline; }
    .fomo-venue:hover i { transform: scale(1.5); background: ${colors.textSecondary}; }
    /* rolê futuro: anel pequeno; de perto cresce e mostra o nome */
    .fomo-pin-dot.later { opacity: .8; }
    .fomo-map.z15 .fomo-pin-dot.later { transform: scale(1.3); opacity: 1; }
    .fomo-pin-label.later { display: none; }
    .fomo-map.z15 .fomo-pin-label.later { display: block; }
    /* Mapa vivo: lugar é o protagonista. Ao vivo = ponto cheio na cor da lotação; envelhecendo = apagado;
       sem relato = anel vazio pequeno (nome só de perto). */
    .fomo-live { display: flex; align-items: center; gap: 5px; cursor: pointer; -webkit-tap-highlight-color: transparent; padding: 6px; margin: -6px; }
    .fomo-live .d { position: relative; flex: none; border-radius: 999px; box-sizing: border-box; transition: transform .2s; }
    .fomo-live:hover .d { transform: scale(1.2); }
    .fomo-live.aging .d, .fomo-live.aging .fomo-pin-label { opacity: .62; }
    .fomo-live.none .fomo-pin-label { display: none; font-weight: 600; color: ${colors.textSecondary}; }
    .fomo-map.z15 .fomo-live.none .fomo-pin-label, .fomo-live.none.sel .fomo-pin-label { display: flex; }
    /* R1.1: de longe (abaixo do zoom 14), lugar conhecido sem relato vira um ponto de 10 px sem ícone, para não
       disputar com o que está ao vivo. A área de toque continua com ~30 px. Selecionado volta ao tamanho cheio. */
    .fomo-map:not(.z14) .fomo-live.none:not(.sel) { padding: 10px; margin: -10px; }
    .fomo-map:not(.z14) .fomo-live.none:not(.sel) .d { width: 10px !important; height: 10px !important; border-width: 1.5px !important; }
    .fomo-map:not(.z14) .fomo-live.none:not(.sel) .d svg { display: none; }
    /* nome encolhe com reticências; estado e idade nunca somem (o que importa é como está agora) */
    .fomo-live .fomo-pin-label { display: flex; gap: 5px; align-items: baseline; max-width: min(250px, 64vw); }
    .fomo-live .fomo-pin-label .n { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .fomo-live .fomo-pin-label b, .fomo-live .fomo-pin-label i { flex: none; }
    .fomo-live .fomo-pin-label b { font-weight: 800; }
    .fomo-live .fomo-pin-label i { font-style: normal; font-weight: 600; font-size: 12px; color: ${colors.textMuted}; }
    /* R1: perto da borda direita, a etiqueta passa para o lado esquerdo do ponto (nunca corta na borda) */
    .fomo-live.flip, .fomo-pin-wrap.flip { flex-direction: row-reverse; }
    .fomo-user { position: relative; width: 18px; height: 18px; }
    .fomo-user::before { content: ''; position: absolute; inset: -10px; border-radius: 50%; background: ${colors.text}; opacity: .16; animation: fomoPulse 2.2s ease-out infinite; }
    .fomo-user::after { content: ''; position: absolute; inset: 0; border-radius: 50%; background: ${colors.text}; border: 5px solid ${colors.background}; box-sizing: border-box; box-shadow: 0 2px 10px rgba(0,0,0,.5); }
    @keyframes fomoPinIn { from { transform: scale(0); opacity: 0 } to { transform: scale(1); opacity: 1 } }
    @keyframes fomoLabelIn { from { transform: translateX(-6px); opacity: 0 } to { transform: none; opacity: 1 } }
    @keyframes fomoPulse { 0% { transform: scale(.6); opacity: .5 } 100% { transform: scale(1.5); opacity: 0 } }
    @media (prefers-reduced-motion: reduce) { .fomo-pin-wrap, .fomo-pin-label { animation: none } .fomo-pin-founder { animation: none } .fomo-pin-halo, .fomo-user::before { animation: none; opacity: .25 } }
  `;
  document.head.appendChild(el);
}

/** Distância horizontal de `el` até `root` somando offsetLeft (ignora transformações, como a escala da animação). */
function leftIn(el: HTMLElement, root: HTMLElement): number {
  let x = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    x += cur.offsetLeft;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return x;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Pin (redesign): ponto na cor fixa do termômetro + etiqueta "Nome  Status". Só "Lotado" pulsa (limão = verdadeiro agora). */
function pinHtml(e: MapEvent, selected: boolean, founder = false) {
  const level = e.live?.crowd ?? null;
  const now = e.happeningNow;
  const color = level ? heatScale[level].dot : now ? colors.text : colors.textMuted;
  // hierarquia: ao vivo = ponto cheio 16px; rolê futuro = anel pequeno e discreto (cresce de perto)
  const size = selected ? 20 : now ? 16 : 10;
  const box = Math.max(size, 24);
  const dot = `width:${size}px;height:${size}px;background:${now ? color : colors.background};border:${now ? (selected ? 3 : 0) : selected ? 3 : 2}px solid ${
    now ? colors.text : selected ? colors.text : color
  };`;
  // com relato: a lotação (cor); sem relato ainda: só "rolando" para não parecer vazio
  const status = level
    ? ` <b style="color:${heatScale[level].ink};font-weight:800">${CROWD_LABEL[level]}</b>`
    : now ? ` <b style="color:${colors.textSecondary};font-weight:700">rolando</b>` : '';
  // etiqueta: ao vivo sempre; futuro só de perto (zoom ≥ 15) ou selecionado
  const later = !now && !selected;
  const label = selected || level || !e.isDemo ? `<div class="fomo-pin-label${selected ? ' sel' : ''}${later ? ' later' : ''}">${esc(e.venueName ?? e.title)}${status}</div>` : '';
  return `<div class="fomo-pin-box" style="width:${box}px;height:${box}px">${
    level === 4 ? `<div class="fomo-pin-halo" style="width:${size + 14}px;height:${size + 14}px;background:${color}"></div>` : ''
  }${founder ? `<div class="fomo-pin-founder" title="Tem fundador aqui" style="width:${size + 10}px;height:${size + 10}px"></div>` : ''}<div class="fomo-pin-dot${later ? ' later' : ''}" style="${dot}"></div></div>${label}`;
}

/**
 * Pin de lugar (E2): disco no tamanho do pinSpec com o ÍCONE da categoria confirmada dentro.
 * Ao vivo: disco na cor da lotação, ícone na tinta de texto daquela cor; conhecido: disco escuro com aro e ícone discreto.
 * Categoria = forma; cor = movimento.
 */
function liveVenueHtml({ v, view }: LiveVenueItem, selected: boolean) {
  const spec = pinSpec({ origin: 'curated', freshness: view.freshness, crowd: view.crowd ?? null }, { reduceMotion: reduceMotion() });
  const live = spec.tier === 'live';
  const heat = live && view.crowd ? heatScale[view.crowd] : null;
  const d = selected ? spec.size + 4 : spec.size;
  const fill = heat ? heat.dot : colors.pin.knownFill;
  const ink = heat ? heat.fg : colors.pin.known;
  const ring = selected ? `3px solid ${colors.text}` : live ? (spec.ring ? `2px solid ${colors.borderStrong}` : '0') : `1.5px solid ${colors.pin.known}`;
  const g = glyphFor(v.kind);
  const halo = spec.pulse
    ? `<div class="fomo-pin-halo" style="left:-7px;top:-7px;width:${d + 14}px;height:${d + 14}px;background:${fill}"></div>` : '';
  const dot = `width:${d}px;height:${d}px;background:${fill};border:${ring};opacity:${spec.opacity};display:flex;align-items:center;justify-content:center;`;
  const state = live
    ? ` <b style="color:${heat ? heat.ink : colors.text}">${esc(liveTitle(view))}</b> <i>${esc(ageLabel(view.ageMin))}</i>` : '';
  // espaços entre nome, estado e idade: o rótulo é flex (não aparecem), mas o texto lido vira "Nome Cheio há 5 min"
  // e bate com o nome falado (WCAG 2.5.3, axe label-content-name-mismatch)
  return `<div class="d" style="${dot}">${halo}${glyphSvg(g, ink, Math.round(d * 0.56), 2.2)}</div><div class="fomo-pin-label${selected ? ' sel' : ''}"><span class="n">${esc(v.name)}</span>${state}</div>`;
}

function regionOf(map: MLMap): Region {
  const b = map.getBounds();
  const c = b.getCenter();
  return { latitude: c.lat, longitude: c.lng, latitudeDelta: b.getNorth() - b.getSouth(), longitudeDelta: b.getEast() - b.getWest() };
}

function heatData(events: MapEvent[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: events
      .filter((e) => e.happeningNow && e.live?.crowd)
      .map((e) => ({ type: 'Feature', properties: { w: (e.live!.crowd ?? 0) / 4 }, geometry: { type: 'Point', coordinates: [e.longitude, e.latitude] } })),
  };
}

/** Círculo aproximado (64 lados) para o raio de precisão. */
function circle(p: GeoPoint, meters: number): GeoJSON.FeatureCollection {
  const pts: [number, number][] = [];
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((p.latitude * Math.PI) / 180));
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    pts.push([p.longitude + dLng * Math.cos(a), p.latitude + dLat * Math.sin(a)]);
  }
  return { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [pts] } }] };
}

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Densidade do canvas do mapa: a da tela, no máximo 2. */
export const MAX_MAP_PIXEL_RATIO = 2;
export function mapPixelRatio(dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, max = MAX_MAP_PIXEL_RATIO) {
  return Math.max(1, Math.min(dpr, max));
}

/** Pin clicável: papel e nome no elemento que recebe o clique (o MapLibre só põe "Map marker" se faltar). */
function markerButton(el: HTMLElement, label: string) {
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', label);
}

/** Cores cruas da camada de base (a pintura do MapLibre não lê variáveis CSS). */
const baseColors = (mode: 'dark' | 'light') => {
  const c = mode === 'light' ? lightColors : darkColors;
  return { point: c.pin.base, cluster: c.pin.base, clusterText: c.text, halo: c.background, label: c.textMuted };
};

/** Camada de base (E1): pontos importados pela GPU, agrupados de longe. Ao vivo e conhecidos ficam por cima, como pins. */
function addBaseLayers(map: MLMap, mode: 'dark' | 'light') {
  const c = baseColors(mode);
  map.addSource('base', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: BASE_LAYER.clusterRadius, clusterMaxZoom: BASE_LAYER.clusterMaxZoom });
  map.addLayer({
    id: 'base-cluster', type: 'circle', source: 'base', filter: ['has', 'point_count'],
    paint: {
      // R1.1: agrupamentos menores e mais nítidos (antes 9–17 px a 16% de opacidade viravam manchas cinzas)
      'circle-color': c.cluster, 'circle-opacity': 0.26,
      'circle-radius': ['step', ['get', 'point_count'], 7, 25, 9, 100, 11, 400, 13],
      'circle-stroke-color': c.cluster, 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.55,
    },
  });
  map.addLayer({
    id: 'base-cluster-count', type: 'symbol', source: 'base', filter: ['has', 'point_count'],
    layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Bold'], 'text-size': 11, 'text-allow-overlap': true },
    paint: { 'text-color': c.clusterText, 'text-opacity': 0.9 },
  });
  map.addLayer({
    id: 'base-point', type: 'circle', source: 'base', filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': c.point, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, BASE_LAYER.pointRadius - 1, 16, BASE_LAYER.pointRadius],
      'circle-stroke-color': c.halo, 'circle-stroke-width': 1,
    },
  });
  map.addLayer({
    id: 'base-label', type: 'symbol', source: 'base', minzoom: BASE_LAYER.labelMinZoom, filter: ['!', ['has', 'point_count']],
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'left', 'text-offset': [0.7, 0], 'text-optional': true },
    paint: { 'text-color': c.label, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
  });
}

function themeBaseLayers(map: MLMap, mode: 'dark' | 'light') {
  const c = baseColors(mode);
  const set = (l: string, p: string, v: string) => { if (map.getLayer(l)) map.setPaintProperty(l, p, v); };
  set('base-cluster', 'circle-color', c.cluster); set('base-cluster', 'circle-stroke-color', c.cluster);
  set('base-cluster-count', 'text-color', c.clusterText);
  set('base-point', 'circle-color', c.point); set('base-point', 'circle-stroke-color', c.halo);
  set('base-label', 'text-color', c.label); set('base-label', 'text-halo-color', c.halo);
}

export function ExploreMap({ ref, initialRegion, events, selectedId, onSelect, onRegionChangeComplete, userLocation, userAccuracyM, bottomInset, topInset, venues = [], onVenuePress, founderIds, liveVenues, selectedVenueId = null, onVenueSelect, basePlaces, onBasePress, baseRender = 'gl' }: ExploreMapProps) {
  const host = useRef<HTMLElement | null>(null);
  const mapRef = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const markers = useRef(new Map<string, { m: Marker; key: string }>());
  const userMarker = useRef<Marker | null>(null);
  const latest = useRef({ events, selectedId, userLocation, userAccuracyM, founderIds, liveVenues, selectedVenueId, basePlaces, baseRender });
  latest.current = { events, selectedId, userLocation, userAccuracyM, founderIds, liveVenues, selectedVenueId, basePlaces, baseRender };
  const attrib = useRef<maplibregl.AttributionControl | null>(null);
  const attribHasBase = useRef(false);
  const cb = useRef({ onSelect, onRegionChangeComplete, onVenuePress, onVenueSelect, onBasePress });
  cb.current = { onSelect, onRegionChangeComplete, onVenuePress, onVenueSelect, onBasePress };
  const baseDom = useRef(new Map<string, Marker>());
  const venueMarkers = useRef(new Map<string, Marker>());
  const insets = useRef({ top: topInset, bottom: bottomInset });
  insets.current = { top: topInset, bottom: bottomInset };

  const pad = () => ({ top: insets.current.top, bottom: insets.current.bottom, left: 0, right: 0 });

  const fit = (r: Region, animate: boolean) => {
    mapRef.current?.fitBounds(
      [[r.longitude - r.longitudeDelta / 2, r.latitude - r.latitudeDelta / 2], [r.longitude + r.longitudeDelta / 2, r.latitude + r.latitudeDelta / 2]],
      { padding: pad(), animate: animate && !reduceMotion(), duration: 900 },
    );
  };

  useImperativeHandle(ref, () => ({ animateTo: (r) => fit(r, true) }));

  /**
   * R1 · Etiqueta que passaria da borda direita do mapa vai para a esquerda do ponto. O ponto não sai do lugar:
   * a troca de lado é compensada com `translate` (a animação de entrada usa `transform`, então não conflitam).
   */
  const flipAtEdge = (marker: HTMLElement, lab: HTMLElement) => {
    const inner = marker.firstElementChild as HTMLElement | null;
    const dot = inner?.querySelector('.d, .fomo-pin-box') as HTMLElement | null;
    const box = mapRef.current?.getContainer().getBoundingClientRect();
    if (!inner || !dot || !box || lab.offsetParent === null) return;
    inner.classList.remove('flip');
    inner.style.translate = '';
    lab.style.maxWidth = '';
    // medidas de layout (offset*), não da tela: o pin pode estar no meio da animação de entrada (escala)
    const m = marker.getBoundingClientRect();
    const edge = spacing.sm;
    const labL = m.left + leftIn(lab, marker);
    if (labL + lab.offsetWidth <= box.right - edge) return;
    const dotL = m.left + leftIn(dot, marker);
    // cabe do lado esquerdo? troca de lado; senão, fica à direita e o nome encolhe com reticências
    if (dotL - lab.offsetWidth - edge >= box.left + edge) {
      inner.classList.add('flip');
      inner.style.translate = `${dotL - (m.left + leftIn(dot, marker))}px 0`;
    } else {
      lab.style.maxWidth = `${Math.max(64, box.right - edge - labL)}px`;
    }
  };

  /** Esconde etiquetas que se sobrepõem (fica a de maior prioridade: selecionado > lotação). O ponto continua visível. */
  const declutter = () => {
    const items = [...markers.current.values()]
      .map((v) => ({ el: v.m.getElement(), z: Number(v.m.getElement().style.zIndex || 0) }))
      .sort((a, b) => b.z - a.z);
    const taken: DOMRect[] = [];
    for (const it of items) {
      const lab = it.el.querySelector('.fomo-pin-label') as HTMLElement | null;
      if (!lab) continue;
      lab.style.visibility = 'visible';
      flipAtEdge(it.el, lab);
      const r = lab.getBoundingClientRect();
      const hit = taken.some((t) => !(r.right < t.left - 2 || r.left > t.right + 2 || r.bottom < t.top - 2 || r.top > t.bottom + 2));
      if (hit && it.z < 50) lab.style.visibility = 'hidden';
      else taken.push(r);
    }
  };

  const syncPins = () => {
    const map = mapRef.current;
    if (!map) return;
    const { events: evs, selectedId: sel, founderIds: fset } = latest.current;
    const seen = new Set<string>();
    for (const e of evs) {
      seen.add(e.id);
      const isSel = e.id === sel;
      const founder = !!fset?.has(e.id) && e.happeningNow;
      const key = `${isSel}|${e.live?.crowd ?? 0}|${e.happeningNow}|${e.venueName ?? e.title}|${founder}`;
      const z = isSel ? '50' : String(e.live?.crowd ?? 0);
      const cur = markers.current.get(e.id);
      if (cur) {
        cur.m.setLngLat([e.longitude, e.latitude]);
        if (cur.key !== key) {
          (cur.m.getElement().firstElementChild as HTMLElement).innerHTML = pinHtml(e, isSel, founder);
          cur.key = key;
        }
        cur.m.getElement().style.zIndex = z;
        continue;
      }
      const el = document.createElement('div');
      const inner = document.createElement('div');
      inner.className = 'fomo-pin-wrap';
      inner.style.animationDelay = `${Math.min(markers.current.size, 12) * 35}ms`;
      inner.innerHTML = pinHtml(e, isSel, founder);
      // o invólucro recebe o clique, então ele é o botão com nome (sem isso o MapLibre põe "Map marker" nele)
      markerButton(el, `${e.title}${e.live?.crowd ? `, lotação ${e.live.crowd} de 4` : ''}`);
      el.appendChild(inner);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        cb.current.onSelect(e.id);
      });
      // âncora no centro do ponto; o rótulo cresce para a direita
      const m = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-12, 0] }).setLngLat([e.longitude, e.latitude]).addTo(map);
      el.style.zIndex = z;
      markers.current.set(e.id, { m, key });
    }
    setTimeout(declutter, 450); // espera a animação de entrada (as caixas mudam de lugar)
    for (const [id, v] of markers.current) {
      if (!id.startsWith('v:') && !seen.has(id)) {
        v.m.remove();
        markers.current.delete(id);
      }
    }
    if (ready.current) (map.getSource('heat') as GeoJSONSource | undefined)?.setData(heatData(evs));
  };

  /** Pins de lugar do mapa vivo (chaves "v:<id>" no mesmo mapa de marcadores, para o declutter valer para todos). */
  const syncLive = () => {
    const map = mapRef.current;
    const items = latest.current.liveVenues;
    if (!map || !items) return;
    const sel = latest.current.selectedVenueId;
    const seen = new Set<string>();
    items.forEach((it, i) => {
      const id = `v:${it.v.id}`;
      seen.add(id);
      const isSel = it.v.id === sel;
      const { view } = it;
      const key = `${isSel}|${view.freshness}|${view.crowd ?? 0}|${view.reports}|${view.ageMin ?? ''}|${it.v.name}`;
      // prioridade do rótulo: selecionado > recente (por lotação) > envelhecendo > sem relato
      const z = isSel ? '50' : view.freshness === 'fresh' ? String(10 + (view.crowd ?? 0)) : view.freshness === 'aging' ? '5' : '1';
      const cls = `fomo-live ${view.freshness}${isSel ? ' sel' : ''}`;
      const cur = markers.current.get(id);
      if (cur) {
        cur.m.setLngLat([it.v.longitude, it.v.latitude]);
        const el = cur.m.getElement().firstElementChild as HTMLElement;
        if (cur.key !== key) {
          el.className = cls;
          el.innerHTML = liveVenueHtml(it, isSel);
          cur.m.getElement().setAttribute('aria-label', liveA11y(it.v.name, view));
          cur.key = key;
        }
        cur.m.getElement().style.zIndex = z;
        return;
      }
      const el = document.createElement('div');
      const inner = document.createElement('div');
      inner.className = cls;
      inner.innerHTML = liveVenueHtml(it, isSel);
      markerButton(el, liveA11y(it.v.name, view));
      inner.setAttribute('data-kind', it.v.kind);
      inner.style.animation = `fomoPinIn .45s cubic-bezier(.2,1.4,.4,1) ${Math.min(i, 14) * 25}ms both`;
      el.appendChild(inner);
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        cb.current.onVenueSelect?.(it.v.id);
      });
      const m = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-12, 0] }).setLngLat([it.v.longitude, it.v.latitude]).addTo(map);
      el.style.zIndex = z;
      markers.current.set(id, { m, key });
    });
    for (const [id, v] of markers.current) {
      if (id.startsWith('v:') && !seen.has(id)) {
        v.m.remove();
        markers.current.delete(id);
      }
    }
    setTimeout(declutter, 450);
  };

  /**
   * Base (E1): só o que NÃO está colado a um pin ao vivo/conhecido vai para a fonte agrupável.
   * `baseRender = 'dom'` existe só no laboratório, para medir o jeito antigo (um elemento HTML por ponto).
   */
  const syncBase = () => {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const { basePlaces: base = [], liveVenues: lv = [], events: evs, baseRender: mode } = latest.current;
    const anchors: Anchor[] = [
      ...lv.map((it) => ({ id: it.v.id, lon: it.v.longitude, lat: it.v.latitude })),
      ...evs.map((e) => ({ id: e.id, lon: e.longitude, lat: e.latitude })),
    ];
    // Crédito obrigatório da base aberta (CDLA-Permissive-2.0): entra na atribuição assim que houver lugar da base no mapa.
    if (base.length > 0 && !attribHasBase.current && attrib.current) {
      map.removeControl(attrib.current);
      attrib.current = new maplibregl.AttributionControl({ compact: true, customAttribution: `${MAP_ATTRIBUTION} · ${BASE_ATTRIBUTION}` });
      map.addControl(attrib.current, 'top-left');
      attribHasBase.current = true;
      // como o controle original: recolhido no botão (i), para não cobrir pins e etiquetas
      const collapse = () => {
        const a = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
        a?.classList.remove('maplibregl-compact-show');
        a?.removeAttribute('open');
      };
      collapse();
      map.once('idle', collapse);
      setTimeout(collapse, 600);
    }
    const vis = visibleBase(base, anchors);
    const src = map.getSource('base') as GeoJSONSource | undefined;
    if (mode === 'dom') {
      src?.setData(EMPTY);
      const keep = new Set(vis.map((p) => p.id));
      for (const p of vis) {
        if (baseDom.current.has(p.id)) continue;
        const el = document.createElement('div');
        el.className = 'fomo-venue';
        el.style.display = 'flex';
        el.innerHTML = `<i></i>`;
        markerButton(el, `${p.name}, lugar da base, ainda não confirmado`);
        baseDom.current.set(p.id, new maplibregl.Marker({ element: el, anchor: 'left', offset: [-10, 0] }).setLngLat([p.lon, p.lat]).addTo(map));
      }
      for (const [id, m] of baseDom.current) if (!keep.has(id)) { m.remove(); baseDom.current.delete(id); }
      return;
    }
    for (const m of baseDom.current.values()) m.remove();
    baseDom.current.clear();
    src?.setData(toGeoJSON(vis));
  };

  const syncUser = () => {
    const map = mapRef.current;
    if (!map) return;
    const { userLocation: u, userAccuracyM: acc } = latest.current;
    if (!u) {
      userMarker.current?.remove();
      userMarker.current = null;
      if (ready.current) (map.getSource('accuracy') as GeoJSONSource | undefined)?.setData(EMPTY);
      return;
    }
    if (!userMarker.current) {
      const el = document.createElement('div');
      el.className = 'fomo-user';
      el.setAttribute('aria-label', 'Você está aqui');
      el.setAttribute('role', 'img'); // não é clicável: sem isso o MapLibre o declara botão
      userMarker.current = new maplibregl.Marker({ element: el }).setLngLat([u.longitude, u.latitude]).addTo(map);
    } else userMarker.current.setLngLat([u.longitude, u.latitude]);
    if (ready.current) (map.getSource('accuracy') as GeoJSONSource | undefined)?.setData(acc && acc > 25 ? circle(u, Math.min(acc, 5000)) : EMPTY);
  };

  useEffect(() => {
    injectCss();
    const outer = host.current;
    if (!outer || mapRef.current) return;
    // o CSS do MapLibre força position:relative no container — usamos uma div interna
    // para não quebrar o absoluteFill do React Native Web (altura 0).
    const el = document.createElement('div');
    el.style.cssText = 'position:absolute;inset:0;';
    outer.appendChild(el);
    el.classList.add('fomo-map');
    el.style.setProperty('--fomo-top', `${insets.current.top + 4}px`);
    const r = initialRegion;
    const map = new maplibregl.Map({
      container: el,
      style: FOMO_MAP_STYLE,
      // Telas 3x: o canvas do mapa desenha em 2x (≈44% menos pixels por quadro). Pins, nomes e etiquetas do FOMO são
      // HTML e continuam na nitidez total da tela; só o fundo (ruas, quadras) fica em 2x. Medido: docs/mapa-desempenho.md
      pixelRatio: mapPixelRatio(),
      bounds: [[r.longitude - r.longitudeDelta / 2, r.latitude - r.latitudeDelta / 2], [r.longitude + r.longitudeDelta / 2, r.latitude + r.latitudeDelta / 2]],
      fitBoundsOptions: { padding: pad() },
      minZoom: 9,
      maxZoom: 18,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 200,
    });
    map.touchZoomRotate.disableRotation();
    attrib.current = new maplibregl.AttributionControl({ compact: true, customAttribution: MAP_ATTRIBUTION });
    map.addControl(attrib.current, 'top-left');
    // atribuição obrigatória, mas recolhida no botão (i) para não cobrir os pins
    const collapseAttrib = () => {
      const a = el.querySelector('.maplibregl-ctrl-attrib');
      a?.classList.remove('maplibregl-compact-show');
      a?.removeAttribute('open');
    };
    map.once('idle', collapseAttrib);
    setTimeout(collapseAttrib, 600);
    mapRef.current = map;

    let raf = 0;
    map.on('load', () => {
      map.addSource('heat', { type: 'geojson', data: heatData(latest.current.events) });
      map.addLayer({
        id: 'heat',
        type: 'heatmap',
        source: 'heat',
        layout: { visibility: 'none' }, // redesign: sem degradê no mapa
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 28, 13, 60, 16, 120],
          'heatmap-intensity': 0.9,
          'heatmap-opacity': 0.55,
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(0,0,0,0)', 0.15, 'rgba(122,75,234,0.25)', 0.4, 'rgba(185,58,198,0.45)', 0.7, 'rgba(224,51,143,0.6)', 1, 'rgba(255,95,168,0.75)',
          ],
        },
      });
      map.addSource('accuracy', { type: 'geojson', data: EMPTY });
      map.addLayer({ id: 'accuracy-fill', type: 'fill', source: 'accuracy', paint: { 'fill-color': '#F4F1F6', 'fill-opacity': 0.06 } });
      map.addLayer({ id: 'accuracy-line', type: 'line', source: 'accuracy', paint: { 'line-color': '#F4F1F6', 'line-opacity': 0.2, 'line-width': 1 } });
      addBaseLayers(map, themeMode());
      applyMapTheme(map, themeMode());
      ready.current = true;
      syncPins();
      syncLive();
      syncBase();
      syncUser();
      // o "calor da noite" respira devagar — a cidade parece viva sem distrair
      if (!reduceMotion()) {
        let last = 0;
        const tick = (t: number) => {
          if (t - last > 120) {
            last = t;
            if (map.getLayer('heat')) map.setPaintProperty('heat', 'heatmap-opacity', 0.45 + 0.15 * Math.sin(t / 1400));
          }
          raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      }
    });
    map.on('moveend', () => cb.current.onRegionChangeComplete(regionOf(map)));
    // base: toque no grupo aproxima até ele se abrir; toque no ponto abre o lugar
    map.on('click', 'base-cluster', (ev) => {
      ev.originalEvent.stopPropagation();
      const f = ev.features?.[0];
      const id = f?.properties?.cluster_id as number | undefined;
      if (!f || id === undefined) return;
      void (map.getSource('base') as GeoJSONSource).getClusterExpansionZoom(id).then((z) => {
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom: z + 0.2, duration: reduceMotion() ? 0 : 450 });
      });
    });
    map.on('click', 'base-point', (ev) => {
      const id = ev.features?.[0]?.properties?.id as string | undefined;
      if (id) { ev.originalEvent.stopPropagation(); cb.current.onBasePress?.(id); }
    });
    for (const l of ['base-cluster', 'base-point']) {
      map.on('mouseenter', l, () => { map.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', l, () => { map.getCanvas().style.cursor = ''; });
    }
    if (lab) (window as unknown as { __fomoMap?: MLMap }).__fomoMap = map;
    map.on('zoomend', () => requestAnimationFrame(declutter));
    // camadas por zoom: lugares (≥14), rótulo de rolê futuro (≥15), nome de lugar (≥16)
    const zoomClass = () => {
      const z = map.getZoom();
      el.classList.toggle('z14', z >= 14);
      el.classList.toggle('z15', z >= 15);
      el.classList.toggle('z16', z >= 16);
    };
    map.on('zoom', zoomClass);
    zoomClass();
    map.on('idle', () => requestAnimationFrame(declutter));
    setTimeout(declutter, 900); // depois da animação de entrada das etiquetas
    map.on('click', (ev) => {
      // toque num ponto/grupo da base já foi tratado pela camada: não limpa a seleção por cima
      if (map.getLayer('base-point') && map.queryRenderedFeatures(ev.point, { layers: ['base-point', 'base-cluster'] }).length) return;
      cb.current.onSelect(null);
      cb.current.onVenueSelect?.(null);
    });
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el);
    syncPins();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      map.remove();
      el.remove();
      mapRef.current = null;
      ready.current = false;
      markers.current.clear();
      baseDom.current.clear();
      userMarker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncPins, [events, selectedId, founderIds]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncLive, [liveVenues, selectedVenueId]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncBase, [basePlaces, baseRender, liveVenues, events]);
  // lugar selecionado entra na área visível
  useEffect(() => {
    const map = mapRef.current;
    const it = liveVenues?.find((x) => x.v.id === selectedVenueId);
    if (!map || !it) return;
    const pt = map.project([it.v.longitude, it.v.latitude]);
    const { height } = map.getContainer().getBoundingClientRect();
    if (pt.y < insets.current.top + 40 || pt.y > height - insets.current.bottom - 40) {
      map.easeTo({ center: [it.v.longitude, it.v.latitude], padding: pad(), duration: reduceMotion() ? 0 : 600 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVenueId]);
  // tema claro/escuro: só as cores das camadas
  const mode = useThemeMode();
  useEffect(() => {
    const m = mapRef.current;
    if (m && ready.current) {
      applyMapTheme(m, mode);
      themeBaseLayers(m, mode);
      const c = mode === 'light' ? '#0A0A0B' : '#F4F1F6';
      if (m.getLayer('accuracy-fill')) m.setPaintProperty('accuracy-fill', 'fill-color', c);
      if (m.getLayer('accuracy-line')) m.setPaintProperty('accuracy-line', 'line-color', c);
    }
  }, [mode]);

  // Lugares reais: ponto pequeno e discreto (sem lotação). Some onde já há um rolê no mesmo ponto.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const near = (v: Venue) => events.some((e) => Math.abs(e.latitude - v.latitude) < 0.0008 && Math.abs(e.longitude - v.longitude) < 0.0008);
    const keep = new Set<string>();
    for (const v of venues) {
      if (near(v)) continue;
      keep.add(v.id);
      if (venueMarkers.current.has(v.id)) continue;
      const el = document.createElement('div');
      el.className = 'fomo-venue';
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${v.name}, lugar`);
      el.innerHTML = `<i></i><span>${esc(v.name)}</span>`;
      el.addEventListener('click', (ev) => { ev.stopPropagation(); cb.current.onVenuePress?.(v.id); });
      const m = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-10, 0] }).setLngLat([v.longitude, v.latitude]).addTo(map);
      m.getElement().style.zIndex = '0';
      venueMarkers.current.set(v.id, m);
    }
    for (const [id, m] of venueMarkers.current) {
      if (!keep.has(id)) { m.remove(); venueMarkers.current.delete(id); }
    }
  }, [venues, events]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(syncUser, [userLocation?.latitude, userLocation?.longitude, userAccuracyM]);

  // pin selecionado entra na área visível (acima do bottom sheet) com voo suave
  useEffect(() => {
    const map = mapRef.current;
    const e = events.find((x) => x.id === selectedId);
    if (!map || !e) return;
    const pt = map.project([e.longitude, e.latitude]);
    const { height } = map.getContainer().getBoundingClientRect();
    if (pt.y < insets.current.top + 40 || pt.y > height - insets.current.bottom - 40) {
      map.easeTo({ center: [e.longitude, e.latitude], padding: pad(), duration: reduceMotion() ? 0 : 600 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View ref={host as never} style={StyleSheet.absoluteFill} accessibilityLabel="Mapa dos lugares" />
      {/* toque: pinça para aproximar; botões só com mouse (e teclado), para não cobrir os rótulos em 390 px */}
      {/* R1: no desktop, os botões de zoom ficam embaixo à direita, logo acima do de localização (não cobrem etiquetas do topo) */}
      {!coarsePointer ? <View style={[styles.zoom, { bottom: bottomInset + spacing.md + controlHeight.md + spacing.sm }]}>
        <Pressable onPress={() => mapRef.current?.zoomIn({ duration: reduceMotion() ? 0 : 300 })} style={styles.zoomBtn} accessibilityRole="button" accessibilityLabel="Aproximar">
          <Plus size={18} color={colors.text} />
        </Pressable>
        <View style={styles.zoomSep} />
        <Pressable onPress={() => mapRef.current?.zoomOut({ duration: reduceMotion() ? 0 : 300 })} style={styles.zoomBtn} accessibilityRole="button" accessibilityLabel="Afastar">
          <Minus size={18} color={colors.text} />
        </Pressable>
      </View> : null}
    </View>
  );
}

const coarsePointer = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

const styles = StyleSheet.create({
  zoom: { position: 'absolute', right: spacing.lg, zIndex: 5, borderRadius: radius.control, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.borderSubtle, overflow: 'hidden' },
  zoomBtn: { width: controlHeight.md, height: controlHeight.md, alignItems: 'center', justifyContent: 'center' },
  zoomSep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderSubtle },
});
