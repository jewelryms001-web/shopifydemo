'use client';

import { ExternalLink, Play, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PIPELINE_STEPS } from '@/lib/demo-payload';
import { pipelineIcon } from '@/lib/pipeline-icons';
import styles from './portal.module.css';

type DemoRun = {
  id: number;
  source_url: string;
  status: string;
  shopify_title: string | null;
  shopify_handle: string | null;
  shopify_price: string | null;
  shopify_vendor: string | null;
  shopify_image: string | null;
  qa_score: number | null;
  variant_count: number | null;
  draft_url: string | null;
  created_at: string;
};

const STEP_MS = 720;

export function WorkflowTab() {
  const [run, setRun] = useState<DemoRun | null>(null);
  const [activeStep, setActiveStep] = useState(-1);
  const [running, setRunning] = useState(false);
  const [doneSteps, setDoneSteps] = useState<Set<string>>(new Set());

  const loadLatest = useCallback(async () => {
    const res = await fetch('/api/demo/latest');
    const data = await res.json();
    if (data.run) setRun(data.run);
  }, []);

  useEffect(() => {
    loadLatest();
  }, [loadLatest]);

  async function playDemo() {
    if (running) return;
    setRunning(true);
    setDoneSteps(new Set());
    setActiveStep(0);

    for (let i = 0; i < PIPELINE_STEPS.length; i++) {
      setActiveStep(i);
      await new Promise((r) => setTimeout(r, STEP_MS));
      setDoneSteps((prev) => new Set(prev).add(PIPELINE_STEPS[i].id));
    }

    setActiveStep(-1);
    const res = await fetch('/api/demo/run', { method: 'POST' });
    const data = await res.json();
    if (data.run) setRun(data.run);
    setRunning(false);
  }

  return (
    <div className={styles.workflowLayout}>
      <section className={styles.demoPanel}>
        <div className={styles.demoTop}>
          <button
            type="button"
            className={styles.runBtn}
            onClick={playDemo}
            disabled={running}
          >
            {running ? (
              <span className={styles.runBtnInner}>
                <span className={styles.spinner} aria-hidden />
                Running
              </span>
            ) : (
              <span className={styles.runBtnInner}>
                <Play size={16} fill="currentColor" aria-hidden />
                Demo run
              </span>
            )}
          </button>
          <button
            type="button"
            className={styles.ghostBtn}
            onClick={loadLatest}
            disabled={running}
            title="Reload last saved run"
          >
            <RotateCcw size={15} aria-hidden />
          </button>
        </div>

        <ol className={styles.stepRail} aria-label="Pipeline">
          {PIPELINE_STEPS.map((step, i) => {
            const Icon = pipelineIcon(step.icon);
            const isActive = activeStep === i;
            const isDone = doneSteps.has(step.id) || (!running && run?.status === 'complete');
            return (
              <li
                key={step.id}
                className={[
                  styles.stepNode,
                  isActive ? styles.stepNodeActive : '',
                  isDone ? styles.stepNodeDone : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className={styles.stepIconWrap}>
                  <Icon size={18} strokeWidth={2} aria-hidden />
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </li>
            );
          })}
        </ol>
      </section>

      <section
        className={[styles.shopifyCard, run ? styles.shopifyCardLive : ''].filter(Boolean).join(' ')}
        aria-live="polite"
      >
        {!run ? (
          <div className={styles.shopifyEmpty}>
            <ShoppingBagPlaceholder />
            <span>Run demo to preview Shopify draft</span>
          </div>
        ) : (
          <>
            <div className={styles.shopifyMedia}>
              {run.shopify_image ? (
                <img src={run.shopify_image} alt="" className={styles.shopifyImg} />
              ) : (
                <ShoppingBagPlaceholder />
              )}
              {run.qa_score != null && (
                <span className={styles.qaBadge}>{run.qa_score} QA</span>
              )}
            </div>
            <div className={styles.shopifyMeta}>
              <p className={styles.shopifyVendor}>{run.shopify_vendor}</p>
              <h2 className={styles.shopifyTitle}>{run.shopify_title}</h2>
              <p className={styles.shopifyPrice}>
                £{run.shopify_price}
                {run.variant_count != null && (
                  <span className={styles.variantCount}>{run.variant_count} variants</span>
                )}
              </p>
              {run.draft_url && (
                <a
                  className={styles.draftLink}
                  href={run.draft_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Draft in Shopify
                  <ExternalLink size={14} aria-hidden />
                </a>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function ShoppingBagPlaceholder() {
  const Icon = pipelineIcon('bag');
  return (
    <span className={styles.placeholderIcon}>
      <Icon size={28} strokeWidth={1.5} aria-hidden />
    </span>
  );
}
