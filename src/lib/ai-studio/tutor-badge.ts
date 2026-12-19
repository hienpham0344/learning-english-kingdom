import type { AiExplainSource } from '@/types/kingdom';

export type TutorSource = AiExplainSource | 'local_hint';

export function getTutorSourceBadge(source?: TutorSource) {
  if (source === 'ai') return { labelVi: 'CÔ GIÁO AI GIẢI THÍCH', isLiveAi: true };
  if (source === 'cache') return { labelVi: 'CÔ GIÁO AI (ĐÃ LƯU)', isLiveAi: true };
  return { labelVi: 'GỢI Ý CÔ GIÁO (OFFLINE)', isLiveAi: false };
}

export const getTutorBadge = getTutorSourceBadge;
