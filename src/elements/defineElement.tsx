import { memo, useMemo, type ComponentType } from 'react';
import type { z } from 'zod';
import { escapeMarkdown, richTextToMarkdown, type BoardElement } from '../core';
import { ElementPlaceholder } from './ElementPlaceholder';
import type {
  ElementData,
  ElementDefinition,
  ElementPanelProps,
  ElementViewProps,
  PanelContext,
  RegisteredComment,
  RegisteredElement,
} from './types';

function registerComment<D extends ElementData>(
  definition: ElementDefinition<D>,
  parse: (data: Readonly<Record<string, unknown>>) => D | null,
): RegisteredComment | null {
  const { comment } = definition;
  if (comment === undefined) return null;
  return {
    read: (element) => {
      const data = parse(element.data);
      return data === null ? '' : comment.read(data);
    },
    changes: (text) => comment.write(text),
  };
}

/** Просмотр или окно элемента вне холста: те же проверка данных и заглушка, что у карточки. */
function wrapWhole<D extends ElementData>(
  Component: ComponentType<ElementViewProps<D>> | undefined,
  dataSchema: z.ZodType<D>,
): ComponentType<{ readonly element: BoardElement }> | null {
  if (Component === undefined) return null;
  return memo(function RenderWhole({ element }: { readonly element: BoardElement }) {
    const parsed = useMemo(() => dataSchema.safeParse(element.data), [element.data]);
    if (!parsed.success) return <ElementPlaceholder reason="broken" />;
    return <Component element={element} data={parsed.data} editing={false} />;
  });
}

/** Окно элемента: как просмотр, плюс связи и переход, которые даёт доска. */
function wrapPanel<D extends ElementData>(
  Component: ComponentType<ElementPanelProps<D>> | undefined,
  dataSchema: z.ZodType<D>,
): ComponentType<PanelContext & { readonly element: BoardElement }> | null {
  if (Component === undefined) return null;
  return memo(function RenderPanel({
    element,
    links,
    goTo,
  }: PanelContext & { readonly element: BoardElement }) {
    const parsed = useMemo(() => dataSchema.safeParse(element.data), [element.data]);
    if (!parsed.success) return <ElementPlaceholder reason="broken" />;
    return (
      <Component element={element} data={parsed.data} editing={false} links={links} goTo={goTo} />
    );
  });
}

/** Регистрирует тип: битые данные из файла показываются заглушкой, а не роняют доску. */
export function defineElement<D extends ElementData>(
  definition: ElementDefinition<D>,
): RegisteredElement {
  const { View, dataSchema, toRichText, reference } = definition;
  const parse = (data: Readonly<Record<string, unknown>>): D | null => {
    const parsed = dataSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  };
  const Render = memo(function Render({
    element,
    editing,
  }: {
    readonly element: BoardElement;
    readonly editing: boolean;
  }) {
    const parsed = useMemo(() => dataSchema.safeParse(element.data), [element.data]);
    if (!parsed.success) return <ElementPlaceholder reason="broken" />;
    return <View element={element} data={parsed.data} editing={editing} />;
  });
  return {
    type: definition.type,
    label: definition.label,
    openTasks: (element) => {
      const data = parse(element.data);
      return data === null || definition.openTasks === undefined ? 0 : definition.openTasks(data);
    },
    summary: (element) => {
      const data = parse(element.data);
      return data === null || definition.summary === undefined ? '' : definition.summary(data);
    },
    defaultSize: definition.defaultSize,
    minSize: definition.minSize,
    resize: definition.resize,
    richText: definition.richText,
    activate: definition.activate,
    container: definition.container ?? false,
    region: definition.region ?? false,
    editOnCreate: definition.editOnCreate ?? definition.activate === 'edit',
    createData: definition.createData,
    Render,
    toPlainText: (element, rich) => {
      const parsed = dataSchema.safeParse(element.data);
      return parsed.success ? definition.toPlainText(parsed.data, rich) : '';
    },
    toMarkdown: (element, rich, context) => {
      const data = parse(element.data);
      if (data === null) return '';
      if (definition.toMarkdown !== undefined) return definition.toMarkdown(data, rich, context);
      if (definition.richText && rich !== null) return richTextToMarkdown(rich);
      return escapeMarkdown(definition.toPlainText(data, rich));
    },
    toRichText: (element, rich) => {
      if (toRichText === undefined) return null;
      const parsed = dataSchema.safeParse(element.data);
      return parsed.success ? toRichText(parsed.data, rich) : rich;
    },
    target: (element) => {
      const data = parse(element.data);
      return data === null || definition.target === undefined ? null : definition.target(data);
    },
    withTarget: (raw, targetId) => {
      const data = parse(raw) ?? parse(definition.createData());
      return data === null || definition.withTarget === undefined
        ? null
        : definition.withTarget(data, targetId);
    },
    entityOf: (raw) => {
      const data = parse(raw);
      return data === null || reference === undefined ? null : reference.entityId(data);
    },
    withEntity: (raw, entityId) => {
      const data = parse(raw);
      return data === null || reference === undefined ? null : reference.withEntity(data, entityId);
    },
    menuActions: (element) => {
      const data = parse(element.data);
      return data === null || definition.menuActions === undefined
        ? []
        : definition.menuActions(data);
    },
    comment: registerComment(definition, parse),
    picture: (element) => {
      const data = parse(element.data);
      return data === null || definition.picture === undefined ? null : definition.picture(data);
    },
    Viewer: wrapWhole(definition.Viewer, dataSchema),
    Panel: wrapPanel(definition.Panel, dataSchema),
    fromPastedText: definition.fromPastedText ?? null,
    fromFile: definition.fromFile ?? null,
    enrichSource: (raw) => {
      const data = parse(raw);
      return data === null ? '' : (definition.enrichSource?.(data) ?? '');
    },
    enrich:
      definition.enrich === undefined
        ? null
        : async (raw, tools) => {
            const data = parse(raw);
            return data === null || definition.enrich === undefined
              ? null
              : definition.enrich(data, tools);
          },
  };
}
