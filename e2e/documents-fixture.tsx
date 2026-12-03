import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Text } from '@codemirror/state';
import * as Y from 'yjs';
import { DocumentEditor, type ScopeLocator } from '../src/features/documents';
import '../src/ui/global.css';
import '../src/ui/tokens.css';

document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get('theme') ?? 'light';

const doc = new Y.Doc();
const text = doc.getText('body');
text.insert(
  0,
  [
    '# Акт 1. Пробуждение',
    'Герой встречает **Гаррета** и [трактирщика](https://example.com).',
    '',
    '## Задачи ^tasks',
    '- [ ] Пролог',
    '- [x] Диалог с Гарретом',
    '',
    '## Хвост',
    '> цитата',
  ].join('\n'),
);
const undoManager = new Y.UndoManager(text);

/** Блок «Задачи»: от строки с меткой до пустой строки (настоящий поиск блока — шаг 6В.9). */
const locateTasks: ScopeLocator = (current: Text) => {
  const source = current.toString();
  const start = source.indexOf('^tasks');
  if (start < 0) return null;
  const end = source.indexOf('\n\n', start);
  return { from: current.lineAt(start).from, to: end < 0 ? current.length : end };
};

function Source() {
  const [value, setValue] = useState(text.toJSON());
  useEffect(() => {
    const update = () => {
      setValue(text.toJSON());
    };
    text.observe(update);
    return () => {
      text.unobserve(update);
    };
  }, []);
  return <pre data-testid="source">{value}</pre>;
}

function Fixture() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, height: '100%' }}>
      <div data-testid="full">
        <DocumentEditor text={text} undoManager={undoManager} label="документ" />
      </div>
      <div>
        <div data-testid="scoped">
          <DocumentEditor text={text} undoManager={undoManager} scope={locateTasks} label="блок" />
        </div>
        <Source />
      </div>
    </div>
  );
}

const container = document.getElementById('root');
if (container === null) throw new Error('Нет #root');
createRoot(container).render(<Fixture />);
