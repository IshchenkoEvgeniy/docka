import { z } from 'zod';
import { escapeMarkdown } from '../../core';
import { t } from '../../i18n';
import { defineElement } from '../defineElement';
import { fileLinkMarkdown } from '../markdown';
import type { ElementViewProps } from '../types';
import { useAsset } from './useAsset';
import styles from './Image.module.css';

/** Предел длины комментария к картинке. */
export const IMAGE_COMMENT_LIMIT = 2000;

/** Картинка: файл в assets/ проекта по имени-хэшу, её исходный размер и комментарий. */
const ImageDataSchema = z.object({
  asset: z.string().max(80),
  naturalWidth: z.number().positive().max(100_000),
  naturalHeight: z.number().positive().max(100_000),
  name: z.string().max(260).optional(),
  comment: z.string().max(IMAGE_COMMENT_LIMIT).optional(),
});
type ImageData = z.infer<typeof ImageDataSchema>;

const commentOf = (data: ImageData): string => data.comment?.trim() ?? '';

function ImageComment({ data }: { readonly data: ImageData }) {
  const comment = commentOf(data);
  if (comment === '') return null;
  return (
    <p className={styles.comment} title={comment} aria-label={t('elements.image.comment')}>
      {comment}
    </p>
  );
}

function ImageView({ data }: ElementViewProps<ImageData>) {
  const asset = useAsset(data.asset);
  if (asset.status === 'ready')
    return (
      <div className={styles.frame}>
        <img className={styles.image} src={asset.url} alt={data.name ?? ''} draggable={false} />
        <ImageComment data={data} />
      </div>
    );
  return (
    <div
      className={styles.placeholder}
      data-asset-loading={asset.status === 'loading' ? '' : undefined}
    >
      {asset.status === 'missing' ? t('elements.image.syncing') : ''}
    </div>
  );
}

/** На весь экран: картинка целиком по центру, комментарий под ней полностью. */
function ImageFullView({ data }: ElementViewProps<ImageData>) {
  const asset = useAsset(data.asset);
  if (asset.status !== 'ready')
    return <p className={styles.viewerMessage}>{t('elements.image.syncing')}</p>;
  const comment = commentOf(data);
  return (
    <figure className={styles.viewerFigure}>
      <img
        className={styles.viewerImage}
        src={asset.url}
        alt={data.name ?? t('elements.image.alt')}
      />
      {comment !== '' && <figcaption className={styles.viewerComment}>{comment}</figcaption>}
    </figure>
  );
}

export const image = defineElement<ImageData>({
  type: 'image',
  label: () => t('elementTypes.image'),
  dataSchema: ImageDataSchema,
  defaultSize: { width: 320, height: 240 },
  minSize: { width: 32, height: 32 },
  resize: 'aspect',
  richText: false,
  activate: 'view',
  createData: () => ({ asset: '', naturalWidth: 1, naturalHeight: 1 }),
  View: ImageView,
  picture: (data) => data.asset,
  Viewer: ImageFullView,
  comment: {
    read: commentOf,
    write: (comment) => ({ comment: comment.trim().slice(0, IMAGE_COMMENT_LIMIT) }),
  },
  toPlainText: (data) =>
    [data.name ?? '', commentOf(data)].filter((part) => part !== '').join('\n'),
  toMarkdown: (data, _rich, context) => {
    const name = data.name ?? '';
    const link = fileLinkMarkdown(name, context.asset(data.asset, name), true);
    const comment = commentOf(data);
    return comment === '' ? link : `${link}\n\n${escapeMarkdown(comment)}`;
  },
});
