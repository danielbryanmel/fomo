import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Bookmark, MapPin, Share2, X } from 'lucide-react-native';
import { Button, Card, Chip, IconButton, Screen, Text } from '@/components/ui';
import type { DemoState } from '@/components/ui/Button';
import { isProductionBackend } from '@/config/env';
import { colors, radius, rawColors, spacing, typeScale, useThemeMode, type ThemeMode } from '@/theme';
import { typeSpec, type TypeVariant } from '@/theme/scale';

/**
 * Catálogo da fundação visual (R0): cada token, variante e estado parado na tela, nos dois temas.
 * Aparece em desenvolvimento e no Preview (fomo-dev); em produção redireciona para o mapa.
 */
export default function DesignSystemScreen() {
  // lado a lado quando o espaço do conteúdo (não a janela) passa de 760 px
  const [width, setWidth] = useState(0);
  const wide = width >= 760;
  const appMode = useThemeMode();
  const [picked, setMode] = useState<ThemeMode | null>(null);
  const mode = picked ?? appMode;
  if (!__DEV__ && isProductionBackend) return <Redirect href="/" />;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.head} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <Text variant="display">Catálogo R0</Text>
        <Text variant="body" tone="secondary">
          Fundação visual do FOMO 2.0: camadas, cores, sete tamanhos de letra, raios e os componentes base em cada estado.
          Só em desenvolvimento e no Preview.
        </Text>
        {!wide && (
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Tema do catálogo">
            <Chip label="Escuro" selected={mode === 'dark'} onPress={() => setMode('dark')} />
            <Chip label="Claro" selected={mode === 'light'} onPress={() => setMode('light')} />
          </View>
        )}
      </View>
      {wide ? (
        <View style={styles.columns}>
          <Panel mode="dark" />
          <Panel mode="light" />
        </View>
      ) : (
        <Panel mode={mode} />
      )}
    </Screen>
  );
}

