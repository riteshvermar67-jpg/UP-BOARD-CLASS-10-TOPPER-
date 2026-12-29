export function ensureHindiOnlyChapters(
  db: any,
  options?: { dryRun?: boolean; logger?: Pick<Console, 'log' | 'error'> }
): {
  scanned: number;
  updated: number;
  updatedMats: number;
  ch1Before: any;
  ch1After: any;
}
