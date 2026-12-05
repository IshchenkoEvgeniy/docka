import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import basics from '../../skills/doska-basics/SKILL.md?raw';
import devMap from '../../skills/doska-dev-map/SKILL.md?raw';
import progress from '../../skills/doska-progress/SKILL.md?raw';

/**
 * Скилы как MCP prompts (ADR 0019): тот же текст, что в `skills/`, для клиентов без скилов
 * (Cursor, Codex…). Шапка YAML снимается, описание берётся из неё.
 */
interface Skill {
  readonly name: string;
  readonly description: string;
  readonly body: string;
}

export function parseSkill(source: string): Skill {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(source);
  const head = match?.[1] ?? '';
  const field = (name: string) =>
    head
      .split(/\r?\n/)
      .find((line) => line.startsWith(`${name}:`))
      ?.slice(name.length + 1)
      .trim() ?? '';
  return {
    name: field('name'),
    description: field('description'),
    body: (match?.[2] ?? source).trim(),
  };
}

export const SKILLS: readonly Skill[] = [basics, devMap, progress].map(parseSkill);

const ContextArgs = z.object({
  project: z.string().optional().describe('Проект Доски'),
  repo: z.string().optional().describe('Папка репозитория проекта'),
});

export function registerPrompts(server: McpServer): void {
  for (const skill of SKILLS) {
    server.registerPrompt(
      skill.name,
      { title: skill.name, description: skill.description, argsSchema: ContextArgs },
      ({ project, repo }) => {
        const context = [
          ...(project === undefined ? [] : [`Проект Доски: ${project}`]),
          ...(repo === undefined ? [] : [`Репозиторий: ${repo}`]),
        ];
        const text = [skill.body, ...(context.length === 0 ? [] : [context.join('\n')])].join(
          '\n\n',
        );
        return { messages: [{ role: 'user', content: { type: 'text', text } }] };
      },
    );
  }
}
