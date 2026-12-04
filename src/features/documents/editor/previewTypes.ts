import type { LinkStatus } from './linkSupport';

/** Элементы живого просмотра (ADR 0014): что спрятать, чем заменить, как оформить. */
export type PreviewItem =
  | { readonly kind: 'hide'; readonly from: number; readonly to: number }
  | { readonly kind: 'line'; readonly from: number; readonly className: string }
  | { readonly kind: 'bullet'; readonly from: number; readonly to: number }
  | { readonly kind: 'rule'; readonly from: number; readonly to: number }
  | { readonly kind: 'note'; readonly from: number; readonly to: number }
  | { readonly kind: 'tag'; readonly from: number; readonly to: number }
  | {
      readonly kind: 'image';
      readonly from: number;
      readonly to: number;
      /** Файл из assets/; null — внешний адрес (не загружается: без сети). */
      readonly asset: string | null;
      readonly alt: string;
    }
  | { readonly kind: 'file'; readonly from: number; readonly to: number; readonly asset: string }
  | {
      readonly kind: 'embed';
      readonly from: number;
      readonly to: number;
      readonly target: string;
      readonly heading: string | null;
    }
  | {
      readonly kind: 'link';
      readonly from: number;
      readonly to: number;
      readonly target: string;
      readonly status: LinkStatus;
    }
  | {
      readonly kind: 'checkbox';
      readonly from: number;
      readonly to: number;
      readonly checked: boolean;
    };

export interface PreviewRange {
  readonly from: number;
  readonly to: number;
}
