import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createManualClock, createSequentialIdGenerator, type DocumentId } from '../core';
import { executeProjectCommand } from './commands';
import { rewriteLinks } from './documentLinks';
import { documentTextOf } from './documentText';
import { readDocuments } from './projectDocument';

describe('переименование документа', () => {
  it('прежнее название становится псевдонимом, новое из псевдонимов уходит', () => {
    const doc = new Y.Doc();
    const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('doc') };
    const run = (command: Parameters<typeof executeProjectCommand>[1]) =>
      executeProjectCommand(doc, command, environment);
    const created = run({ kind: 'createDocument', folderId: null, title: 'Черновик' });
    const documentId = (created.ok ? created.value.createdId : '') as DocumentId; // создан выше
    run({ kind: 'updateDocument', documentId, changes: { title: 'Сюжет' } });
    run({ kind: 'updateDocument', documentId, changes: { title: 'Черновик' } });
    expect(readDocuments(doc).items[0]?.aliases).toEqual({ Черновик: false, Сюжет: true });
  });
});

describe('перезапись ссылок', () => {
  it('меняет только цель, сохраняя раздел, подпись и вставки; в коде не трогает', () => {
    const doc = new Y.Doc();
    const text = documentTextOf(doc);
    text.insert(
      0,
      'См. [[Черновик]], [[черновик#Акт 1|начало]], ![[Черновик]], [[Другое]].\n`[[Черновик]]`',
    );
    expect(rewriteLinks(text, 'Черновик', 'Сюжет')).toBe(3);
    expect(text.toJSON()).toBe(
      'См. [[Сюжет]], [[Сюжет#Акт 1|начало]], ![[Сюжет]], [[Другое]].\n`[[Черновик]]`',
    );
    expect(rewriteLinks(text, 'Нет', 'Да')).toBe(0);
  });
});

describe('первое название документа', () => {
  it('документ без названия при переименовании не получает пустой псевдоним', () => {
    const doc = new Y.Doc();
    const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('doc') };
    const created = executeProjectCommand(
      doc,
      { kind: 'createDocument', folderId: null, title: '' },
      environment,
    );
    const documentId = (created.ok ? created.value.createdId : '') as DocumentId; // создан выше
    executeProjectCommand(
      doc,
      { kind: 'updateDocument', documentId, changes: { title: 'Сюжет' } },
      environment,
    );
    expect(readDocuments(doc).items[0]?.aliases).toEqual({ Сюжет: false });
  });
});

describe('перезапись ссылок в свойствах', () => {
  it('ссылки в значениях свойств тоже переписываются', () => {
    const doc = new Y.Doc();
    const text = documentTextOf(doc);
    text.insert(
      0,
      '---\nместо: "[[Черновик]]"\nсписок:\n  - "[[черновик#Акт]]"\n---\nИ [[Черновик]].',
    );
    expect(rewriteLinks(text, 'Черновик', 'Сюжет')).toBe(3);
    expect(text.toJSON()).toBe(
      '---\nместо: "[[Сюжет]]"\nсписок:\n  - "[[Сюжет#Акт]]"\n---\nИ [[Сюжет]].',
    );
  });
});
