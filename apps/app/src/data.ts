import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { getRepository } from './storage/native';
import type { Observation } from './storage/repository';
import { removeObservation, setDraft, useSession } from './session';
import type { Category } from '@wanwu/shared';

export function useObservations(query = '', category?: Category, favorite = false, max?: number) {
  const revision = useSession((s) => s.revision);
  const [reload, retry] = useState(0);
  const [state, set] = useState<{ items: Observation[]; count: number; loading: boolean; error: boolean }>({ items: [], count: 0, loading: true, error: false });
  useEffect(() => {
    let active = true;
    void getRepository().then(async (db) => {
      const [items, count] = await Promise.all([db.list({ query, category, favorite, max }), db.count()]);
      if (active) set({ items, count, loading: false, error: false });
    }).catch(() => {
      if (active) set((current) => ({ ...current, loading: false, error: true }));
    });
    return () => { active = false; };
  }, [query, category, favorite, max, revision, reload]);
  return { ...state, retry: () => retry(reload + 1) };
}

export async function pickPhoto() {
  try {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: false });
    if (result.canceled) return;
    const image = result.assets[0];
    if (!image?.uri || !image.width || !image.height) throw new Error('invalid URI');
    return setDraft({ uri: image.uri, width: image.width, height: image.height, source: 'album' });
  } catch {
    Alert.alert('无法读取这张图片', '请返回相册重新选择。');
  }
}

export function confirmRemove(item: Observation) {
  Alert.alert('删除' + item.identity.name + '？', '这会删除本机图片、资料和收藏。', [
    { text: '取消', style: 'cancel' },
    { text: '删除', style: 'destructive', onPress: () => void removeObservation(item).catch(() => Alert.alert('未能删除记录', '请重试；未完成的内容不会显示为已删除。')) },
  ]);
}
