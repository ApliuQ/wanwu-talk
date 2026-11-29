import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Linking, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions, type FlashMode } from 'expo-camera';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Image as Album, X, Zap, ZapOff } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickPhoto, useObservations } from '../src/data';
import { setDraft } from '../src/session';
import { Action, IconAction, MediaBar, Photo, Txt, row } from '../src/ui';
import { layout, radius, size, spacing, useTheme } from '../src/theme';
import { mediaUri } from '../src/media';

export default function Camera() {
  const router = useRouter();
  const focused = useIsFocused();
  const { colors } = useTheme();
  const inset = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [permission, requestPermission, refreshPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState(false);
  const [picking, setPicking] = useState(false);
  const [taking, setTaking] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('off');
  const camera = useRef<CameraView>(null);
  const { items } = useObservations('', undefined, false, 1);
  const recent = items[0];
  const visible = focused && foreground && permission?.granted && !picking && !failure;
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      setForeground(state === 'active');
      if (state === 'active') void refreshPermission();
    });
    return () => listener.remove();
  }, [refreshPermission]);
  useEffect(() => {
    if (!visible) { setReady(false); return; }
    if (ready) return;
    const timeout = setTimeout(() => setFailure(true), 6000);
    return () => clearTimeout(timeout);
  }, [ready, visible]);

  const confirm = (draftId: string) => router.push({ pathname: '/confirm', params: { draftId } });
  const album = async () => {
    if (taking || picking) return;
    setPicking(true);
    try { const draftId = await pickPhoto(); if (draftId) confirm(draftId); }
    finally { setPicking(false); }
  };
  const shoot = async () => {
    if (!ready || taking || !camera.current) return;
    setTaking(true);
    try {
      const result = await camera.current.takePictureAsync();
      if (!result?.uri) throw new Error('capture failed');
      void Haptics.selectionAsync().catch(() => undefined);
      confirm(setDraft({ uri: result.uri, width: result.width, height: result.height, source: 'camera' }));
    } catch {
      Alert.alert('拍摄失败', '取景仍在，请重拍或从相册选图。');
    } finally { setTaking(false); }
  };
  const short = height < layout.shortHeight || width > height;
  const button = <Pressable accessibilityRole="button" accessibilityLabel="拍照" accessibilityState={{ disabled: !ready || taking, busy: taking }}
    disabled={!ready || taking} onPress={() => void shoot()}
    style={{ width: size.shutterOuter, height: size.shutterOuter, borderRadius: radius.round, borderWidth: 2, borderColor: colors.onMedia, opacity: ready ? 1 : 0.55, justifyContent: 'center', alignItems: 'center' }}>
    <View style={{ width: size.shutterInner, height: size.shutterInner, borderRadius: radius.round, backgroundColor: colors.onMedia }} />
  </Pressable>;

  return <View style={{ flex: 1, backgroundColor: colors.mediaControlBackground, justifyContent: 'center' }}>
    {focused && <StatusBar style="light" />}
    {visible && <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" mode="picture" flash={flash} onCameraReady={() => setReady(true)} onMountError={() => setFailure(true)} />}
    <MediaBar><IconAction label="关闭相机" icon={X} media onPress={() => router.back()} />
      {visible && ready && <IconAction label={flash === 'off' ? '闪光灯关闭' : flash === 'auto' ? '闪光灯自动' : '闪光灯开启'}
        icon={flash === 'off' ? ZapOff : Zap} media disabled={taking} onPress={() => setFlash(flash === 'off' ? 'auto' : flash === 'auto' ? 'on' : 'off')} />}
    </MediaBar>
    {!visible && !picking && <View style={{ paddingHorizontal: spacing.xl + inset.left, gap: spacing.md }}>
      <Txt role="section" heading color={colors.onMedia}>{failure ? '相机暂不可用' : '允许使用相机'}</Txt>
      <Txt color={colors.onMedia}>{failure ? '无法启动取景。你仍可从相册选图。' : '相机仅用于拍下你想认识的事物。'}</Txt>
      {failure && <Action label="重开相机" primary onPress={() => setFailure(false)} />}
      {permission && !permission.granted && !failure && (permission.canAskAgain ?
        <Action label="允许相机" primary onPress={() => void requestPermission().catch(() => Alert.alert('无法请求相机权限'))} /> :
        <Action label="前往系统设置" primary onPress={() => void Linking.openSettings()} />)}
      <Action label="从相册选图" icon={Album} media onPress={() => void album()} />
    </View>}
    {visible && <><View pointerEvents="none" style={{ alignSelf: 'center', width: Math.min(width, height) * 0.57, aspectRatio: 1, position: 'relative' }}>
      {[0, 1, 2, 3].map((key) => <View key={key} style={{ position: 'absolute', width: 30, height: 30, borderColor: colors.onMedia,
        top: key < 2 ? 0 : undefined, bottom: key >= 2 ? 0 : undefined, left: key % 2 === 0 ? 0 : undefined, right: key % 2 ? 0 : undefined,
        borderTopWidth: key < 2 ? 2 : 0, borderBottomWidth: key >= 2 ? 2 : 0, borderLeftWidth: key % 2 === 0 ? 2 : 0, borderRightWidth: key % 2 ? 2 : 0 }} />)}
    </View>
      <View style={{ position: 'absolute', bottom: Math.max(inset.bottom, spacing.md), right: Math.max(inset.right, spacing.lg), left: short ? undefined : Math.max(inset.left, spacing.lg), alignItems: 'center', gap: spacing.md }}>
        {!short && <Txt color={colors.onMedia} style={{ backgroundColor: colors.mediaScrim }}>{ready ? '将想认识的事物放在取景框内' : '相机准备中'}</Txt>}
        <View style={short ? { gap: spacing.md, alignItems: 'center' } : [row, { justifyContent: 'space-evenly', width: '100%' }]}>
          <IconAction icon={Album} label="从相册选图" media disabled={taking} onPress={() => void album()} />
          {button}
          {recent && <Pressable accessibilityRole="button" accessibilityLabel={'最近识别：' + recent.identity.name} disabled={taking}
            onPress={() => router.push({ pathname: '/objects/[id]', params: { id: recent.id } })}>
            <Photo uri={mediaUri(recent.thumbPath)} style={{ width: size.cameraThumbnail, height: size.cameraThumbnail }} />
          </Pressable>}
        </View>
      </View>
    </>}
  </View>;
}
