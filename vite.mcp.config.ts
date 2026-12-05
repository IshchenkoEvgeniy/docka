import { defineConfig } from 'vite';

/**
 * Сервер MCP для Node (ADR 0019): один файл со всеми зависимостями. Реестр элементов
 * загружается, но компоненты не рендерятся; CSS в Node не нужен и отбрасывается.
 */
export default defineConfig({
  build: {
    ssr: 'src/mcp/main.ts',
    outDir: 'dist-mcp',
    target: 'node22',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: 'doska-mcp.mjs',
        // Node 26 предупреждает в stderr при любом обращении к localStorage (его проверяет lib0
        // из Yjs). Серверу хранилище браузера не нужно: убираем свойство до загрузки модулей.
        banner:
          "Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });",
      },
    },
  },
  ssr: { noExternal: true },
});
