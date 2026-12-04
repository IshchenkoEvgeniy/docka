import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  search,
  SearchQuery,
  setSearchQuery,
} from '@codemirror/search';
import { syntaxTree } from '@codemirror/language';
import { type Extension } from '@codemirror/state';
import { EditorView, panels, type Panel } from '@codemirror/view';
import { t } from '../../../i18n';
import { frontmatterField } from './frontmatterHider';

function closeFind(view: EditorView): void {
  const selected = view.state.selection.main;
  if (!selected.empty) {
    for (
      let node = syntaxTree(view.state).resolveInner(selected.from, 1);
      node.parent !== null;
      node = node.parent
    ) {
      if (node.name !== 'Table' || selected.to > node.to) continue;
      view.dispatch({ selection: { anchor: view.state.doc.lineAt(node.from).from } });
      break;
    }
  }
  closeSearchPanel(view);
}

function searchInput(view: EditorView): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'search';
  input.placeholder = t('documents.find.query');
  input.setAttribute('aria-label', t('documents.find.query'));
  input.setAttribute('main-field', 'true');
  input.value = getSearchQuery(view.state).search;
  input.addEventListener('input', () => {
    view.dispatch({
      effects: setSearchQuery.of(
        new SearchQuery({
          search: input.value,
          literal: true,
          test: (_match, state, from) =>
            from >= (state.field(frontmatterField, false)?.bodyFrom ?? 0),
        }),
      ),
    });
  });
  return input;
}

function searchButton(title: string, label: string, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.textContent = label;
  button.addEventListener('click', run);
  return button;
}

function findPanel(view: EditorView): Panel {
  const dom = Object.assign(document.createElement('div'), { className: 'document-find' });
  dom.setAttribute('role', 'search');
  dom.setAttribute('aria-label', t('documents.find.title'));
  const input = searchInput(view);
  dom.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeFind(view);
    else if (event.key === 'Enter' && event.target === input) {
      (event.shiftKey ? findPrevious : findNext)(view);
    } else return;
    event.preventDefault();
  });
  const feedback = document.createElement('span');
  feedback.setAttribute('role', 'status');
  const previous = searchButton(t('documents.find.previous'), '↑', () => {
    findPrevious(view);
  });
  const next = searchButton(t('documents.find.next'), '↓', () => {
    findNext(view);
  });
  dom.append(
    input,
    previous,
    next,
    searchButton(t('common.close'), '×', () => {
      closeFind(view);
    }),
    feedback,
  );
  const refresh = () => {
    const query = getSearchQuery(view.state);
    if (query.search !== input.value) input.value = query.search;
    const noMatch = query.valid && query.getCursor(view.state).next().done === true;
    previous.disabled = next.disabled = !query.valid || noMatch;
    feedback.textContent = noMatch ? t('documents.find.empty') : '';
  };
  refresh();
  return {
    dom,
    top: true,
    mount() {
      input.focus({ preventScroll: true });
      input.select();
    },
    update(update) {
      if (update.docChanged || !getSearchQuery(update.state).eq(getSearchQuery(update.startState)))
        refresh();
    },
  };
}

export function documentFind(topContainer: HTMLElement): Extension {
  return [
    panels({ topContainer }),
    search({
      top: true,
      literal: true,
      createPanel: findPanel,
      scrollToMatch: (range) => EditorView.scrollIntoView(range, { y: 'center' }),
    }),
  ];
}
