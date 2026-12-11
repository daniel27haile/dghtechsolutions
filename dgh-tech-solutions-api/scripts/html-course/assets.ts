/**
 * Small inline images (SVG data URIs) for the questions, so pages never load anything from the network.
 * They are plain coloured shapes; what matters in the questions is the markup around them.
 * Spaces are encoded as %20, so the URIs also work inside srcset (where a space separates candidates).
 */
const svg = (viewBox: string, body: string) =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}'%3E${body}%3C/svg%3E`.replace(/ /g, '%20');

/** A 4:3 "photo": a red bowl on an orange background. */
export const PHOTO = svg('0 0 4 3', "%3Crect width='4' height='3' fill='%23f4a261'/%3E%3Ccircle cx='2' cy='1.6' r='0.9' fill='%23c0392b'/%3E");
/** A wide 2:1 "banner" image. */
export const BANNER = svg('0 0 2 1', "%3Crect width='2' height='1' fill='%232a9d8f'/%3E%3Cpath d='M0 1 L0.7 0.4 L1.2 0.8 L1.5 0.55 L2 1Z' fill='%23264653'/%3E");
/** A square "portrait". */
export const PORTRAIT = svg('0 0 1 1', "%3Crect width='1' height='1' fill='%23a8dadc'/%3E%3Ccircle cx='0.5' cy='0.4' r='0.2' fill='%23457b9d'/%3E%3Cellipse cx='0.5' cy='0.95' rx='0.35' ry='0.3' fill='%23457b9d'/%3E");
/** A thin decorative divider. */
export const DIVIDER = svg('0 0 40 2', "%3Crect width='40' height='2' rx='1' fill='%23cbd5e1'/%3E");
