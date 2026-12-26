import { Bookmark, Share2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { IconButton, useToast } from '@/components/ui';
import { toggleSaved, useSavedVenues, type SavedLite } from '@/features/saved/savedVenues';
import { publicUrl, shareOrCopy } from '@/lib/external';
import { repositories } from '@/repositories';
import { colors, spacing } from '@/theme';

/** Texto do compartilhamento: nome e convite, sem inventar movimento (o link mostra o estado real ao abrir). */
export function venueShareText(name: string) {
  return `${name} no FOMO — veja como está agora`;
}

/**
 * Ações do topo da ficha: salvar em "Quero ir" (o mesmo do cartão do mapa) e compartilhar o lugar.
 * Sem suporte a compartilhar (alguns navegadores de computador), copia o link e avisa.
 */
export function VenueHeaderActions({ venue }: { venue: SavedLite }) {
  const toast = useToast();
  const saved = useSavedVenues();
  const isSaved = saved.list.some((x) => x.id === venue.id);

  async function share() {
    const r = await shareOrCopy(venueShareText(venue.name), publicUrl(`/venue/${venue.id}`));
    // aceito pelo servidor só depois da migração 20261227000100 (antes: recusado e ignorado)
    if (r !== 'failed') repositories.analytics.log('venue_shared', { venue_id: venue.id });
    if (r === 'copied') toast('Link copiado.', 'success');
    else if (r === 'failed') toast('Não deu para compartilhar daqui.', 'error');
  }

  return (
    <View style={styles.row}>
      {saved.available ? (
        <IconButton
          label={isSaved ? 'Tirar dos salvos' : 'Salvar lugar'}
          variant="glass"
          selected={isSaved}
          icon={<Bookmark size={18} color={isSaved ? colors.magentaInk : colors.text} fill={isSaved ? colors.magentaInk : 'transparent'} />}
          onPress={() => void toggleSaved(venue).then((on) => toast(on ? 'Salvo em Quero ir.' : 'Tirado dos salvos.', 'success')).catch((e: Error) => toast(e.message, 'error'))}
        />
      ) : null}
      <IconButton label="Compartilhar lugar" variant="glass" icon={<Share2 size={18} color={colors.text} />} onPress={() => void share()} />
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: spacing.sm, marginRight: spacing.md } });
