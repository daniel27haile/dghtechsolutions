import { ApplicationStatus } from '../models';

/**
 * Stages where the interview process is over: an offer came in, the learner was rejected or
 * withdrew, or the company stopped responding. Past interviews stay in the history, but no
 * upcoming interview is offered or shown (form, reminders, calendar, overview).
 * Changing the stage back (e.g. the company gets back in touch) brings scheduling back.
 */
export const ENDED_STAGES: readonly ApplicationStatus[] = ['Offer', 'Rejected', 'Withdrawn', 'No Response'];

export function isEndedStage(stage: string | null | undefined): boolean {
  return (ENDED_STAGES as readonly string[]).includes(stage ?? '');
}

/** Follow-up reminders stop only when the application is closed for good. */
export function followUpsStopped(stage: string | null | undefined): boolean {
  return stage === 'Rejected' || stage === 'Withdrawn';
}

/** One-line explanation shown in the form when an ended stage is picked. */
export function endedStageNote(stage: string): string {
  switch (stage) {
    case 'Offer':       return 'Congratulations! Past interviews stay in the history; no new interview is needed.';
    case 'Rejected':    return 'Past interviews stay in the history. Scheduled ones no longer appear in reminders or the calendar.';
    case 'Withdrawn':   return 'Past interviews stay in the history. Scheduled ones no longer appear in reminders or the calendar.';
    case 'No Response': return 'If they get back to you, change the status to schedule an interview.';
    default:            return '';
  }
}
