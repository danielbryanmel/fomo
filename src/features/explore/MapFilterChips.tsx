import { CalendarDays, SlidersHorizontal } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip } from '@/components/ui';
import { colors, radius, spacing } from '@/theme';

type Props = {
  liveOnly: boolean;
  onToggleLive: () => void;
  chip: string | null;
  tags: { slug: string; label: string }[];
  onChip: (next: string | null) => void;
  showEvents: boolean;
  onToggleEvents: () => void;
  filterCount: number;
  onFilters: () => void;
};

/**
 * Filtros do mapa (R1/R1.1): "Agora" (só lugares com relato válido) sem número — a contagem fica só no topo —,
 * depois as categorias, "Rolês" e os filtros dos rolês.
 */
export function MapFilterChips({ liveOnly, onToggleLive, chip, tags, onChip, showEvents, onToggleEvents, filterCount, onFilters }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.scroll}>
      <Chip
        label="Agora"
        selected={liveOnly}
        leading={<View style={[styles.dot, { backgroundColor: liveOnly ? colors.onSelected : colors.liveInk }]} />}
        onPress={onToggleLive}
      />
      <Chip label="Tudo" selected={chip === null} onPress={() => onChip(null)} />
      {tags.map((t) => (
        <Chip key={t.slug} label={t.label} selected={chip === t.slug} onPress={() => onChip(chip === t.slug ? null : t.slug)} />
      ))}
      <Chip
        label="Rolês"
        selected={showEvents}
        leading={<CalendarDays size={14} color={showEvents ? colors.onSelected : colors.chipText} />}
        onPress={onToggleEvents}
      />
      {showEvents ? (
        <Chip
          label={filterCount ? `Filtros · ${filterCount}` : 'Filtros'}
          selected={filterCount > 0}
          leading={<SlidersHorizontal size={14} color={filterCount > 0 ? colors.onSelected : colors.chipText} />}
          onPress={onFilters}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, alignItems: 'center' },
  dot: { width: 7, height: 7, borderRadius: radius.pill },
});
