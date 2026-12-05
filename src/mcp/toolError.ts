/** Ошибка, понятная ИИ: текст уходит в ответ инструмента как есть, без стека. */
export class ToolError extends Error {
  override readonly name = 'ToolError';
}
