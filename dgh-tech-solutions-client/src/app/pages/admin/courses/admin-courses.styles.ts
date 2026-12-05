/** Shared styles for the admin course screens. */
export const ADMIN_COURSE_STYLES = `
  .ac { max-width: 1100px; }
  .ac__head { display: flex; justify-content: space-between; align-items: flex-end; gap: 1rem; margin-bottom: 1.5rem; flex-wrap: wrap; }
  .ac__head h1 { font-size: var(--fs-2xl); margin: 0 0 .2rem; }
  .ac__head p { margin: 0; color: var(--muted); font-size: var(--fs-md); }
  .ac__actions { display: flex; gap: .5rem; flex-wrap: wrap; }
  .ac__loading { padding: 3rem; text-align: center; }
  .ac__title { font-weight: 600; color: var(--ink); }
  .ac__sub { font-size: var(--fs-sm); color: var(--muted); margin-top: .15rem; }
  .ac__fmts { display: flex; gap: .3rem; flex-wrap: wrap; }
  .ac__row-actions { display: flex; gap: .35rem; justify-content: flex-end; white-space: nowrap; }
  .ac__filters { display: flex; gap: .75rem; flex-wrap: wrap; margin-bottom: 1rem; }
  .ac__filters select { height: 38px; width: auto; min-width: 200px; flex: 0 1 auto; }
  .link { color: var(--brand); font-weight: 600; }
  .muted { color: var(--muted); }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
`;
