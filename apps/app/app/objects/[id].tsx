import { useEffect, useState } from 'react';
import { Alert, Clipboard, Linking, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useIsFocused, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categories, type ProfileSection, type SourceSnapshot } from '@wanwu/shared';
import { correctIdentity, retryProfile, saveItem, useSession } from '../../src/session';
import { getRepository } from '../../src/storage/native';
import type { Observation } from '../../src/storage/repository';
import { mediaUri } from '../../src/media';
import { Action, Back, Favorite, MediaBar, Page, Photo, Sheet, Txt, row, useGutter } from '../../src/ui';
import { layout, spacing, useTheme } from '../../src/theme';
import { useHeroStatusBar } from '../../src/hero-status-bar';

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const focused = useIsFocused();
  const navigation = useNavigation();
  const { colors, mode } = useTheme();
  const statusBar = useHeroStatusBar(mode);
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const gutter = useGutter();
  const { item: live, uri, saveState, revision } = useSession();
  const [stored, setStored] = useState<Observation | null>();
  const [failed, setFailed] = useState(false);
  const [refresh, reload] = useState(0);
  const [popup, setPopup] = useState<'photo' | 'evidence' | SourceSnapshot | null>(null);
  const current = live?.id === id ? live : stored?.id === id ? stored : null;
  const unsaved = live?.id === id && saveState === 'error';
  useEffect(() => {
    let active = true;
    void getRepository().then((db) => db.get(id)).then((result) => {
      if (active) { setStored(result); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, refresh, revision]);
  usePreventRemove(unsaved, ({ data }) => {
    Alert.alert('离开未保存的结果？', '这条结果可能丢失，你也可以返回重试保存。', [
      { text: '继续阅读', style: 'cancel' }, { text: '离开', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });
  if (!current) return <Page title="识别详情">
    <Txt>{failed ? '记录暂未读取，现有内容未改变。' : stored === undefined ? '正在读取记录…' : '这条记录不在此设备上。'}</Txt>
    {failed ? <Action label="重试" onPress={() => reload(refresh + 1)} /> : stored !== undefined && <Action label="返回图鉴" onPress={() => router.replace('/atlas')} />}
  </Page>;
  const item = current;
  const { identity, profile } = item;
  const image = live?.id === id && saveState !== 'saved' ? uri : mediaUri(item.imagePath);
  const confidence = identity.confidenceSource === 'user_selected' ? '由你选择' : identity.confidenceLevel === 'broad' ? '仅可辨识大类' : identity.confidenceLevel === 'high' ? '较有把握' : '可能是';
  const isSource = popup && typeof popup === 'object';
  const source = isSource ? popup : null;
  const [heroMin, heroMax] = [layout.detailHeroMinHeight, layout.detailHeroMaxHeight];
  const mediaHeight = height < layout.shortHeight ? layout.detailHeroShortHeight : Math.min(heroMax, Math.max(heroMin, width / layout.detailHeroAspectRatio));
  const showStatus = (section: ProfileSection) => {
    const status = profile.sections[section];
    if (status === 'loading' || status === 'idle') return <Txt color={colors.textMuted}>{section === 'namingOrigin' ? '正在查找命名资料…' : '正在整理资料…'}</Txt>;
    if (status === 'error' || status === 'interrupted') return <>
      <Txt color={colors.textMuted}>{status === 'interrupted' ? '上次查询已中断' : section === 'namingOrigin' ? '命名资料暂未加载' : '此区资料暂未加载'}</Txt>
      <Action label={status === 'interrupted' ? '继续查询' : '重试'} onPress={() => void retryProfile(item, section)} />
    </>;
    if (status === 'unavailable') return <Txt color={colors.textMuted}>{section === 'namingOrigin' ? '暂无可靠命名资料' : '暂无可靠资料'}</Txt>;
    return null;
  };
  return <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: inset.bottom + layout.readerBottomGap }}
    onScroll={statusBar.onScroll} scrollEventThrottle={16}>
    {focused && <StatusBar style={statusBar.style} />}
    <Pressable accessibilityRole="button" accessibilityLabel="查看完整原图" onPress={() => setPopup('photo')} onLayout={statusBar.onHeroLayout}>
      <Photo uri={image} style={{ height: mediaHeight }} />
    </Pressable>
    <MediaBar><Back media /><Favorite item={item} media /></MediaBar>
    <View style={{ width: '100%', maxWidth: layout.readingMaxWidth, alignSelf: 'center', paddingLeft: inset.left + gutter, paddingRight: inset.right + gutter, gap: spacing.lg, paddingTop: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <Txt role="object" heading>{identity.name}</Txt>
        {identity.scientificName && <Txt color={colors.textMuted}>{identity.scientificName}</Txt>}
        <View style={[row, { flexWrap: 'wrap', justifyContent: 'space-between' }]}>
          <Txt role="caption" color={colors.textMuted}>{identity.categoryPath.length ? identity.categoryPath.join(' · ') : categories[identity.category]}</Txt>
          <Pressable accessibilityRole="button" onPress={() => setPopup('evidence')} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Txt role="captionStrong" color={colors.accent}>{confidence} · 查看依据</Txt>
          </Pressable>
        </View>
        {unsaved && <><Txt color={colors.danger}>已识别，未能保存到图鉴</Txt><Action label="重试保存" onPress={() => void saveItem()} /></>}
        {live?.id === id && saveState === 'saving' && <Txt role="caption">正在保存到本机…</Txt>}
        {profile.summary && <Txt>{profile.summary}</Txt>}
        {showStatus('summary')}
      </View>
      <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md, gap: spacing.sm }}>
        <Txt role="section" heading>命名来源</Txt>
        {profile.namingOrigin && <>
          <Txt role="bodyStrong">{identity.scientificName ? '中文名' : '名称释义'}</Txt>
          <Txt>{profile.namingOrigin.chineseOrigin ?? '该项暂无可靠资料'}</Txt>
          {(identity.scientificName || profile.namingOrigin.scientificOrigin) && <>
            <Txt role="bodyStrong">学名</Txt><Txt>{profile.namingOrigin.scientificOrigin ?? '该项暂无可靠资料'}</Txt>
          </>}
          {profile.namingOrigin.certainty === 'folklore' && <Txt role="caption" color={colors.textMuted}>以上是流传的说法，并非已确定的命名史。</Txt>}
          {profile.namingOrigin.sources.map((entry, index) => <Pressable key={entry.url + entry.claim} accessibilityRole="link" accessibilityLabel={'查看来源 ' + (index + 1) + '，' + entry.institution}
            onPress={() => setPopup(entry)} style={{ minHeight: 48, justifyContent: 'center' }}>
            <Txt role="captionStrong" color={colors.accent}>[{index + 1}] {entry.institution}：{entry.claim}</Txt>
          </Pressable>)}
        </>}
        {showStatus('namingOrigin')}
      </View>
      <View style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.md, gap: spacing.sm }}>
        <Txt role="section" heading>观察要点</Txt>
        {profile.traits.map((trait) => <View key={trait.label}><Txt role="bodyStrong">{trait.label}</Txt><Txt>{trait.value}</Txt></View>)}
        {showStatus('traits')}
        {profile.extraNote && <Txt>{profile.extraNote}</Txt>}
        {profile.safetyNotice && <Txt color={colors.warning}>{profile.safetyNotice}</Txt>}
      </View>
    </View>
    <Sheet title={popup === 'photo' ? '原图' : popup === 'evidence' ? '识别依据' : '来源快照'} visible={popup !== null} onClose={() => setPopup(null)}>
      {popup === 'photo' && <Photo uri={image} fit="contain" style={{ height: height * 0.5 }} label={identity.name + '的照片'} />}
      {popup === 'evidence' && <>
        <Txt>{confidence}。这是根据照片作出的推断。</Txt>
        {identity.evidence.map((fact) => <Txt key={fact}>{fact}</Txt>)}
        {!!identity.confusableWith.length && <Txt>可能混淆：{identity.confusableWith.join('、')}</Txt>}
        {item.candidates.filter((candidate) => candidate.name !== identity.name).map((candidate) => <View key={candidate.name}>
          <Action label={'更正为' + candidate.name} onPress={() => {
            void correctIdentity(item, candidate).then(() => setPopup(null)).catch(() => Alert.alert('身份未更新', '请先保存，或稍后重试。'));
          }} /><Txt color={colors.textMuted}>{candidate.distinguishingPoint}</Txt>
        </View>)}
      </>}
      {source && <>
        <Txt role="bodyStrong">{source.institution} · {source.title}</Txt><Txt>对应说明：{source.claim}</Txt>
        {source.uncertainty && <Txt>{source.uncertainty}</Txt>}
        <Txt role="caption">{source.checkedAt ? '核对时间：' + source.checkedAt.slice(0, 10) : '未记录核对时间，请打开出处核对。'}</Txt>
        <Txt role="caption">{source.url}</Txt>
        <Action label="在浏览器打开出处" primary onPress={() => {
          const open = () => void Linking.openURL(source.url).catch(() => Alert.alert('无法打开出处', '来源快照仍保存在本机。可复制网址后重试。'));
          if (source.url.startsWith('http:')) Alert.alert('非加密网页', '将在系统浏览器打开 HTTP 网址。', [{ text: '取消', style: 'cancel' }, { text: '继续', onPress: open }]);
          else open();
        }} />
        <Action label="复制出处网址" onPress={() => { Clipboard.setString(source.url); Alert.alert('已复制出处网址'); }} />
      </>}
    </Sheet>
  </ScrollView>;
}
