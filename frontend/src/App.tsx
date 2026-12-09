import { useEffect, useState } from 'react';
import { AgentRoom } from '@/components/agent-room';
import { FormStage } from '@/components/form-stage';
import { ResultDashboard } from '@/components/result-dashboard';
import { usePlanRun } from '@/hooks/use-plan-run';
import { PLANNER_SOURCE } from '@/lib/planner-source';
import type { Brief } from '@/lib/types';
import { cn } from '@/lib/utils';

type Stage = 'form' | 'room' | 'result';

const STAGE_PATH: Record<Stage, string> = {
  form: '/',
  room: '/room',
  result: '/result',
};

const NAV_ITEMS: Array<{ id: Stage; step: string; label: string }> = [
  { id: 'form', step: '01', label: 'Brief' },
  { id: 'room', step: '02', label: 'Agent Room' },
  { id: 'result', step: '03', label: 'Verified Plan' },
];

function stageFromLocation(): Stage {
  if (typeof window === 'undefined') return 'form';
  const path = window.location.pathname;
  if (path === '/room') return 'room';
  if (path === '/result') return 'result';
  return 'form';
}

const focusById = (id: string) => {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
};

export default function App() {
  const { state, start, reset } = usePlanRun(PLANNER_SOURCE);
  const [stage, setStage] = useState<Stage>('form');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.history.replaceState({ stage: 'form' }, '', `/${window.location.search}`);
    }
  }, []);

  const hasRun = state.status !== 'idle';
  const hasPlan = state.plan !== null;

  const navigate = (next: Stage, headingId?: string) => {
    setStage(next);
    if (typeof window !== 'undefined') {
      const targetPath = STAGE_PATH[next] + window.location.search;
      if (window.location.pathname + window.location.search !== targetPath) {
        window.history.pushState({ stage: next }, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    if (headingId) focusById(headingId);
  };

  useEffect(() => {
    const onPopState = () => {
      const target = stageFromLocation();
      if (target === 'result' && !hasPlan) {
        setStage(hasRun ? 'room' : 'form');
        return;
      }
      if (target === 'room' && !hasRun) {
        setStage('form');
        return;
      }
      setStage(target);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [hasPlan, hasRun]);

  const handleSubmit = (brief: Brief) => {
    try {
      window.localStorage.removeItem('agent-trio:checklist');
    } catch {
      // Ignore unavailable storage
    }
    start(brief);
    navigate('room', 'room-heading');
  };

  const handleBackToBrief = () => {
    reset();
    navigate('form', 'brief-heading');
  };

  const handleOpenResult = () => {
    navigate('result', 'result-heading');
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div aria-hidden="true" className="grid-lines pointer-events-none fixed inset-0 opacity-40" />
      <div className="noise flex-1 flex flex-col">
        <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3 md:px-14">
            <button
              type="button"
              onClick={() => navigate('form', 'brief-heading')}
              className="flex items-center gap-2.5 font-display text-2xl text-foreground transition-opacity hover:opacity-85"
            >
              <span
                aria-hidden="true"
                className="size-4 rounded-full border-2 border-primary shadow-[0_0_18px_var(--primary)]"
              />
              Agent Trio
            </button>

            <nav aria-label="Pages" className="inline-flex items-center gap-1 rounded-full border border-border bg-card p-1">
              {NAV_ITEMS.map((item) => {
                const disabled = (item.id === 'room' && !hasRun) || (item.id === 'result' && !hasPlan);
                const active = stage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={cn(
                      'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all',
                      active
                        ? 'bg-background text-foreground shadow-sm border border-border'
                        : 'text-muted-foreground hover:text-foreground',
                      disabled && 'pointer-events-none opacity-40',
                    )}
                  >
                    <span className="font-mono text-[0.7rem] text-primary">{item.step}</span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="hidden items-center gap-2 lg:flex">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 rounded-full',
                  PLANNER_SOURCE === 'demo' ? 'bg-mastermind' : 'bg-workhorse',
                )}
              />
              <p className="mono-label">{PLANNER_SOURCE === 'demo' ? 'Demo planner' : 'Live planner'}</p>
            </div>
          </div>
        </header>

        <main id="main" tabIndex={-1} className="relative z-10 flex-1 outline-none">
          {stage === 'form' && <FormStage active onSubmit={handleSubmit} />}
          {stage === 'room' && (
            <AgentRoom
              state={state}
              active
              onCancel={handleBackToBrief}
              onOpenResult={handleOpenResult}
            />
          )}
          {stage === 'result' && <ResultDashboard plan={state.plan} onPlanAgain={handleBackToBrief} />}
        </main>
      </div>
    </div>
  );
}
