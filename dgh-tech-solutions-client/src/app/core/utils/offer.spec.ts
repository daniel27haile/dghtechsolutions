import { becameOffer, otherOpenApplications } from './offer';
import { JobApplication } from '../models';

const app = (id: string, status: string) => ({ _id: id, company: 'C', jobTitle: 'J', status, interviewRounds: [], followUps: [] } as unknown as JobApplication);

describe('offer helpers', () => {
  it('celebrates only the move into Offer', () => {
    expect(becameOffer('Interviewed', 'Offer')).toBeTrue();
    expect(becameOffer(null, 'Offer')).toBeTrue();          // created as an offer
    expect(becameOffer('Offer', 'Offer')).toBeFalse();      // edited, already an offer
    expect(becameOffer('Offer', 'Rejected')).toBeFalse();
  });

  it('counts the other applications still in progress', () => {
    const apps = [app('o', 'Offer'), app('a', 'Applied'), app('p', 'Preparing'), app('i', 'Interview scheduled'), app('r', 'Rejected'), app('n', 'No Response')];
    expect(otherOpenApplications(apps, 'o')).toBe(3);
  });
});
