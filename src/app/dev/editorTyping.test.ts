import { Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { BENCH_LINES, benchmarkText, locateBenchmarkBlock } from './editorTyping';
import { summarizeDurations } from './frameStats';

describe('замер редактора документа', () => {
  it('документ замера — 5000 строк с блоком для правки посередине', () => {
    const text = benchmarkText();
    const doc = Text.of(text.split('\n'));
    expect(doc.lines).toBe(BENCH_LINES);
    const block = locateBenchmarkBlock(doc);
    expect(block).not.toBeNull();
    const line = doc.lineAt(block?.from ?? 0).number;
    expect(line).toBeGreaterThan(BENCH_LINES / 3);
    expect(line).toBeLessThan((BENCH_LINES * 2) / 3);
    expect(doc.sliceString(block?.from ?? 0, block?.to ?? 0).split('\n')).toHaveLength(6);
  });

  it('сводка длительностей: среднее, 95-й перцентиль, худшее', () => {
    const stats = summarizeDurations([...Array.from({ length: 95 }, () => 2), 10, 10, 10, 10, 40]);
    expect(stats).toEqual({ averageMs: 2.7, p95Ms: 10, worstMs: 40, count: 100 });
    expect(summarizeDurations([]).count).toBe(0);
  });
});
