import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { WikiLink } from '../../../core';
import { activeLines, collectPreview, type PreviewItem } from './previewItems';

function preview(text: string, cursor: number | null = null) {
  const state = EditorState.create({
    doc: text,
    selection: EditorSelection.cursor(cursor ?? 0),
    extensions: markdown({ base: markdownLanguage }),
  });
  ensureSyntaxTree(state, state.doc.length, 5000);
  const items = collectPreview(
    state,
    [{ from: 0, to: state.doc.length }],
    activeLines(state, cursor !== null),
  );
  /** Что останется видно после скрытия — как увидит пользователь. */
  const visible = () => {
    const hidden = items.filter((item) => item.kind !== 'line' && item.kind !== 'checkbox');
    let result = '';
    for (let pos = 0; pos < text.length; pos += 1) {
      if (hidden.some((item) => item.kind === 'bullet' && item.from === pos)) result += '•';
      if (!hidden.some((item) => 'to' in item && pos >= item.from && pos < item.to))
        result += text.charAt(pos);
    }
    return result;
  };
  return {
    items,
    visible,
    kinds: (kind: PreviewItem['kind']) => items.filter((i) => i.kind === kind),
  };
}

describe('живой просмотр', () => {
  it('без курсора разметка спрятана, текст оформлен', () => {
    const text = '# Заголовок\nЕсть **жирный**, *курсив*, ~~старое~~ и `код`.';
    const { visible, kinds } = preview(text);
    expect(visible()).toBe('Заголовок\nЕсть жирный, курсив, старое и код.');
    expect(kinds('line')).toEqual([{ kind: 'line', from: 0, className: 'cm-md-h1' }]);
  });

  it('на строке с курсором разметка видна, на остальных — нет', () => {
    const text = '## Раздел\nтекст **жирный**';
    const { visible } = preview(text, text.length);
    expect(visible()).toBe('Раздел\nтекст **жирный**');
    expect(preview(text, 2).visible()).toBe('## Раздел\nтекст жирный');
  });

  it('ссылка показывает только текст', () => {
    expect(preview('см. [Гаррет](https://example.com) тут').visible()).toBe('см. Гаррет тут');
  });

  it('пункт списка — точка, задача — флажок без маркера списка', () => {
    const text = '- пункт\n- [ ] открытая\n- [x] сделана';
    const { items, visible } = preview(text);
    expect(items.filter((item) => item.kind === 'bullet')).toHaveLength(1);
    const boxes = items.flatMap((item) => (item.kind === 'checkbox' ? [item.checked] : []));
    expect(boxes).toEqual([false, true]);
    expect(visible()).toBe('• пункт\n[ ] открытая\n[x] сделана');
  });

  it('флажок становится текстом, когда курсор внутри скобок', () => {
    const text = '- [ ] задача';
    expect(preview(text, 3).kinds('checkbox')).toHaveLength(0);
    expect(preview(text, text.length).kinds('checkbox')).toHaveLength(1);
  });

  it('цитата, код и таблица размечают свои строки', () => {
    const text = '> мысль\n> вторая\n\n```\n**не трогать**\n```\n\n| a | b |\n| - | - |\n| 1 | 2 |';
    const { items, visible } = preview(text);
    const classes = items.flatMap((item) => (item.kind === 'line' ? [item.className] : []));
    expect(classes.filter((name) => name === 'cm-md-quote')).toHaveLength(2);
    expect(classes.filter((name) => name === 'cm-md-code')).toHaveLength(3);
    expect(classes.filter((name) => name === 'cm-md-table')).toHaveLength(3);
    expect(visible()).toContain('мысль\nвторая');
    expect(visible()).toContain('**не трогать**');
  });

  it('разделитель заменяется линией вне строки с курсором', () => {
    expect(preview('до\n\n---\n\nпосле').kinds('rule')).toHaveLength(1);
    expect(preview('до\n\n---\n\nпосле', 5).kinds('rule')).toHaveLength(0);
  });

  it('без фокуса активных строк нет', () => {
    const state = EditorState.create({ doc: 'a\nb' });
    expect(activeLines(state, false).size).toBe(0);
    expect([...activeLines(state, true)]).toEqual([1]);
  });
});

