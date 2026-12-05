import * as Y from 'yjs';
import {
  RichTextSchema,
  err,
  ok,
  type BoardCommand,
  type CommandResult,
  type Result,
} from '../../core';
import { TEXT_FIELD, appendToFragment } from '../richText';
import { LOCAL_ORIGIN } from './recordPatch';

type AppendText = Extract<BoardCommand, { kind: 'appendText' }>;

/** Дописывает абзацы в текст элемента одной транзакцией; текста нет — создаётся поле `text`. */
export function appendText(doc: Y.Doc, command: AppendText, now: number): Result<CommandResult> {
  if (!RichTextSchema.safeParse(command.richText).success)
    return err('Некорректный текст элемента');
  const record = doc.getMap<unknown>('elements').get(command.elementId);
  if (!(record instanceof Y.Map)) return err('Элемент не найден');
  const target = record as Y.Map<unknown>; // записи элементов — Y.Map (createRecord)
  doc.transact(() => {
    const existing = target.get(TEXT_FIELD);
    const fragment = existing instanceof Y.XmlFragment ? existing : new Y.XmlFragment();
    if (!(existing instanceof Y.XmlFragment)) target.set(TEXT_FIELD, fragment);
    appendToFragment(fragment, command.richText);
    target.set('updatedAt', now);
  }, LOCAL_ORIGIN);
  return ok({});
}
