import { z } from 'zod';
import type { FileSystem } from '../../../core';

/**
 * Отметка последней синхронизации доски (например, коммит репозитория игры, ADR 0019):
 * по ней скил понимает, что изменилось с прошлого раза. Лежит в своей папке устройства ИИ —
 * чужие файлы не трогаются; запись атомарная.
 */
const MarkerFileSchema = z.object({
  boards: z.record(z.string(), z.object({ marker: z.string().max(200), at: z.number() })),
});
type MarkerFile = z.infer<typeof MarkerFileSchema>;

export interface SyncMarker {
  readonly marker: string;
  readonly at: number;
}

const markerPath = (deviceId: string) => `data/${deviceId}/mcp-sync.json`;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function readMarkerFile(fs: FileSystem, deviceId: string): Promise<MarkerFile> {
  const bytes = await fs.readFile(markerPath(deviceId));
  if (bytes === null) return { boards: {} };
  try {
    const parsed = MarkerFileSchema.safeParse(JSON.parse(decoder.decode(bytes)));
    return parsed.success ? parsed.data : { boards: {} };
  } catch {
    // Битый файл отметок не мешает работе: синхронизация просто пойдёт целиком.
    return { boards: {} };
  }
}

export async function readSyncMarker(
  fs: FileSystem,
  deviceId: string,
  boardId: string,
): Promise<SyncMarker | null> {
  return (await readMarkerFile(fs, deviceId)).boards[boardId] ?? null;
}

export async function writeSyncMarker(
  fs: FileSystem,
  deviceId: string,
  boardId: string,
  marker: SyncMarker,
): Promise<void> {
  const file = await readMarkerFile(fs, deviceId);
  const next: MarkerFile = { boards: { ...file.boards, [boardId]: marker } };
  await fs.writeFileAtomic(markerPath(deviceId), encoder.encode(JSON.stringify(next, null, 2)));
}
