import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Back, Action, MediaBar, Photo, Sheet, Txt, useGutter } from '../src/ui';
import { acceptCandidate, cancelIdentify, runIdentify, useSession } from '../src/session';
import { getRepository } from '../src/storage/native';
import { pickPhoto } from '../src/data';
import { feedback, spacing, useTheme } from '../src/theme';

export default function Confirm() {
  const { draftId } = useLocalSearchParams<{ draftId: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const session = useSession();
  const { colors } = useTheme();
  const gutter = useGutter();
  const insets = useSafeAreaInsets();
  const [slow, setSlow] = useState(false);
  const [preview, setPreview] = useState(false);
  const processing = ['preparing', 'identifying', 'resolving'].includes(session.phase);
  const choice = session.phase === 'choice';
  const show = processing || choice;

  function stop() {
    if (session.phase === 'identifying' || session.phase === 'resolving') {
      Alert.alert('取消本次识别？', '照片仍会保留，你可以稍后重试。', [
        { text: '继续识别', style: 'cancel' }, { text: '取消识别', style: 'destructive', onPress: () => cancelIdentify() },
      ]);
    } else cancelIdentify();
  }
  usePreventRemove(show, stop);
  useEffect(() => {
    if (session.phase !== 'accepted' || session.item?.id !== draftId) return;
    router.dismissAll();
    router.push({ pathname: '/objects/[id]', params: { id: draftId } });
  }, [session.phase, session.item?.id, draftId, router]);
  useEffect(() => {
    if (!processing) { setSlow(false); return; }
    const timer = setTimeout(() => setSlow(true), feedback.slowTaskAfter);
    return () => clearTimeout(timer);
  }, [processing]);

  async function start() {
    try {
      const db = await getRepository();
      if (await db.getSetting('seen_upload_notice')) { void runIdentify(); return; }
      Alert.alert('联网上传说明', '确认识别后，这张照片会发送至识别服务处理。图鉴保存在本机；服务代理不会保存上传的照片。', [
        { text: '先不识别', style: 'cancel' }, { text: '同意并识别', onPress: () => {
          void db.setSetting('seen_upload_notice', '1').catch(() => undefined).then(() => runIdentify());
        } },
      ]);
    } catch { Alert.alert('本地设置暂不可用', '照片已保留，请稍后重试。'); }
  }

  const draft = session.draft?.id === draftId ? session.draft : null;
  const switchPhoto = () => {
    if (draft?.source === 'camera') { router.back(); return; }
    void pickPhoto().then((id) => { if (id) router.setParams({ draftId: id }); });
  };
  return <View style={{ flex: 1, backgroundColor: colors.mediaControlBackground }}>
    {focused && <StatusBar style="light" />}
    <MediaBar><Back media /></MediaBar>
    {draft ? <>
      <View style={{ flex: 1, paddingTop: insets.top + 60 }}>
        <Action label={preview ? '退出大图查看' : '查看完整图片'} media onPress={() => setPreview(!preview)} />
        <Photo uri={draft.uri} fit="contain" style={{ flex: 1, backgroundColor: colors.mediaControlBackground }} label="待识别照片" />
      </View>
      {!preview && <View style={{ paddingLeft: insets.left + gutter, paddingRight: insets.right + gutter, paddingBottom: Math.max(insets.bottom, spacing.md), gap: spacing.xs }}>
        <Txt role="caption" color={colors.onMedia}>识别需要联网，图片将发送至识别服务。</Txt>
        <Action label="隐私与图片说明" media onPress={() => router.push({ pathname: '/settings', params: { privacy: '1' } })} />
        {session.message !== '' && <Txt color={colors.onMedia}>{session.message}</Txt>}
        {session.phase !== 'unrecognized' && <Action label={session.phase === 'error' ? '重试识别' : '识别这张图'} primary disabled={processing || (session.phase === 'error' && !session.canRetry)} busy={processing} onPress={() => void start()} />}
        <Action label={draft.source === 'camera' ? '重拍' : '换图'} media onPress={switchPhoto} />
      </View>}
    </> : <View style={{ margin: gutter, flex: 1, justifyContent: 'center' }}><Txt color={colors.onMedia}>这张待识别照片已不可用，请重新选择。</Txt><Action label="重新选图" media onPress={switchPhoto} /></View>}
    <Sheet visible={show} onClose={stop} title={choice ? '确认识别对象' : '正在识别'}>
      {choice ? <>
        <Txt>还不确定是哪一个。请对照照片与区分特征。</Txt>
        {session.options.map((item) => <View key={item.name} style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.xs }}>
          <Action label={item.name} onPress={() => acceptCandidate(item)} /><Txt color={colors.textMuted}>{item.distinguishingPoint}</Txt>
        </View>)}
        <Action label="返回并换图" onPress={() => cancelIdentify()} />
      </> : <>
        <Txt color={colors.textMuted}>{session.phase === 'preparing' ? '准备图片' : '✓ 准备图片'}</Txt>
        <Txt>{session.phase === 'resolving' ? '整理简介与命名来源' : '识别物体'}</Txt>
        <ActivityIndicator color={colors.accent} />
        {slow && <Txt>识别比平时久一些，你可以继续等待或取消。</Txt>}
        <Action label="取消识别" onPress={stop} />
      </>}
    </Sheet>
  </View>;
}
