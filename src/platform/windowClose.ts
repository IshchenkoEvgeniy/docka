import { getCurrentWindow } from '@tauri-apps/api/window';

/** Диск может не ответить: окно не должно зависнуть при закрытии навсегда. */
const SAVE_LIMIT_MS = 3000;

/** Окно закрывается только после записи несохранённого. Возвращает отписку. */
export function onWindowClose(save: () => Promise<void>): () => void {
  const unlisten = getCurrentWindow().onCloseRequested(async () => {
    const limit = new Promise<void>((resolve) => setTimeout(resolve, SAVE_LIMIT_MS));
    await Promise.race([save(), limit]).catch((error: unknown) => {
      console.error('Правки перед закрытием не записаны', error);
    });
  });
  unlisten.catch((error: unknown) => {
    console.error('Закрытие окна не отслеживается', error);
  });
  return () => {
    void unlisten.then((stop) => {
      stop();
    });
  };
}
