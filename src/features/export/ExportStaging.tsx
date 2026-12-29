import type { Ref } from 'react';
import { EntityContext, useEntityLinks } from '../../elements';
import type { ExportJob } from './exportJob';
import { ExportScene } from './ExportScene';

/** Скрытая сцена задания; карточки сущностей читают файлы через учёт задания. */
export function ExportStaging({
  job,
  transparent,
  light = false,
  sceneRef,
}: {
  readonly job: ExportJob | null;
  readonly transparent: boolean;
  readonly light?: boolean;
  readonly sceneRef: Ref<HTMLDivElement>;
}) {
  const entities = useEntityLinks();
  if (job === null) return null;
  return (
    <EntityContext.Provider
      value={entities === null ? null : { ...entities, assets: job.tracker.assets }}
    >
      <ExportScene
        key={job.key}
        plan={job.plan}
        runtime={job.runtime}
        transparent={transparent}
        light={light}
        sceneRef={sceneRef}
      />
    </EntityContext.Provider>
  );
}
