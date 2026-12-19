/** How a follow-up reached the recruiter. Email and phone methods show their own fields. */
export const CONTACT_METHODS = ['Email', 'Phone', 'Email and phone', 'LinkedIn', 'Other'] as const;
export type ContactMethod = typeof CONTACT_METHODS[number];

/** Which recruiter fields a contact method uses. */
export function contactFields(method: string | null | undefined): { email: boolean; phone: boolean; linkedin: boolean } {
  return {
    email: method === 'Email' || method === 'Email and phone',
    phone: method === 'Phone' || method === 'Email and phone',
    linkedin: method === 'LinkedIn',
  };
}

/**
 * The method an older follow-up meant. Before the list, the method was free text
 * ("email", "Phone call") and could be empty while an email was filled in.
 */
export function knownMethod(raw: string | null | undefined, email?: string, phone?: string, linkedin?: string): string {
  const v = (raw ?? '').trim().toLowerCase();
  const hit = CONTACT_METHODS.find(m => m.toLowerCase() === v);
  if (hit) return hit;
  if (/e-?mail/.test(v) && /phone|call/.test(v)) return 'Email and phone';
  if (/e-?mail/.test(v)) return 'Email';
  if (/phone|call|text/.test(v)) return 'Phone';
  if (/linked/.test(v)) return 'LinkedIn';
  if (!v) return email && phone ? 'Email and phone' : email ? 'Email' : phone ? 'Phone' : linkedin ? 'LinkedIn' : '';
  return (raw ?? '').trim();   // something else they typed: kept as is
}

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function emailError(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  return EMAIL.test(v) && v.length <= 200 ? null : 'Enter an email address like name@company.com.';
}

const digitsOf = (s: string) => s.replace(/\D/g, '');

/** US and Canada: (206) 555-0123, with separators only once the next digit is typed. */
function nanp(d: string): string {
  if (d.length <= 3) return d;
  if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 10)}`;
}

/**
 * Formats a phone number as it is typed. A number starting with + is international:
 * +1 numbers get the US format, others keep the spacing the learner typed.
 */
export function formatPhone(raw: string): string {
  const v = raw.trimStart();
  if (v.startsWith('+')) {
    const d = digitsOf(v).slice(0, 15);
    if (d.startsWith('1')) return d.length > 1 ? `+1 ${nanp(d.slice(1, 11))}` : '+1';
    let out = '+', count = 0;
    for (const ch of v.slice(1)) {
      if (/\d/.test(ch) && count < 15) { out += ch; count++; }
      else if (/[\s().-]/.test(ch) && count > 0 && !out.endsWith(' ')) out += ' ';
    }
    return out;
  }
  const d = digitsOf(v);
  if (d.length === 11 && d.startsWith('1')) return `+1 ${nanp(d.slice(1))}`;
  return nanp(d.slice(0, 10));
}

export function phoneError(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  const d = digitsOf(v);
  if (v.startsWith('+')) {
    if (d.startsWith('1')) return d.length === 11 ? null : 'Enter a 10-digit number after +1.';
    return d.length >= 8 && d.length <= 15 ? null : 'Enter the country code and number, 8 to 15 digits.';
  }
  return d.length === 10 ? null : 'Enter a 10-digit phone number, or start with + and the country code.';
}

/**
 * Where the cursor goes after formatting: after the same number of digits as before,
 * so typing or deleting in the middle does not jump to the end.
 */
export function caretAfterFormat(formatted: string, digitsBeforeCaret: number): number {
  if (digitsBeforeCaret <= 0) return formatted.startsWith('+') ? 1 : 0;
  let seen = 0;
  for (let i = 0; i < formatted.length; i++) {
    if (/\d/.test(formatted[i]) && ++seen === digitsBeforeCaret) return i + 1;
  }
  return formatted.length;
}

/** For tel: links. */
export function telHref(value: string): string {
  const v = value.trim();
  return 'tel:' + (v.startsWith('+') ? '+' : '') + digitsOf(v);
}

/**
 * A LinkedIn link as one clean form: https://www.linkedin.com/in/jane-doe. Accepts a pasted
 * link with or without https:// or www., and drops tracking (?…, #…) and a trailing slash.
 * Returns '' for an empty value and null when it is not a linkedin.com link.
 */
export function linkedinUrl(raw: string): string | null {
  let v = raw.trim();
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '');
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null;
  const path = u.pathname.replace(/\/+$/, '');
  if (!path) return null;
  const out = `https://${host === 'linkedin.com' ? 'www.linkedin.com' : host}${path}`;
  return out.length <= 300 ? out : null;
}

export function linkedinError(value: string): string | null {
  if (!value.trim()) return null;
  return linkedinUrl(value) === null ? 'Paste a LinkedIn profile link, like linkedin.com/in/jane-doe.' : null;
}
