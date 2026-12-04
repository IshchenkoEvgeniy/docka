import { EditorView, showTooltip, type Tooltip } from '@codemirror/view';
import { t } from '../../../i18n';
import { asCommand } from './documentHotkeys';
import { insertPair, toggleInline } from './formatCommands';

const buttons = [
  ['hotkeys.bold', 'documents.toolbar.boldGlyph', toggleInline('**')],
  ['hotkeys.italic', 'documents.toolbar.italicGlyph', toggleInline('*')],
  ['hotkeys.strike', 'documents.toolbar.strikeGlyph', toggleInline('~~')],
  ['hotkeys.inlineCode', 'documents.toolbar.codeGlyph', toggleInline('`')],
  ['documents.toolbar.link', 'documents.toolbar.linkGlyph', insertPair('[[', ']]')],
] as const;

function create(view: EditorView) {
  const dom = document.createElement('div');
  dom.className = 'document-selection-toolbar';
  dom.setAttribute('role', 'toolbar');
  dom.setAttribute('aria-label', t('documents.selectionToolbar'));
  for (const [name, glyph, format] of buttons) {
    const label = t(name);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = t(glyph);
    button.title = label;
    button.setAttribute('aria-label', label);
    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    button.addEventListener('click', () => {
      if (!view.state.selection.main.empty) asCommand(format)(view);
      view.focus();
    });
    dom.append(button);
  }
  return { dom };
}

export const selectionToolbar = showTooltip.compute(
  ['selection', EditorView.editable],
  (state): Tooltip | null => {
    const range = state.selection.main;
    return range.empty || state.readOnly || !state.facet(EditorView.editable)
      ? null
      : { pos: range.from, end: range.to, above: true, create };
  },
);
