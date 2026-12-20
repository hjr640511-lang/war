import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

const DEVICE_KEY = 'strait_war_device_v1';
const TAB_KEY = 'strait_war_tab_v1';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readOrCreate(storage: Storage, key: string): string {
  const existing = storage.getItem(key);
  if (existing && existing.length >= 8 && existing.length <= 80) return existing;
  const next = randomId();
  storage.setItem(key, next);
  return next;
}

export function getDeviceId(): string {
  return readOrCreate(localStorage, DEVICE_KEY);
}

export function getTabId(): string {
  return readOrCreate(sessionStorage, TAB_KEY);
}

export function sessionPayload(uid: string, deviceId: string, tabId: string) {
  return {
    uid,
    deviceId,
    tabId,
    visibility: 'public' as const,
    updatedAt: serverTimestamp(),
  };
}

export async function claimPlayerSession(uid: string, deviceId: string, tabId: string): Promise<void> {
  const ref = doc(db, 'player_sessions', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, sessionPayload(uid, deviceId, tabId));
      return;
    }
    tx.update(ref, {
      deviceId,
      tabId,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function heartbeatPlayerSession(uid: string, deviceId: string, tabId: string): Promise<boolean> {
  const ref = doc(db, 'player_sessions', uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, sessionPayload(uid, deviceId, tabId));
      return true;
    }
    const data = snap.data();
    if (data.deviceId !== deviceId || data.tabId !== tabId) return false;
    tx.update(ref, { updatedAt: serverTimestamp() });
    return true;
  });
}

export async function releasePlayerSession(uid: string, deviceId: string, tabId: string): Promise<void> {
  const ref = doc(db, 'player_sessions', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const data = snap.data();
    if (data.deviceId !== deviceId || data.tabId !== tabId) return;
    tx.delete(ref);
  });
}

export function sessionBelongsTo(
  data: { deviceId?: unknown; tabId?: unknown } | undefined,
  deviceId: string,
  tabId: string
): boolean {
  return data?.deviceId === deviceId && data?.tabId === tabId;
}
