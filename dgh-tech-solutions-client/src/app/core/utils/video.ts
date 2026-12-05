import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

export type VideoSource = { kind: 'iframe'; url: SafeResourceUrl } | { kind: 'file'; url: string } | { kind: 'link'; url: string };

/** Convert a lesson video URL into a safe embed. Only well-known hosts are embedded. */
export function toVideo(raw: string, san: DomSanitizer): VideoSource | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '');
  let embed = '';
  if (host === 'youtube.com' || host === 'm.youtube.com') embed = u.searchParams.get('v') ? `https://www.youtube-nocookie.com/embed/${u.searchParams.get('v')}` : '';
  else if (host === 'youtu.be') embed = `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
  else if (host === 'vimeo.com') embed = `https://player.vimeo.com/video/${u.pathname.split('/').filter(Boolean)[0] ?? ''}`;
  else if (host === 'player.vimeo.com' || host === 'youtube-nocookie.com') embed = u.toString();
  else if (host === 'loom.com') embed = u.toString().replace('/share/', '/embed/');
  if (embed && /^[\w:/.?=&%-]+$/.test(embed)) return { kind: 'iframe', url: san.bypassSecurityTrustResourceUrl(embed) };
  if (/\.(mp4|webm|ogg)(\?|$)/i.test(u.pathname)) return { kind: 'file', url: u.toString() };
  return { kind: 'link', url: u.toString() };
}
