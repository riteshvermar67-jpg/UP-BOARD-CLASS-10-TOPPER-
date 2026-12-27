import type { Language, SubjectMeta, UserProfile } from '../types.ts';
import { SUBJECTS } from '../data/syllabus.ts';
import { UpmspPapersSection } from './UpmspPapersSection.tsx';

interface Props {
  lang: Language;
  subjects?: SubjectMeta[];
  user: UserProfile | null;
  onOpenSubscription: () => void;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
  onOpenPyq?: () => void;
}

export function BoardPapersView({
  lang,
  subjects = SUBJECTS,
  user,
  onOpenSubscription,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  return (
    <UpmspPapersSection
      lang={lang}
      subjects={subjects}
      user={user}
      onOpenSubscription={onOpenSubscription}
      onOpenAuth={onOpenAuth}
      onOpenAdmin={onOpenAdmin}
    />
  );
}
