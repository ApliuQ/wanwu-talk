import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { ArrowRight, Camera, Image as Album, Settings } from 'lucide-react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickPhoto, useObservations } from '../../src/data';
import { Action, IconAction, MediaBar, ObservationRow, Photo, Txt, row, useGutter } from '../../src/ui';
import { layout, spacing, useTheme } from '../../src/theme';
import { useHeroStatusBar } from '../../src/hero-status-bar';
import hero from '../../assets/hero.jpg';

export default function Home() {
  const { colors, mode } = useTheme();
  const statusBar = useHeroStatusBar(mode);
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  const router = useRouter();
  const focused = useIsFocused();
  const { items, error, loading, retry } = useObservations('', undefined, false, 1);
  const recent = items[0];
  const open = (id: string) => router.push({ pathname: '/objects/[id]', params: { id } });
  return <ScrollView style={{ backgroundColor: colors.background }} onScroll={statusBar.onScroll} scrollEventThrottle={16}>
    {focused && <StatusBar style={statusBar.style} />}
    <View onLayout={statusBar.onHeroLayout} style={{ minHeight: height * layout.homeHeroPreferredHeightRatio, justifyContent: 'flex-end', backgroundColor: colors.mediaControlBackground }}>
      <Photo asset={hero} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mediaControlBackground, opacity: 0.35 }]} />
      <MediaBar><Txt role="bodyStrong" color={colors.onMedia} style={{ backgroundColor: colors.mediaScrim }}>万物识别</Txt>
        <IconAction icon={Settings} label="设置" media onPress={() => router.push('/settings')} />
      </MediaBar>
      <View style={{ gap: spacing.sm, paddingTop: insets.top + 100, paddingBottom: spacing.md, paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right }}>
        <View style={{ paddingVertical: spacing.xs, backgroundColor: colors.mediaScrim, alignSelf: 'flex-start' }}>
          <Txt role="hero" heading color={colors.onMedia}>这是什么？</Txt>
          <Txt color={colors.onMedia}>拍照或选图，认识眼前的万物。</Txt>
        </View>
        <Action label="拍照识别" icon={Camera} primary onPress={() => router.push('/camera')} />
        <Action label="从相册选图" icon={Album} media onPress={() => {
          void pickPhoto().then((draftId) => { if (draftId) router.push({ pathname: '/confirm', params: { draftId } }); });
        }} />
      </View>
    </View>
    <View style={{ paddingHorizontal: gutter, paddingVertical: spacing.md, gap: spacing.sm }}>
      <View style={row}><Txt style={{ flex: 1 }} role="section" heading>最近识别</Txt>
        <IconAction icon={ArrowRight} label="前往图鉴" onPress={() => router.navigate('/atlas')} />
      </View>
      {loading ? <Txt color={colors.textMuted}>正在读取记录…</Txt> : error ? <><Txt>记录暂未读取</Txt><Action label="重试" onPress={retry} /></> :
        recent ? <ObservationRow item={recent} open={() => open(recent.id)} /> :
          <><Txt role="bodyStrong">还没有识别记录</Txt><Txt color={colors.textMuted}>你的发现会保存在本机图鉴。</Txt></>}
    </View>
  </ScrollView>;
}
