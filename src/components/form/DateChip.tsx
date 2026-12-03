import { createElement, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Chip } from '@/components/ui';

/**
 * Chip "Outra data" que abre o calendário do celular (web: <input type="date"> invisível por cima do chip,
 * então o toque é direto no campo e o iPhone abre o seletor nativo).
 */
export function DateChip({ value, min, max, selected, label, onChange }: {
  value: string | null; min: string; max: string; selected: boolean; label: string; onChange: (iso: string) => void;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  if (Platform.OS !== 'web') return null;
  return (
    <View style={styles.wrap}>
      <Chip label={label} selected={selected} onPress={() => ref.current?.showPicker?.()} />
      {createElement('input', {
        ref,
        type: 'date',
        min,
        max,
        value: value ?? '',
        'aria-label': 'Escolher outra data',
        onChange: (e: { target: { value: string } }) => {
          const v = e.target.value;
          if (v && v >= min && v <= max) onChange(v);
        },
        style: { position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%', border: 0, padding: 0, margin: 0, cursor: 'pointer', fontSize: 16 },
      })}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { position: 'relative' } });
