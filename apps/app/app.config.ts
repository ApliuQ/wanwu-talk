import { isIPv4 } from 'node:net';
import type { ExpoConfig } from 'expo/config';

const identifier = 'com.apliuq.wanwutalk';

function localIosInfoPlist() {
  if (process.env.WANWU_LOCAL_IOS !== '1') return undefined;
  const url = URL.parse(process.env.EXPO_PUBLIC_API_BASE_URL ?? '');
  const host = url?.hostname ?? '';
  const privateIPv4 = isIPv4(host) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
  return {
    NSLocalNetworkUsageDescription: '用于连接同一局域网内的万物识调试服务。',
    NSAppTransportSecurity: {
      NSAllowsLocalNetworking: true,
      ...(url?.protocol === 'http:' && privateIPv4
        ? { NSExceptionDomains: { [host]: { NSExceptionAllowsInsecureHTTPLoads: true } } }
        : {}),
    },
  };
}

export default (): ExpoConfig => ({
  name: '万物识', slug: 'wanwu-talk', version: '1.0.0', scheme: 'wanwutalk',
  orientation: 'default', userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: process.env.IOS_BUNDLE_IDENTIFIER || identifier,
    supportsTablet: true,
    infoPlist: localIosInfoPlist(),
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
});
