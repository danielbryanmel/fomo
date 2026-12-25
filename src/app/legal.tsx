import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Screen, Text } from '@/components/ui';
import { TextTabs } from '@/components/ui/TextTabs';
import { spacing } from '@/theme';
import { TERMS_VERSION } from '@/features/legal/consent';
import { supabaseRef } from '@/config/env';
import { LEGAL_UPDATED, PRIVACY, TERMS } from '@/features/legal/texts';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const [tab, setTab] = useState<'termos' | 'privacidade'>(doc === 'privacidade' ? 'privacidade' : 'termos');
  const blocks = tab === 'termos' ? TERMS : PRIVACY;
  return (
    <Screen bleed edges={['bottom']}>
      <Stack.Screen options={{ title: tab === 'termos' ? 'Termos de uso' : 'Privacidade' }} />
      <View style={styles.tabs}>
        <TextTabs tabs={[{ key: 'termos', label: 'Termos de uso' }, { key: 'privacidade', label: 'Privacidade' }]} value={tab} onChange={(k) => setTab(k as typeof tab)} />
      </View>
      {/* texto longo sem nenhum controle dentro: a área de rolagem precisa receber foco para rolar pelo teclado
          (axe: scrollable-region-focusable) */}
      <ScrollView contentContainerStyle={styles.content} {...({ tabIndex: 0, dataSet: { focusring: '1' } } as object)} accessibilityLabel="Texto dos termos e da privacidade">
        <Text variant="caption" tone="muted">Versão {TERMS_VERSION} (testes) · atualizado em {LEGAL_UPDATED}</Text>
        <Text variant="caption" tone="muted">Servidor: {supabaseRef || 'demonstração'}</Text>
        {blocks.map((b) => (
          <View key={b.h} style={styles.block}>
            <Text variant="headline">{b.h}</Text>
            {b.p.map((t) => <Text key={t.slice(0, 24)} tone="secondary" style={styles.p}>{t}</Text>)}
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 60, maxWidth: 680, width: '100%', alignSelf: 'center' },
  block: { gap: spacing.sm },
  p: { lineHeight: 22 },
});
