import { open } from '@tauri-apps/plugin-dialog';
import type { FileSystem, FolderSaver } from '../core';
import { androidFolderSaver } from './android';
import { createTauriFileSystem, openProjectFolder } from './tauriStorage';

/** Свободное имя папки: «Имя», затем «Имя (2)», «Имя (3)»… (без учёта регистра, как в Windows). */
export function freeFolderName(name: string, existing: readonly string[]): string {
  const taken = new Set(existing.map((item) => item.toLowerCase()));
  let candidate = name;
  for (let copy = 2; taken.has(candidate.toLowerCase()); copy++)
    candidate = `${name} (${String(copy)})`;
  return candidate;
}

/** Новая папка внутри выбранной: существующие файлы пользователя не перезаписываются. */
export async function writeExportFolder(
  fs: FileSystem,
  folder: Parameters<FolderSaver>[0],
): Promise<void> {
  const name = freeFolderName(folder.name, await fs.listDir(''));
  for (const file of folder.files) await fs.writeFileAtomic(`${name}/${file.path}`, file.bytes);
}

export const saveFolderInSystem: FolderSaver = async (folder) => {
  const android = androidFolderSaver();
  if (android !== null) return android(folder);
  const picked = await open({ directory: true, multiple: false });
  if (typeof picked !== 'string') return false;
  const root = await openProjectFolder(picked);
  await writeExportFolder(createTauriFileSystem(root), folder);
  return true;
};
