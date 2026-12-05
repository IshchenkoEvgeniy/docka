import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SKILLS, parseSkill } from './prompts';
import { startHarness, type Harness } from './testHarness';

describe('скилы как MCP prompts', () => {
  let harness: Harness;
  beforeEach(async () => {
    harness = await startHarness();
  });
  afterEach(async () => {
    await harness.dispose();
  });

  it('шапка скила разбирается: имя, описание, тело без YAML', () => {
    expect(parseSkill('---\nname: a\ndescription: Б: в\n---\n\n# Текст\n')).toEqual({
      name: 'a',
      description: 'Б: в',
      body: '# Текст',
    });
    expect(SKILLS.map((skill) => skill.name)).toEqual([
      'doska-basics',
      'doska-dev-map',
      'doska-progress',
    ]);
    expect(SKILLS.every((skill) => skill.description.length > 40)).toBe(true);
  });

  it('клиент видит подсказки и получает текст скила с контекстом', async () => {
    const { prompts } = await harness.client.listPrompts();
    expect(prompts.map((prompt) => prompt.name)).toContain('doska-dev-map');
    const prompt = await harness.client.getPrompt({
      name: 'doska-dev-map',
      arguments: { project: 'Ферма', repo: 'L:/Games/farm' },
    });
    const [message] = prompt.messages;
    const text = message?.content.type === 'text' ? message.content.text : '';
    expect(text).toContain('# Карта развития из плана репозитория');
    expect(text).not.toContain('name: doska-dev-map');
    expect(text).toContain('Проект Доски: Ферма\nРепозиторий: L:/Games/farm');
  });
});
