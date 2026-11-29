import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import { getTheme, type ThemePreference } from './theme/tokens';
import { getRepository } from './storage/native';

export * from './theme/tokens';
export const useSettings = create<{ preference: ThemePreference }>(() => ({ preference: 'system' }));
export function useTheme() {
  const preference = useSettings((settings) => settings.preference);
  const system = useColorScheme();
  return getTheme(preference === 'system' ? system === 'dark' ? 'dark' : 'light' : preference);
}

export async function readTheme() {
  const preference = await (await getRepository()).getSetting('theme');
  if (preference === 'light' || preference === 'dark' || preference === 'system') useSettings.setState({ preference });
}

export async function setTheme(preference: ThemePreference) {
  await (await getRepository()).setSetting('theme', preference);
  useSettings.setState({ preference });
}
