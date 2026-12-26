/**
 * Notificações: ponto único que o app importa. Na web é o Web Push (webPush.ts); no app instalado o Metro escolhe
 * push.native.ts (serviço de push da Expo). As duas exportam a mesma interface (conferido em scripts/push-nativo.test.mjs).
 */
export { disablePush, enablePush, getPushPrefs, pushState, setNudges, setPronoun, syncPush, type Pronoun, type PushState } from './webPush';

/** Web: o service worker (public/sw.js) já abre o link no clique da notificação. */
export function usePushOpen() {}
