/** Откладывает вызов до паузы в событиях, но не дольше maxWaitMs от первого из них. */
export function debounce(action: () => void, delayMs: number, maxWaitMs: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let waitingSince: number | null = null;
  return {
    schedule: (): void => {
      clearTimeout(timer);
      waitingSince ??= Date.now();
      const left = waitingSince + maxWaitMs - Date.now();
      timer = setTimeout(
        () => {
          waitingSince = null;
          action();
        },
        Math.max(0, Math.min(delayMs, left)),
      );
    },
    cancel: (): void => {
      clearTimeout(timer);
      waitingSince = null;
    },
  };
}
