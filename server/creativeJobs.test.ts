import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CreativeJobStore } from './creativeJobs.js';

describe('CreativeJobStore', () => {
  it('tracks job lifecycle from running signals to completion cleanly', () => {
    const store = new CreativeJobStore();
    const job = store.createJob<{ ok: boolean }>('plan');
    assert.equal(job.status, 'running');
    assert.equal(job.signals.length, 0);

    store.pushSignal(job.id, {
      phase: 'research',
      status: 'running',
      label: 'Researching',
    });
    store.pushSignal(job.id, {
      phase: 'research',
      status: 'done',
      label: 'Research done',
      elapsedMs: 1200,
    });

    const mid = store.getJob(job.id);
    assert.equal(mid?.signals.length, 1);
    assert.equal(mid?.signals[0].status, 'done');

    store.completeJob(job.id, { ok: true });
    const done = store.getJob(job.id);
    assert.equal(done?.status, 'done');
    assert.deepEqual(done?.result, { ok: true });
  });

  it('records terminal error state without losing prior signals', () => {
    const store = new CreativeJobStore();
    const job = store.createJob('build');
    store.pushSignal(job.id, {
      phase: 'world',
      status: 'running',
      label: 'Building world',
    });
    store.failJob(job.id, 'Upstream error', true);

    const failed = store.getJob(job.id);
    assert.equal(failed?.status, 'error');
    assert.equal(failed?.error, 'Upstream error');
    assert.equal(failed?.signals.length, 1);
  });
});
