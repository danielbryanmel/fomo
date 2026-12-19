import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { isSupabaseConfigured } from '@/config/env';
import { supabase } from '@/lib/supabase/client';
import { friendlyError, PROFILE_COLS, toProfile } from '@/repositories/supabase/mappers';
import { repositories } from '@/repositories';
import {
  consentFromPreferences, getConsentState, registerConsentRefresh, setConsentState, subscribeConsent, TERMS_VERSION,
  type ConsentState,
} from '@/features/legal/consent';
import type { UserProfile } from '@/types/domain';
import { isPwnedPassword } from '@/lib/pwned';

/**
 * Estados:
 *  - 'mock'      → sem Supabase configurado: app em modo demonstração (sem login)
 *  - 'loading'   → lendo sessão salva
 *  - 'signedOut' → precisa entrar
 *  - 'needsProfile' → logado, mas ainda sem @username
 *  - 'ready'     → logado com perfil
 */
export type AuthStatus = 'mock' | 'loading' | 'signedOut' | 'needsProfile' | 'ready';

type AuthCtx = {
  status: AuthStatus;
  session: Session | null;
  profile: UserProfile | null;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  /** Entrar ou criar conta com senha. Retorna 'confirm' se o projeto exigir confirmação por e-mail. */
  passwordAuth: (mode: 'signIn' | 'signUp', email: string, password: string) => Promise<'ok' | 'confirm'>;
  /** Recuperar senha por código de 6 dígitos (template "Reset password" com {{ .Token }}). */
  sendResetCode: (email: string) => Promise<void>;
  resetWithCode: (email: string, code: string, newPassword: string) => Promise<void>;
  claimUsername: (username: string, displayName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  /** Termos (com 18+): current = em dia, missing = falta aceitar, unknown = não deu para saber (não bloqueia). */
  consent: ConsentState;
  acceptTerms: () => Promise<void>;
  /** Apaga as fotos e depois a conta inteira. */
  deleteAccount: () => Promise<void>;
};

export { TERMS_VERSION };

/** Lê o aceite no servidor. Erro = 'unknown' (nunca trava a pessoa por falha de rede). */
async function readConsent(): Promise<ConsentState> {
  try {
    return consentFromPreferences(await repositories.growth.myPreferences());
  } catch {
    return 'unknown';
  }
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [status, setStatus] = useState<AuthStatus>(isSupabaseConfigured ? 'loading' : 'mock');
  const [consent, setConsent] = useState<ConsentState>(getConsentState());
  useEffect(() => subscribeConsent(setConsent), []);
  const refreshConsent = useCallback(async () => {
    const st = await readConsent();
    setConsentState(st);
    return st;
  }, []);
  useEffect(() => {
    registerConsentRefresh(refreshConsent);
    // modo demonstração (sem Supabase): o mock também começa sem aceite
    if (!supabase) void refreshConsent();
    return () => registerConsentRefresh(null);
  }, [refreshConsent]);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!supabase) return;
    if (!s) {
      setConsentState('unknown');
      setProfile(null);
      setStatus('signedOut');
      return;
    }
    const { data } = await supabase.from('profiles').select(PROFILE_COLS).eq('id', s.user.id).maybeSingle();
    setProfile(data ? toProfile(data) : null);
    // o aceite dos termos é privado (user_prefs, sem acesso direto): cada pessoa lê só o próprio pelo servidor
    if (data) {
      setConsentState(await readConsent());
    } else setConsentState('unknown');
    setStatus(data ? 'ready' : 'needsProfile');
  }, []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      void loadProfile(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // NÃO chamar o Supabase dentro deste callback: o cliente segura um lock de auth
      // enquanto ele roda e a consulta trava (era o "precisa fechar e abrir o app").
      // Adiamos para o próximo ciclo. TOKEN_REFRESHED não muda o perfil.
      if (event === 'TOKEN_REFRESHED') return;
      if (s) setStatus((st) => (st === 'ready' ? st : 'loading'));
      setTimeout(() => void loadProfile(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const value = useMemo<AuthCtx>(
    () => ({
      status,
      session,
      profile,
      async sendCode(email) {
        if (!supabase) return;
        const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } });
        if (error) throw new Error(/rate/i.test(error.message) ? 'Muitas tentativas. Aguarde um minuto.' : 'Não foi possível enviar o código. Confira o e-mail.');
      },
      async verifyCode(email, code) {
        if (!supabase) return;
        const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
        if (error) throw new Error('Código inválido ou expirado.');
      },
      async passwordAuth(mode, email, password) {
        if (!supabase) return 'ok';
        const id = email.trim().toLowerCase();
        // entrar com @: o servidor acha a conta e devolve só a sessão (o e-mail nunca vem para o app)
        if (mode === 'signIn' && !id.includes('@', 1) && /^@?[a-z0-9_.]{3,30}$/.test(id)) {
          const { data, error } = await supabase.functions.invoke('login-username', { body: { username: id.replace(/^@/, ''), password } });
          if (error || !data?.access_token) {
            const status = (error as { context?: { status?: number } } | null)?.context?.status;
            if (status === 429) throw new Error('Muitas tentativas com esse @. Espere 15 minutos ou use "Esqueci a senha".');
            if (status === 403) throw new Error('Confirme seu e-mail antes de entrar.');
            throw new Error('@ ou senha incorretos.');
          }
          const { error: se } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
          if (se) throw new Error('Não foi possível entrar agora. Tente de novo.');
          return 'ok';
        }
        const creds = { email: id, password };
        if (mode === 'signIn') {
          const { error } = await supabase.auth.signInWithPassword(creds);
          if (error) {
            if (/confirm/i.test(error.message)) throw new Error('Confirme seu e-mail antes de entrar.');
            throw new Error(/rate/i.test(error.message) ? 'Muitas tentativas. Aguarde um minuto.' : 'E-mail ou senha incorretos.');
          }
          return 'ok';
        }
        if (await isPwnedPassword(password)) {
          throw new Error('Essa senha já apareceu em vazamentos de outros sites. Escolha outra, só sua.');
        }
        const { data, error } = await supabase.auth.signUp(creds);
        if (error) {
          const m = error.message.toLowerCase();
          if (m.includes('already') || m.includes('registered')) {
            // quem já tem conta e tocou em "Criar conta": tenta entrar com a mesma senha
            const again = await supabase.auth.signInWithPassword(creds);
            if (!again.error) return 'ok';
            throw new Error('Esse e-mail já tem conta, mas a senha não confere. Use "Esqueci a senha" ou entre com a senha certa.');
          }
          if (m.includes('password')) throw new Error('Senha fraca: use pelo menos 8 caracteres, com letras e números.');
          if (m.includes('rate')) throw new Error('Muitas tentativas. Aguarde um minuto.');
          if (m.includes('not authorized') || m.includes('email')) throw new Error('Cadastro por e-mail indisponível agora. Avise quem te convidou.');
          throw new Error('Não foi possível criar a conta agora.');
        }
        return data.session ? 'ok' : 'confirm';
      },
      async sendResetCode(email) {
        if (!supabase) return;
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
        if (error) {
          const m = error.message.toLowerCase();
          if (m.includes('rate')) throw new Error('Muitas tentativas. Aguarde um minuto.');
          if (m.includes('not authorized') || m.includes('smtp') || m.includes('sending')) {
            throw new Error('A recuperação por e-mail ainda não está ativa nesta versão de testes. Fale com quem te convidou.');
          }
          throw new Error('Não foi possível enviar o código agora.');
        }
      },
      async resetWithCode(email, code, newPassword) {
        if (!supabase) return;
        if (await isPwnedPassword(newPassword)) throw new Error('Essa senha já apareceu em vazamentos de outros sites. Escolha outra, só sua.');
        const v = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'recovery' });
        if (v.error) throw new Error('Código inválido ou expirado.');
        const u = await supabase.auth.updateUser({ password: newPassword });
        if (u.error) throw new Error(/password/i.test(u.error.message) ? 'Senha fraca: use 8+ caracteres com letras e números.' : 'Não foi possível trocar a senha.');
      },
      async claimUsername(username, displayName) {
        if (!supabase) return;
        const { data, error } = await supabase.rpc('claim_profile', { p_username: username, p_display_name: displayName });
        if (error) throw friendlyError(error);
        setProfile(toProfile(data));
        setStatus('ready');
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
      async refreshProfile() {
        await loadProfile(session);
      },
      consent,
      async acceptTerms() {
        // aceita a versão que a pessoa leu NESTE app; se o servidor exigir outra, ele recusa e pedimos para atualizar
        await repositories.growth.acceptTerms(TERMS_VERSION);
        setConsentState('current');
      },
      async deleteAccount() {
        if (!supabase || !session) return;
        const me = session.user.id;
        // fotos primeiro (melhor esforço): posts, stories e avatar
        try {
          const media = supabase.storage.from('post-media');
          const top = (await media.list(me, { limit: 1000 })).data ?? [];
          const files: string[] = [];
          for (const f of top) {
            if (f.id) files.push(`${me}/${f.name}`);
            else ((await media.list(`${me}/${f.name}`, { limit: 1000 })).data ?? []).forEach((x) => files.push(`${me}/${f.name}/${x.name}`));
          }
          for (let i = 0; i < files.length; i += 100) await media.remove(files.slice(i, i + 100));
          const av = ((await supabase.storage.from('avatars').list(me, { limit: 100 })).data ?? []).map((x) => `${me}/${x.name}`);
          if (av.length) await supabase.storage.from('avatars').remove(av);
        } catch {
          /* segue: a conta é apagada mesmo assim */
        }
        const { error } = await supabase.rpc('delete_my_account');
        if (error) throw friendlyError(error);
        await supabase.auth.signOut().catch(() => {});
      },
    }),
    [status, session, profile, loadProfile, consent],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth fora do AuthProvider');
  return v;
}