/** Um painel inteiro num tema: as variáveis CSS do tema valem só dentro dele (data-theme). */
function Panel({ mode }: { mode: ThemeMode }) {
  const raw = rawColors[mode];
  const scoped = { dataSet: { theme: mode } } as object;
  return (
    <View {...scoped} style={styles.panel}>
      <Text variant="title">{mode === 'dark' ? 'Tema escuro' : 'Tema claro'}</Text>

      <Section title="Camadas">
        <View style={styles.layers}>
          {([
            ['Fundo', 'background', raw.background],
            ['Camada 1 · cartão', 'surface', raw.surface],
            ['Camada 2 · controle', 'surfaceRaised', raw.surfaceRaised],
            ['Camada 3 · trilho', 'surfaceHigh', raw.surfaceHigh],
          ] as const).map(([name, key, hex]) => (
            <View key={key} style={[styles.layer, { backgroundColor: colors[key] }]}>
              <Text variant="label">{name}</Text>
              <Text variant="small" tone="secondary">{hex}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Cores com papel">
        <View style={styles.swatches}>
          <Swatch fill={colors.accent} name="Rosa" role="Ação principal · Cheio" hex={raw.accent} />
          <Swatch fill={colors.live} name="Lima" role="Agora · Lotado" hex={raw.live} />
          <Swatch fill={colors.accentPurple} name="Violeta" role="Social · Tranquilo" hex={raw.accentPurple} />
        </View>
        <View style={styles.inks}>
          <Text variant="bodyStrong" tone="accent">Texto rosa {raw.magentaInk}</Text>
          <Text variant="bodyStrong" tone="live">Texto lima (agora) {raw.liveInk}</Text>
          <Text variant="bodyStrong" tone="violet">Texto violeta {raw.violetInk}</Text>
          <Text variant="body" tone="secondary">Secundário {raw.textSecondary}</Text>
          <Text variant="body" tone="muted">Terciário {raw.textMuted}</Text>
        </View>
      </Section>

      <Section title="Tipografia · Archivo, 7 tamanhos">
        {(Object.keys(typeSpec) as TypeVariant[]).map((v) => (
          <View key={v} style={styles.typeRow}>
            <Text variant="small" tone="muted" style={styles.typeMeta}>
              {v} · {typeSpec[v].size}
              {typeSpec[v].weight === 'expanded' ? ' · expandida' : ''}
            </Text>
            <Text variant={v} numberOfLines={1}>
              {typeSpec[v].size >= typeScale.display ? 'Lotado' : typeSpec[v].size >= typeScale.heading ? 'Lotado agora' : 'Riviera Bar · Consolação · 450 m'}
            </Text>
          </View>
        ))}
      </Section>

      <Section title="Raios">
        <View style={styles.row}>
          {([
            ['selo', radius.badge],
            ['chip', radius.chip],
            ['controle', radius.control],
            ['botão', radius.button],
            ['cartão', radius.card],
            ['folha', radius.sheet],
          ] as const).map(([name, r]) => (
            <View key={name} style={styles.radiusItem}>
              <View style={[styles.radiusBox, { borderTopLeftRadius: r }]} />
              <Text variant="small" tone="secondary">
                {name} {r}
              </Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Botões · estados">
        <StateGrid
          render={(s) => <Button label="Tô aqui" demoState={s.demo} disabled={s.disabled} loading={s.loading} loadingLabel={s.loading ? 'Enviando…' : undefined} />}
        />
        <StateGrid render={(s) => <Button label="Como chegar" variant="secondary" demoState={s.demo} disabled={s.disabled} loading={s.loading} />} />
        <View style={styles.row}>
          <Button label="Agora" variant="safe" />
          <Button label="Seguir" variant="light" />
          <Button label="Contorno" variant="outline" />
          <Button label="Agora não" variant="ghost" />
          <Button label="Denunciar" variant="danger" />
          <Button label="Compacto 44" variant="secondary" size="md" />
        </View>
      </Section>

      <Section title="Botões de ícone">
        <View style={styles.row}>
          <IconButton label="Salvar" icon={<Bookmark size={20} color={colors.text} />} />
          <IconButton label="Salvar (pressionado)" icon={<Bookmark size={20} color={colors.text} />} demoState="pressed" />
          <IconButton label="Compartilhar (foco)" icon={<Share2 size={20} color={colors.text} />} demoState="focus" />
          <IconButton label="Fechar (desativado)" icon={<X size={20} color={colors.text} />} disabled />
          <View style={styles.photo}>
            <IconButton label="Salvar sobre foto" variant="filled" icon={<Bookmark size={18} color={rawColors.dark.text} />} />
          </View>
        </View>
      </Section>

      <Section title="Chips · área de toque 44, parte visível 36">
        <View style={styles.row}>
          <Chip label="Bares" />
          <Chip label="Selecionado" selected />
          <Chip label="Pressionado" demoState="pressed" />
          <Chip label="Foco" demoState="focus" />
          <Chip label="Desativado" disabled />
          <Chip label="Agora · 14" leading={<View style={styles.liveDot} />} />
        </View>
      </Section>

      <Section title="Cartões">
        <Card>
          <Text variant="headline">Cartão · camada 1</Text>
          <Text variant="caption" tone="secondary">Raio 20, borda de 1 px, sem sombra.</Text>
        </Card>
        <Card raised>
          <Text variant="headline">Cartão elevado · camada 2</Text>
          <Text variant="caption" tone="secondary">Dentro de outro cartão ou como controle.</Text>
        </Card>
        <Card tone="live">
          <Text variant="small" tone="muted">Agora</Text>
          <Text variant="display" tone="live">Lotado</Text>
          <Text variant="caption" tone="secondary">Cartão ao vivo: borda lima. Dados de exemplo.</Text>
        </Card>
      </Section>
    </View>
  );
}

type GridState = { name: string; demo?: DemoState; disabled?: boolean; loading?: boolean };
const STATES: GridState[] = [
  { name: 'padrão' },
  { name: 'pressionado', demo: 'pressed' },
  { name: 'foco', demo: 'focus' },
  { name: 'desativado', disabled: true },
  { name: 'carregando', loading: true },
];
function StateGrid({ render }: { render: (s: GridState) => ReactNode }) {
  return (
    <View style={styles.row}>
      {STATES.map((s) => (
        <View key={s.name} style={styles.stateCell}>
          {render(s)}
          <Text variant="small" tone="muted">{s.name}</Text>
        </View>
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="section" tone="secondary" accessibilityRole="header">{title}</Text>
      {children}
    </View>
  );
}

function Swatch({ fill, name, role, hex }: { fill: string; name: string; role: string; hex: string }) {
  return (
    <View style={styles.swatch}>
      <View style={[styles.swatchColor, { backgroundColor: fill }]} />
      <Text variant="label">{name}</Text>
      <Text variant="small" tone="secondary">{role}</Text>
      <Text variant="small" tone="muted">{hex}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.xl, gap: spacing.xl },
  head: { gap: spacing.sm },
  columns: { flexDirection: 'row', gap: spacing.lg, alignItems: 'flex-start' },
  panel: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xl,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  section: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  layers: { gap: spacing.xs },
  layer: { borderRadius: radius.control, padding: spacing.md, borderWidth: 1, borderColor: colors.borderSubtle, flexDirection: 'row', justifyContent: 'space-between' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  swatch: { width: 104, gap: spacing.xxs },
  swatchColor: { height: 48, borderRadius: radius.control },
  inks: { gap: spacing.xs },
  typeRow: { gap: spacing.xxs },
  typeMeta: { textTransform: 'none' },
  radiusItem: { alignItems: 'center', gap: spacing.xs },
  radiusBox: { width: 48, height: 48, borderWidth: 2, borderColor: colors.textSecondary, borderRightWidth: 0, borderBottomWidth: 0 },
  stateCell: { gap: spacing.xs, alignItems: 'flex-start' },
  photo: { width: 64, height: 56, borderRadius: radius.control, backgroundColor: colors.accentPurple, alignItems: 'center', justifyContent: 'center' },
  liveDot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.live },
});
