import { useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import type { ThemeMode } from './theme/tokens';

export function heroCoversStatusBar(scrollY: number, heroBottom: number) {
  return scrollY < heroBottom;
}

export function useHeroStatusBar(mode: ThemeMode) {
  const scrollY = useRef(0);
  const heroBottom = useRef(Infinity);
  const [covered, setCovered] = useState(true);

  function update(scroll: number, bottom: number) {
    const wasCovered = heroCoversStatusBar(scrollY.current, heroBottom.current);
    scrollY.current = scroll;
    heroBottom.current = bottom;
    const isCovered = heroCoversStatusBar(scroll, bottom);
    if (wasCovered !== isCovered) setCovered(isCovered);
  }

  return {
    style: covered || mode === 'dark' ? 'light' as const : 'dark' as const,
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      update(nativeEvent.contentOffset.y, heroBottom.current),
    onHeroLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      update(scrollY.current, layout.y + layout.height),
  };
}
