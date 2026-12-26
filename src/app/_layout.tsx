import { DarkTheme, type ErrorBoundaryProps, router, Stack, ThemeProvider, type Theme, usePathname } from 'expo-router';
import { syncPush, usePushOpen } from '@/features/push/push';
import { isSupabaseConfigured } from '@/config/env';
import { LaunchIntro } from '@/components/brand/LaunchIntro';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Button, Text } from '@/components/ui';
import { installGlobalErrorHandlers, reportError, setErrorRoute } from '@/lib/errorReporter';
import { ChevronLeft } from 'lucide-react-native';
import { Platform } from 'react-native';
import { PressableScale } from '@/components/motion/PressableScale';
import { WebFrame } from '@/components/web/WebFrame';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components/ui';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ConsentHost } from '@/features/legal/ConsentSheet';
import { EnvBadge } from '@/components/EnvBadge';
import { captureReferrerFromUrl } from '@/features/invite';
import { InstallBanner } from '@/components/ui/InstallBanner';
import { UpdateBanner } from '@/components/ui/UpdateBanner';
import { colors, installTheme, minTouch, nativeMode, radius, useThemeMode } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});
installGlobalErrorHandlers();
installTheme();
captureReferrerFromUrl();

/** Se uma tela quebrar: registra o erro e oferece tentar de novo, em vez de tela branca. */
const STALE_CHUNK = /Loading module .* failed|Failed to fetch dynamically imported module|Loading chunk .* failed|Importing a module script failed/i;

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  // depois de uma atualização, o app aberto pede um pedaço de código que não existe mais:
  // recarrega uma vez (pega a versão nova) em vez de mostrar "essa tela travou"
  const stale = Platform.OS === 'web' && STALE_CHUNK.test(String(error?.message ?? ''));
  useEffect(() => {
    if (stale) {
      try {
        const k = 'fomo.reloadedFor';
        if (sessionStorage.getItem(k) !== location.pathname) {
          sessionStorage.setItem(k, location.pathname);
          location.reload();
          return;
        }
      } catch {
        /* segue para a tela de erro */
      }
    }
    reportError(error, 'tela quebrou');
  }, [error, stale]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 }}>
      <Text variant="headline" align="center">Opa, essa tela travou</Text>
      <Text tone="secondary" align="center">Já registramos o problema para corrigir. Tente de novo.</Text>
      <Button label="Tentar de novo" onPress={() => void retry()} />
      <Button label="Voltar ao início" variant="ghost" onPress={() => router.replace('/')} />
    </View>
  );
}

function RouteTracker() {
  const path = usePathname();
  useEffect(() => setErrorRoute(path), [path]);
  return null;
}

const navigationTheme: Theme = {
  ...DarkTheme,
  dark: Platform.OS === 'web' || nativeMode === 'dark',
  colors: {
    ...DarkTheme.colors,
    primary: colors.accentPink,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    notification: colors.accentPink,
  },
};

