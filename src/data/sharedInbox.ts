import { z } from 'zod';
import type { FileSystem } from '../core';

/**
 * Полученное через «Поделиться», ещё не положенное на доску: inbox.json в папке настроек.
 * Android отдаёт его один раз, поэтому без файла оно пропало бы вместе с закрытым приложением.
 */
const INBOX_FILE = 'inbox.json';

const SharedItemSchema = z.union([
  z.object({ kind: z.literal('text'), text: z.string() }),
  z.object({
    kind: z.literal('file'),
    name: z.string(),
    mime: z.string(),
    base64: z.string(),
  }),
]);
export type StoredSharedItem = z.infer<typeof SharedItemSchema>;

export async function loadSharedInbox(fs: FileSystem): Promise<StoredSharedItem[]> {
  const raw = await fs.readFile(INBOX_FILE);
  if (raw === null) return [];
  try {
    return z.array(SharedItemSchema).parse(JSON.parse(new TextDecoder().decode(raw)));
  } catch (error: unknown) {
    console.error('Полученное через «Поделиться» не прочитано', error);
    return [];
  }
}

export async function saveSharedInbox(
  fs: FileSystem,
  items: readonly StoredSharedItem[],
): Promise<void> {
  if (items.length === 0) await fs.removeFile(INBOX_FILE);
  else await fs.writeFileAtomic(INBOX_FILE, new TextEncoder().encode(JSON.stringify(items)));
}
