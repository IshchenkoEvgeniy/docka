import { Suspense, lazy, useEffect, useState } from 'react';
import { loadCameraMemory, loadDeviceSettings, loadSharedInbox } from '../data';
import {
  HomeScreen,
  ProjectScreen,
  SettingsScreen,
  WorkspaceContext,
  createWorkspace,
  useHistorySync,
  useSharedInbox,
  useWorkspace,
  useWorkspaceState,
  type Workspace,
} from '../features';
import { DEFAULT_LANGUAGE, t } from '../i18n';
import { Button, ErrorBoundary, applyTheme } from '../ui';
import { CanvasBenchmark } from './dev/CanvasBenchmark';
import { createPlatform } from './services';
import styles from './App.module.css';

// Замер редактора тянет CodeMirror — грузится только по своему адресу.
const EditorBenchmark = lazy(() =>
  import('./dev/EditorBenchmark').then((module) => ({ default: module.EditorBenchmark })),
);

async function startWorkspace(): Promise<Workspace> {
  const platform = await createPlatform();
  const defaults = {
    deviceName: t(`settings.defaultDeviceName.${platform.deviceKind}`),
    language: DEFAULT_LANGUAGE,
  };
  const settings = await loadDeviceSettings(platform.settingsFs, defaults, platform.ids);
  const services = await platform.complete(settings.projectsFolder);
  const cameras = await loadCameraMemory(services.settingsFs, services.clock);
  const inbox = await loadSharedInbox(services.settingsFs);
  return createWorkspace(services, settings, cameras, inbox);
}

function Screens() {
  useHistorySync();
  useSharedInbox();
  const route = useWorkspaceState((state) => state.route);
  const theme = useWorkspaceState((state) => state.settings.theme);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);
  if (route.screen === 'project')
    return (
      <ProjectScreen
        key={route.folder}
        folder={route.folder}
        boardId={route.boardId}
        documentId={route.documentId ?? null}
      />
    );
  if (route.screen === 'settings') return <SettingsScreen />;
  return <HomeScreen />;
}

/** Экран не нарисовался: данные на диске целы, с главного экрана можно продолжить. */
function ScreenFailure({ onRetry }: { readonly onRetry: () => void }) {
  const workspace = useWorkspace();
  return (
    <div className={styles.splash} role="alert">
      <p>{t('app.screenFailed')}</p>
      <Button
        variant="primary"
        onClick={() => {
          workspace.goHome();
          onRetry();
        }}
      >
        {t('app.goHome')}
      </Button>
    </div>
  );
}

type Startup =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly workspace: Workspace }
  | { readonly status: 'failed'; readonly error: string };

/** Запуск: службы платформы → настройки устройства → экраны. Замеры — по адресам #benchmark (холст) и #editor-benchmark (редактор документа). */
export function App() {
  const [startup, setStartup] = useState<Startup>({ status: 'loading' });
  useEffect(() => {
    startWorkspace().then(
      (workspace) => {
        setStartup({ status: 'ready', workspace });
      },
      (error: unknown) => {
        setStartup({ status: 'failed', error: String(error) });
      },
    );
  }, []);
  if (window.location.hash === '#benchmark') return <CanvasBenchmark />;
  if (window.location.hash === '#editor-benchmark')
    return (
      <Suspense fallback={<div className={styles.splash}>{t('app.loading')}</div>}>
        <EditorBenchmark />
      </Suspense>
    );
  if (startup.status !== 'ready')
    return (
      <div className={styles.splash}>
        {startup.status === 'failed'
          ? t('app.startFailed', { error: startup.error })
          : t('app.loading')}
      </div>
    );
  return (
    <WorkspaceContext.Provider value={startup.workspace}>
      <ErrorBoundary fallback={(_, retry) => <ScreenFailure onRetry={retry} />}>
        <Screens />
      </ErrorBoundary>
    </WorkspaceContext.Provider>
  );
}
