import type { ChapterStudyPack } from './types.ts';
import { HINDI_STUDY_PACK_PART1 } from './hindiPackPart1.ts';
import { HINDI_STUDY_PACK_PART2 } from './hindiPackPart2.ts';
import { HINDI_STUDY_PACK_PART3 } from './hindiPackPart3.ts';

export const HINDI_STUDY_PACK: ChapterStudyPack[] = [
  ...HINDI_STUDY_PACK_PART1,
  ...HINDI_STUDY_PACK_PART2,
  ...HINDI_STUDY_PACK_PART3,
];
