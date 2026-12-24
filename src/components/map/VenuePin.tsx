/**
 * Marcador de lugar fora do mapa (lista, vitrine, legenda), desenhado pela regra única de pinSpec.
 * O mapa web aplica a mesma regra em CSS (X1a); aqui é a referência visual.
 */
import { StyleSheet, View } from 'react-native';
import { CategoryGlyph } from '@/components/icons/CategoryGlyph';
import { pinA11yLabel, type PinSpec } from '@/features/map/pinSpec';
import { colors, heatScale } from '@/theme';
import type { VenueKind } from '@/types/domain';

type Props = { spec: PinSpec; kind: VenueKind; name: string; crowdLabel?: string; age?: string };

export function VenuePin({ spec, kind, name, crowdLabel, age }: Props) {
  const label = pinA11yLabel(name, spec, crowdLabel, age);
  const d = spec.size;
  if (spec.tier === 'base') {
    return <View accessible accessibilityRole="image" accessibilityLabel={label} style={[styles.base, { width: d, height: d, borderRadius: d / 2 }]} />;
  }
  const live = spec.tier === 'live' && spec.heat !== null;
  const fill = live ? heatScale[spec.heat!].dot : colors.pin.knownFill;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: d + 12, height: d + 12, alignItems: 'center', justifyContent: 'center' }}>
      {spec.pulse ? <View style={[styles.halo, { width: d + 12, height: d + 12, borderRadius: (d + 12) / 2, backgroundColor: fill }]} /> : null}
      <View
        style={[
          styles.dot,
          { width: d, height: d, borderRadius: d / 2, backgroundColor: fill, opacity: spec.opacity },
          spec.tier === 'known' && { borderWidth: 1.5, borderColor: colors.pin.known },
          spec.ring && live && { borderWidth: 2, borderColor: colors.borderStrong },
        ]}
      >
        <CategoryGlyph kind={kind} size={Math.round(d * 0.55)} decorative color={live ? colors.textOnLive : colors.textSecondary} strokeWidth={2.2} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.pin.base },
  dot: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', opacity: 0.25 },
});
