import type { ExpoConfig } from 'expo/config';

const identifier = 'com.apliuq.wanwutalk';
const config: ExpoConfig = {
  name: '万物识', slug: 'wanwu-talk', version: '1.0.0', scheme: 'wanwutalk',
  orientation: 'default', userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: identifier,
    supportsTablet: true,
    infoPlist: process.env.WANWU_LOCAL_IOS === '1' ? { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } } : undefined,
  },
  android: {
    package: identifier,
    blockedPermissions: ['android.permission.RECORD_AUDIO', 'android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
  },
  plugins: [
    'expo-router', 'expo-sqlite',
    ['expo-camera', { cameraPermission: '用于拍摄你想识别的植物、动物或物品。', microphonePermission: false, recordAudioAndroid: false }],
    ['expo-image-picker', { photosPermission: false, microphonePermission: false }],
  ],
};
export default config;
