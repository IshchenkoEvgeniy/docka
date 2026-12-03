import { useMemo, useRef } from 'react';
import { DocumentIdSchema, resolveLink, sectionText, type LinkCandidate } from '../../../core';
import { assetMime, documentTextOf, type AssetStore } from '../../../data';
import type { MediaSupport } from '../editor/mediaSupport';
import type { DocumentsSession } from '../useDocuments';
import { storeProjectFile } from '../io/storeFile';
import type { DocumentNavigation } from './useDocumentLinks';

export interface MediaInput {
  readonly session: DocumentsSession;
  readonly assets: AssetStore | null;
  readonly openAsset: ((asset: string, mime: string) => Promise<void>) | null;
  readonly candidates: readonly LinkCandidate[];
  readonly navigate: DocumentNavigation;
}

/** Системный выбор файлов скрытым полем; отмена выбора — пустой список. */
function pickFiles(): Promise<readonly File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.addEventListener('change', () => {
      resolve(input.files === null ? [] : [...input.files]);
    });
    input.addEventListener('cancel', () => {
      resolve([]);
    });
    input.click();
  });
}

function documentTarget(
  target: string,
  candidates: readonly LinkCandidate[],
): LinkCandidate | null {
  const resolution = resolveLink(target, candidates);
  return resolution.status !== 'missing' && resolution.candidate.kind === 'document'
    ? resolution.candidate
    : null;
}

/** Картинки, файлы и вставки разделов для редактора документа (ТЗ, раздел 6А). */
export function useDocumentMedia(input: MediaInput): MediaSupport {
  // Обработчики читают свежие данные через ссылку: редактор не перестраивается при каждой правке.
  const latest = useRef(input);
  latest.current = input;
  const { assets } = input;
  return useMemo<MediaSupport>(
    () => ({
      assets,
      openAsset: (name) => {
        const open = latest.current.openAsset;
        const state = assets?.get(name);
        if (open !== null) void open(name, assetMime(name));
        else if (state?.status === 'ready') window.open(state.url, '_blank', 'noopener');
      },
      storeFile: (file) =>
        storeProjectFile(assets, file, (message) => {
          latest.current.session.notify(message);
        }),
      pickFiles,
      embed: async (target, heading) => {
        const { session, candidates } = latest.current;
        const found = documentTarget(target, candidates);
        const id = DocumentIdSchema.safeParse(found?.id);
        if (found === null || !id.success) return null;
        const stored = await session.project.openText(id.data);
        const text = sectionText(documentTextOf(stored.doc).toJSON(), heading);
        return text === null ? null : { title: found.name, text };
      },
      openEmbed: (target, heading) => {
        const found = documentTarget(target, latest.current.candidates);
        if (found !== null) latest.current.navigate.openDocument(found.id, heading);
      },
    }),
    [assets],
  );
}
