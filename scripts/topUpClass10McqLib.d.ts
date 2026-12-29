import type Database from 'better-sqlite3';

export interface EnsureMcqResult {
  skipped: boolean;
  inserted: number;
  fixedDups: number;
  unresolvedCount: number;
  audit: {
    totalChapters: number;
    under20: number;
    diffMismatchUnder20: number;
    dupMcq: number;
    blankExp: number;
    totalMcqs: number;
    mathsCh1: {
      id: number;
      title_hi: string;
      total: number;
      easy: number;
      medium: number;
      hard: number;
    } | null;
  };
}

export const MCQ_TARGETS: {
  easy: number;
  medium: number;
  hard: number;
};
export const MCQ_TOTAL_TARGET: number;

export function ensureClass10McqCounts(
  db: Database.Database,
  options?: {
    dryRun?: boolean;
    banksDir?: string;
    logger?: Pick<Console, 'log' | 'warn' | 'error'>;
    verbose?: boolean;
  }
): Promise<EnsureMcqResult>;