/** App instalado: o fundo da janela (atrás das telas, em transições e no teclado) acompanha o tema da abertura. */
function NativeWindowBackground() {
  useEffect(() => {
    if (Platform.OS !== 'web') void SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, []);
  return null;
}

function PushSync() {
  // renova a inscrição de push no servidor a cada abertura (troca de conta, renovação do navegador)
  useEffect(() => { if (isSupabaseConfigured) void syncPush(); }, []);
  usePushOpen(); // app instalado: toque na notificação abre a tela certa (web: o service worker cuida)
  return null;
}

export default function RootLayout() {
  const themeModeNow = useThemeMode();
  // Archivo (estática). Sem bloquear: se demorar, o texto aparece no sistema e troca sozinho.
  useFonts({
    'Archivo-Regular': require('../../assets/fonts/Archivo-Regular.ttf'),
    'Archivo-SemiBold': require('../../assets/fonts/Archivo-SemiBold.ttf'),
    'Archivo-Bold': require('../../assets/fonts/Archivo-Bold.ttf'),
    'Archivo-ExtraBold': require('../../assets/fonts/Archivo-ExtraBold.ttf'),
    'Archivo-Black': require('../../assets/fonts/Archivo-Black.ttf'),
    'ArchivoExpanded-Black': require('../../assets/fonts/ArchivoExpanded-Black.ttf'),
  });
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
    <SafeAreaProvider>
      <WebFrame>
      <ThemeProvider value={navigationTheme}>
        <AuthProvider>
        <ToastProvider>
          <StatusBar style={themeModeNow === 'light' ? 'dark' : 'light'} />
          <RouteTracker />
          <Stack
            screenOptions={{
              headerShown: false,
              headerBackButtonDisplayMode: 'minimal',
              headerTintColor: colors.text,
              headerStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'slide_from_right',
              // Voltar próprio, igual em todas as telas e plataformas. Sem histórico (link aberto
              // direto pelo WhatsApp), leva ao início em vez de sumir.
              headerLeft: ({ canGoBack }) => <HeaderBack canGoBack={!!canGoBack} />,
              headerTitleStyle: { fontWeight: '700', fontSize: 17 },
              headerTitleAlign: 'center',
              animationDuration: 260,
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
            <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="event/[id]" />
            <Stack.Screen name="venue/[id]" />
            <Stack.Screen name="post/[id]" options={{ headerShown: true, title: 'Publicação' }} />
            <Stack.Screen name="u/[username]" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="compose" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="report/[id]" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="notifications" options={{ headerShown: true, title: 'Notificações' }} />
            <Stack.Screen name="people" options={{ headerShown: true, title: 'Buscar pessoas' }} />
            <Stack.Screen name="connections/[username]" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="messages/index" options={{ headerShown: true, title: 'Mensagens' }} />
            <Stack.Screen name="messages/new-group" options={{ headerShown: true, title: 'Novo grupo' }} />
            <Stack.Screen name="messages/[id]" options={{ headerShown: true, title: '' }} />
            <Stack.Screen name="group/new" options={{ headerShown: true, title: 'Novo grupo', presentation: 'modal' }} />
            <Stack.Screen name="group/[id]" options={{ headerShown: true, title: 'Grupo' }} />
            <Stack.Screen name="recap/[username]" options={{ headerShown: true, title: 'Minha noite' }} />
            <Stack.Screen name="legal" options={{ headerShown: true, title: 'Termos de uso' }} />
            <Stack.Screen name="memories" options={{ headerShown: true, title: 'Memórias' }} />
            <Stack.Screen name="convite/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="convidar" options={{ headerShown: true, title: 'Chamar amigos' }} />
            <Stack.Screen name="hall" options={{ headerShown: true, title: 'Hall da Fama' }} />
            <Stack.Screen name="preferencias" options={{ headerShown: true, title: 'Seus gostos' }} />
            <Stack.Screen name="metricas" options={{ headerShown: true, title: 'Métricas do beta' }} />
            <Stack.Screen name="retrospectiva" options={{ headerShown: true, title: 'Retrospectiva' }} />
            <Stack.Screen name="aqui" options={{ headerShown: true, title: 'Tô aqui' }} />
            <Stack.Screen name="feedback" options={{ headerShown: true, title: 'Reportar problema', presentation: 'modal' }} />
            <Stack.Screen name="checkin/[id]" options={{ headerShown: true, title: 'Check-in', presentation: 'modal' }} />
            <Stack.Screen name="story/new" options={{ headerShown: true, title: 'Novo story', presentation: 'modal' }} />
            <Stack.Screen name="story/[id]" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
            <Stack.Screen name="settings" options={{ headerShown: true, title: 'Configurações', presentation: 'modal' }} />
            <Stack.Screen name="suggest" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
            <Stack.Screen name="moderation" options={{ headerShown: true, title: 'Moderação' }} />
            <Stack.Screen name="review/[id]" options={{ presentation: 'modal', headerShown: true, title: '' }} />
            <Stack.Screen name="reputation" options={{ headerShown: true, title: 'Status e reputação', presentation: 'modal' }} />
            <Stack.Screen name="design-system" options={{ headerShown: true, title: 'Design system', presentation: 'modal' }} />
          </Stack>
          <UpdateBanner />
          <InstallBanner />
          <PushSync />
          <NativeWindowBackground />
          <ConsentHost />
          <EnvBadge />
          <LaunchIntro />
        </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
      </WebFrame>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function HeaderBack({ canGoBack }: { canGoBack: boolean }) {
  return (
    <PressableScale
      onPress={() => (canGoBack ? router.back() : router.replace('/'))}
      accessibilityRole="button"
      accessibilityLabel={canGoBack ? 'Voltar' : 'Ir para o início'}
      scaleTo={0.88}
      dataSet={{ focusring: '1' }}
      // A11y: 44 px de verdade (antes 38 + hitSlop, que a web ignora); fundo do tema (o branco 6% sumia no tema claro)
      style={{
        width: minTouch, height: minTouch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderSubtle, marginLeft: Platform.OS === 'web' ? 12 : 0,
      }}
    >
      <ChevronLeft size={22} color={colors.text} style={{ marginLeft: -2 }} />
    </PressableScale>
  );
}
