import { describe, expect, it } from 'vitest';
import type { ProjectEntry } from '../../data';
import { arrangeProjects, daysAgo, projectCover, projectInitials } from './projectCard';

const entry = (folder: string, modifiedAt: number | null): ProjectEntry => ({
  status: 'broken',
  folder,
  error: 'нет project.json',
  modifiedAt,
});

describe('плитка проекта', () => {
  it('буквы: первые буквы двух слов или две буквы одного', () => {
    expect(projectInitials('Квест кузнеца')).toBe('КК');
    expect(projectInitials('платформер')).toBe('ПЛ');
    expect(projectInitials('  Дизайн — UI ')).toBe('ДU');
    expect(projectInitials('')).toBe('');
  });

  it('обложка одинакова для одного проекта и в пределах рамки', () => {
    const first = projectCover('project-abc123', 'Квест');
    expect(projectCover('project-abc123', 'Квест')).toEqual(first);
    expect(first.color).not.toBe('default');
    expect(first.cards).toHaveLength(4);
    const cards = Array.from(
      { length: 200 },
      (_, index) => projectCover(`p-${String(index)}`, 'x').cards,
    );
    for (const card of cards.flat()) {
      expect(card.left + card.width).toBeLessThanOrEqual(100);
      expect(card.top + card.height).toBeLessThanOrEqual(100);
    }
    const colors = new Set(
      ['p-1', 'p-2', 'p-3', 'p-4', 'p-5', 'p-6'].map((id) => projectCover(id, 'x').color),
    );
    expect(colors.size).toBeGreaterThan(1);
  });

  it('поиск без учёта регистра; порядок — недавние или по названию', () => {
    const list = [entry('Яблоко', 3), entry('арка', 1), entry('Башня', 2)];
    const collator = new Intl.Collator('ru');
    const names = (items: ProjectEntry[]) => items.map((item) => item.folder);
    expect(names(arrangeProjects(list, '', 'recent', collator))).toEqual([
      'Яблоко',
      'Башня',
      'арка',
    ]);
    expect(names(arrangeProjects(list, '', 'name', collator))).toEqual(['арка', 'Башня', 'Яблоко']);
    expect(names(arrangeProjects(list, 'ЯБЛ', 'recent', collator))).toEqual(['Яблоко']);
  });

  it('дни считаются по календарю: позавчера вечером — 2 дня', () => {
    const now = new Date(2026, 10, 21, 9, 0).getTime();
    expect(daysAgo(new Date(2026, 10, 21, 1, 0).getTime(), now)).toBe(0);
    expect(daysAgo(new Date(2026, 10, 20, 23, 30).getTime(), now)).toBe(1);
    expect(daysAgo(new Date(2026, 10, 19, 22, 0).getTime(), now)).toBe(2);
    expect(daysAgo(now + 1000, now)).toBe(0);
  });
});
