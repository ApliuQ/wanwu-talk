import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { limits } from '@wanwu/shared';

export type Draft = { id: string; uri: string; width: number; height: number; source: 'camera' | 'album' };
const directory = 'wanwu-images/';
export const mediaUri = (path: string) => FileSystem.documentDirectory + path;
export const pathsFor = (id: string) => ({ imagePath: directory + id + '.jpg', thumbPath: directory + id + '_thumb.jpg' });

export async function prepare(draft: Draft) {
  const edge = Math.max(draft.width, draft.height);
  if (!edge) throw new Error('无法读取这张图片，请重新选择。');
  const context = ImageManipulator.manipulate(draft.uri);
  try {
    if (edge > limits.maxImageEdgePx) context.resize(draft.width >= draft.height ? { width: limits.maxImageEdgePx } : { height: limits.maxImageEdgePx });
    const image = await context.renderAsync();
    try {
      const output = await image.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
      const info = await FileSystem.getInfoAsync(output.uri);
      if (!info.exists || info.size > limits.maxImageBytes) throw new Error('图片体积超过 5 MB，请换一张图片。');
      return output.uri;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export async function persistImage(uri: string, id: string) {
  const { imagePath, thumbPath } = pathsFor(id);
  await FileSystem.makeDirectoryAsync(mediaUri(directory), { intermediates: true });
  const context = ImageManipulator.manipulate(uri);
  try {
    context.resize({ width: 360 });
    const image = await context.renderAsync();
    try {
      const thumbnail = await image.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
      await FileSystem.copyAsync({ from: uri, to: mediaUri(imagePath) });
      await FileSystem.copyAsync({ from: thumbnail.uri, to: mediaUri(thumbPath) });
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export async function removeImages(item: { imagePath: string; thumbPath: string }) {
  await Promise.all([item.imagePath, item.thumbPath].map((path) => FileSystem.deleteAsync(mediaUri(path), { idempotent: true })));
}

export async function clearImages() {
  await FileSystem.deleteAsync(mediaUri(directory), { idempotent: true });
}
export async function clearCache() {
  if (!FileSystem.cacheDirectory) return;
  const root = FileSystem.cacheDirectory;
  const names = await FileSystem.readDirectoryAsync(root);
  await Promise.all(names.map((name) => FileSystem.deleteAsync(root + name, { idempotent: true })));
}
export async function imageBytes() {
  const root = mediaUri(directory);
  const info = await FileSystem.getInfoAsync(root);
  if (!info.exists) return 0;
  const names = await FileSystem.readDirectoryAsync(root);
  const sizes = await Promise.all(names.map((name) => FileSystem.getInfoAsync(root + name)));
  return sizes.reduce((sum, file) => sum + (file.exists ? file.size : 0), 0);
}
