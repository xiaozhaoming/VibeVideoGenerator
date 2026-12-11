import type { PipelineSignalEvent } from '../src/types/vibe.js';

export type CreativeJobStatus = 'running' | 'done' | 'error' | 'stale';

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
export const JOB_STALE_TIMEOUT_MS = 3 * 60 * 1000; // 3 minutes without progress -> stale
export const JOB_HARD_TIMEOUT_MS = 25 * 60 * 1000; // 25 minutes absolute server ceiling

export class JobConcurrencyError extends Error {
  public readonly activeJobId: string;
  constructor(kind: 'plan' | 'build', activeJobId: string) {
    super(
      kind === 'plan'
        ? '已有策划调研任务正在运行，请等待当前任务完成后再发起。'
        : '已有视频制作任务正在运行，请等待当前任务完成后再发起。'
    );
    this.name = 'JobConcurrencyError';
    this.activeJobId = activeJobId;
  }
}

export class CreativeJobStore {
  private jobs = new Map<string, CreativeJobRecord>();

  public createJob<TResult>(kind: 'plan' | 'build'): CreativeJobRecord<TResult> {
    this.evaluateRunningJobs();
    this.pruneExpired();

    // P2-1: Concurrency cap — allow at most 1 running job per kind
    for (const existing of this.jobs.values()) {
      if (existing.kind === kind && existing.status === 'running') {
        throw new JobConcurrencyError(kind, existing.id);
      }
    }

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
    if (!job || job.status !== 'running') return;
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
    if (!job || job.status !== 'running') return;
    job.status = 'done';
    job.result = result;
    job.updatedAt = Date.now();
  }

  public failJob(jobId: string, error: string, retryable = true): void {
    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'running') return;
    job.status = 'error';
    job.error = error;
    job.retryable = retryable;
    job.updatedAt = Date.now();
  }

  public getJob(jobId: string): CreativeJobRecord | null {
    this.evaluateRunningJobs();
    this.pruneExpired();
    return this.jobs.get(jobId) ?? null;
  }

  /**
   * P2-1: Server-authoritative liveness check.
   * - Marks a running job as `stale` if `updatedAt` has not advanced for >3 minutes.
   * - Marks a running job as `error` if total runtime exceeds 25 minutes.
   */
  public evaluateRunningJobs(now = Date.now()): void {
    for (const job of this.jobs.values()) {
      if (job.status !== 'running') continue;

      const lastSignal = job.signals[job.signals.length - 1];
      const stuckStage = lastSignal ? `${lastSignal.phase}（${lastSignal.label}）` : '初始化阶段';

      if (now - job.createdAt > JOB_HARD_TIMEOUT_MS) {
        job.status = 'error';
        job.error = `任务总耗时超过服务端 25 分钟上限（停留在：${stuckStage}），已自动终止，请重试。`;
        job.retryable = true;
        job.updatedAt = now;
        continue;
      }

      if (now - job.updatedAt > JOB_STALE_TIMEOUT_MS) {
        job.status = 'stale';
        job.error = `任务已超过 3 分钟无进度更新（卡在：${stuckStage}），判定为卡死，请重新发起。`;
        job.retryable = true;
        job.updatedAt = now;
      }
    }
  }

  private pruneExpired(): void {
    const cutoff = Date.now() - JOB_TTL_MS;
    for (const [id, job] of this.jobs.entries()) {
      if (job.status !== 'running' && job.updatedAt < cutoff) {
        this.jobs.delete(id);
      }
    }
  }
}
