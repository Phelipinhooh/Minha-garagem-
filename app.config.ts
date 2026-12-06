import type { ConfigContext, ExpoConfig } from 'expo/config';

// Cores da marca medidas no logotipo provisório (ver src/theme/colors.ts).
const BRAND_BACKGROUND = '#131C2F';
const BRAND_ACTION = '#F66837';

/**
 * Configuração do app. Nenhum segredo aqui: valores sensíveis ficam em
 * variáveis de ambiente (.env local, nunca versionado; ver .env.example).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Minha Garagem',
  slug: 'minha-garagem',
  scheme: 'minhagaragem',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: BRAND_BACKGROUND,
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'br.com.balcaodamoto.minhagaragem',
  },
  android: {
    package: 'br.com.balcaodamoto.minhagaragem',
    adaptiveIcon: {
      backgroundColor: BRAND_BACKGROUND,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    output: 'static',
    favicon: './assets/favicon.png',
    name: 'Minha Garagem',
    shortName: 'Garagem',
    lang: 'pt-BR',
    themeColor: BRAND_BACKGROUND,
    backgroundColor: BRAND_BACKGROUND,
    display: 'standalone',
    description: 'Histórico de manutenção e lembretes dos seus veículos.',
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    'expo-font',
    [
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 200,
        backgroundColor: BRAND_BACKGROUND,
      },
    ],
    [
      'expo-build-properties',
      {
        // Alvo mínimo aprovado: Android 10 (API 29).
        android: { minSdkVersion: 29 },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  // Identificadores públicos do projeto no Expo (não são segredos). O acesso
  // à conta usa EXPO_TOKEN, que nunca entra no repositório.
  owner: 'phelipinhoohs-team',
  extra: {
    brandActionColor: BRAND_ACTION,
    eas: { projectId: 'd5969745-702b-4f24-9397-0d5334c699a1' },
  },
});
