import type { PipelineSignalEvent } from '../src/types/vibe.js';

export type CreativeJobStatus = 'running' | 'done' | 'error';

export interface CreativeJobRecord<TResult = unknown> {
  id: string;
  kind: 'plan' | 'build';
  status: CreativeJobStatus;
  createdAt: number;
  updatedAt: number;
  signals: PipelineSignalEvent[];
  result?: TResult;
  error?: string;
  retryable?: boolean;
}

const JOB_TTL_MS = 30 * 60 * 1000;

export class CreativeJobStore {
  private jobs = new Map<string, CreativeJobRecord>();

  public createJob<TResult>(kind: 'plan' | 'build'): CreativeJobRecord<TResult> {
    this.pruneExpired();
    const now = Date.now();
    const id = `job-${kind}-${now}-${Math.random().toString(36).slice(2, 8)}`;
    const record: CreativeJobRecord<TResult> = {
      id,
      kind,
      status: 'running',
      createdAt: now,
      updatedAt: now,
      signals: [],
    };
    this.jobs.set(id, record);
    return record;
  }

  public pushSignal(jobId: string, signal: PipelineSignalEvent): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.updatedAt = Date.now();
    const existingIdx = job.signals.findIndex((s) => s.phase === signal.phase);
    if (existingIdx >= 0) {
      job.signals[existingIdx] = signal;
    } else {
      job.signals.push(signal);
    }
  }

  public completeJob<TResult>(jobId: string, result: TResult): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.status = 'done';
    job.result = result;
    job.updatedAt = Date.now();
  }

  public failJob(jobId: string, error: string, retryable = true): void {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.status = 'error';
    job.error = error;
    job.retryable = retryable;
    job.updatedAt = Date.now();
  }

  public getJob(jobId: string): CreativeJobRecord | null {
    this.pruneExpired();
    return this.jobs.get(jobId) ?? null;
  }

  private pruneExpired(): void {
    const cutoff = Date.now() - JOB_TTL_MS;
    for (const [id, job] of this.jobs.entries()) {
      if (job.updatedAt < cutoff) {
        this.jobs.delete(id);
      }
    }
  }
}