describe('живой просмотр: ссылки [[ ]]', () => {
  function links(
    text: string,
    cursor: number | null,
    status: (target: string) => 'found' | 'missing' | 'ambiguous' = () => 'found',
  ) {
    const state = EditorState.create({
      doc: text,
      selection: EditorSelection.cursor(cursor ?? 0),
      extensions: markdown({ base: markdownLanguage, extensions: [WikiLink] }),
    });
    ensureSyntaxTree(state, state.doc.length, 5000);
    return collectPreview(
      state,
      [{ from: 0, to: text.length }],
      activeLines(state, cursor !== null),
      status,
    );
  }

  it('без курсора видна подпись или цель, скобки и адрес спрятаны', () => {
    const text = 'См. [[Сюжет#Акт 1|начало]] и [[Гаррет]].';
    const items = links(text, null, (target) => (target === 'Гаррет' ? 'missing' : 'found'));
    const marks = items.flatMap((item) =>
      item.kind === 'link' ? [[text.slice(item.from, item.to), item.target, item.status]] : [],
    );
    expect(marks).toEqual([
      ['начало', 'Сюжет', 'found'],
      ['Гаррет', 'Гаррет', 'missing'],
    ]);
    expect(items.filter((item) => item.kind === 'hide')).toHaveLength(4);
  });

  it('на строке с курсором ссылка — исходный текст с оформлением', () => {
    const text = '[[Сюжет|начало]]';
    const items = links(text, 3);
    expect(items.filter((item) => item.kind === 'hide')).toHaveLength(0);
    expect(items.filter((item) => item.kind === 'link')).toHaveLength(1);
  });
});

describe('живой просмотр: картинки, файлы, вставки', () => {
  const ASSET = `${'a'.repeat(64)}.png`;
  function preview(text: string, cursor: number | null = null) {
    const state = EditorState.create({
      doc: text,
      selection: EditorSelection.cursor(cursor ?? 0),
      extensions: markdown({ base: markdownLanguage, extensions: [WikiLink] }),
    });
    ensureSyntaxTree(state, state.doc.length, 5000);
    return collectPreview(
      state,
      [{ from: 0, to: text.length }],
      activeLines(state, cursor !== null),
    );
  }

  it('картинка из assets/ — виджет; внешний адрес — без загрузки', () => {
    const items = preview(`![Карта](assets/${ASSET}) и ![лого](https://example.com/a.png)`);
    expect(
      items.flatMap((item) => (item.kind === 'image' ? [[item.asset, item.alt]] : [])),
    ).toEqual([
      [ASSET, 'Карта'],
      [null, 'лого'],
    ]);
  });

  it('ссылка на файл из assets/ помечена для открытия', () => {
    const text = `См. [план](assets/${'b'.repeat(64)}.pdf)`;
    const files = preview(text).flatMap((item) =>
      item.kind === 'file' ? [text.slice(item.from, item.to)] : [],
    );
    expect(files).toEqual(['план']);
  });

  it('вставка ![[ ]] вне строки с курсором — блок вставки, на строке — текст', () => {
    const text = '![[Таверна#Подвал]]\nдальше';
    expect(preview(text).find((item) => item.kind === 'embed')).toMatchObject({
      target: 'Таверна',
      heading: 'Подвал',
    });
    expect(preview(text, 2).some((item) => item.kind === 'embed')).toBe(false);
  });
});

describe('живой просмотр: метки блоков', () => {
  it('метка ^id спрятана вне строки с курсором и видна в коде', () => {
    const text = '## Задачи ^tasks\n- пункт\n\n```\nкод ^nope\n```';
    const { visible } = preview(text);
    expect(visible()).toContain('Задачи\n');
    expect(visible()).not.toContain('^tasks');
    expect(visible()).toContain('код ^nope');
    expect(preview(text, 5).visible()).toContain('^tasks');
  });
});
