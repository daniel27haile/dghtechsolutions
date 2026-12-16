#!/usr/bin/env node
/**
 * Builds the brand icon set for the system design canvas (src/assets/arch-icons/).
 *
 * The icons are the providers' own files, unchanged except for removing comments, scripts, event
 * attributes and external links. Colours, shapes and proportions are kept as published.
 *
 * Download each package from its official page (accepting its terms), unzip it, then run:
 *
 *   node scripts/arch-icons/build.mjs \
 *     --aws    <unzipped AWS Architecture Icons package>      https://aws.amazon.com/architecture/icons/
 *     --azure  <unzipped Azure_Public_Service_Icons_V*.zip>   https://learn.microsoft.com/azure/architecture/icons/
 *     --gcp    <unzipped core-products-icons.zip>             https://cloud.google.com/icons
 *     --gcpcat <unzipped category-icons.zip>                  https://cloud.google.com/icons
 *     --devicon <unpacked devicon npm package (MIT)>          https://devicon.dev
 *
 * Update the versions in ATTRIBUTION.md when you refresh a package.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
for (const k of ['aws', 'azure', 'gcp', 'gcpcat', 'devicon']) if (!args[k]) { console.error(`Missing --${k} <dir>`); process.exit(1); }

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/assets/arch-icons');
const MAX_BYTES = 120_000;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => {
    const p = path.join(dir, d.name);
    if (d.name.startsWith('.') || d.name === '__MACOSX') return [];
    return d.isDirectory() ? walk(p) : [p];
  });
}
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/** Removes anything that could run or load from elsewhere. Drawing content is untouched. */
function cleanSvg(text) {
  let s = text.replace(/<\?xml[^>]*>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '');
  s = s.replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '');
  // Keep only local references (#id) and embedded images (data:image/...).
  s = s.replace(/\s(xlink:)?href\s*=\s*("([^"]*)"|'([^']*)')/gi, (m, _x, _q, a, b) => {
    const v = (a ?? b ?? '').trim();
    return v.startsWith('#') || /^data:image\/(png|jpeg|gif|webp);/i.test(v) ? m : '';
  });
  s = s.replace(/url\(\s*['"]?(?!#)[^)]*\)/gi, 'none');
  s = s.replace(/>\s+</g, '><').trim();
  if (!/^<svg[\s>]/.test(s)) throw new Error('not an svg');
  return s;
}

const entries = [];
const seen = new Set();
function add(provider, name, label, group, keys, file) {
  const id = `${provider}/${slug(name)}`;
  if (seen.has(id)) return;
  const svg = cleanSvg(fs.readFileSync(file, 'utf8'));
  if (svg.length > MAX_BYTES) { console.warn(`skip (too big): ${file}`); return; }
  fs.mkdirSync(path.join(OUT, provider), { recursive: true });
  fs.writeFileSync(path.join(OUT, `${id}.svg`), svg);
  seen.add(id);
  entries.push({ id, label, provider, group, ...(keys ? { keys } : {}) });
}

// ── AWS: service icons (48 px) ─────────────────────────────────────────────
// Short names people search for. The label stays the official service name.
const AWS_ALIASES = {
  'Amazon-Simple-Storage-Service': 's3', 'Amazon-Simple-Storage-Service-Glacier': 's3 glacier archive', 'Amazon-EC2': 'ec2 vm virtual machine server',
  'Amazon-Simple-Queue-Service': 'sqs queue', 'Amazon-Simple-Notification-Service': 'sns pub sub notification', 'Amazon-Relational-Database-Service': 'rds sql',
  'Amazon-DynamoDB': 'dynamo nosql key value', 'Amazon-ElastiCache': 'redis memcached cache', 'Amazon-CloudFront': 'cdn',
  'Amazon-Route-53': 'dns', 'Elastic-Load-Balancing': 'elb alb nlb load balancer', 'Amazon-API-Gateway': 'api gateway',
  'AWS-Lambda': 'lambda serverless function faas', 'Amazon-Elastic-Kubernetes-Service': 'eks kubernetes k8s', 'Amazon-Elastic-Container-Service': 'ecs containers docker',
  'Amazon-Elastic-Container-Registry': 'ecr registry', 'AWS-Fargate': 'fargate serverless containers', 'Amazon-Kinesis': 'kinesis stream', 'Amazon-Kinesis-Data-Streams': 'kinesis stream',
  'Amazon-Managed-Streaming-for-Apache-Kafka': 'msk kafka stream', 'Amazon-MQ': 'activemq rabbitmq broker', 'Amazon-EventBridge': 'events bus cron',
  'AWS-Step-Functions': 'workflow state machine', 'Amazon-Aurora': 'aurora mysql postgres sql', 'Amazon-Redshift': 'warehouse analytics',
  'Amazon-OpenSearch-Service': 'opensearch elasticsearch search', 'AWS-Identity-and-Access-Management': 'iam auth permissions', 'Amazon-Cognito': 'auth login users',
  'AWS-Key-Management-Service': 'kms keys encryption', 'AWS-Secrets-Manager': 'secrets', 'AWS-WAF': 'waf firewall', 'AWS-Shield': 'ddos',
  'Amazon-CloudWatch': 'monitoring metrics logs alarms', 'AWS-X-Ray': 'tracing', 'Amazon-Virtual-Private-Cloud': 'vpc network', 'Amazon-EFS': 'efs file storage nfs',
  'Amazon-Elastic-Block-Store': 'ebs disk volume', 'Amazon-Athena': 'athena sql query', 'AWS-Glue': 'etl', 'Amazon-SageMaker': 'ml machine learning',
  'Amazon-Bedrock': 'llm ai genai', 'Amazon-Simple-Email-Service': 'ses email', 'AWS-Global-Accelerator': 'anycast', 'Amazon-Keyspaces': 'cassandra',
  'Amazon-DocumentDB': 'mongodb document', 'Amazon-Neptune': 'graph', 'Amazon-Timestream': 'time series', 'Amazon-MemoryDB': 'redis',
};
for (const f of walk(args.aws)) {
  const m = f.match(/Architecture-Service-Icons[^/]*\/Arch_([^/]+)\/48\/Arch_(.+)_48\.svg$/);
  if (!m) continue;
  const [, group, name] = m;
  add('aws', name, name.replace(/-/g, ' '), group.replace(/-/g, ' '), AWS_ALIASES[name], f);
}

// ── Azure: service icons (all folders except the portal menu icons) ─────────
const AZ_ALIASES = {
  'Storage-Accounts': 'blob storage s3 object', 'Azure-Cosmos-DB': 'cosmos nosql document', 'Cache-Redis': 'redis cache', 'Azure-Managed-Redis': 'redis cache',
  'Function-Apps': 'functions serverless lambda faas', 'Kubernetes-Services': 'aks kubernetes k8s', 'Front-Door-and-CDN-Profiles': 'cdn front door',
  'Load-Balancers': 'load balancer', 'Application-Gateways': 'load balancer waf', 'Service-Bus': 'queue topic broker', 'Event-Hubs': 'kafka stream events',
  'API-Management-Services': 'api gateway apim', 'Virtual-Machine': 'vm server compute', 'Key-Vaults': 'secrets keys kms', 'Monitor': 'monitoring metrics',
  'Application-Insights': 'apm tracing monitoring', 'SQL-Database': 'sql', 'Azure-Database-PostgreSQL-Server': 'postgres postgresql', 'DNS-Zones': 'dns',
  'Virtual-Networks': 'vnet vpc network', 'Container-Registries': 'acr registry', 'App-Services': 'web app', 'Logic-Apps': 'workflow', 'Event-Grid-Topics': 'events pub sub',
};
for (const f of walk(args.azure)) {
  const m = f.match(/Icons\/([^/]+)\/\d+-icon-service-(.+)\.svg$/);
  if (!m || m[1] === 'menu') continue;
  const [, group, name] = m;
  add('azure', name, name.replace(/-/g, ' '), group.replace(/\b\w/g, c => c.toUpperCase()), AZ_ALIASES[name], f);
}

// ── Google Cloud: product icons, then category icons for everything else ────
const GCP_ALIASES = { 'Cloud Storage': 'gcs object storage bucket s3 blob', 'GKE': 'google kubernetes engine k8s', 'Cloud SQL': 'mysql postgres sql', 'Compute Engine': 'gce vm server', 'Cloud Run': 'serverless containers', 'BigQuery': 'warehouse analytics', 'Cloud Spanner': 'spanner sql global' };
for (const f of walk(args.gcp)) {
  const m = f.match(/Unique Icons\/([^/]+)\/SVG\/[^/]+\.svg$/);
  if (!m) continue;
  add('gcp', m[1], m[1], 'Products', GCP_ALIASES[m[1]], f);
}
for (const f of walk(args.gcpcat)) {
  const m = f.match(/Category Icons\/([^/]+)\/SVG\/[^/]+\.svg$/);
  if (!m) continue;
  const name = m[1].replace(/ _ /g, ' & ');
  add('gcp', `category-${name}`, `${name} (category)`, 'Categories', 'category', f);
}

// ── Technologies (devicon, colour "original" logos) ─────────────────────────
const TECH = [
  ['Databases', [['postgresql', 'PostgreSQL', 'postgres sql'], ['mysql', 'MySQL', 'sql'], ['mariadb', 'MariaDB', 'sql'], ['sqlite', 'SQLite', 'sql'], ['oracle', 'Oracle Database', 'sql'],
    ['mongodb', 'MongoDB', 'nosql document'], ['cassandra', 'Apache Cassandra', 'nosql wide column'], ['redis', 'Redis', 'cache key value'], ['memcached', 'Memcached', 'cache'],
    ['couchdb', 'Apache CouchDB', 'nosql document'], ['neo4j', 'Neo4j', 'graph'], ['influxdb', 'InfluxDB', 'time series'], ['clickhouse', 'ClickHouse', 'analytics olap'],
    ['elasticsearch', 'Elasticsearch', 'search index'], ['supabase', 'Supabase', 'postgres'], ['firebase', 'Firebase', 'realtime']]],
  ['Messaging & streaming', [['apachekafka', 'Apache Kafka', 'stream queue log events'], ['rabbitmq', 'RabbitMQ', 'queue broker amqp'], ['nats', 'NATS', 'queue pub sub'], ['pulsar', 'Apache Pulsar', 'stream queue']]],
  ['Data processing', [['apachespark', 'Apache Spark', 'batch etl'], ['hadoop', 'Apache Hadoop', 'batch hdfs'], ['apacheairflow', 'Apache Airflow', 'workflow scheduler etl']]],
  ['Infrastructure', [['kubernetes', 'Kubernetes', 'k8s containers'], ['docker', 'Docker', 'containers'], ['helm', 'Helm', 'kubernetes'], ['nginx', 'NGINX', 'proxy load balancer web server'],
    ['envoy', 'Envoy', 'proxy service mesh'], ['istio', 'Istio', 'service mesh'], ['consul', 'Consul', 'service discovery'], ['vault', 'Vault', 'secrets'],
    ['terraform', 'Terraform', 'iac infrastructure'], ['ansible', 'Ansible', 'configuration'], ['cloudflare', 'Cloudflare', 'cdn dns'], ['vercel', 'Vercel', 'hosting'], ['heroku', 'Heroku', 'hosting'],
    ['linux', 'Linux', 'server os'], ['ubuntu', 'Ubuntu', 'linux'], ['ceph', 'Ceph', 'object storage']]],
  ['CI/CD', [['git', 'Git', 'version control'], ['githubactions', 'GitHub Actions', 'ci cd'], ['jenkins', 'Jenkins', 'ci cd'], ['argocd', 'Argo CD', 'gitops cd']]],
  ['Observability', [['prometheus', 'Prometheus', 'metrics monitoring'], ['grafana', 'Grafana', 'dashboards monitoring'], ['opentelemetry', 'OpenTelemetry', 'tracing metrics'],
    ['kibana', 'Kibana', 'logs dashboards'], ['logstash', 'Logstash', 'logs'], ['datadog', 'Datadog', 'monitoring apm']]],
  ['Languages & frameworks', [['nodejs', 'Node.js', 'javascript server'], ['express', 'Express', 'node'], ['python', 'Python', ''], ['django', 'Django', 'python'], ['flask', 'Flask', 'python'],
    ['fastapi', 'FastAPI', 'python'], ['java', 'Java', ''], ['spring', 'Spring', 'java'], ['go', 'Go', 'golang'], ['rust', 'Rust', ''], ['dotnetcore', '.NET', 'csharp dotnet'],
    ['csharp', 'C#', 'dotnet'], ['kotlin', 'Kotlin', ''], ['ruby', 'Ruby', ''], ['rails', 'Ruby on Rails', 'ruby'], ['php', 'PHP', ''], ['typescript', 'TypeScript', ''],
    ['javascript', 'JavaScript', ''], ['react', 'React', 'frontend'], ['angular', 'Angular', 'frontend'], ['vuejs', 'Vue.js', 'frontend'], ['nextjs', 'Next.js', 'react'],
    ['graphql', 'GraphQL', 'api'], ['swift', 'Swift', 'ios'], ['android', 'Android', 'mobile']]],
];
for (const [group, list] of TECH) {
  for (const [name, label, keys] of list) {
    const dir = path.join(args.devicon, 'icons', name);
    const file = ['original', 'plain'].map(v => path.join(dir, `${name}-${v}.svg`)).find(p => fs.existsSync(p));
    if (!file) { console.warn(`missing devicon: ${name}`); continue; }
    add('tech', name, label, group, keys || undefined, file);
  }
}

entries.sort((a, b) => a.provider.localeCompare(b.provider) || a.group.localeCompare(b.group) || a.label.localeCompare(b.label));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ version: 1, icons: entries }));
const count = p => entries.filter(e => e.provider === p).length;
console.log(`aws ${count('aws')} · azure ${count('azure')} · gcp ${count('gcp')} · tech ${count('tech')} → ${OUT}`);
