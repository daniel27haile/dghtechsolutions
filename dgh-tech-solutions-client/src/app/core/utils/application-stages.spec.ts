import { endedStageNote, followUpsStopped, isEndedStage } from './application-stages';

describe('application stages', () => {
  it('treats Offer, Rejected, Withdrawn and No Response as ended', () => {
    expect(['Offer', 'Rejected', 'Withdrawn', 'No Response'].every(isEndedStage)).toBeTrue();
    expect(['Preparing', 'Applied', 'Interview scheduled', 'Interviewed'].some(isEndedStage)).toBeFalse();
  });

  it('stops follow-up reminders only for rejected or withdrawn', () => {
    expect(followUpsStopped('Rejected')).toBeTrue();
    expect(followUpsStopped('No Response')).toBeFalse();
    expect(followUpsStopped('Offer')).toBeFalse();
  });

  it('explains every ended stage in the form', () => {
    expect(['Offer', 'Rejected', 'Withdrawn', 'No Response'].every(s => endedStageNote(s).length > 0)).toBeTrue();
    expect(endedStageNote('Applied')).toBe('');
  });
});
