import type Database from 'better-sqlite3';

export interface EnsureQaResult {
  skipped: boolean;
  inserted: number;
  fixedCh8Dup: boolean;
  unresolvedCount: number;
  audit: {
    totalChapters: number;
    deficitChapters: number;
    dupQ: number;
    blankA: number;
    mathsCh1: { id: number; title_hi: string; vsa: number; sa: number; la: number } | null;
  };
}

export const QA_TARGETS: {
  very_short_answer: number;
  short_answer: number;
  long_answer: number;
};

export function ensureClass10QaCounts(
  db: Database.Database,
  options?: {
    dryRun?: boolean;
    banksDir?: string;
    logger?: Pick<Console, 'log' | 'warn' | 'error'>;
    verbose?: boolean;
  }
): Promise<EnsureQaResult>;
