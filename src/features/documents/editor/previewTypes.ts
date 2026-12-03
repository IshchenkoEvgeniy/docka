import type { LinkStatus } from './linkSupport';

/** Элементы живого просмотра (ADR 0014): что спрятать, чем заменить, как оформить. */
export type PreviewItem =
  | { readonly kind: 'hide'; readonly from: number; readonly to: number }
  | { readonly kind: 'line'; readonly from: number; readonly className: string }
  | { readonly kind: 'bullet'; readonly from: number; readonly to: number }
  | { readonly kind: 'rule'; readonly from: number; readonly to: number }
  | { readonly kind: 'tag'; readonly from: number; readonly to: number }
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
