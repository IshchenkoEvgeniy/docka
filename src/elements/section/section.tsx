import {
  LEGEND_STATUSES,
  escapeMarkdown,
  richTextToMarkdown,
  richTextToPlain,
  type RichNode,
} from '../../core';
import { t } from '../../i18n';
import { defineElement } from '../defineElement';
import { countTasks } from '../taskItems';
import type { ElementMenuAction } from '../types';
import {
  SECTION_TYPE,
  SECTION_VIEWS,
  SectionDataSchema,
  sectionTasks,
  type SectionData,
} from './schema';
import { liveSchemeTexts, schemeMarkdownLines } from './scheme';
import { SectionPanel } from './SectionPanel';
import { SectionView } from './SectionView';

const notesText = (rich: readonly RichNode[] | null) =>
  rich === null ? '' : richTextToPlain(rich);
const filledTasks = (data: SectionData) =>
  sectionTasks(data).filter((item) => item.text.trim() !== '');

function sectionMarkdown(data: SectionData, rich: readonly RichNode[] | null): string {
  const status = data.status ?? null;
  const head = [
    `**${escapeMarkdown(data.title.trim() || t('elements.section.untitled'))}**`,
    ...(status === null ? [] : [t(`legend.status.${status}`)]),
  ].join(' · ');
  const tasks = filledTasks(data).map(
    (item) => `- [${item.done ? 'x' : ' '}] ${escapeMarkdown(item.text)}`,
  );
  const scheme = schemeMarkdownLines(data.scheme, escapeMarkdown);
  const notes = rich === null ? '' : richTextToMarkdown(rich);
  return [head, tasks.join('\n'), scheme.join('\n'), notes]
    .filter((part) => part.trim() !== '')
    .join('\n\n');
}

/** Вид, статус и «основа» меняются в меню элемента: это поля data секции. */
function sectionMenu(data: SectionData): ElementMenuAction[] {
  const status = data.status ?? null;
  return [
    ...SECTION_VIEWS.map((view) => ({
      id: `view-${view}`,
      label: t(`elements.section.view.${view}`),
      checked: (data.view ?? 'pill') === view,
      changes: { view },
    })),
    ...LEGEND_STATUSES.map((value) => ({
      id: `status-${value}`,
      label: t(`legend.status.${value}`),
      checked: status === value,
      changes: { status: value },
    })),
    {
      id: 'status-none',
      label: t('board.menu.noStatus'),
      checked: status === null,
      changes: { status: null },
    },
    {
      id: 'foundation',
      label: t('board.menu.foundation'),
      checked: data.foundation === true,
      changes: { foundation: data.foundation !== true },
    },
  ];
}

/** Узел карты развития (ADR 0018): плашка или мини; задачи, схема, заметки — в окне секции. */
export const section = defineElement<SectionData>({
  type: SECTION_TYPE,
  label: () => t('elementTypes.section'),
  dataSchema: SectionDataSchema,
  defaultSize: { width: 240, height: 56 },
  minSize: { width: 120, height: 32 },
  resize: 'width',
  richText: true,
  activate: 'panel',
  editOnCreate: false,
  createData: () => ({ title: t('elements.section.newTitle') }),
  View: SectionView,
  Panel: SectionPanel,
  openTasks: (data) => {
    const count = countTasks(sectionTasks(data));
    return count.total - count.done;
  },
  summary: (data) => {
    const count = countTasks(sectionTasks(data));
    return [
      `status=${data.status ?? 'none'}`,
      `tasks=${String(count.done)}/${String(count.total)}`,
      ...(data.foundation === true ? ['foundation'] : []),
      ...(data.view === 'mini' ? ['view=mini'] : []),
    ].join(' ');
  },
  toPlainText: (data, rich) =>
    [
      data.title,
      ...filledTasks(data).map((item) => `${item.done ? '[x]' : '[ ]'} ${item.text}`),
      ...liveSchemeTexts(data.scheme),
      notesText(rich),
    ]
      .filter((line) => line.trim() !== '')
      .join('\n'),
  toMarkdown: (data, rich) => sectionMarkdown(data, rich),
  menuActions: sectionMenu,
});
