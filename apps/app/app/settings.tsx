import { useCallback, useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, View } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useObservations, confirmRemove } from '../src/data';
import { useSettings, setTheme, size, spacing, useTheme, type ThemePreference } from '../src/theme';
import { Action, ObservationRow, Page, Txt } from '../src/ui';
import { clearCache, clearImages, imageBytes } from '../src/media';
import { getRepository } from '../src/storage/native';
import { changed, useSession } from '../src/session';

const choices: [ThemePreference, string][] = [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']];
const privacy = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL;

export default function Settings() {
  const { privacy: justPrivacy } = useLocalSearchParams<{ privacy?: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const preference = useSettings((s) => s.preference);
  const revision = useSession((s) => s.revision);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [storage, setStorage] = useState<number>();
  const [permission, , refreshPermission] = useCameraPermissions();
  const { count, items, loading, error, retry } = useObservations('', undefined, false, manage ? undefined : 0);
  const refreshBytes = useCallback(() => { void imageBytes().then(setStorage).catch(() => setStorage(undefined)); }, []);
  useEffect(refreshBytes, [refreshBytes, revision]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void refreshPermission(); });
    return () => subscription.remove();
  }, [refreshPermission]);

  function operation(run: () => Promise<void>, success: string, failure: string) {
    if (busy) return;
    setBusy(true);
    void run().then(() => Alert.alert(success)).catch(() => Alert.alert(failure, '部分内容可能未能清理。请查看当前记录与占用后重试。')).finally(() => {
      setBusy(false); changed(); refreshBytes();
    });
  }
  function privacyDetails() {
    return <>
      <Txt role="section" heading>权限与隐私</Txt>
      <Txt>仅选择单张图片；选择后不会自动上传。点击识别才向服务发送图片。代理不留存照片或识别内容，照片、图鉴和设置保存在设备。</Txt>
      <Txt>识别需第三方模型处理图片。删除本机记录不会删除服务方可能依其政策处理的数据。卸载或清除应用数据可能会丢失整个图鉴。</Txt>
      {privacy && <Action label="打开隐私政策" onPress={() => void Linking.openURL(privacy).catch(() => Alert.alert('无法打开隐私政策'))} />}
    </>;
  }
  if (justPrivacy) return <Page title="隐私与图片说明">{privacyDetails()}</Page>;
  if (manage) return <Page title="管理记录" close={() => setManage(false)}>
    {error ? <><Txt>记录暂未读取</Txt><Action label="重试" onPress={retry} /></> : loading ? <Txt>正在读取…</Txt> : !items.length ? <Txt>本机没有识别记录。</Txt> :
      items.map((item) => <View key={item.id} style={{ gap: spacing.xs, borderBottomWidth: 1, borderColor: colors.border }}>
        <ObservationRow item={item} open={() => router.push({ pathname: '/objects/[id]', params: { id: item.id } })} />
        <Action label={'删除' + item.identity.name} danger onPress={() => confirmRemove(item)} />
      </View>)}
  </Page>;

  return <Page title="设置">
    <Txt role="section" heading>外观</Txt>
    {choices.map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: preference === value }}
      onPress={() => void setTheme(value).catch(() => Alert.alert('未能保存外观设置'))}
      style={{ minHeight: size.rowMinHeight, justifyContent: 'center', borderBottomWidth: 1, borderColor: colors.border }}>
      <Txt color={preference === value ? colors.accent : colors.text}>{label}{preference === value ? '  ✓' : ''}</Txt>
    </Pressable>)}
    <Txt role="section" heading>本地数据</Txt>
    <Txt>{loading || error ? '记录数暂不可用' : count + ' 项记录'} · {storage === undefined ? '空间暂不可用' : (storage / 1024 / 1024).toFixed(2) + ' MB 图片'}</Txt>
    <Action label="管理记录" onPress={() => setManage(true)} />
    <Action label="清理缓存" disabled={busy} onPress={() => Alert.alert('清理缓存？', '仅清理临时拍照和图片处理缓存，不会删除图鉴与收藏。', [
      { text: '取消', style: 'cancel' }, { text: '清理缓存', onPress: () => operation(clearCache, '已清理缓存', '缓存未全部清理') },
    ])} />
    <Action label="清空本地图鉴" danger disabled={busy || error || loading} onPress={() => Alert.alert('清空本地图鉴？', '将永久删除这台设备的 ' + count + ' 项记录（含收藏）、图片和资料。', [
      { text: '取消', style: 'cancel' }, { text: '清空全部', style: 'destructive', onPress: () => operation(async () => {
        const db = await getRepository();
        await clearImages();
        await db.clear();
        useSession.setState({ item: null, uri: null });
      }, '已清空图鉴', '未能清空图鉴') },
    ])} />
    <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
      {privacyDetails()}
      <Txt>相机权限：{permission?.granted ? '已授权' : '未授权'}</Txt>
      <Action label="前往系统设置" onPress={() => void Linking.openSettings().catch(() => Alert.alert('无法打开系统设置'))} />
    </View>
    <View style={{ gap: spacing.sm, borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md }}>
      <Txt role="section" heading>关于</Txt><Txt>万物识 · 1.0.0</Txt>
      <Txt>应用使用 React Native、Expo、Hono 等开源组件。</Txt>
      <Action label="查看项目与开源组件" onPress={() => void Linking.openURL('https://github.com/ApliuQ/wanwu-talk').catch(() => Alert.alert('无法打开项目网页'))} />
    </View>
  </Page>;
}
