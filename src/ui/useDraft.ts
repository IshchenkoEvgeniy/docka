import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Черновик поля: пишется в документ один раз, при уходе из поля (один шаг отмены).
 * Пока правки нет, видно значение из документа, даже если его изменили снаружи (отмена,
 * другое устройство). Закрылось окно или экран — черновик записывается, а не пропадает.
 */
export function useDraft(value: string, onCommit: (value: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef({ draft, value, onCommit });
  useLayoutEffect(() => {
    latest.current = { draft, value, onCommit };
  });
  useEffect(
    () => () => {
      const last = latest.current;
      if (last.draft !== null && last.draft !== last.value) last.onCommit(last.draft);
    },
    [],
  );
  const discard = (): void => {
    latest.current = { ...latest.current, draft: null };
    setDraft(null);
  };
  return {
    text: draft ?? value,
    changed: draft !== null && draft !== value,
    change: setDraft,
    /** Escape: вернуть значение из документа. */
    discard,
    commit: (): void => {
      const changed = latest.current.draft;
      discard();
      if (changed !== null && changed !== value) onCommit(changed);
    },
  };
}
