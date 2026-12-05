import { JobApplication } from '../models';
import { isEndedStage } from './application-stages';

/** Practical steps between receiving an offer and saying yes. Shown with every offer. */
export const OFFER_NEXT_STEPS: readonly { title: string; detail: string }[] = [
  { title: 'Get it in writing', detail: 'Salary, start date, benefits and any conditions, all in one written offer.' },
  { title: 'Take time to review', detail: 'A day or two is normal. Asking questions or negotiating is expected.' },
  { title: 'Confirm the start', detail: 'Agree on your first day and ask what onboarding looks like.' },
  { title: 'Thank the people who helped', detail: 'Referrers, recruiters and interviewers will remember it.' },
];

/** Applications still in progress, other than `exceptId` (they need closing once an offer is accepted). */
export function otherOpenApplications(apps: JobApplication[], exceptId?: string | null): number {
  return (apps ?? []).filter(a => a._id !== exceptId && !isEndedStage(a.status)).length;
}

/** True when a save moved an application into Offer (not when it was already there). */
export function becameOffer(before: string | null | undefined, after: string | null | undefined): boolean {
  return after === 'Offer' && before !== 'Offer';
}
