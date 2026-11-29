import { create } from 'zustand';
import { randomUUID } from 'expo-crypto';
import { ServiceError, identify, fetchProfile } from './api';
import { pathsFor, prepare, persistImage, removeImages, type Draft } from './media';
import { getRepository } from './storage/native';
import { emptyProfile, type Observation } from './storage/repository';
import type { Candidate, Identity, ObjectProfile, ProfileSection } from '@wanwu/shared';

type Phase = 'idle' | 'preparing' | 'identifying' | 'resolving' | 'choice' | 'unrecognized' | 'error' | 'accepted';
type SaveState = 'saving' | 'saved' | 'error';
type Session = {
  draft: Draft | null; phase: Phase; message: string; canRetry: boolean; options: Candidate[];
  item: Observation | null; uri: string | null; saveState: SaveState; savingFavorite: boolean; revision: number;
};
export const useSession = create<Session>(() => ({
  draft: null, phase: 'idle', message: '', canRetry: true, options: [],
  item: null, uri: null, saveState: 'saved', savingFavorite: false, revision: 0,
}));
const state = useSession.getState;
const set = useSession.setState;
let task: { id: string; draftId: string; abort: AbortController } | undefined;
let activeProfile: { id: string; version: number; abort: AbortController; section?: ProfileSection } | undefined;
let choice: { identity: Identity; candidates: Candidate[] } | undefined;
let prepared: string | undefined;
let savePending: Promise<void> | undefined;
export const changed = () => set(({ revision }) => ({ revision: revision + 1 }));

export function setDraft(input: Omit<Draft, 'id'>) {
  cancelIdentify();
  const draft = { ...input, id: randomUUID() };
  set({ draft, phase: 'idle', message: '' });
  return draft.id;
}
export function cancelIdentify(interrupted = false) {
  task?.abort.abort();
  task = undefined;
  choice = undefined;
  prepared = undefined;
  set({ phase: interrupted ? 'error' : 'idle', message: interrupted ? '识别已中断，照片仍在。你可以继续识别。' : '', canRetry: true, options: [] });
}

const errorMessage = (error: unknown, fallback: string) => error instanceof ServiceError ? error.message : fallback;

export async function runIdentify() {
  const draft = state().draft;
  if (!draft || task) return;
  const current = { id: randomUUID(), draftId: draft.id, abort: new AbortController() };
  task = current;
  choice = undefined;
  prepared = undefined;
  const valid = () => task === current && state().draft?.id === current.draftId;
  let accepted = false;
  let profileReceived = false;
  let finished = false;
  set({ phase: 'preparing', message: '', canRetry: true, options: [] });
  try {
    let uri: string;
    try { uri = await prepare(draft); }
    catch { if (valid()) set({ phase: 'error', message: '无法准备这张图片，请更换图片或重试。' }); return; }
    if (!valid()) return;
    prepared = uri;
    set({ phase: 'identifying' });
    await identify(uri, current.id, current.abort.signal, (event) => {
      if (!valid()) return;
      switch (event.event) {
        case 'identity': {
          const result = event.data;
          if (result.status === 'unrecognized') {
            set({ phase: 'unrecognized', message: '暂未识别出对象，请换个角度或靠近一点。' });
          } else if (result.primary.confidenceLevel === 'low' || result.candidates.length) {
            choice = { identity: result.primary, candidates: result.candidates };
            const primary = { name: result.primary.name, scientificName: result.primary.scientificName, category: result.primary.category, distinguishingPoint: result.primary.evidence[0] ?? '可对照照片确认。' };
            set({ phase: 'choice', options: [primary, ...result.candidates].slice(0, 3) });
          } else {
            accepted = true;
            acceptIdentity(draft.id, uri, result.primary, result.candidates);
          }
          break;
        }
        case 'stage':
          if (!accepted && event.data.step === 'writing_profile') set({ phase: 'resolving' });
          break;
        case 'profile':
          profileReceived = true;
          if (accepted) recordProfile(draft.id, 1, event.data);
          break;
        case 'done':
          finished = true;
          break;
        case 'error':
          if (!accepted) set({ phase: 'error', message: event.data.message, canRetry: event.data.retryable });
          break;
      }
    });
    if (!valid()) return;
    if (!finished && !accepted && state().phase === 'identifying') {
      set({ phase: 'error', message: '未收到完整识别结果，照片仍在，可重试。' });
    }
  } catch (error) {
    if (valid() && !accepted) set({
      phase: 'error', message: errorMessage(error, '识别服务暂不可用，你的照片仍在。'),
      canRetry: error instanceof ServiceError ? error.retryable : true,
    });
  } finally {
    if (valid()) {
      task = undefined;
      if (accepted && !profileReceived) recordProfile(draft.id, 1, emptyProfile('error'));
    }
  }
}

function choose(identity: Identity, candidate: Candidate): Identity {
  return {
    name: candidate.name, scientificName: candidate.scientificName, alias: null, category: candidate.category,
    categoryPath: identity.name === candidate.name ? identity.categoryPath : [],
    confidenceLevel: 'low', confidenceSource: 'user_selected', evidence: [candidate.distinguishingPoint], confusableWith: [],
  };
}
export function acceptCandidate(candidate: Candidate) {
  const draft = state().draft;
  if (!draft || !choice || !prepared) return;
  const uri = prepared;
  const options = state().options.filter((option) => option.name !== candidate.name);
  const identity = choose(choice.identity, candidate);
  task?.abort.abort();
  task = undefined;
  choice = undefined;
  acceptIdentity(draft.id, uri, identity, options);
  void retryProfile(state().item!);
}

