import { router, useFocusEffect } from 'expo-router';
import { MapPinned } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Button, Text, useToast } from '@/components/ui';
import { CROWD_LABEL, MUSIC_LABEL, QUEUE_LABEL, VIBE_LABEL } from '@/config/live';
import { ConsentDeclinedError } from '@/features/legal/consent';
import { ageLabel, freshnessOf, ageMin } from '@/features/live/freshness';
import { CONFIDENCE_TEXT } from '@/features/live/liveText';
import { repositories } from '@/repositories';
import { colors, heatScale, radius, spacing } from '@/theme';
import type { VenueFriendsNow as FriendsData, VenueNow } from '@/types/domain';
import { VenueFriendsNow } from './VenueFriendsNow';
import { HEADLINE_COPY, venueHeadline } from './venueState';

/**
 * Bloco "Agora" no topo da ficha do lugar (1.1). Mostra só o que existe: sem relato válido diz isso e convida a contar.
 * Validade e relógio vêm do servidor; idade e "pode ter mudado" são recalculados a cada 30 s.
 */
/** R3: `eventNow` = há rolê deste lugar no horário agora (a ficha sabe pelos próximos rolês); muda só o texto do estado vazio. */
export function VenueNowBlock({ venueId, eventNow = false }: { venueId: string; eventNow?: boolean }) {
  const toast = useToast();
  const [data, setData] = useState<VenueNow | null>(null);
  const [friends, setFriends] = useState<FriendsData | null>(null);
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [opening, setOpening] = useState(false);
  const alive = useRef(true);

  const load = useCallback(async () => {
    try {
      const [r, f] = await Promise.all([
        repositories.venues.live(venueId),
        repositories.venues.friendsNow(venueId).catch(() => null), // sem conta ou sem rede: só esconde a seção
      ]);
      if (!alive.current) return;
      setFriends(f);
      setData(r);
      const s = r ? Date.parse(r.serverTime) : NaN;
      setOffset(Number.isNaN(s) ? 0 : s - Date.now());
      setNow(Date.now());
    } catch {
      /* sem rede: mantém o último estado e a idade continua andando */
    }
  }, [venueId]);

  useEffect(() => {
    alive.current = true;
    void load();
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    const refresh = setInterval(() => void load(), 60_000);
    // voltou para o app (outra aba, celular bloqueado): atualiza na hora, sem esperar o próximo minuto
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') void load(); });
    return () => { alive.current = false; clearInterval(tick); clearInterval(refresh); sub.remove(); };
  }, [load]);

  // voltou para a ficha (depois de um check-in ou relato): atualiza presença e lotação
  const first = useRef(true);
  useFocusEffect(useCallback(() => {
    if (first.current) { first.current = false; return; }
    void load();
  }, [load]));

  async function report() {
    if (opening) return;
    setOpening(true);
    repositories.analytics.log('report_started', { venue_id: venueId, source: 'venue_now' });
    try {
      const eventId = await repositories.venues.openNight(venueId);
      router.push({ pathname: '/report/[id]', params: { id: eventId } });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível agora.';
      if (/entre na sua conta/i.test(msg)) router.push('/login');
      else if (!(e instanceof ConsentDeclinedError)) toast(msg, 'error');
    } finally {
      setOpening(false);
    }
  }

  if (!data) return null;
  const limits = { ttlMin: data.ttlMin, freshMin: data.freshMin };
  const fresh = freshnessOf(data.live.lastReportAt, now, limits, offset);
  const age = ageMin(data.live.lastReportAt, now, offset);
  const live = fresh !== 'none';
  const crowd = live ? data.live.crowd : null;
  const people = live ? data.live.reportsCount : 0;
  const color = crowd ? heatScale[crowd].dot : colors.textMuted;
  const facts = live
    ? [data.live.vibe ? `Vibe ${VIBE_LABEL[data.live.vibe].toLowerCase()}` : null,
       data.live.queue ? (data.live.queue === 'sem_fila' ? 'Sem fila' : `Fila ${QUEUE_LABEL[data.live.queue].toLowerCase()}`) : null,
       data.live.music ? (data.live.music === 'sem_som' ? 'Sem som' : `Som ${MUSIC_LABEL[data.live.music].toLowerCase()}`) : null].filter(Boolean).join(' · ')
    : '';

  // R3: estado principal (ao vivo, falta confirmar, desatualizado, rolê sem relato, quieto) vem da lógica pura testada
  const headline = venueHeadline({ freshness: fresh, crowd: data.live.crowd, reportsCount: data.live.reportsCount, eventNow });
  const copy = HEADLINE_COPY[headline];
  const hasFriends = !!friends && (friends.friends.length > 0 || !!friends.me);
  const timeline = data.timeline.length ? (
    <View style={styles.timeline} accessible accessibilityLabel={`Linha da noite: ${data.timeline.map((h) => `${h.hour} ${CROWD_LABEL[h.crowd]}`).join(', ')}`}>
      {data.timeline.map((h) => (
        <View key={h.hour} style={styles.col}>
          <View style={[styles.bar, { height: 8 + h.crowd * 9, backgroundColor: heatScale[h.crowd].dot }]} />
          <Text variant="caption" tone="muted">{h.hour}</Text>
        </View>
      ))}
    </View>
  ) : null;

  return (
    <View style={[styles.card, { borderColor: live && crowd ? color : headline === 'role_sem_relato' ? colors.liveBorder : colors.borderSubtle }]} accessibilityRole="summary">
      <Text variant="label" tone={headline === 'role_sem_relato' ? undefined : 'secondary'} style={headline === 'role_sem_relato' ? { color: colors.liveInk } : undefined}>{copy.eyebrow}</Text>
      {copy.body && headline !== 'desatualizado' ? <Text tone="secondary">{copy.body}</Text> : null}
      {live ? (
        <>
          <View style={styles.row}>
            <View style={[styles.dot, { backgroundColor: color }]} />
            <Text variant="title">
              {crowd ? CROWD_LABEL[crowd] : people === 1 ? '1 pessoa contou' : `${people} pessoas contaram`}
            </Text>
          </View>
          {facts ? <Text tone="secondary">{facts}</Text> : null}
          <Text variant="caption" tone="secondary">
            {[ageLabel(age), people === 1 ? '1 pessoa' : `${people} pessoas`, data.checkinsNow ? `${data.checkinsNow} com check-in` : null].filter(Boolean).join(' · ')}
          </Text>
          {data.live.confidence ? <Text variant="caption" tone="muted">{CONFIDENCE_TEXT[data.live.confidence]}</Text> : null}
          {fresh === 'aging' ? (
            <Text variant="caption" style={styles.warn}>Último relato há mais de {data.freshMin} min — pode ter mudado.</Text>
          ) : null}
        </>
      ) : null}

      {/* quem você conhece vem antes do gráfico; a linha da noite só mostra horas com relato (nada inventado) */}
      {hasFriends ? <VenueFriendsNow data={friends!} onChanged={() => void load()} /> : null}
      {timeline ? <Text variant="label" tone="secondary">Linha da noite</Text> : null}
      {timeline}
      {/* sem amigo e sem meu check-in: a seção some (antes mostrava "Nenhum amigo…" em todo lugar, ruído sem informação) */}

      <Button label="Contar como está" icon={<MapPinned size={18} color={colors.text} />} onPress={report} loading={opening} fullWidth variant="secondary" />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.lg, borderRadius: radius.card, borderWidth: 1.5, backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 14, height: 14, borderRadius: radius.pill },
  warn: { color: colors.textSecondary, fontStyle: 'italic' },
  timeline: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingVertical: spacing.sm },
  col: { alignItems: 'center', gap: 2 },
  bar: { width: 18, borderRadius: radius.badge },
});
