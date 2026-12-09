import { useState } from 'react';
import { AgentRoom } from '@/components/agent-room';
import { FormStage } from '@/components/form-stage';
import { ResultDashboard } from '@/components/result-dashboard';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePlanRun } from '@/hooks/use-plan-run';
import { PLANNER_SOURCE } from '@/lib/planner-source';
import type { Brief } from '@/lib/types';

type Stage = 'form' | 'room' | 'result';

const isStage = (value: string): value is Stage => value === 'form' || value === 'room' || value === 'result';

const focusById = (id: string) => {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
};

export default function App() {
  const { state, start, reset } = usePlanRun(PLANNER_SOURCE);
  const [stage, setStage] = useState<Stage>('form');

  const hasRun = state.status !== 'idle';
  const hasPlan = state.plan !== null;

  const handleSubmit = (brief: Brief) => {
    start(brief);
    setStage('room');
    focusById('room-heading');
  };

  const handleBackToBrief = () => {
    reset();
    setStage('form');
    focusById('brief-heading');
  };

  const handleOpenResult = () => {
    setStage('result');
    focusById('result-heading');
  };

  const handleTabChange = (value: string) => {
    if (isStage(value)) setStage(value);
  };

  return (
    <Tabs value={stage} onValueChange={handleTabChange} className="min-h-dvh gap-0">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div aria-hidden="true" className="grid-lines pointer-events-none fixed inset-0 opacity-40" />
      <div className="noise min-h-dvh">
        <header className="sticky top-0 z-40 border-b border-border bg-background/75 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-14">
            <a href="#main" className="flex items-center gap-2.5 font-display text-2xl">
              <span
                aria-hidden="true"
                className="size-4 rounded-full border-2 border-primary shadow-[0_0_18px_var(--primary)]"
              />
              Agent Trio
            </a>
            <TabsList aria-label="Screens" className="h-auto rounded-full border border-border bg-card p-1">
              <TabsTrigger value="form" className="min-h-10 rounded-full px-4 text-sm">
                Form
              </TabsTrigger>
              <TabsTrigger value="room" disabled={!hasRun} className="min-h-10 rounded-full px-4 text-sm">
                Agent room
              </TabsTrigger>
              <TabsTrigger value="result" disabled={!hasPlan} className="min-h-10 rounded-full px-4 text-sm">
                Result
              </TabsTrigger>
            </TabsList>
            <p className="mono-label hidden lg:block">
              {PLANNER_SOURCE === 'demo' ? 'Demo planner' : 'Live planner'}
            </p>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="relative z-10 outline-none">
          <TabsContent value="form" forceMount className="m-0 outline-none">
            <FormStage active={stage === 'form'} onSubmit={handleSubmit} />
          </TabsContent>
          <TabsContent value="room" forceMount className="m-0 outline-none">
            <AgentRoom
              state={state}
              active={stage === 'room'}
              onCancel={handleBackToBrief}
              onOpenResult={handleOpenResult}
            />
          </TabsContent>
          <TabsContent value="result" forceMount className="m-0 outline-none">
            <ResultDashboard plan={state.plan} onPlanAgain={handleBackToBrief} />
          </TabsContent>
        </main>
      </div>
    </Tabs>
  );
}
