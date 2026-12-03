import { Suspense, lazy } from 'react';
import { t } from '../../../i18n';
import type { DocumentScreenProps } from './DocumentScreen';

// Редактор (CodeMirror) нужен только на экране документа — грузится при первом открытии (ADR 0014).
const Screen = lazy(() =>
  import('./DocumentScreen').then((module) => ({ default: module.DocumentScreen })),
);

/** Экран документа с ленивой загрузкой редактора. */
export function LazyDocumentScreen(props: DocumentScreenProps) {
  return (
    <Suspense fallback={<p>{t('documents.screen.loading')}</p>}>
      <Screen {...props} />
    </Suspense>
  );
}
