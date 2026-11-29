import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { Search, Settings, Star, X } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categories, type Category } from '@wanwu/shared';
import { confirmRemove, useObservations } from '../../src/data';
import { Action, Favorite, IconAction, Photo, Txt, row, summaryFor, useGutter } from '../../src/ui';
import { feedback, layout, radius, size, spacing, typography, useTheme } from '../../src/theme';
import { mediaUri } from '../../src/media';
import type { Observation } from '../../src/storage/repository';

export default function Atlas() {
  const { colors } = useTheme();
  const inset = useSafeAreaInsets();
  const { width, height, fontScale } = useWindowDimensions();
  const gutter = useGutter();
  const router = useRouter();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>();
  const [favorite, setFavorite] = useState(false);
  const { items, count, loading, error, retry } = useObservations(query, category, favorite);
  const single = width < layout.compactBelowWidth || height < layout.shortHeight || fontScale >= layout.atlasSingleColumnFontScale;
  useEffect(() => {
    if (!text) { setQuery(''); return; }
    const id = setTimeout(() => setQuery(text), feedback.localSearchDebounce);
    return () => clearTimeout(id);
  }, [text]);
  const filters: [Category | undefined, string][] = [[undefined, '全部'], ...Object.entries(categories) as [Category, string][]];
  const groups: Observation[][] = items.length ? [[items[0]]] : [];
  for (let index = 1; index < items.length; index += single ? 1 : 2) groups.push(items.slice(index, index + (single ? 1 : 2)));

  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList
      data={error ? [] : groups} keyExtractor={(group) => group[0].id} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: inset.top + layout.pageTopGap, paddingBottom: spacing.xl, paddingLeft: inset.left + gutter, paddingRight: inset.right + gutter }}
      ListHeaderComponent={<View style={{ gap: spacing.sm, marginBottom: spacing.lg }}>
        <View style={row}><Txt role="page" heading style={{ flex: 1 }}>万物图鉴</Txt><IconAction icon={Settings} label="设置" onPress={() => router.push('/settings')} /></View>
        {!error && !loading && <Txt role="caption" color={colors.textMuted}>此设备已记录 {count} 项</Txt>}
        <View style={[row, { backgroundColor: colors.surfaceSubtle, borderColor: colors.controlBorder, borderWidth: 1, borderRadius: radius.input, paddingHorizontal: spacing.sm, minHeight: size.inputMinHeight }]}>
          <Search size={size.iconSmall} color={colors.textMuted} />
          <TextInput accessibilityLabel="搜索图鉴" placeholder="搜索名称、别名或学名" placeholderTextColor={colors.textMuted}
            value={text} onChangeText={setText} returnKeyType="search" style={[typography.body, { flex: 1, color: colors.text }]} />
          {text !== '' && <IconAction icon={X} label="清空搜索" onPress={() => setText('')} />}
        </View>
        <View style={row}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: spacing.md }}>
            {filters.map(([key, label]) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: key === category }}
              style={{ minHeight: size.touchTarget, minWidth: size.touchTarget, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: key === category ? colors.accent : colors.transparent }}
              onPress={() => setCategory(key)}>
              <Txt role="captionStrong" color={key === category ? colors.accent : colors.textMuted}>{label}</Txt>
            </Pressable>)}
          </ScrollView>
          <IconAction label={favorite ? '显示所有收藏状态' : '仅看收藏'} icon={Star} selected={favorite} onPress={() => setFavorite(!favorite)} />
        </View>
      </View>}
      ListEmptyComponent={loading ? <Txt>正在读取图鉴…</Txt> : error ? <><Txt>图鉴暂未读取，已存记录未更改。</Txt><Action label="重试" onPress={retry} /></> :
        query ? <><Txt>没有找到相关记录</Txt><Action label="清空搜索" onPress={() => setText('')} /></> :
          category || favorite ? <><Txt>当前条件下没有记录</Txt><Action label="查看全部" onPress={() => { setCategory(undefined); setFavorite(false); }} /></> :
            <><Txt role="section">把第一次发现留在这里</Txt><Action label="去识别" primary onPress={() => router.navigate('/')} /></>}
      renderItem={({ item: group, index }) => <View style={{ flexDirection: 'row', gap: layout.atlasGap, marginBottom: spacing.lg }}>
        {group.map((item) => <View key={item.id} style={{ flex: 1 }}>
          <Pressable accessibilityRole="button" onLongPress={() => confirmRemove(item)}
            onPress={() => router.push({ pathname: '/objects/[id]', params: { id: item.id } })}>
            <Photo uri={mediaUri(item.thumbPath)} style={{ aspectRatio: index === 0 ? 1.6 : 1.12 }} />
            <Txt role="section" style={{ marginTop: spacing.xs }}>{item.identity.name}</Txt><Txt lines={2} color={colors.textMuted}>{summaryFor(item)}</Txt>
          </Pressable>
          <View style={{ alignItems: 'flex-end' }}><Favorite item={item} /></View>
        </View>)}
        {index !== 0 && !single && group.length === 1 && <View style={{ flex: 1 }} />}
      </View>}
    />
  </View>;
}
