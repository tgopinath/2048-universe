import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.gopinath.universe2048',
  appName: '2048 Universe',
  webDir: 'out',
  backgroundColor: '#ffffff',
  android: { backgroundColor: '#ffffff' },
  ios: { backgroundColor: '#ffffff', contentInset: 'never' },
  // Google sign-in: native account picker; the token is passed to the Firebase web SDK
  plugins: { FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] } },
};
export default config;
