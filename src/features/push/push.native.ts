/**
 * Push no app instalado (Android/iOS) pelo serviço de push da Expo. Mesma interface de push.ts (web).
 *
 * - Permissão só num toque da pessoa (Configurações › Notificações ou Primeiros passos), nunca na abertura do app.
 * - O token vai para o servidor pela RPC save_native_push_token (só formato da Expo, só da própria conta) e sai
 *   pela remove_push_subscription, a mesma da web. Quem recebe o quê continua decidido no servidor (preferências).
 * - Sem projectId do EAS (antes do `eas init`) não existe token: o estado é 'unsupported' e o controle some.
 * - Token morto (app desinstalado) é apagado pelo push-dispatch (DeviceNotRegistered no envio ou no recibo).
 */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { requireSupabase } from '@/lib/supabase/client';
import { safePushPath } from './pushPath';

export { getPushPrefs, setNudges, setPronoun, type Pronoun, type PushState } from './webPush';
import type { PushState } from './webPush';

const TOKEN_KEY = 'fomo.push.native.token';
const ANDROID_CHANNEL = 'default'; // o mesmo de supabase/functions/push-dispatch/expo.ts

/** Com o app aberto, a notificação também aparece (banner + lista), como no Web Push. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function projectId(): string | null {
  const c = Constants as unknown as { expoConfig?: { extra?: { eas?: { projectId?: string } } }; easConfig?: { projectId?: string } };
  return c.expoConfig?.extra?.eas?.projectId ?? c.easConfig?.projectId ?? null;
}

const platform = (): 'ios' | 'android' | null => (Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null);

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, {
    name: 'Rolês e amigos', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 200, 120, 200], lightColor: '#E0338F',
  });
}

async function saveToken(): Promise<string> {
  const id = projectId();
  const os = platform();
  if (!id || !os) throw new Error('Notificações ainda não disponíveis nesta versão do app.');
  await ensureChannel();
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  const { error } = await requireSupabase().rpc('save_native_push_token', { p_token: token, p_platform: os });
  if (error) throw new Error('Não foi possível ativar as notificações agora.');
  await AsyncStorage.setItem(TOKEN_KEY, token);
  return token;
}

export async function pushState(): Promise<PushState> {
  if (!projectId() || !platform()) return 'unsupported';
  const perm = await Notifications.getPermissionsAsync();
  if (perm.status === 'denied' && !perm.canAskAgain) return 'denied';
  if (perm.status !== 'granted') return 'off';
  return (await AsyncStorage.getItem(TOKEN_KEY)) ? 'on' : 'off';
}

/** Chamar num toque. */
export async function enablePush(): Promise<PushState> {
  const st = await pushState();
  if (st === 'unsupported' || st === 'denied') return st;
  await ensureChannel(); // Android 13+: o pedido de permissão só aparece depois de existir um canal
  const perm = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: true } });
  if (perm.status !== 'granted') return perm.canAskAgain ? 'off' : 'denied';
  await saveToken();
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  const token = await AsyncStorage.getItem(TOKEN_KEY);
  if (token) {
    const { error } = await requireSupabase().rpc('remove_push_subscription', { p_endpoint: token });
    if (error) throw new Error('Não foi possível desligar agora.');
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
  return 'off';
}

/** Mantém o servidor em dia (token renovado, troca de conta no mesmo aparelho, permissão tirada nos Ajustes). Silencioso. */
export async function syncPush() {
  try {
    if (!projectId() || !platform()) return;
    const perm = await Notifications.getPermissionsAsync();
    const had = await AsyncStorage.getItem(TOKEN_KEY);
    if (perm.status !== 'granted') {
      // a pessoa tirou a permissão nos Ajustes: para de mandar para este aparelho
      if (had) { await requireSupabase().rpc('remove_push_subscription', { p_endpoint: had }); await AsyncStorage.removeItem(TOKEN_KEY); }
      return;
    }
    if (had) await saveToken();
  } catch {
    /* ignora: tenta de novo na próxima abertura */
  }
}

/** Toque na notificação abre a tela certa (com o app fechado também). Só caminhos internos. */
export function usePushOpen() {
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse | null) => {
      const path = safePushPath((r?.notification.request.content.data as { url?: unknown } | undefined)?.url);
      if (path) router.push(path as never);
      Notifications.clearLastNotificationResponse(); // não reabre a mesma notificação quando o layout remonta
    };
    // app aberto pelo toque (estava fechado): espera o navegador montar antes de navegar
    const cold = setTimeout(() => open(Notifications.getLastNotificationResponse()), 0);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => { clearTimeout(cold); sub.remove(); };
  }, []);
}
