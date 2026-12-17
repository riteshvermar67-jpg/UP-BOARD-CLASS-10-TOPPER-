import type { ChapterStudyPack } from './types.ts';
import { ENGLISH_STUDY_PACK_PART1 } from './englishPackPart1.ts';
import { ENGLISH_STUDY_PACK_PART2 } from './englishPackPart2.ts';
import { ENGLISH_STUDY_PACK_PART3 } from './englishPackPart3.ts';

export const ENGLISH_STUDY_PACK: ChapterStudyPack[] = [
  ...ENGLISH_STUDY_PACK_PART1,
  ...ENGLISH_STUDY_PACK_PART2,
  ...ENGLISH_STUDY_PACK_PART3,
];
