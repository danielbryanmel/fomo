import { router, Stack } from 'expo-router';
import { Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Button, Screen, Text, useToast } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { canDelete, DELETE_WORD } from '@/features/auth/deleteAccount';
import { LEGAL_OWNER } from '@/config/beta';
import { openExternal } from '@/lib/external';
import { colors, radius, spacing } from '@/theme';

/**
 * Excluir conta (LGPD; exigência das lojas para apps com conta). Os Termos prometem "Configurações › Excluir conta"
 * desde 06/12, mas não havia tela. Irreversível: explica o que sai e pede para digitar a palavra.
 * O texto segue o que `delete_my_account` faz no servidor (migração 20261207000100).
 * Também é a página PÚBLICA de exclusão (Google Play exige uma, para quem nem tem mais o app): sem login, explica
 * como entrar e excluir na hora ou pedir por e-mail ao responsável pelos dados.
 */
export default function DeleteAccountScreen() {
  const auth = useAuth();
  const toast = useToast();
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = auth.status === 'ready';

  async function remove() {
    if (!canDelete(word) || busy) return;
    setBusy(true);
    try {
      await auth.deleteAccount();
      toast('Sua conta foi excluída.', 'success');
      router.replace('/');
    } catch (e) {
      toast((e as Error).message || 'Não deu para excluir agora. Tente de novo.', 'error');
      setBusy(false);
    }
  }

  return (
    <Screen bleed edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: 'Excluir conta' }} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
          <View style={styles.icon}><Trash2 size={26} color={colors.danger} /></View>
          <Text variant="title" accessibilityRole="header">Excluir sua conta</Text>
          <Text tone="secondary">Isso não tem volta. Saem junto, na hora:</Text>
          <View style={styles.list}>
            {[
              'Seu perfil, @ e foto',
              'Seus posts, stories e fotos',
              'Check-ins e relatos de lotação',
              'Mensagens, grupos, quem você segue e quem te segue',
              'Notificações, avisos no celular e preferências',
              'Sugestões de rolê ainda em análise',
            ].map((t) => <Text key={t} tone="secondary">• {t}</Text>)}
          </View>
          <Text variant="caption" tone="muted">
            Rolês que você sugeriu e já foram aprovados continuam no mapa, sem o seu nome: são da comunidade.
          </Text>
          <Text variant="caption" tone="muted">
            As fotos são apagadas pelo app antes da conta. Se a conexão cair no meio, alguma pode ficar no servidor sem
            ligação com você: peça a remoção em Configurações › Reportar problema.
          </Text>

          {ready ? (
            <>
              <Text variant="bodyStrong" nativeID="del-label">Para confirmar, digite {DELETE_WORD}</Text>
              <TextInput
                value={word}
                onChangeText={setWord}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder={DELETE_WORD}
                placeholderTextColor={colors.textMuted}
                accessibilityLabel={`Digite ${DELETE_WORD} para confirmar`}
                aria-labelledby="del-label"
                style={styles.input}
                editable={!busy}
              />
              <Button
                label={busy ? 'Excluindo…' : 'Excluir minha conta para sempre'}
                variant="danger"
                loading={busy}
                disabled={!canDelete(word)}
                fullWidth
                onPress={() => void remove()}
              />
              <Button label="Cancelar" variant="ghost" fullWidth onPress={() => router.back()} disabled={busy} />
            </>
          ) : auth.status === 'mock' ? (
            <Text variant="caption" tone="muted">Modo demonstração: não há conta para excluir.</Text>
          ) : auth.status === 'loading' ? null : (
            <>
              <Text variant="bodyStrong">Para excluir, entre na sua conta</Text>
              <Text tone="secondary">Depois de entrar, volte aqui (Configurações › Excluir conta) e a exclusão é na hora.</Text>
              <Button label="Entrar" fullWidth onPress={() => router.push('/login')} />
              {LEGAL_OWNER.email ? (
                <>
                  <Text variant="caption" tone="muted">
                    Não consegue entrar ou não tem mais o app? Escreva para {LEGAL_OWNER.email} (responsável pelos dados)
                    a partir do e-mail da conta. Respondemos em até 15 dias, como pede a LGPD.
                  </Text>
                  <Button label="Pedir a exclusão por e-mail" variant="secondary" fullWidth
                    onPress={() => void openExternal(`mailto:${LEGAL_OWNER.email}?subject=${encodeURIComponent('Excluir minha conta no FOMO')}`)} />
                </>
              ) : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { padding: spacing.lg, gap: spacing.md, maxWidth: 640, width: '100%', alignSelf: 'center' },
  icon: { width: 52, height: 52, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  list: { gap: 4, paddingLeft: spacing.xs },
  input: { minHeight: 48, borderRadius: radius.control, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface,
    color: colors.text, fontSize: 16, paddingHorizontal: spacing.lg, letterSpacing: 2 },
});
