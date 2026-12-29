import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { documentTextOf } from './documentText';
import { dropCarriageReturns } from './documentRepair';

describe('починка документа при открытии', () => {
  it('переводы строк Windows становятся обычными, повтор ничего не меняет', () => {
    const doc = new Y.Doc();
    documentTextOf(doc).insert(0, '\r\nа\r\nб\rв\r\n');
    dropCarriageReturns(doc);
    expect(documentTextOf(doc).toJSON()).toBe('\nа\nб\nв\n');
    const before = Y.encodeStateAsUpdate(doc);
    dropCarriageReturns(doc);
    expect(Y.encodeStateAsUpdate(doc)).toEqual(before);
  });
});
