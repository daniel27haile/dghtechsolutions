import { McqQuestion, Resource } from '../models';

/** One sample question for the home page hero, with the quiz it comes from. */
export interface DemoQuestion { resource: Resource; question: McqQuestion; }

/** How many sample questions a visitor can try in the hero before the "continue" step. */
export const DEMO_QUESTION_LIMIT = 3;

/** A question the hero can show: text, all four choices and a valid answer letter. */
export function isUsableQuestion(q: McqQuestion | null | undefined): q is McqQuestion {
  return !!q && !!q.question?.trim()
    && (['A', 'B', 'C', 'D'] as const).every(k => !!q.choices?.[k]?.trim())
    && ['A', 'B', 'C', 'D'].includes(q.correctAnswer);
}

/**
 * Picks a fresh set of sample questions for one visit: usable questions only, no repeated
 * question text, in random order, at most `limit`. The A–D choices are never shuffled,
 * because the answer letter and the explanation refer to them.
 * `random` is injectable so tests are deterministic.
 */
export function pickDemoQuestions(
  quizzes: { resource: Resource; questions: McqQuestion[] | null | undefined }[],
  limit = DEMO_QUESTION_LIMIT,
  random: () => number = Math.random,
): DemoQuestion[] {
  const seen = new Set<string>();
  const pool: DemoQuestion[] = [];
  for (const { resource, questions } of quizzes) {
    for (const question of questions ?? []) {
      if (!isUsableQuestion(question)) continue;
      const key = question.question.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push({ resource, question });
    }
  }
  // Fisher–Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, limit));
}
