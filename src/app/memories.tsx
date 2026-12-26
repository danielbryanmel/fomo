import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Archive, Check, Plus } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Field } from '@/components/form/Field';
import { Button, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { storyCache } from '@/features/stories';
import { highlightsChanged } from '@/features/highlights';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import { colors, radius, spacing } from '@/theme';
import type { Story } from '@/types/domain';

const COLS = 3;
const GAP = 3;

function monthLabel(iso: string) {
  const t = new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/**
 * Memórias: todos os seus stories, também depois das 24 h. Só você vê.
 * Daqui você monta Destaques (coleções fixadas no perfil).
 */
export default function MemoriesScreen() {
  const { select: startSelect, highlight } = useLocalSearchParams<{ select?: string; highlight?: string }>();
  const auth = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tile = Math.floor((Math.min(width, 640) - spacing.lg * 2 - GAP * (COLS - 1)) / COLS);

  const list = useAsync(() => repositories.stories.archive(), []);
  const meData = useAsync(() => repositories.profiles.me(), []);
  const me = auth.profile ?? meData.data?.profile;
  const mine = useAsync(async () => (me && highlight ? repositories.stories.highlights(me.id) : []), [me?.id, highlight]);
  const editing = highlight ? mine.data?.find((h) => h.id === highlight) : undefined;

  const [selecting, setSelecting] = useState(!!startSelect || !!highlight);
  const [picked, setPicked] = useState<string[]>([]);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);

  // editando um destaque: já vem com os stories e o nome dele
  useEffect(() => {
    if (editing) {
      setPicked(editing.stories.map((s) => s.id));
      setTitle(editing.title);
    }
  }, [editing]);

  const months = useMemo(() => {
    const m = new Map<string, Story[]>();
    for (const s of list.data ?? []) {
      const k = s.createdAt.slice(0, 7);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [list.data]);

  function open(s: Story) {
    if (!me || !list.data) return;
    const all = [...list.data].reverse(); // do mais antigo ao mais novo, como no story
    const key = storyCache.play('memorias', { author: me, stories: all, hasUnseen: false, latestAt: all.at(-1)?.createdAt ?? s.createdAt }, all.findIndex((x) => x.id === s.id));
    router.push({ pathname: '/story/[id]', params: { id: key } });
  }
  function toggle(s: Story) {
    setPicked((p) => (p.includes(s.id) ? p.filter((x) => x !== s.id) : p.length >= 100 ? p : [...p, s.id]));
  }

  async function save() {
    if (!picked.length || !title.trim() || saving) return;
    setSaving(true);
    try {
      // ordem do destaque = ordem em que aconteceram
      const order = (list.data ?? []).filter((s) => picked.includes(s.id)).map((s) => s.id).reverse();
      await repositories.stories.saveHighlight({ id: editing?.id, title: title.trim(), storyIds: order, coverId: picked[0] });
      highlightsChanged.emit();
      toast(editing ? 'Destaque atualizado.' : 'Destaque criado. Ele aparece no seu perfil.', 'success');
      router.canGoBack() ? router.back() : router.replace('/profile');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível salvar.', 'error');
    } finally {
      setSaving(false);
    }
  }

  const header = (
    <Stack.Screen options={{
      title: editing ? 'Editar destaque' : selecting ? 'Novo destaque' : 'Memórias',
      headerRight: () => (list.data?.length ? (
        <Pressable onPress={() => { setSelecting(!selecting); setPicked([]); }} hitSlop={10} accessibilityRole="button" style={styles.headerBtn}>
          <Text variant="bodyStrong" style={{ color: colors.magentaInk }}>{selecting ? 'Cancelar' : 'Selecionar'}</Text>
        </Pressable>
      ) : null),
    }} />
  );

  if (list.loading) {
    return (
      <Screen>
        {header}
        <View style={[styles.grid, { padding: spacing.lg }]}>
          {Array.from({ length: 9 }).map((_, i) => <Skeleton key={i} width={tile} height={tile * 16 / 9} rounded={radius.sm} />)}
        </View>
      </Screen>
    );
  }
  if (list.error) return <Screen>{header}<StateView tone="error" title="Não foi possível carregar" actionLabel="Tentar de novo" onAction={list.refresh} /></Screen>;
  if (!list.data?.length) {
    return (
      <Screen>
        {header}
        <StateView icon={<Archive size={26} color={colors.textSecondary} />} title="Suas memórias aparecem aqui"
          description="Todo story que você posta fica guardado aqui depois das 24 h. Só você vê." actionLabel="Postar story" onAction={() => router.push('/story/new')} />
      </Screen>
    );
  }

  return (
    <Screen bleed edges={[]}>
      {header}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: selecting ? 220 : 60 }]}>
        <Text tone="secondary" style={styles.lead}>
          {selecting ? 'Toque nos stories que entram no destaque. O primeiro vira a capa.' : 'Seus stories ficam guardados aqui depois das 24 h. Só você vê.'}
        </Text>
        {months.map(([k, items]) => (
          <View key={k} style={styles.month}>
            <Text variant="section">{monthLabel(items[0]!.createdAt)}</Text>
            <View style={styles.grid}>
              {items.map((s) => {
                const n = picked.indexOf(s.id);
                return (
                  <Pressable key={s.id} onPress={() => (selecting ? toggle(s) : open(s))} accessibilityRole="button"
                    accessibilityLabel={`Story de ${new Date(s.createdAt).toLocaleDateString('pt-BR')}${n >= 0 ? ', selecionado' : ''}`}
                    style={[styles.tile, { width: tile, height: Math.round(tile * 16 / 9) }, n >= 0 && styles.tileOn]}>
                    <Image accessibilityLabel="" source={s.photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                    <View style={styles.date}>
                      <Text style={styles.day}>{new Date(s.createdAt).getDate()}</Text>
                      <Text style={styles.mon}>{new Date(s.createdAt).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</Text>
                    </View>
                    {selecting ? (
                      <View style={[styles.check, n >= 0 && styles.checkOn]}>
                        {n >= 0 ? <Text style={styles.checkN}>{n + 1}</Text> : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </ScrollView>

      {selecting ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
          <Field label="Nome do destaque" max={30} value={title} onChangeText={(t: string) => setTitle(t.slice(0, 30))} placeholder="Ex.: Noites no Baixo Augusta" />
          <Button label={saving ? 'Salvando…' : `${editing ? 'Salvar destaque' : 'Criar destaque'}${picked.length ? ` · ${picked.length}` : ''}`}
            icon={editing ? <Check size={18} color={colors.textOnAccent} /> : <Plus size={18} color={colors.textOnAccent} />}
            loading={saving} disabled={!picked.length || !title.trim()} fullWidth onPress={() => void save()} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, maxWidth: 640, width: '100%', alignSelf: 'center' },
  lead: { marginBottom: -spacing.sm },
  month: { gap: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  tile: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  tileOn: { opacity: 0.85 },
  date: { position: 'absolute', left: 6, top: 6, alignItems: 'center', backgroundColor: colors.background, borderRadius: radius.sm, paddingHorizontal: 6, paddingVertical: 3 },
  day: { fontSize: 15, fontWeight: '800', color: colors.text, lineHeight: 17 },
  mon: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, lineHeight: 12 },
  check: { position: 'absolute', right: 6, top: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  checkN: { fontSize: 12, fontWeight: '800', color: colors.textOnAccent },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: spacing.sm, padding: spacing.lg, backgroundColor: colors.background, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  headerBtn: { paddingHorizontal: spacing.md, minHeight: 44, justifyContent: 'center' },
});
