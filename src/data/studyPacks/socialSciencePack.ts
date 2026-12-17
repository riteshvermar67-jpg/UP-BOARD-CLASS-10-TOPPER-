import type { ChapterStudyPack } from './types.ts';
import { SOCIAL_SCIENCE_PACK_PART1 } from './socialSciencePackPart1.ts';
import { SOCIAL_SCIENCE_PACK_PART2 } from './socialSciencePackPart2.ts';

export const SOCIAL_SCIENCE_STUDY_PACK: ChapterStudyPack[] = [
  ...SOCIAL_SCIENCE_PACK_PART1,
  ...SOCIAL_SCIENCE_PACK_PART2,
];
