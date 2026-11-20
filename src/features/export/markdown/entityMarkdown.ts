import {
  escapeMarkdown,
  fieldValue,
  fieldsOf,
  markdownPath,
  optionsOf,
  richTextToMarkdown,
  selectedIds,
  type Entity,
  type EntityType,
  type FieldWithId,
  type RichNode,
} from '../../../core';
import { entityName, fieldName, optionName, typeName } from '../../../elements';
import { formatDate, formatNumber, t } from '../../../i18n';

/** Откуда берутся связанные сущности, длинные тексты и файлы картинок. */
export interface EntityMarkdownSource {
  readonly entities: ReadonlyMap<string, Entity>;
  readonly types: ReadonlyMap<string, EntityType>;
  readonly longText: (entityId: string, fieldId: string) => readonly RichNode[] | null;
  readonly asset: (asset: string, name: string) => string;
}

function relationNames(ids: readonly string[], source: EntityMarkdownSource): string {
  return ids
    .flatMap((id) => {
      const linked = source.entities.get(id);
      return linked?.deletedAt !== null ? [] : [entityName(linked.name)];
    })
    .join(', ');
}

/** Значение поля одной строкой Markdown; пустая строка — поле не заполнено. */
function valueMarkdown(entity: Entity, field: FieldWithId, source: EntityMarkdownSource): string {
  if (field.kind === 'relation')
    return escapeMarkdown(relationNames(selectedIds(field, entity.values), source));
  if (field.kind === 'select' || field.kind === 'multiSelect') {
    const chosen = new Set(selectedIds(field, entity.values));
    return escapeMarkdown(
      optionsOf(field)
        .filter((option) => chosen.has(option.id))
        .map(optionName)
        .join(', '),
    );
  }
  const value = fieldValue(field, entity.values);
  if (value === undefined) return '';
  if (field.kind === 'image' && typeof value === 'string') {
    const name = fieldName(field);
    return `![${escapeMarkdown(name)}](${markdownPath(source.asset(value, name))})`;
  }
  if (typeof value === 'boolean') return value ? t('entities.yes') : t('entities.no');
  if (typeof value === 'number') return formatNumber(value);
  if (field.kind === 'date' && typeof value === 'string') return formatDate(value);
  if (field.kind === 'url' && typeof value === 'string') return `<${value.replace(/[<>\s]/g, '')}>`;
  return typeof value === 'string' ? escapeMarkdown(value.replace(/\s*\n\s*/g, ' ')) : '';
}

/**
 * Сущность (ТЗ, раздел 9: «сущности → список полей»): заголовок с типом, короткие поля
 * списком, длинные тексты — отдельными абзацами под своим названием.
 */
export function entityMarkdown(entityId: string, source: EntityMarkdownSource): string {
  const entity = source.entities.get(entityId);
  if (entity?.deletedAt !== null) return '';
  const type = source.types.get(entity.typeId);
  const heading = `### ${escapeMarkdown(entityName(entity.name))}`;
  if (type === undefined) return heading;
  const fields = fieldsOf(type);
  const list = fields
    .filter((field) => field.kind !== 'longText')
    .flatMap((field) => {
      const value = valueMarkdown(entity, field, source);
      return value === '' ? [] : [`- **${escapeMarkdown(fieldName(field))}:** ${value}`];
    });
  const texts = fields
    .filter((field) => field.kind === 'longText')
    .flatMap((field) => {
      const rich = source.longText(entity.id, field.id);
      const body = rich === null ? '' : richTextToMarkdown(rich);
      return body === '' ? [] : [`**${escapeMarkdown(fieldName(field))}**\n\n${body}`];
    });
  return [`${heading} · ${escapeMarkdown(typeName(type))}`, list.join('\n'), ...texts]
    .filter((part) => part !== '')
    .join('\n\n');
}