function acceptIdentity(id: string, uri: string, identity: Identity, candidates: Candidate[]) {
  activeProfile?.abort.abort();
  activeProfile = undefined;
  const item: Observation = { id, ...pathsFor(id), identity, candidates, identityVersion: 1, profile: emptyProfile(), favorite: false, createdAt: Date.now() };
  set({ item, uri, phase: 'accepted', saveState: 'saving' });
  void saveItem();
}

export function saveItem() {
  const { item, uri } = state();
  if (!item || !uri) return Promise.resolve();
  if (savePending) return savePending;
  set({ saveState: 'saving' });
  const current = item.id;
  savePending = (async () => {
    try {
      const db = await getRepository();
      await persistImage(uri, current);
      const latest = state().item;
      if (latest?.id !== current) {
        await removeImages(item);
        return;
      }
      await db.insert(latest);
      await db.writeProfile(current, latest.identityVersion, latest.profile);
      if (state().item?.id === current) {
        set({ saveState: 'saved' });
        const after = state().item;
        if (after?.id === current && after.profile !== latest.profile) {
          await db.writeProfile(current, after.identityVersion, after.profile);
        }
      }
      changed();
    } catch {
      if (state().item?.id === current) set({ saveState: 'error' });
    } finally {
      savePending = undefined;
    }
  })();
  return savePending;
}

function recordProfile(id: string, version: number, profile: ObjectProfile) {
  const live = state().item;
  if (live?.id === id && live.identityVersion === version) {
    set({ item: { ...live, profile } });
    if (state().saveState !== 'saved') return;
  }
  void getRepository().then((db) => db.writeProfile(id, version, profile)).then((wrote) => {
    if (wrote) changed();
  }).catch(() => {
    if (state().item?.id === id && state().item?.identityVersion === version) set({ saveState: 'error' });
  });
}

export async function retryProfile(item: Observation, section?: ProfileSection) {
  if (activeProfile?.id === item.id && activeProfile.version === item.identityVersion) return;
  activeProfile?.abort.abort();
  const run = { id: item.id, version: item.identityVersion, abort: new AbortController(), section };
  activeProfile = run;
  const apply = (profile: ObjectProfile) => {
    if (activeProfile !== run) return;
    recordProfile(item.id, item.identityVersion, profile);
  };
  const mark = (status: 'loading' | 'error') => ({
    ...item.profile,
    sections: section ? { ...item.profile.sections, [section]: status } : { summary: status, namingOrigin: status, traits: status },
  });
  apply(mark('loading'));
  try {
    const result = await fetchProfile({
      ...item.identity, broad: item.identity.confidenceLevel === 'broad', section,
    }, run.abort.signal);
    apply(section ? {
      ...item.profile, [section]: result[section], safetyNotice: result.safetyNotice ?? item.profile.safetyNotice,
      sections: { ...item.profile.sections, [section]: result.sections[section] },
    } : result);
  } catch {
    apply(mark('error'));
  } finally {
    if (activeProfile === run) activeProfile = undefined;
  }
}

export async function correctIdentity(item: Observation, candidate: Candidate) {
  const identity = choose(item.identity, candidate);
  const db = await getRepository();
  const live = state().item?.id === item.id;
  if (live && state().saveState !== 'saved') throw new Error('请先保存');
  if (!await db.replaceIdentity(item.id, item.identityVersion, identity)) throw new Error('身份已更改');
  const corrected = { ...item, identity, identityVersion: item.identityVersion + 1, profile: emptyProfile() };
  if (live) set({ item: corrected });
  changed();
  void retryProfile(corrected);
}

export async function toggleFavorite(item: Observation) {
  if (state().savingFavorite) return;
  set({ savingFavorite: true });
  try {
    if (state().item?.id === item.id && state().saveState !== 'saved') {
      await saveItem();
      if (state().saveState !== 'saved') throw new Error('not saved');
    }
    const db = await getRepository();
    if (!await db.favorite(item.id, !item.favorite)) throw new Error('not found');
    const live = state().item;
    if (live?.id === item.id) set({ item: { ...live, favorite: !item.favorite } });
    changed();
  } finally {
    set({ savingFavorite: false });
  }
}

export async function removeObservation(item: Observation) {
  const db = await getRepository();
  await removeImages(item);
  await db.remove(item.id);
  if (state().item?.id === item.id) set({ item: null, uri: null });
  changed();
}

export async function interrupt() {
  const { phase, item } = state();
  if (phase === 'preparing' || phase === 'identifying' || phase === 'resolving' || phase === 'choice') cancelIdentify(true);
  if (task && phase === 'accepted' && item) {
    task.abort.abort();
    task = undefined;
    if (item.profile.sections.summary === 'loading') recordProfile(item.id, item.identityVersion, emptyProfile('interrupted'));
  }
  const active = activeProfile;
  if (active) {
    activeProfile = undefined;
    active.abort.abort();
    const current = item?.id === active.id ? item : await (await getRepository()).get(active.id);
    if (current?.identityVersion === active.version) {
      const sections = { ...current.profile.sections };
      for (const key of Object.keys(sections) as ProfileSection[]) if (sections[key] === 'loading') sections[key] = 'interrupted';
      recordProfile(current.id, current.identityVersion, { ...current.profile, sections });
    }
  }
}
