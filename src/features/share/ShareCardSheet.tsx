import { Image } from 'expo-image';
import { Download, Link2, Share2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Text, useToast } from '@/components/ui';
import { shareContent } from '@/lib/external';
import { colors, radius, spacing } from '@/theme';
import { shareImage } from './storyCard';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Gera o card 1080x1920 (chamado ao abrir). */
  make: () => Promise<Blob>;
  filename: string;
  text: string;
  link: string;
};

/**
 * Prévia do card + compartilhar. A imagem é gerada ANTES do toque em "Compartilhar":
 * o iPhone só abre o compartilhamento se ele vier direto do toque.
 */
export function ShareCardSheet({ visible, onClose, make, filename, text, link }: Props) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [blob, setBlob] = useState<Blob | null>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    setBlob(null); setUri(null); setError(false);
    make().then((b) => {
      if (!alive) return;
      setBlob(b);
      setUri(URL.createObjectURL(b));
    }).catch(() => alive && setError(true));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  useEffect(() => () => { if (uri) URL.revokeObjectURL(uri); }, [uri]);

  async function share() {
    if (!blob) return;
    const r = await shareImage(blob, filename, text);
    if (r === 'downloaded') toast('Imagem salva. No Instagram, crie um story com ela.', 'success');
    if (r === 'shared') onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.top}>
          <Text variant="headline">Compartilhar no story</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Fechar" style={styles.close}>
            <X size={22} color={colors.text} />
          </Pressable>
        </View>
        <View style={styles.stage}>
          {uri ? (
            <Image source={{ uri }} style={styles.preview} contentFit="contain" accessibilityLabel="Prévia do card" />
          ) : error ? (
            <Text tone="secondary" align="center">Não foi possível gerar a imagem. Use o link.</Text>
          ) : (
            <ActivityIndicator color={colors.text} />
          )}
        </View>
        <Text variant="caption" tone="muted" align="center">No menu que abrir, escolha Instagram › Story (ou WhatsApp, TikTok…).</Text>
        <Button label="Compartilhar imagem" icon={<Share2 size={18} color={colors.background} />} disabled={!blob} fullWidth onPress={() => void share()} />
        <View style={styles.row}>
          <View style={styles.flex}>
            <Button label="Salvar" variant="secondary" icon={<Download size={16} color={colors.text} />} disabled={!blob} fullWidth
              onPress={() => blob && void shareImage(blob, filename, text).then((r) => r === 'downloaded' && toast('Imagem salva.', 'success'))} />
          </View>
          <View style={styles.flex}>
            <Button label="Link" variant="secondary" icon={<Link2 size={16} color={colors.text} />} fullWidth onPress={() => void shareContent(text, link)} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg, gap: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  stage: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, overflow: 'hidden' },
  preview: { width: '100%', height: '100%' },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
