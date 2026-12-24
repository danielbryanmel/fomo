import { ChevronDown, Search, X } from 'lucide-react-native';
import type { ComponentRef, RefObject } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Button, IconButton, Text } from '@/components/ui';
import { colors, controlHeight, radius, spacing, typography } from '@/theme';

type Props = {
  inputRef: RefObject<ComponentRef<typeof TextInput> | null>;
  value: string;
  onChangeText: (v: string) => void;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  placeLabel: string;
  onPickPlace: () => void;
  searching: boolean;
  onCancel: () => void;
};

const focusRing = { dataSet: { focusring: '1' } } as object;

/** Busca da folha do mapa (R1): no alcance do polegar, com a região dentro do campo. */
export function MapSearchField({ inputRef, value, onChangeText, focused, onFocus, onBlur, placeLabel, onPickPlace, searching, onCancel }: Props) {
  return (
    <View style={styles.row}>
      <View style={[styles.search, focused && styles.searchOn]}>
        <Search size={18} color={colors.textSecondary} />
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          placeholder={`Buscar em ${placeLabel}`}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          returnKeyType="search"
          accessibilityLabel="Buscar lugar por nome ou bairro"
        />
        {value ? (
          <IconButton label="Limpar busca" icon={<X size={18} color={colors.textSecondary} />} onPress={() => onChangeText('')} />
        ) : (
          <Pressable onPress={onPickPlace} style={styles.placePill} accessibilityRole="button" accessibilityLabel={`Região: ${placeLabel}. Alterar`} {...focusRing}>
            <Text variant="small" style={styles.placeText} numberOfLines={1}>{placeLabel}</Text>
            <ChevronDown size={14} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
      {searching ? <Button label="Cancelar" variant="ghost" size="md" onPress={onCancel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  search: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.md, paddingRight: spacing.xs,
    minHeight: controlHeight.lg, borderRadius: radius.button, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderSubtle,
  },
  searchOn: { borderColor: colors.accent },
  // o contorno rosa do campo já marca o foco; o contorno padrão do navegador dentro dele sai
  input: { flex: 1, minWidth: 0, color: colors.text, fontSize: typography.body.fontSize, fontFamily: typography.body.fontFamily, minHeight: controlHeight.md, outlineWidth: 0, outlineStyle: 'none' as never },
  placePill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, maxWidth: 140, minHeight: controlHeight.md,
    paddingHorizontal: spacing.sm, borderRadius: radius.chip, backgroundColor: colors.surfaceHigh,
  },
  placeText: { fontWeight: '800', flexShrink: 1 },
});
