import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { Ambient, Button, Screen, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { ConsentChecks } from '@/features/legal/ConsentSheet';
import { reportError } from '@/lib/errorReporter';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase/client';
import { colors, hitTarget, radius, spacing, typography } from '@/theme';

/** Primeiro acesso: @ único + nome de exibição. Perfil nasce público (decisão V2). */
export default function UsernameScreen() {
  const auth = useAuth();
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [adult, setAdult] = useState(false);
  const [terms, setTerms] = useState(false);
  const valid = /^[a-z0-9_.]{3,30}$/.test(username);
  const taken = !!error && error.includes('em uso');

  // mostra com qual e-mail a pessoa entrou: quem já tem conta percebe na hora que entrou com o e-mail errado
  useEffect(() => {
    void supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  async function backToLogin() {
    setLeaving(true);
    try {
      await auth.signOut();
    } finally {
      setLeaving(false);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await auth.claimUsername(username, name);
      // aceite junto com o perfil (a pessoa marcou as duas caixas). Se o servidor ainda não tiver o aceite,
      // não trava a entrada: a folha aparece na 1ª ação que precisar.
      await auth.acceptTerms().catch((e) => reportError(e, 'aceite no cadastro'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={['top', 'bottom']} contentStyle={styles.root}>
      <Ambient variant="top" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <View style={styles.content}>
          <Text variant="mono" tone="muted">quase lá</Text>
          <Text variant="display">Como vão te achar?</Text>
          {email ? <Text tone="secondary">Você entrou como <Text style={{ fontWeight: '700', color: colors.text }}>{email}</Text>. Se já tem conta no FOMO com outro e-mail, volte e entre com ele.</Text> : null}
          <Text variant="mono" tone="muted" style={styles.label}>seu @</Text>
          <View style={styles.inputRow}>
            <Text variant="headline" tone="muted">@</Text>
            <TextInput
              value={username}
              onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 30))}
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              placeholder="seu.usuario"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              accessibilityLabel="Nome de usuário"
            />
          </View>
          <Text variant="caption" tone="muted">3 a 30 caracteres: letras minúsculas, números, ponto e _.</Text>
          <Text variant="mono" tone="muted" style={styles.label}>nome de exibição</Text>
          <TextInput value={name} onChangeText={(t) => setName(t.slice(0, 50))} placeholder="Como você quer aparecer" placeholderTextColor={colors.textMuted} style={[styles.inputRow, styles.input]} accessibilityLabel="Nome de exibição" />
          <Text variant="caption" tone="muted">Seu perfil começa público. Dá para deixar privado depois.</Text>
          <View style={styles.label}>
            <ConsentChecks adult={adult} terms={terms} onAdult={setAdult} onTerms={setTerms} onOpenTerms={() => router.push('/legal')} />
          </View>
          {error ? (
            <Text tone="danger" accessibilityRole="alert">
              {error}
              {taken ? ' Se esse @ é seu, você está com o e-mail errado: toque em “Voltar para o login” e entre com o e-mail da sua conta.' : ''}
            </Text>
          ) : null}
        </View>
        <View style={styles.actions}>
          <Button label="Continuar" fullWidth loading={busy} disabled={!valid || !adult || !terms} onPress={save} />
          <Button label="Voltar para o login" variant="ghost" fullWidth loading={leaving} onPress={() => void backToLogin()} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: spacing.lg },
  flex: { flex: 1, justifyContent: 'space-between' },
  content: { gap: spacing.sm, paddingTop: spacing.xxl },
  actions: { gap: spacing.sm },
  label: { marginTop: spacing.lg },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: hitTarget + 8, paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  input: { flex: 1, color: colors.text, fontSize: typography.headline.fontSize },
});
