import { StyleSheet, View, type ImageStyle, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Path } from 'react-native-svg';
import { FOMO_CRESCENT } from '@/components/brand/paths';
import { coverSource } from '@/lib/demoPhotos';
import { Text } from '@/components/ui/Text';
import { brand, colors, radius } from '@/theme';

type Props = { uri?: string | null; seed: string; category?: string; title?: string; style?: ViewStyle; rounded?: number };

/** Cor chapada da categoria para a capa gerada (marca: magenta, violeta, lima). */
const CAT: Record<string, { bg: string; fg: string }> = {
  festas: { bg: brand.magenta, fg: brand.black },
  bares: { bg: brand.violeta, fg: brand.white },
  shows: { bg: brand.lima, fg: brand.black },
  cultura: { bg: brand.white, fg: brand.black },
  geek: { bg: brand.violeta, fg: brand.white },
};

/**
 * Capa de evento. Usa a foto real quando houver; sem foto, um bloco liso com o símbolo
 * (o redesign proíbe degradê/bolinhas como imagem e não inventamos foto de lugar).
 */
export function CoverArt({ uri, style, rounded = radius.lg, title, category }: Props) {
  if (uri) {
    return <Image accessibilityLabel="" source={coverSource(uri)} style={[styles.fill, { borderRadius: rounded }, style as ImageStyle]} contentFit="cover" transition={200} />;
  }
  // sem foto: capa gerada com o nome do rolê em letra de marca sobre a cor da categoria
  const c = category ? CAT[category] : undefined;
  if (title && c) {
    return (
      <View style={[styles.fill, styles.gen, { borderRadius: rounded, backgroundColor: c.bg }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="70%" height="140%" viewBox="-100 -100 200 200" style={styles.moon}><Path d={FOMO_CRESCENT} fill={c.fg} opacity={0.12} /></Svg>
        <Text variant="hero" numberOfLines={3} style={{ color: c.fg, fontSize: 30, lineHeight: 32, textTransform: 'uppercase' }}>{title}</Text>
      </View>
    );
  }
  return (
    <View style={[styles.fill, styles.empty, { borderRadius: rounded }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width="22%" height="40%" viewBox="-100 -100 200 200"><Path d={FOMO_CRESCENT} fill={colors.borderStrong} /></Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', aspectRatio: 16 / 9 },
  gen: { justifyContent: 'flex-end', padding: 16, overflow: 'hidden' },
  moon: { position: 'absolute', right: '-18%', top: '-30%' },
  empty: { backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
