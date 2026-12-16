import { timeLeftLabel } from './early-questions-card.component';

describe('early questions card: time left', () => {
  const now = Date.parse('2026-12-11T12:00:00Z');
  const at = (ms: number) => new Date(now + ms).toISOString();
  const H = 3600e3, M = 60e3;

  it('shows whole hours when 3 or more are left', () => {
    expect(timeLeftLabel(at(18 * H + 40 * M), now)).toBe('18 h left');
    expect(timeLeftLabel(at(3 * H), now)).toBe('3 h left');
  });

  it('shows hours and minutes under 3 hours, and minutes under 1 hour', () => {
    expect(timeLeftLabel(at(2 * H + 5 * M), now)).toBe('2 h 5 min left');
    expect(timeLeftLabel(at(1 * H), now)).toBe('1 h left');
    expect(timeLeftLabel(at(45 * M + 30e3), now)).toBe('45 min left');
  });

  it('says "Locking now" in the last minute or after', () => {
    expect(timeLeftLabel(at(30e3), now)).toBe('Locking now');
    expect(timeLeftLabel(at(-5 * M), now)).toBe('Locking now');
  });
});
