import type { Question } from '../types';
import { MCQ_QUESTIONS } from './mcq';
import { AUCTION_QUESTIONS } from './auction';
import { BELL_QUESTIONS } from './bell';
import { CAREER_QUESTIONS } from './career';

export const BUILTIN_QUESTIONS: Question[] = [
  ...MCQ_QUESTIONS,
  ...AUCTION_QUESTIONS,
  ...BELL_QUESTIONS,
  ...CAREER_QUESTIONS,
];
