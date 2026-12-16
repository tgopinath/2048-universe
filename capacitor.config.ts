import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.gopinath.universe2048',
  appName: '2048 Universe',
  webDir: 'out',
  backgroundColor: '#050510',
  android: { backgroundColor: '#050510' },
  ios: { backgroundColor: '#050510', contentInset: 'never' },
  // Google sign-in: native account picker; the token is passed to the Firebase web SDK
  plugins: { FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] } },
};
export default config;
