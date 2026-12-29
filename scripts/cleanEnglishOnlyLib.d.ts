export function ensureEnglishOnlyChapters(
  db: any,
  options?: { dryRun?: boolean; logger?: Pick<Console, 'log' | 'error'> }
): {
  chaptersUpdated: number;
  notesUpdated: number;
  materialsUpdated: number;
  mcqsUpdated: number;
  testQsUpdated: number;
}
