import { Tabs } from 'expo-router';
import { BookOpen, Camera } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layout, size, typography, useTheme } from '../../src/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, layout.tabBarBottomMinGap);
  return <Tabs screenOptions={{
    headerShown: false, tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.textMuted,
    tabBarStyle: { backgroundColor: colors.background, borderTopColor: colors.border, height: layout.tabBarContentMinHeight + bottom, paddingBottom: bottom },
    tabBarLabelStyle: typography.captionStrong, tabBarAllowFontScaling: true, tabBarLabelPosition: 'below-icon',
  }}>
    <Tabs.Screen name="index" options={{ title: '识别', tabBarIcon: ({ color }) => <Camera size={size.icon} color={color} /> }} />
    <Tabs.Screen name="atlas" options={{ title: '图鉴', tabBarIcon: ({ color }) => <BookOpen size={size.icon} color={color} /> }} />
  </Tabs>;
}
