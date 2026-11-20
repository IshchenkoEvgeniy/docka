import { useEffect, useRef } from 'react';
import type { ElementRuntime } from '../../elements';
import { trackExportAssets } from './assets';
import { nextFrame } from './capture';
import type { ExportPlan } from './plan';

export function useMounted(): () => boolean {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  return () => active.current;
}

let jobCount = 0;

/** Сцена одного плана с учётом файлов, которые запросили её карточки. */
export function makeExportJob(plan: ExportPlan, runtime: ElementRuntime) {
  const tracker = trackExportAssets(runtime.assets);
  jobCount += 1;
  // Новая сцена на каждое задание: снимок правит размеры узла вручную, React их не вернёт.
  return { key: jobCount, plan, tracker, runtime: { ...runtime, assets: tracker.assets } };
}
export type ExportJob = ReturnType<typeof makeExportJob>;

/** Карточки сцены смонтированы, а файлы, которые они запросили (в два захода), прочитаны. */
export async function waitForScene(job: ExportJob): Promise<void> {
  await nextFrame();
  await nextFrame();
  await job.tracker.wait();
  await nextFrame();
  await job.tracker.wait();
  await nextFrame();
}
