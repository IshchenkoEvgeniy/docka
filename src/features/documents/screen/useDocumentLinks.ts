import type { EditorView } from '@codemirror/view';
import { useMemo, useRef, useState } from 'react';
import {
  linkTextFor,
  resolveLink,
  type Board,
  type DocumentId,
  type LinkCandidate,
} from '../../../core';
import { t } from '../../../i18n';
import type { MenuEntry } from '../../../ui';
import type { FollowRequest, LinkSupport } from '../editor/linkSupport';
import { useLinkCandidates } from '../links/useLinkCandidates';
import { useTags } from '../../../elements';
import type { DocumentsSession } from '../useDocuments';

/** Куда ведут ссылки документа: экран проекта открывает доску, сущность или документ. */
export interface DocumentNavigation {
  readonly openDocument: (
    documentId: string,
    heading: string | null,
    headingIndex?: number,
  ) => void;
  readonly openBoard: (boardId: string) => void;
  readonly openEntity: (entityId: string) => void;
}

export interface LinkMenu {
  readonly title: string;
  readonly entries: readonly MenuEntry[];
  readonly position: { readonly x: number; readonly y: number };
}

interface LinksInput {
  readonly session: DocumentsSession;
  readonly boards: readonly Board[];
  readonly navigate: DocumentNavigation;
  readonly documentId: DocumentId;
  readonly view: EditorView | null;
}

/** Переписывает цель ссылки, сохраняя раздел, блок и подпись («Связать с…»). */
function relink(view: EditorView, request: FollowRequest, text: string): void {
  const source = view.state.sliceDoc(request.from, request.to);
  const prefix = source.startsWith('!') ? '![[' : '[[';
  const body = source.slice(prefix.length, -2);
  const cut = body.search(/[#|]/);
  const insert = `${prefix}${text}${cut < 0 ? '' : body.slice(cut)}]]`;
  view.dispatch({ changes: { from: request.from, to: request.to, insert }, userEvent: 'input' });
}

function open(candidate: LinkCandidate, heading: string | null, navigate: DocumentNavigation) {
  if (candidate.kind === 'document') navigate.openDocument(candidate.id, heading);
  else if (candidate.kind === 'board') navigate.openBoard(candidate.id);
  else navigate.openEntity(candidate.id);
}

function missingMenu(
  request: FollowRequest,
  input: LinksInput,
  candidates: readonly LinkCandidate[],
  show: (menu: LinkMenu) => void,
): LinkMenu {
  const linkTo: MenuEntry[] = [...candidates]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((candidate) => ({
      kind: 'action',
      id: `${candidate.kind}-${candidate.id}`,
      label: `${candidate.name} · ${candidate.qualifier}`,
      onSelect: () => {
        if (input.view !== null) relink(input.view, request, linkTextFor(candidate, candidates));
      },
    }));
  return {
    title: t('documents.links.missingMenu', { target: request.target }),
    position: request.at,
    entries: [
      {
        kind: 'action',
        id: 'create',
        label: t('documents.links.create', { target: request.target }),
        onSelect: () => {
          const id = input.session.actions.createDocument(null, request.target);
          if (id !== null) input.navigate.openDocument(id, null);
        },
      },
      {
        kind: 'action',
        id: 'link-to',
        label: t('documents.links.linkTo'),
        disabled: linkTo.length === 0,
        onSelect: () => {
          show({ title: t('documents.links.linkToTitle'), position: request.at, entries: linkTo });
        },
      },
    ],
  };
}

/** Имена тегов проекта (без слитых) — подсказки после «#». */
function useTagNames(): readonly string[] {
  const projectTags = useTags();
  return useMemo(
    () =>
      [...projectTags.values()]
        .filter((tag) => (tag.mergedInto ?? null) === null)
        .map((tag) => tag.name),
    [projectTags],
  );
}

/** Переход по названию из свойства `герой: "[[Гаррет]]"`; ненайденное — «Создать документ». */
function followByName(
  target: string,
  at: { x: number; y: number },
  input: LinksInput,
  candidates: readonly LinkCandidate[],
  setMenu: (menu: LinkMenu) => void,
): void {
  const resolution = resolveLink(target, candidates);
  if (resolution.status !== 'missing') {
    open(resolution.candidate, null, input.navigate);
    return;
  }
  const request: FollowRequest = {
    target,
    heading: null,
    block: null,
    resolution,
    from: 0,
    to: 0,
    at,
  };
  const offer = missingMenu(request, input, candidates, setMenu);
  setMenu({ ...offer, entries: offer.entries.filter((entry) => entry.id === 'create') });
}

/** Цели ссылок документа и переход по нажатию (ТЗ, раздел 6А). */
export function useDocumentLinks(input: LinksInput) {
  const candidates = useLinkCandidates(input.session.library, input.boards);
  const tags = useTagNames();
  const [menu, setMenu] = useState<LinkMenu | null>(null);
  // Переход читает свежие данные через ссылку: иначе каждая перерисовка меняла бы цели ссылок.
  const latest = useRef({ input, candidates });
  latest.current = { input, candidates };
  const links = useMemo<LinkSupport>(
    () => ({
      candidates,
      tags,
      follow: (request) => {
        const current = latest.current;
        if (request.target === '') {
          if (request.heading !== null)
            current.input.navigate.openDocument(current.input.documentId, request.heading);
          return;
        }
        if (request.resolution.status === 'missing') {
          setMenu(missingMenu(request, current.input, current.candidates, setMenu));
          return;
        }
        open(request.resolution.candidate, request.heading, current.input.navigate);
      },
    }),
    [candidates, tags],
  );
  return {
    links,
    menu,
    followName: (target: string, at: { x: number; y: number }) => {
      followByName(target, at, input, candidates, setMenu);
    },
    closeMenu: () => {
      setMenu(null);
    },
  };
}
