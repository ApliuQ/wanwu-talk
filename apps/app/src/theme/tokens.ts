/**
 * 万物识别 — approved photographic mobile design, V1 / 2026-11-29.
 * Target: iOS + Android, React Native / Expo SDK 52+, TypeScript.
 * Copy this file to apps/app/src/theme/tokens.ts. No runtime dependencies.
 * Numbers are React Native logical units, not the 3x PNG export pixels.
 * Text styles deliberately omit fontFamily: use the native sans/CJK fallback.
 * See MASTER.md for safe-area ownership, page states and evidence semantics.
 */

export const designVersion = 'wanwu-mobile-photographic-v1' as const;
export type ThemeMode = 'light' | 'dark';
export type ThemePreference = 'system' | ThemeMode;

const light = {
  background: '#F7F9FC',
  surface: '#FFFFFF',
  surfaceSubtle: '#EAF0F6',
  text: '#111820',
  textMuted: '#536071',
  border: '#D6DFE9',
  controlBorder: '#738397',
  accent: '#2855E8',
  onAccent: '#FFFFFF',
  accentPressed: '#2147C3',
  accentSubtle: '#E8EEFF',
  onAccentSubtle: '#2147C3',
  focus: '#2855E8',
  disabledBackground: '#E5EAF1',
  disabledText: '#667487',
  success: '#176244',
  successBackground: '#E6F5ED',
  warning: '#835200',
  warningBackground: '#FFF1D6',
  danger: '#AD2B38',
  dangerBackground: '#FDEDEF',
  info: '#2249B8',
  infoBackground: '#EAF0FF',
  onMedia: '#FFFFFF',
  mediaControlBackground: '#10151D',
  mediaScrim: 'rgba(4,10,20,0.64)',
  scrim: 'rgba(5,10,18,0.56)',
  shadow: '#050A12',
  skeleton: '#EAF0F6',
  skeletonHighlight: '#D6DFE9',
  transparent: 'transparent',
} as const;

export type ColorToken = keyof typeof light;
/** Widen values, keep the exact semantic keys shared across both modes. */
export type ThemeColors = { readonly [Key in ColorToken]: string };

const dark = {
  background: '#10151D',
  surface: '#17212D',
  surfaceSubtle: '#202A36',
  text: '#F4F7FC',
  textMuted: '#B4BFCE',
  border: '#354252',
  controlBorder: '#75859A',
  accent: '#9AB5FF',
  onAccent: '#10234F',
  accentPressed: '#B4C8FF',
  accentSubtle: '#233658',
  onAccentSubtle: '#BFD0FF',
  focus: '#9AB5FF',
  disabledBackground: '#26303D',
  disabledText: '#8693A5',
  success: '#8ED9B2',
  successBackground: '#193629',
  warning: '#F0C57D',
  warningBackground: '#362A18',
  danger: '#FFB4BA',
  dangerBackground: '#3B2029',
  info: '#B9CDFF',
  infoBackground: '#20314B',
  onMedia: '#FFFFFF',
  mediaControlBackground: '#10151D',
  mediaScrim: 'rgba(4,10,20,0.64)',
  scrim: 'rgba(0,0,0,0.72)',
  shadow: '#000000',
  skeleton: '#202A36',
  skeletonHighlight: '#354252',
  transparent: 'transparent',
} as const satisfies ThemeColors;

export const colors = { light, dark } as const;

/** Only these three sizes may appear outside the page's primary display H1. */
export const bodyFontSize = {
  caption: 13,
  body: 16,
  section: 22,
} as const;

/** Display sizes are for a single primary title, never repeated card headings. */
export const displayFontSize = {
  hero: 56,
  object: 48,
  page: 44,
} as const;

export const typography = {
  caption: {
    fontSize: bodyFontSize.caption,
    lineHeight: 20,
    fontWeight: '400',
    letterSpacing: 0,
  },
  captionStrong: {
    fontSize: bodyFontSize.caption,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 0,
  },
  body: {
    fontSize: bodyFontSize.body,
    lineHeight: 27,
    fontWeight: '400',
    letterSpacing: 0,
  },
  bodyStrong: {
    fontSize: bodyFontSize.body,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: 0,
  },
  label: {
    fontSize: bodyFontSize.body,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: 0,
  },
  section: {
    fontSize: bodyFontSize.section,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: 0,
  },
  hero: {
    fontSize: displayFontSize.hero,
    lineHeight: 68,
    fontWeight: '700',
    letterSpacing: 0,
  },
  object: {
    fontSize: displayFontSize.object,
    lineHeight: 60,
    fontWeight: '700',
    letterSpacing: 0,
  },
  page: {
    fontSize: displayFontSize.page,
    lineHeight: 56,
    fontWeight: '700',
    letterSpacing: 0,
  },
} as const;

