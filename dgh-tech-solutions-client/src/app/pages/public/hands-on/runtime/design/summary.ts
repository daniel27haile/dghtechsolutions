/**
 * Plain-language lines for a design: the requirements card and the estimate (canvas details panel and
 * the exercise page's Analysis tab). Pure TypeScript, so pages can use it without loading the canvas.
 */
import { DesignAnalysis, Requirements } from './model';

export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 })}`;

export function requirementLines(r: Requirements): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  if (r.readRps) out.push({ label: cap(r.trafficNames?.reads ?? 'reads'), value: `${fmt(r.readRps)} /s` });
  if (r.writeRps) out.push({ label: cap(r.trafficNames?.writes ?? 'writes'), value: `${fmt(r.writeRps)} /s` });
  if (r.staticRps) out.push({ label: 'Static files', value: `${fmt(r.staticRps)} /s` });
  if (r.jobsRps) out.push({ label: 'Scheduled jobs', value: `${fmt(r.jobsRps)} /s` });
  if (r.p99Ms) out.push({ label: 'p99 latency', value: `≤ ${fmt(r.p99Ms)} ms` });
  if (r.availability) out.push({ label: 'Availability', value: `≥ ${r.availability}%` });
  if (r.costPerDay) out.push({ label: 'Model budget', value: `≤ ${money(r.costPerDay)} /day` });
  return out;
}

/** The estimate lines in the details panel (and the Analysis tab): what meets the targets and what doesn't. */
export function summaryLines(a: DesignAnalysis | null): { label: string; value: string; ok: boolean | null }[] {
  if (!a) return [];
  const req = a.requirements, out: { label: string; value: string; ok: boolean | null }[] = [];
  const hot = Object.values(a.nodes).filter(n => n.status === 'overloaded');
  out.push({ label: 'Capacity', value: hot.length ? `${hot.length} overloaded` : 'Nothing overloaded', ok: !hot.length });
  for (const k of ['reads', 'writes'] as const) {
    if (!a.totals[k]) continue;
    const l = a.latency[k];
    out.push({ label: `p99 ${req.trafficNames?.[k] ?? k}`, value: l ? `${fmt(l.p99)} ms` : 'No estimate', ok: !l ? false : req.p99Ms ? l.p99 <= req.p99Ms : null });
  }
  for (const k of ['reads', 'writes'] as const) {
    const v = a.availability[k];
    if (v === null || !a.totals[k]) continue;
    out.push({ label: `Availability ${req.trafficNames?.[k] ?? k}`, value: `${(Math.floor(v * 100000) / 1000).toFixed(3).replace(/\.?0+$/, '')}%`, ok: req.availability ? v * 100 >= req.availability - 1e-9 : null });
  }
  if (a.cost) out.push({ label: 'Model cost', value: `${money(a.cost.perDay)} /day`, ok: req.costPerDay ? a.cost.perDay <= req.costPerDay + 1e-9 : null });
  if (a.spof.length) out.push({ label: 'Single points of failure', value: a.spof.map(id => a.nodes[id]?.label ?? id).join(', '), ok: false });
  return out;
}
