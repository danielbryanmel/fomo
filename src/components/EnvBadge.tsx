import { StyleSheet, Text, View } from 'react-native';
import { buildCommit, isProductionBackend, supabaseRef } from '@/config/env';
import { labScenario } from '@/mocks/scenario';

/**
 * Selo de ambiente: aparece em qualquer build que NÃO usa o Supabase de produção (Preview, local).
 * Mostra o ref do projeto para conferir de olho que o Preview fala com o fomo-dev. Some em produção.
 * No laboratório com cenário (?cenario=conta-nova) diz isso também: são dados de teste, nunca de alguém de verdade.
 */
export function EnvBadge() {
  if (isProductionBackend) return null;
  const cenario = labScenario === 'conta-nova' ? ' · LAB · conta nova' : '';
  return (
    <View pointerEvents="none" style={styles.wrap} accessibilityLabel={`Ambiente de desenvolvimento ${supabaseRef || 'mock'}${cenario ? ', laboratório: conta nova (dados de teste)' : ''}`}>
      <Text style={styles.text}>DEV · {supabaseRef || 'mock'}{buildCommit ? ` · ${buildCommit}` : ''}{cenario}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', top: 4, alignSelf: 'center', zIndex: 9999,
    backgroundColor: 'rgba(255, 196, 0, 0.92)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2,
  },
  text: { color: '#111', fontSize: 11, fontWeight: '700', letterSpacing: 0.4 },
});
