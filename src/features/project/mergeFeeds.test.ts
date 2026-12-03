import { describe, expect, it, vi } from 'vitest';
import type { BoardFeed } from '../board';
import { mergeFeeds } from './mergeFeeds';

function feed(items: string[]): BoardFeed<string> & { push: (item: string) => void } {
  const listeners = new Set<() => void>();
  return {
    take: () => items.splice(0),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    push: (item) => {
      items.push(item);
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}

describe('объединённая лента «На доску»', () => {
  it('забирает из всех лент и сообщает о новом из любой', () => {
    const entities = feed(['сущность']);
    const documents = feed([]);
    const merged = mergeFeeds([entities, documents]);
    const listener = vi.fn();
    const stop = merged.subscribe(listener);
    documents.push('документ');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(merged.take()).toEqual(['сущность', 'документ']);
    expect(merged.take()).toEqual([]);
    stop();
    entities.push('ещё');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
