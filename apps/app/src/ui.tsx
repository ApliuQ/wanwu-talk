import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, ImageOff, Star, X, type LucideIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout, radius, size, spacing, typography, useTheme, type TypographyRole } from './theme';
import { mediaUri } from './media';
import { toggleFavorite, useSession } from './session';
import type { Observation } from './storage/repository';
import { Alert } from 'react-native';

export const useGutter = () => useWindowDimensions().width < layout.compactBelowWidth ? layout.compactGutter : layout.gutter;

export function Txt({ children, role = 'body', color, style, heading, lines }: {
  children: ReactNode; role?: TypographyRole; color?: string; style?: StyleProp<TextStyle>; heading?: boolean; lines?: number;
}) {
  const { colors } = useTheme();
  return <Text accessibilityRole={heading ? 'header' : undefined} allowFontScaling numberOfLines={lines} style={[typography[role], { color: color ?? colors.text }, style]}>{children}</Text>;
}

export function Action({ label, onPress, icon: Icon, primary, media, disabled, busy, danger }: {
  label: string; onPress: () => void; icon?: LucideIcon; primary?: boolean; media?: boolean; disabled?: boolean; busy?: boolean; danger?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, focus] = useState(false);
  const color = disabled && !busy ? colors.disabledText : primary ? colors.onAccent : media ? colors.onMedia : danger ? colors.danger : colors.accent;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled, busy }} disabled={disabled}
    onPress={onPress} onFocus={() => focus(true)} onBlur={() => focus(false)}
    style={({ pressed }) => [styles.action, { borderColor: focused ? colors.focus : 'transparent',
      backgroundColor: disabled && !busy ? colors.disabledBackground : primary ? pressed ? colors.accentPressed : colors.accent : media ? colors.mediaScrim : pressed ? colors.surfaceSubtle : 'transparent' }]}>
    {Icon && <Icon size={size.iconSmall} color={color} strokeWidth={size.iconStroke} />}
    <Txt role="label" color={color} style={{ textAlign: 'center', flexShrink: 1 }}>{label}</Txt>
  </Pressable>;
}

export function IconAction({ label, icon: Icon, onPress, media, selected, disabled }: {
  label: string; icon: LucideIcon; onPress: () => void; media?: boolean; selected?: boolean; disabled?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, focus] = useState(false);
  const color = media ? colors.onMedia : selected ? colors.accent : colors.text;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected, disabled }} onPress={onPress} disabled={disabled}
    onFocus={() => focus(true)} onBlur={() => focus(false)}
    style={({ pressed }) => [styles.icon, { opacity: disabled ? 0.55 : 1,
      borderColor: focused ? media ? colors.onMedia : colors.focus : 'transparent',
      backgroundColor: media ? colors.mediaControlBackground : pressed ? colors.surfaceSubtle : 'transparent' }]}>
    <Icon size={size.icon} color={color} strokeWidth={size.iconStroke} fill={selected && Icon === Star ? color : 'none'} />
  </Pressable>;
}

export function Favorite({ item, media }: { item: Observation; media?: boolean }) {
  const busy = useSession((s) => s.savingFavorite);
  return <IconAction icon={Star} label={(item.favorite ? '取消收藏' : '收藏') + item.identity.name}
    selected={item.favorite} media={media} disabled={busy}
    onPress={() => { void toggleFavorite(item).then(() => Haptics.selectionAsync().catch(() => undefined)).catch(() => Alert.alert('收藏未更新', '原收藏状态已保留，请重试。')); }} />;
}

export function Photo({ uri, asset, fit = 'cover', style, label }: {
  uri?: string | null; asset?: number; fit?: 'contain' | 'cover'; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const { colors } = useTheme();
  const [failed, fail] = useState(false);
  useEffect(() => fail(false), [uri, asset]);
  return <View style={[styles.photo, { backgroundColor: colors.surfaceSubtle }, style]}>
    {failed || (!uri && !asset) ? <ImageOff color={colors.textMuted} size={28} accessible={false} /> :
      <Image source={uri ? { uri } : asset} contentFit={fit} style={StyleSheet.absoluteFill} onError={() => fail(true)}
        accessible={Boolean(label)} accessibilityLabel={label} />}
  </View>;
}

export function Back({ media, onPress }: { media?: boolean; onPress?: () => void }) {
  const router = useRouter();
  return <IconAction icon={ArrowLeft} label="返回" media={media} onPress={onPress ?? (() => { if (router.canGoBack()) router.back(); else router.replace('/atlas'); })} />;
}

export function MediaBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  return <View style={[styles.bar, { top: insets.top + layout.overlayTopGap, left: insets.left + gutter, right: insets.right + gutter }]}>{children}</View>;
}

