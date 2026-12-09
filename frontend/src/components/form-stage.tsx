import { SceneStage } from '@/scene/scene-stage';
import type { Brief } from '@/lib/types';
import { HeroCopy } from './hero-copy';
import { PlanForm } from './plan-form';

interface FormStageProps {
  active: boolean;
  onSubmit: (brief: Brief) => void;
}

export function FormStage({ active, onSubmit }: FormStageProps) {
  return (
    <div className="relative mx-auto grid max-w-7xl gap-8 px-5 pt-6 pb-20 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:items-center md:gap-10 md:px-14 md:pt-12">
      <div className="pointer-events-none -mx-5 h-72 md:absolute md:inset-y-0 md:right-0 md:left-[30%] md:mx-0 md:h-auto">
        <SceneStage paused={!active} />
      </div>
      <div className="relative z-10">
        <HeroCopy />
      </div>
      <div className="relative z-10 w-full md:justify-self-end">
        <PlanForm onSubmit={onSubmit} />
      </div>
    </div>
  );
}
