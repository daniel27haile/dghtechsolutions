import { caretAfterFormat, contactFields, emailError, formatPhone, knownMethod, linkedinError, linkedinUrl, phoneError, telHref } from './contact';

describe('contact helpers', () => {
  it('shows the fields each method uses', () => {
    expect(contactFields('Email')).toEqual({ email: true, phone: false, linkedin: false });
    expect(contactFields('Phone')).toEqual({ email: false, phone: true, linkedin: false });
    expect(contactFields('Email and phone')).toEqual({ email: true, phone: true, linkedin: false });
    expect(contactFields('LinkedIn')).toEqual({ email: false, phone: false, linkedin: true });
    expect(contactFields('Other')).toEqual({ email: false, phone: false, linkedin: false });
    expect(contactFields('')).toEqual({ email: false, phone: false, linkedin: false });
  });

  it('reads older free-text methods', () => {
    expect(knownMethod('email')).toBe('Email');
    expect(knownMethod('Phone call')).toBe('Phone');
    expect(knownMethod('linkedin message')).toBe('LinkedIn');
    expect(knownMethod('', 'a@b.co')).toBe('Email');
    expect(knownMethod('', 'a@b.co', '(206) 555-0123')).toBe('Email and phone');
    expect(knownMethod('Career fair')).toBe('Career fair');
    expect(knownMethod('', undefined, undefined, 'https://www.linkedin.com/in/jane')).toBe('LinkedIn');
  });

  it('checks email addresses', () => {
    expect(emailError('')).toBeNull();
    expect(emailError('jane@company.com')).toBeNull();
    expect(emailError('jane@company')).not.toBeNull();
    expect(emailError('jane company.com')).not.toBeNull();
  });

  it('formats US numbers as they are typed', () => {
    expect(formatPhone('206')).toBe('206');
    expect(formatPhone('2065')).toBe('(206) 5');
    expect(formatPhone('2065550123')).toBe('(206) 555-0123');
    expect(formatPhone('206-555-0123 ext')).toBe('(206) 555-0123');
    expect(formatPhone('12065550123')).toBe('+1 (206) 555-0123');
    expect(formatPhone('20655501234567')).toBe('(206) 555-0123');
  });

  it('keeps international numbers, with +1 in the US format', () => {
    expect(formatPhone('+1 206 555 0123')).toBe('+1 (206) 555-0123');
    expect(formatPhone('+44 20 7946 0958')).toBe('+44 20 7946 0958');
    expect(formatPhone('+44--20  79')).toBe('+44 20 79');
  });

  it('checks phone numbers', () => {
    expect(phoneError('')).toBeNull();
    expect(phoneError('(206) 555-0123')).toBeNull();
    expect(phoneError('(206) 555')).not.toBeNull();
    expect(phoneError('+1 (206) 555-0123')).toBeNull();
    expect(phoneError('+44 20 7946 0958')).toBeNull();
    expect(phoneError('+44 20')).not.toBeNull();
  });

  it('keeps the cursor after the same digit', () => {
    expect(caretAfterFormat('(206) 555-0123', 3)).toBe(4);
    expect(caretAfterFormat('(206) 555-0123', 4)).toBe(7);
    expect(caretAfterFormat('(206) 555-0123', 0)).toBe(0);
  });

  it('makes tel links', () => {
    expect(telHref('(206) 555-0123')).toBe('tel:2065550123');
    expect(telHref('+44 20 7946 0958')).toBe('tel:+442079460958');
  });

  it('cleans up LinkedIn links', () => {
    expect(linkedinUrl('')).toBe('');
    expect(linkedinUrl('linkedin.com/in/jane-doe')).toBe('https://www.linkedin.com/in/jane-doe');
    expect(linkedinUrl('www.linkedin.com/in/jane-doe/')).toBe('https://www.linkedin.com/in/jane-doe');
    expect(linkedinUrl(' https://www.LinkedIn.com/in/jane-doe?utm_source=share#about ')).toBe('https://www.linkedin.com/in/jane-doe');
    expect(linkedinUrl('http://uk.linkedin.com/in/jane')).toBe('https://uk.linkedin.com/in/jane');
    expect(linkedinUrl('https://notlinkedin.com/in/jane')).toBeNull();
    expect(linkedinUrl('https://linkedin.com.evil.io/in/jane')).toBeNull();
    expect(linkedinUrl('linkedin.com')).toBeNull();
    expect(linkedinUrl('javascript:alert(1)')).toBeNull();
    expect(linkedinError('jane doe')).not.toBeNull();
    expect(linkedinError('linkedin.com/in/jane')).toBeNull();
  });
});
