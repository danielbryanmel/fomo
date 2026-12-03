import { Download } from 'lucide-react-native';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Screen, Skeleton, StateView, Text, useToast } from '@/components/ui';
import { useAsync } from '@/hooks/useAsync';
import { repositories } from '@/repositories';
import type { BetaWeek } from '@/repositories';
import { colors, radius, spacing } from '@/theme';

/** As métricas do plano de rollout, na ordem do slide, com o nome que vai para a planilha. */
const COLS: { key: string; label: string; hint: string }[] = [
  { key: 'semana', label: 'Semana (seg)', hint: '' },
  { key: 'contasNovas', label: 'Contas novas', hint: 'Cadastros na semana' },
  { key: 'contasTotal', label: 'Contas no total', hint: 'Até o fim da semana' },
  { key: 'comNotificacao', label: 'Com notificação', hint: 'Ativação: instalou e ligou o aviso' },
  { key: 'checkins', label: 'Check-ins', hint: 'Presença' },
  { key: 'checkinsConfirmados', label: 'Check-ins confirmados', hint: 'Validados pela localização' },
  { key: 'noitesComCheckin', label: 'Noites com check-in', hint: '' },
  { key: 'relatosAoVivo', label: 'Relatos ao vivo', hint: 'Lotação contada' },
  { key: 'rolesComRelato', label: 'Rolês com relato', hint: '' },
  { key: 'ativosNaSemana', label: 'Ativos na semana', hint: 'Fizeram algo no app' },
  { key: 'voltaramNa2aSemana', label: 'Voltaram na 2ª semana', hint: 'Retorno' },
  { key: 'entraramNa2aSemanaBase', label: 'Base do retorno', hint: 'Entraram 2 semanas antes' },
  { key: 'entraramPorConvite', label: 'Entraram por convite', hint: 'Crescimento' },
  { key: 'errosDeTela', label: 'Erros de tela', hint: 'Saúde' },
  { key: 'denuncias', label: 'Denúncias', hint: 'Saúde' },
];

/** Planilha que o Excel em português abre direto: separador ";", UTF-8 com BOM. */
function toCsv(rows: BetaWeek[]) {
  const esc = (v: unknown) => {
    const t = String(v ?? '');
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = COLS.map((c) => esc(c.label)).join(';');
  const body = rows.map((r) => COLS.map((c) => esc(r[c.key])).join(';'));
  return '﻿' + [head, ...body].join('\r\n');
}

export default function MetricsScreen() {
  const toast = useToast();
  const list = useAsync(() => repositories.growth.betaMetrics(12), []);
  const rows = list.data ?? [];

  function download() {
    if (Platform.OS !== 'web') return;
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fomo-metricas-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast('Planilha baixada. Abre no Excel ou no Google Planilhas.', 'success');
  }

  async function copy() {
    try {
      // tabulação: cola certinho no Excel ou no Google Planilhas
      const tsv = [COLS.map((c) => c.label).join('\t'), ...rows.map((r) => COLS.map((c) => String(r[c.key] ?? '')).join('\t'))].join('\n');
      await navigator.clipboard.writeText(tsv);
      toast('Copiado. Cole na planilha.', 'success');
    } catch {
      toast('Não foi possível copiar.', 'error');
    }
  }

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <View style={styles.head}>
        <Text variant="display">Métricas do beta</Text>
        <Text tone="secondary">Uma linha por semana (segunda a domingo), só contas reais. Os mesmos números do plano de rollout.</Text>
      </View>
      {Platform.OS === 'web' ? (
        <View style={styles.actions}>
          <View style={styles.flex}><Button label="Baixar Excel" icon={<Download size={18} color={colors.textOnAccent} />} disabled={!rows.length} onPress={download} fullWidth /></View>
          <View style={styles.flex}><Button label="Copiar tabela" variant="secondary" disabled={!rows.length} onPress={() => void copy()} fullWidth /></View>
        </View>
      ) : null}

      {list.loading ? (
        <Skeleton height={320} rounded={radius.lg} />
      ) : list.error ? (
        <StateView tone="error" title="Sem acesso às métricas" description="Só a moderação vê esses números." actionLabel="Tentar de novo" onAction={() => void list.refresh()} />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={styles.table}>
          <View>
            <View style={[styles.tr, styles.th]}>
              {COLS.map((c) => <Text key={c.key} variant="caption" style={[styles.cell, c.key === 'semana' && styles.first, styles.thText]}>{c.label}</Text>)}
            </View>
            {rows.map((r, i) => (
              <View key={String(r.semana)} style={[styles.tr, i % 2 === 1 && styles.zebra]}>
                {COLS.map((c) => <Text key={c.key} variant="mono" style={[styles.cell, c.key === 'semana' && styles.first]}>{String(r[c.key] ?? '')}</Text>)}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
      <Text variant="caption" tone="muted">
        “Com notificação” conta quem ativou o aviso, o melhor sinal de que instalou o app na tela inicial. “Voltaram na 2ª semana” é de quem entrou duas semanas antes: compare com a base do retorno.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.lg, gap: spacing.lg },
  head: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  table: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  tr: { flexDirection: 'row' },
  th: { backgroundColor: colors.surfaceRaised },
  zebra: { backgroundColor: colors.glass },
  cell: { width: 120, paddingHorizontal: 10, paddingVertical: 10, textAlign: 'right' },
  first: { width: 110, textAlign: 'left' },
  thText: { fontWeight: '700', color: colors.text, textAlign: 'right' },
});
