import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';

const DEVICE_KEY = 'strait_war_device_v1';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_KEY);
  if (existing && existing.length >= 8 && existing.length <= 80) return existing;
  const next = randomId();
  localStorage.setItem(DEVICE_KEY, next);
  return next;
}

function sessionPayload(uid: string, deviceId: string) {
  return {
    uid,
    deviceId,
    visibility: 'public' as const,
    updatedAt: serverTimestamp(),
  };
}

export async function claimPlayerSession(uid: string, deviceId: string): Promise<void> {
  const ref = doc(db, 'player_sessions', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, sessionPayload(uid, deviceId));
      return;
    }
    tx.update(ref, {
      deviceId,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function heartbeatPlayerSession(uid: string, deviceId: string): Promise<boolean> {
  const ref = doc(db, 'player_sessions', uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) {
      tx.set(ref, sessionPayload(uid, deviceId));
      return true;
    }
    if (snap.data().deviceId !== deviceId) return false;
    tx.update(ref, { updatedAt: serverTimestamp() });
    return true;
  });
}

export async function releasePlayerSession(uid: string, deviceId: string): Promise<void> {
  const ref = doc(db, 'player_sessions', uid);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    if (snap.data().deviceId !== deviceId) return;
    tx.delete(ref);
  });
}

export function sessionBelongsTo(data: { deviceId?: unknown } | undefined, deviceId: string): boolean {
  return data?.deviceId === deviceId;
}