export function Page({ children, title, close }: { children: ReactNode; title: string; close?: () => void }) {
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  const { colors } = useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + spacing.xs }}>
    <View style={[styles.row, { marginHorizontal: gutter, marginBottom: spacing.xs }]}>
      <Back onPress={close} /><Txt role="section" heading style={{ flex: 1 }}>{title}</Txt>
    </View>
    <ScrollView contentContainerStyle={{ width: '100%', maxWidth: layout.readingMaxWidth, alignSelf: 'center',
      paddingLeft: gutter + insets.left, paddingRight: gutter + insets.right, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }}>
      {children}
    </ScrollView>
  </View>;
}

export function Sheet({ title, visible, onClose, children }: { title: string; visible: boolean; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const dimensions = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [expanded, expand] = useState(false);
  const heading = useRef<View>(null);
  const gesture = useRef(0);
  const isLarge = dimensions.height < layout.shortHeight || dimensions.fontScale >= layout.atlasSingleColumnFontScale;
  useEffect(() => { if (!visible) expand(false); }, [visible]);

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onShow={() => {
    const node = findNodeHandle(heading.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }}>
    <View style={[styles.modal, { backgroundColor: colors.scrim }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} />
      <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: Math.max(spacing.md, insets.bottom),
        maxHeight: dimensions.height * (expanded || isLarge ? layout.sheetExpandedRatio : 0.66) }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={expanded ? '收起抽屉' : '展开抽屉'} accessibilityState={{ expanded }} onPress={() => expand(!expanded)}
          onTouchStart={(event) => { gesture.current = event.nativeEvent.pageY; }} onTouchEnd={(event) => {
            const offset = event.nativeEvent.pageY - gesture.current;
            if (offset < -36) expand(true);
            if (offset > 36) { if (expanded) expand(false); else onClose(); }
          }} style={[styles.grabber, { paddingHorizontal: spacing.xl }]}>
          <View style={{ backgroundColor: colors.controlBorder, width: 36, height: 4, borderRadius: radius.round }} />
        </Pressable>
        <View style={[styles.row, { paddingHorizontal: spacing.xl }]}>
          <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title} style={{ flex: 1 }}><Txt role="section">{title}</Txt></View>
          <IconAction icon={X} label="关闭" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.md, gap: spacing.sm }}>
          {children}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

export const summaryFor = (item: Observation) => item.profile.summary ?? item.profile.namingOrigin?.chineseOrigin ?? '简介待补充';

export function ObservationRow({ item, open, onLongPress }: { item: Observation; open: () => void; onLongPress?: () => void }) {
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" onPress={open} onLongPress={onLongPress} style={[styles.row, { flex: 1 }]}>
      <Photo uri={mediaUri(item.thumbPath)} style={{ width: size.recentThumbnail, height: size.recentThumbnail }} />
      <View style={{ flex: 1 }}>
        <Txt role="section">{item.identity.name}</Txt><Txt lines={2}>{summaryFor(item)}</Txt>
      </View>
    </Pressable>
    <Favorite item={item} />
  </View>;
}

export const row = { flexDirection: 'row', alignItems: 'center', gap: spacing.xs } as const;
const styles = StyleSheet.create({
  action: { minHeight: size.buttonMinHeight, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', paddingVertical: spacing.xs, paddingHorizontal: spacing.md, gap: spacing.sm, borderRadius: radius.button, borderWidth: size.focusRing },
  icon: { minWidth: size.touchTarget, minHeight: size.touchTarget, justifyContent: 'center', alignItems: 'center', borderRadius: radius.round, borderWidth: size.focusRing },
  row, bar: { position: 'absolute', zIndex: 10, ...row, justifyContent: 'space-between' },
  photo: { overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  modal: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet },
  grabber: { alignSelf: 'center', minHeight: size.touchTarget, justifyContent: 'center', alignItems: 'center', marginBottom: -spacing.sm },
});
