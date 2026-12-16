/**
 * Official product icons for the drawing tools: AWS Architecture Icons, Azure architecture icons,
 * Google Cloud icons, and technology logos (devicon). They are the providers' own files, shown in
 * their original colours and proportions, always with the product name beside them.
 *
 * Files live in src/assets/arch-icons/ (built by scripts/arch-icons/build.mjs; sources and terms in
 * ATTRIBUTION.md there). The manifest is fetched the first time it is needed, and each icon file
 * only when it is shown.
 */
import { computed, signal } from '@angular/core';

export type Provider = 'aws' | 'azure' | 'gcp' | 'tech';
export interface BrandIcon { id: string; label: string; provider: Provider; group: string; keys?: string; }

export const PROVIDERS: { key: Provider; label: string; owner: string }[] = [
  { key: 'aws', label: 'AWS', owner: 'Amazon Web Services' },
  { key: 'azure', label: 'Azure', owner: 'Microsoft' },
  { key: 'gcp', label: 'Google Cloud', owner: 'Google' },
  { key: 'tech', label: 'Technologies', owner: 'their owners' },
];
export const providerLabel = (p: Provider): string => PROVIDERS.find(x => x.key === p)?.label ?? p;

const BASE = 'assets/arch-icons/';
const BRAND_ID = /^(aws|azure|gcp|tech)\/[a-z0-9-]{1,80}$/;

const list = signal<BrandIcon[] | null>(null);
const failed = signal(false);
const byId = computed(() => new Map((list() ?? []).map(i => [i.id, i])));
let loading: Promise<void> | null = null;

/** All brand icons once loaded (empty until then). */
export const brandIcons = computed(() => list() ?? []);
export const brandIconsReady = computed(() => list() !== null);
export const brandIconsFailed = failed.asReadonly();

export function loadBrandIcons(): Promise<void> {
  if (!loading) {
    loading = fetch(BASE + 'manifest.json')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((m: { icons?: BrandIcon[] }) => list.set((m.icons ?? []).filter(i => BRAND_ID.test(i.id))))
      .catch(() => { failed.set(true); loading = null; });
  }
  return loading;
}

export const isBrandIconId = (id: string | undefined): boolean => !!id && BRAND_ID.test(id);
export const brandIconUrl = (id: string): string => BASE + id + '.svg';
export function brandIcon(id: string | undefined): BrandIcon | null { return (id && byId().get(id)) || null; }

/** A readable name before the manifest arrives: "aws/amazon-simple-queue-service" → "Amazon Simple Queue Service". */
export function brandFallbackLabel(id: string): string {
  return (id.split('/')[1] ?? id).replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/** Every word must match the name, group, provider or search words. Best matches first. */
export function searchBrandIcons(query: string, provider?: Provider): BrandIcon[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const pool = provider ? brandIcons().filter(i => i.provider === provider) : brandIcons();
  if (!words.length) return pool;
  const q = words.join(' ');
  const scored: { icon: BrandIcon; score: number }[] = [];
  for (const icon of pool) {
    const label = icon.label.toLowerCase(), keys = ` ${icon.keys ?? ''} `;
    const hay = `${label} ${icon.group.toLowerCase()} ${providerLabel(icon.provider).toLowerCase()} ${keys}`;
    if (!words.every(w => hay.includes(w))) continue;
    const score = keys.includes(` ${q} `) ? 0 : label === q ? 0 : label.split(' ').includes(q) ? 1 : label.startsWith(q) ? 2 : 3;
    scored.push({ icon, score: score + (icon.group === 'Categories' ? 0.5 : 0) });
  }
  return scored.sort((a, b) => a.score - b.score || a.icon.label.length - b.icon.label.length).map(s => s.icon);
}

/** The services most designs use, first in the "popular" lists. */
const PRIORITY = [
  'aws/amazon-ec2', 'aws/aws-lambda', 'aws/amazon-simple-storage-service', 'aws/amazon-relational-database-service', 'aws/amazon-dynamodb',
  'aws/elastic-load-balancing', 'aws/amazon-api-gateway', 'aws/amazon-cloudfront', 'aws/amazon-route-53', 'aws/amazon-simple-queue-service',
  'aws/amazon-simple-notification-service', 'aws/amazon-elasticache', 'aws/amazon-aurora', 'aws/amazon-elastic-kubernetes-service',
  'aws/amazon-elastic-container-service', 'aws/aws-fargate', 'aws/amazon-kinesis', 'aws/amazon-eventbridge', 'aws/amazon-cloudwatch',
  'aws/aws-identity-and-access-management', 'aws/amazon-cognito', 'aws/aws-key-management-service', 'aws/aws-secrets-manager', 'aws/aws-waf',
  'azure/virtual-machine', 'azure/app-services', 'azure/function-apps', 'azure/storage-accounts', 'azure/sql-database', 'azure/azure-cosmos-db',
  'azure/cache-redis', 'azure/load-balancers', 'azure/api-management-services', 'azure/front-door-and-cdn-profiles', 'azure/event-hubs',
  'azure/kubernetes-services', 'azure/key-vaults', 'azure/monitor', 'azure/virtual-networks',
  'gcp/compute-engine', 'gcp/cloud-run', 'gcp/gke', 'gcp/cloud-storage', 'gcp/cloud-sql', 'gcp/cloud-spanner', 'gcp/bigquery',
  'tech/postgresql', 'tech/mysql', 'tech/mongodb', 'tech/redis', 'tech/apachekafka', 'tech/rabbitmq', 'tech/elasticsearch', 'tech/nginx',
  'tech/kubernetes', 'tech/docker',
];
const rank = (id: string) => { const i = PRIORITY.indexOf(id); return i < 0 ? PRIORITY.length : i; };

/** The well-known services (those with short search names), most used first, shown before searching. */
export function popularBrandIcons(provider: Provider): BrandIcon[] {
  const all = brandIcons().filter(i => i.provider === provider);
  const list = provider === 'tech' || provider === 'gcp' ? all : all.filter(i => i.keys);
  return [...list].sort((a, b) => rank(a.id) - rank(b.id) || a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
}