export type TypographyRole = keyof typeof typography;

export const spacing = {
  none: 0,
  hair: 2,
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  section: 48,
  display: 64,
} as const;

export const radius = {
  none: 0,
  input: 8,
  button: 10,
  sheet: 24,
  round: 999,
} as const;

export const size = {
  touchTarget: 48,
  touchGap: 8,
  buttonMinHeight: 60,
  inputMinHeight: 52,
  rowMinHeight: 56,
  iconSmall: 20,
  icon: 24,
  iconLarge: 28,
  iconStroke: 1.75,
  border: 1,
  focusRing: 2,
  selectedIndicator: 2,
  shutterOuter: 88,
  shutterInner: 72,
  recentThumbnail: 80,
  cameraThumbnail: 48,
} as const;

/** These are design constraints, not styles to spread over a View. */
export const layout = {
  referenceWidth: 430,
  referenceHeight: 932,
  compactBelowWidth: 360,
  compactGutter: 16,
  gutter: 24,
  readingMaxWidth: 600,
  atlasGap: 16,
  atlasSingleColumnFontScale: 1.4,
  shortHeight: 500,
  overlayTopGap: 12,
  pageTopGap: 24,
  controlsBottomMinGap: 16,
  readerBottomGap: 24,
  tabBarContentMinHeight: 64,
  tabBarBottomMinGap: 8,
  homeHeroPreferredHeightRatio: 0.72,
  detailHeroAspectRatio: 1.5,
  detailHeroMinHeight: 240,
  detailHeroMaxHeight: 360,
  detailHeroShortHeight: 160,
  sheetCollapsedRatio: 0.42,
  sheetExpandedRatio: 0.88,
} as const;

/** Easing tuples must be converted with the animation library's bezier API. */
export const motion = {
  duration: {
    press: 100,
    fade: 180,
    sheetEnter: 280,
    sheetExit: 200,
    photoTransition: 220,
    reducedFade: 100,
    none: 0,
  },
  easing: {
    easeOut: [0.16, 1, 0.3, 1],
    easeIn: [0.4, 0, 1, 1],
    standard: [0.2, 0, 0, 1],
  },
  reduced: {
    translate: false,
    skeletonShimmer: false,
    maxFadeDuration: 100,
  },
} as const;

/** UX feedback thresholds; none of these are service timeout/retry policy. */
export const feedback = {
  toastDuration: 4000,
  skeletonAfter: 1000,
  slowTaskAfter: 15000,
  localSearchDebounce: 200,
} as const;

/** Apply to Text by default, not to a View or StyleSheet style object. */
export const textDefaults = {
  allowFontScaling: true,
  adjustsFontSizeToFit: false,
} as const;

/** Interactions must keep their full hit region and use semantic state. */
export const interaction = {
  minimumTarget: size.touchTarget,
  minimumGap: size.touchGap,
  focusRingWidth: size.focusRing,
  focusRingGap: 2,
} as const;

export const zIndex = {
  content: 0,
  chrome: 10,
  feedback: 20,
  scrim: 40,
  sheet: 50,
  toast: 60,
} as const;

/** Choose one platform entry; add theme.colors.shadow on iOS. */
export const elevation = {
  none: {
    ios: { shadowOpacity: 0 },
    android: { elevation: 0 },
  },
  sheet: {
    ios: {
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
    },
    android: { elevation: 12 },
  },
  toast: {
    ios: {
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.16,
      shadowRadius: 12,
    },
    android: { elevation: 16 },
  },
} as const;

const shared = {
  bodyFontSize,
  displayFontSize,
  typography,
  spacing,
  radius,
  size,
  layout,
  motion,
  feedback,
  textDefaults,
  interaction,
  zIndex,
  elevation,
} as const;

export const themes = {
  light: { mode: 'light', colors: colors.light, ...shared },
  dark: { mode: 'dark', colors: colors.dark, ...shared },
} as const;

export type Theme = (typeof themes)[ThemeMode];

/** Resolve persisted system/light/dark preference in the app, not this file. */
export function getTheme(mode: ThemeMode): Theme {
  return themes[mode];
}
