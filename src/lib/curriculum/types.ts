import type { QuestionType } from '@/types/kingdom';

export type CurriculumBossSpriteId =
  | 'chalk-golem'
  | 'castle-goblin'
  | 'friendly-slime'
  | 'present-simple-dragon'
  | 'present-continuous-wizard'
  | 'royal-boss';

export interface CurriculumVocabItem {
  word: string;
  pos: string;
  meaningVi: string;
  exampleEn: string;
}

export interface CurriculumGrammarPoint {
  id: string;
  nameVi: string;
  formula: string;
  examplesEn: string[];
  commonMistakesVi: string[];
}

export interface CurriculumUnit {
  id: string;
  unitNumber: number;
  semester: 1 | 2;
  titleEn: string;
  titleVi: string;
  keywords: string[];
  vocabulary: CurriculumVocabItem[];
  grammarPoints: CurriculumGrammarPoint[];
  phonetics: { sounds: string; examples: string[] };
  communicationPatterns: string[];
  bossSuggestion: {
    bossName: string;
    bossSprite: CurriculumBossSpriteId;
    stageTitleVi: string;
    descriptionVi: string;
  };
}

export interface CurriculumBankExample {
  type: QuestionType;
  prompt: string;
  correctAnswer: string;
}

export interface CurriculumUnitMatch {
  unitId: string;
  unitNumber: number;
  semester: 1 | 2;
  titleEn: string;
  titleVi: string;
  score: number;
  matchedKeywords: string[];
  matchedGrammarVis: string[];
  sampleVocabulary: string[];
}

export interface CurriculumGroundingSummary {
  textbook: 'Global Success 6';
  matchedUnits: CurriculumUnitMatch[];
  matchedVocabulary: string[];
  matchedGrammarPoints: string[];
  dbExampleCount: number;
  summaryVi: string;
}

export interface CurriculumRetrievalQuery {
  topic: string;
  rawNotes?: string;
  knowledgeFocus?: 'vocabulary' | 'grammar' | 'communication' | 'mixed';
  difficultyLevel?: 'easy' | 'medium' | 'hard';
  questionCount?: number;
  preferredTypes?: QuestionType[];
}

export interface CurriculumRagContext {
  grounding: CurriculumGroundingSummary;
  units: CurriculumUnit[];
  vocabularyPool: CurriculumVocabItem[];
  grammarPool: CurriculumGrammarPoint[];
  dbExamples: CurriculumBankExample[];
  promptBlock: string;
}

export interface CurriculumGeneratedQuestion {
  type: QuestionType;
  prompt: string;
  options: string[];
  wordBank?: string[];
  correctAnswer: string;
  acceptedAnswers?: string[];
  hintVi?: string;
  explanationVi: string;
  ttsText?: string;
  points?: number;
}
