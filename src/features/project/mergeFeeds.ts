import type { BoardFeed } from '../board';

/** Несколько лент «На доску» как одна: доска забирает всё, что пришло в любую из них. */
export function mergeFeeds<T>(feeds: readonly BoardFeed<T>[]): BoardFeed<T> {
  return {
    take: () => feeds.flatMap((feed) => feed.take()),
    subscribe: (listener) => {
      const stops = feeds.map((feed) => feed.subscribe(listener));
      return () => {
        stops.forEach((stop) => {
          stop();
        });
      };
    },
  };
}
