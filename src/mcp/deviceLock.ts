import { z } from 'zod';
import type { FileSystem } from '../core';

/**
 * Замок устройства ИИ (ADR 0019): два сервера с одним deviceId писали бы в один журнал. Первый
 * процесс берёт замок `data/<deviceId>/.lock`, второй работает только на чтение. Замок с
 * завершившимся процессом снимается.
 */
export interface LockDeps {
  readonly pid: number;
  readonly isAlive: (pid: number) => boolean;
  readonly now: () => number;
}

const LockSchema = z.object({ pid: z.number().int(), at: z.number() });
const lockPath = (deviceId: string) => `data/${deviceId}/.lock`;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function readLock(fs: FileSystem, deviceId: string) {
  const bytes = await fs.readFile(lockPath(deviceId));
  if (bytes === null) return null;
  try {
    const parsed = LockSchema.safeParse(JSON.parse(decoder.decode(bytes)));
    return parsed.success ? parsed.data : null;
  } catch {
    // Битый замок считается свободным: его перезапишет этот процесс.
    return null;
  }
}

/** true — замок свой (можно писать), false — его держит другой живой процесс. */
export async function acquireLock(
  fs: FileSystem,
  deviceId: string,
  deps: LockDeps,
): Promise<boolean> {
  const current = await readLock(fs, deviceId);
  if (current !== null && current.pid !== deps.pid && deps.isAlive(current.pid)) return false;
  const lock = JSON.stringify({ pid: deps.pid, at: deps.now() });
  await fs.writeFileAtomic(lockPath(deviceId), encoder.encode(lock));
  return true;
}

/** Снимает замок, только если он всё ещё свой. */
export async function releaseLock(fs: FileSystem, deviceId: string, pid: number): Promise<void> {
  const current = await readLock(fs, deviceId);
  if (current?.pid === pid) await fs.removeFile(lockPath(deviceId));
}
