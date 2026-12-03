import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';
import type { AssetStore } from '../../../data';
import { t } from '../../../i18n';
import type { MediaSupport } from './mediaSupport';

/** Картинка из assets/: ждёт файл, если он ещё едет по Syncthing. */
export class ImageWidget extends WidgetType {
  private stop: (() => void) | null = null;

  constructor(
    private readonly asset: string | null,
    private readonly alt: string,
    private readonly assets: AssetStore | null,
  ) {
    super();
  }

  override eq(other: ImageWidget): boolean {
    return other.asset === this.asset && other.alt === this.alt && other.assets === this.assets;
  }

  toDOM(): HTMLElement {
    const frame = document.createElement('span');
    frame.className = 'cm-md-image';
    const { asset, assets } = this;
    if (asset === null || assets === null) {
      frame.textContent = this.alt;
      frame.classList.add('cm-md-image-missing');
      return frame;
    }
    const image = document.createElement('img');
    image.alt = this.alt;
    const show = () => {
      const state = assets.get(asset);
      if (state.status === 'ready') image.src = state.url;
      frame.classList.toggle('cm-md-image-missing', state.status !== 'ready');
    };
    show();
    this.stop = assets.subscribe(show);
    frame.append(image);
    return frame;
  }

  override destroy(): void {
    this.stop?.();
    this.stop = null;
  }
}

/** Вставка раздела другого документа: заголовок-ссылка и текст с живым просмотром. */
export class EmbedWidget extends WidgetType {
  private view: EditorView | null = null;

  constructor(
    private readonly target: string,
    private readonly heading: string | null,
    private readonly media: MediaSupport,
    /** Разбор и просмотр для текста вставки (передаёт живой просмотр — без цикла импортов). */
    private readonly render: () => Extension,
  ) {
    super();
  }

  override eq(other: EmbedWidget): boolean {
    return (
      other.target === this.target && other.heading === this.heading && other.media === this.media
    );
  }

  toDOM(): HTMLElement {
    const frame = document.createElement('div');
    frame.className = 'cm-md-embed';
    const title = document.createElement('button');
    title.type = 'button';
    title.className = 'cm-md-embed-title';
    title.textContent = this.heading === null ? this.target : `${this.target} › ${this.heading}`;
    title.addEventListener('mousedown', (event) => {
      event.preventDefault();
      this.media.openEmbed(this.target, this.heading);
    });
    const body = document.createElement('div');
    body.className = 'cm-md-embed-body';
    frame.append(title, body);
    void this.media.embed(this.target, this.heading).then((content) => {
      if (content === null) {
        body.textContent = t('documents.embed.missing');
        return;
      }
      // Вложенные вставки внутри вставки не раскрываются — нет зацикливания.
      this.view = new EditorView({
        parent: body,
        state: EditorState.create({
          doc: content.text,
          extensions: [this.render(), EditorView.editable.of(false), EditorView.lineWrapping],
        }),
      });
    });
    return frame;
  }

  override ignoreEvent(): boolean {
    return true;
  }

  override destroy(): void {
    this.view?.destroy();
    this.view = null;
  }
}
