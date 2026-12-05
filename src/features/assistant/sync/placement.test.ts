import { describe, expect, it } from 'vitest';
import { createPlacer } from './placement';

const size = { width: 260, height: 56 };

describe('раскладка новых секций карты', () => {
  it('ветки от одного соседа расходятся вправо, цепочка растёт вверх', () => {
    const placer = createPlacer([{ x: 0, y: 0, ...size }]);
    const root = { x: 0, y: 0, ...size };
    const first = placer.above(root, size);
    const second = placer.above(root, size);
    const firstUp = placer.above(first, size);
    expect(first).toEqual({ x: 0, y: -96, ...size });
    expect(second).toEqual({ x: 380, y: -96, ...size });
    expect(firstUp).toEqual({ x: 0, y: -192, ...size });
  });

  it('элементы без соседа подряд — один столбец справа от всего, после ветки — новый', () => {
    const placer = createPlacer([{ x: 0, y: 0, ...size }]);
    const a = placer.inNewColumn(size);
    const b = placer.inNewColumn(size);
    expect(a).toEqual({ x: 380, y: 0, ...size });
    expect(b).toEqual({ x: 380, y: 96, ...size });
    placer.above(a, size);
    expect(placer.inNewColumn(size).x).toBe(760);
  });

  it('на пустой доске первый элемент — в начале координат', () => {
    expect(createPlacer([]).inNewColumn(size)).toEqual({ x: 0, y: 0, ...size });
  });
});
