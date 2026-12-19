import { AskedQuestion, InterviewRound } from '../models';

/** "1. ", "2) ", "(3) ", "- ", "* ", "• " at the start of a line. */
const LIST_MARK = /^\s*(?:\(?\d{1,3}[.)]|[-*•–])\s+/;

/** One question per non-empty line, without list numbers or bullets. */
export function parseQuestionLines(text: string | null | undefined): string[] {
  return (text ?? '').split(/\r?\n/).map(line => line.replace(LIST_MARK, '').trim()).filter(Boolean);
}

/**
 * The questions asked in a completed round. Rounds logged before questions became a list
 * keep them as text; those are read one question per line.
 */
export function roundQuestions(round: InterviewRound): AskedQuestion[] {
  if (round.askedQuestions?.length) return round.askedQuestions;
  if (round.status !== 'completed') return [];
  return parseQuestionLines(round.questions).map(question => ({ question }));
}
