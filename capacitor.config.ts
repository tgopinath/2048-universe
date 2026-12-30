import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = {
  appId: 'com.gopinath.universe2048',
  appName: '2048 Universe',
  webDir: 'out',
  backgroundColor: '#ffffff',
  android: { backgroundColor: '#ffffff' },
  ios: {
    backgroundColor: '#ffffff', contentInset: 'never',
    // Every plugin except AdMob: ads are Android-only (src/lib/ads.ts), and Google's ad SDK aborts at launch
    // on iOS when Info.plist has no GADApplicationIdentifier. Add new plugins here too, or iOS won't get them.
    includePlugins: [
      '@capacitor-community/speech-recognition', '@capacitor-firebase/authentication', '@capacitor/app',
      '@capacitor/haptics', '@capacitor/share', '@capacitor/status-bar', '@capawesome/capacitor-app-update',
    ],
  },
  // Google sign-in: native account picker; the token is passed to the Firebase web SDK
  plugins: { FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] } },
};
export default config;
