/**
 * Generic icons for the drawing tools (Lucide, ISC licence), for parts without an official product
 * icon: a user, a server, a queue... Each group has its own colour so they stay easy to tell apart
 * (GROUP_COLORS). Official AWS, Azure, Google Cloud and technology icons are in arch-icons.ts.
 *
 * Only the icons listed here are bundled (named imports tree-shake).
 */
import {
  Activity, AppWindow, Archive, ArrowRightLeft, Bell, Blocks, Bookmark, Bot, Box, Boxes, Brain, BrickWall, Bug, Building2, Cable,
  Calendar, CalendarClock, Camera, Car, ChartBar, ChartLine, ChartPie, CircleCheck, CircleHelp, CircleX, ClipboardList, Clock, Cloud,
  CloudCog, CloudDownload, CloudUpload, Code, Coins, Combine, Container, Copy, Cpu, CreditCard, Database, DatabaseBackup, DatabaseZap,
  DoorOpen, Download, Earth, Eye, File, FileText, Filter, Fingerprint, Flag, Folder, Gauge, GitBranch, GitMerge, Globe, GraduationCap,
  Hammer, HardDrive, Heart, Hourglass, Image, Inbox, Info, Kanban, Key, KeyRound, Landmark, Laptop, Layers, Lightbulb, ListChecks,
  ListOrdered, Lock, LockKeyhole, Logs, Mail, Map as MapIcon, MapPin, Megaphone, MemoryStick, MessageCircle, MessageSquare, Microchip, Monitor,
  Network, Newspaper, Package, PackageOpen, Phone, Plane, Plug, Power, Puzzle, QrCode, Radar, Radio, Receipt, RefreshCw, Repeat,
  Rocket, Router, Rows3, Satellite, Scale, ScrollText, Search, Send, Server, ServerCog, ServerCrash, Settings, Shield, ShieldAlert,
  ShieldCheck, ShoppingCart, Shuffle, Signpost, Siren, Smartphone, Sparkles, Split, SquareFunction, Star, Store, Table, Tablet, Tag,
  Terminal, Ticket, Timer, Trash2, TriangleAlert, Truck, Tv, Upload, User, Users, Video, Wallet, Warehouse, Waves, Webhook, Wifi,
  Workflow, Zap,
} from 'lucide';

/** Lucide's format: a list of [svg tag, attributes] drawn in a 24 × 24 box. */
export type IconNode = [string, Record<string, string | number>][];
export interface SketchIcon { id: string; label: string; group: string; keys: string; node: IconNode; }

const n = (x: unknown) => x as IconNode;
const I = (id: string, label: string, group: string, keys: string, node: unknown): SketchIcon => ({ id, label, group, keys, node: n(node) });

export const SKETCH_ICONS: SketchIcon[] = [
  // Compute
  I('Server', 'Server', 'Compute', 'server vm virtual machine ec2 compute engine instance host app server backend', Server),
  I('ServerCog', 'Service', 'Compute', 'service microservice api backend worker', ServerCog),
  I('Container', 'Container', 'Compute', 'container docker kubernetes k8s pod ecs eks gke aks fargate cloud run', Container),
  I('SquareFunction', 'Function', 'Compute', 'function serverless lambda aws lambda cloud functions azure functions faas', SquareFunction),
  I('Cpu', 'CPU', 'Compute', 'cpu processor gpu compute', Cpu),
  I('Microchip', 'Chip', 'Compute', 'chip hardware gpu tpu', Microchip),
  I('MemoryStick', 'Memory', 'Compute', 'memory ram', MemoryStick),
  I('Terminal', 'Terminal', 'Compute', 'terminal shell cli ssh', Terminal),
  I('Code', 'Code', 'Compute', 'code source app', Code),
  I('Bot', 'Bot / AI agent', 'Compute', 'bot ai agent llm chatbot openai claude gpt', Bot),
  I('Brain', 'Machine learning', 'Compute', 'ml machine learning model ai sagemaker vertex inference training', Brain),
  I('Sparkles', 'AI feature', 'Compute', 'ai generative magic', Sparkles),
  // Data
  I('Database', 'Database', 'Data', 'database sql postgres postgresql mysql rds aurora cloud sql relational db', Database),
  I('DatabaseZap', 'NoSQL database', 'Data', 'nosql dynamodb cosmos cosmosdb mongodb cassandra firestore bigtable key value document store', DatabaseZap),
  I('DatabaseBackup', 'Backup', 'Data', 'backup snapshot restore point in time recovery', DatabaseBackup),
  I('Zap', 'Cache', 'Data', 'cache redis memcached elasticache memorystore in memory fast', Zap),
  I('Archive', 'Object storage', 'Data', 'object storage s3 amazon s3 bucket blob azure blob gcs cloud storage files storage', Archive),
  I('HardDrive', 'Disk', 'Data', 'disk block storage ebs volume ssd persistent disk', HardDrive),
  I('Folder', 'File share', 'Data', 'folder file share efs nfs filestore directory', Folder),
  I('Warehouse', 'Data warehouse', 'Data', 'data warehouse redshift bigquery snowflake synapse analytics', Warehouse),
  I('Search', 'Search index', 'Data', 'search elasticsearch opensearch algolia solr index full text', Search),
  I('Table', 'Table', 'Data', 'table rows spreadsheet', Table),
  I('Layers', 'Layers', 'Data', 'layers tiers stack', Layers),
  I('Logs', 'Logs', 'Data', 'logs logging log stream', Logs),
  I('File', 'File', 'Data', 'file document', File),
  I('FileText', 'Document', 'Data', 'document text pdf report', FileText),
  I('Image', 'Image', 'Data', 'image photo picture thumbnail', Image),
  I('Video', 'Video', 'Data', 'video stream media', Video),
  // Messaging
  I('ListOrdered', 'Queue', 'Messaging', 'queue sqs rabbitmq service bus message queue jobs', ListOrdered),
  I('Rows3', 'Event stream', 'Messaging', 'stream kafka kinesis event hub pub sub pubsub log topic partitions', Rows3),
  I('Waves', 'Data stream', 'Messaging', 'stream streaming flink spark real time', Waves),
  I('Inbox', 'Dead-letter queue', 'Messaging', 'dead letter queue dlq inbox failed messages', Inbox),
  I('Radio', 'Pub/sub', 'Messaging', 'pub sub pubsub sns broadcast fan out topic', Radio),
  I('Bell', 'Notification', 'Messaging', 'notification push sns fcm apns alert', Bell),
  I('Mail', 'Email', 'Messaging', 'email mail ses sendgrid mailgun smtp', Mail),
  I('MessageSquare', 'SMS / chat', 'Messaging', 'sms text message chat twilio', MessageSquare),
  I('MessageCircle', 'Comment', 'Messaging', 'comment chat bubble', MessageCircle),
  I('Webhook', 'Webhook', 'Messaging', 'webhook callback http event', Webhook),
  I('Send', 'Send', 'Messaging', 'send publish deliver', Send),
  I('CalendarClock', 'Scheduler', 'Messaging', 'scheduler cron eventbridge cloud scheduler timer job', CalendarClock),
  I('Workflow', 'Workflow', 'Messaging', 'workflow step functions airflow orchestration saga', Workflow),
  // Networking
  I('Split', 'Load balancer', 'Networking', 'load balancer elb alb nlb nginx haproxy traffic split', Split),
  I('Globe', 'CDN / internet', 'Networking', 'cdn cloudfront akamai cloudflare fastly edge internet web', Globe),
  I('Earth', 'Region', 'Networking', 'region global world multi region geography', Earth),
  I('Signpost', 'DNS', 'Networking', 'dns route 53 route53 domain routing', Signpost),
  I('DoorOpen', 'API gateway', 'Networking', 'api gateway apigee kong entry front door', DoorOpen),
  I('Network', 'Network', 'Networking', 'network vpc subnet vnet topology', Network),
  I('Router', 'Router', 'Networking', 'router gateway nat', Router),
  I('Wifi', 'Wi-Fi', 'Networking', 'wifi wireless', Wifi),
  I('Cable', 'Connection', 'Networking', 'cable connection link direct connect', Cable),
  I('Plug', 'Integration', 'Networking', 'plug integration connector adapter', Plug),
  I('ArrowRightLeft', 'Sync', 'Networking', 'sync two way exchange replication', ArrowRightLeft),
  I('Cloud', 'Cloud', 'Networking', 'cloud aws azure gcp google cloud provider', Cloud),
  I('CloudCog', 'Managed service', 'Networking', 'managed service cloud service paas', CloudCog),
  I('CloudUpload', 'Upload', 'Networking', 'upload cloud', CloudUpload),
  I('CloudDownload', 'Download', 'Networking', 'download cloud', CloudDownload),
  I('Satellite', 'Satellite', 'Networking', 'satellite remote', Satellite),
  // Security
  I('Shield', 'Firewall / WAF', 'Security', 'firewall waf shield security group ddos', Shield),
  I('ShieldCheck', 'Security', 'Security', 'security verified compliance', ShieldCheck),
  I('ShieldAlert', 'Threat', 'Security', 'threat attack alert security incident', ShieldAlert),
  I('BrickWall', 'Wall', 'Security', 'wall firewall boundary', BrickWall),
  I('KeyRound', 'Auth', 'Security', 'auth authentication login cognito auth0 okta oauth sso identity iam', KeyRound),
  I('Key', 'Key', 'Security', 'key api key token', Key),
  I('LockKeyhole', 'Secrets', 'Security', 'secrets secrets manager vault kms key vault encryption', LockKeyhole),
  I('Lock', 'Lock', 'Security', 'lock encrypted private', Lock),
  I('Fingerprint', 'Identity', 'Security', 'fingerprint identity biometric', Fingerprint),
  I('Eye', 'Audit', 'Security', 'audit watch view observe', Eye),
  // Operations
  I('Activity', 'Monitoring', 'Operations', 'monitoring metrics cloudwatch datadog prometheus new relic health', Activity),
  I('ChartLine', 'Dashboard', 'Operations', 'dashboard graph grafana chart line trend', ChartLine),
  I('ChartBar', 'Analytics', 'Operations', 'analytics bar chart report', ChartBar),
  I('ChartPie', 'Pie chart', 'Operations', 'pie chart share', ChartPie),
  I('ScrollText', 'Log file', 'Operations', 'log scroll audit trail history', ScrollText),
  I('Siren', 'Alert', 'Operations', 'alert alarm pager on call incident pagerduty', Siren),
  I('Radar', 'Tracing', 'Operations', 'tracing distributed tracing jaeger x-ray opentelemetry', Radar),
  I('Gauge', 'Rate limit', 'Operations', 'rate limit throttle gauge speed performance', Gauge),
  I('Timer', 'Timeout', 'Operations', 'timeout timer latency', Timer),
  I('Hourglass', 'Waiting', 'Operations', 'waiting delay latency backlog', Hourglass),
  I('Repeat', 'Retry', 'Operations', 'retry repeat again', Repeat),
  I('RefreshCw', 'Replication', 'Operations', 'replication refresh sync replica', RefreshCw),
  I('Copy', 'Replicas', 'Operations', 'copy replicas duplicate', Copy),
  I('Shuffle', 'Shuffle', 'Operations', 'shuffle random distribute', Shuffle),
  I('Filter', 'Filter', 'Operations', 'filter', Filter),
  I('Settings', 'Config', 'Operations', 'settings config configuration', Settings),
  I('ServerCrash', 'Failure', 'Operations', 'failure outage down crash broken', ServerCrash),
  I('Power', 'Power', 'Operations', 'power on off', Power),
  I('Bug', 'Bug', 'Operations', 'bug error defect', Bug),
  I('GitBranch', 'Git / CI', 'Operations', 'git branch ci cd github gitlab version control', GitBranch),
  I('GitMerge', 'Merge', 'Operations', 'merge pull request', GitMerge),
  I('Rocket', 'Deploy', 'Operations', 'deploy release launch rocket ci cd', Rocket),
  I('Hammer', 'Build', 'Operations', 'build compile', Hammer),
  I('Combine', 'Combine', 'Operations', 'combine merge aggregate', Combine),
  I('Puzzle', 'Plugin', 'Operations', 'plugin extension module', Puzzle),
  I('Blocks', 'Modules', 'Operations', 'blocks modules components', Blocks),
  I('Boxes', 'Services', 'Operations', 'boxes services cluster', Boxes),
  I('Box', 'Box', 'Operations', 'box component', Box),
  I('Package', 'Package', 'Operations', 'package artifact library', Package),
  I('PackageOpen', 'Unpacked', 'Operations', 'package open', PackageOpen),
  // People and devices
  I('User', 'User', 'People & devices', 'user person customer client', User),
  I('Users', 'Users', 'People & devices', 'users people team customers', Users),
  I('Smartphone', 'Mobile app', 'People & devices', 'mobile phone app ios android smartphone', Smartphone),
  I('Tablet', 'Tablet', 'People & devices', 'tablet ipad', Tablet),
  I('Laptop', 'Laptop', 'People & devices', 'laptop computer', Laptop),
  I('Monitor', 'Desktop', 'People & devices', 'desktop monitor screen pc', Monitor),
  I('AppWindow', 'Browser', 'People & devices', 'browser web app window spa', AppWindow),
  I('Tv', 'TV', 'People & devices', 'tv television smart tv', Tv),
  I('Camera', 'Camera', 'People & devices', 'camera iot', Camera),
  I('Phone', 'Phone call', 'People & devices', 'phone call voice', Phone),
  I('QrCode', 'QR code', 'People & devices', 'qr code scan', QrCode),
  I('Building2', 'Company', 'People & devices', 'company office building enterprise tenant', Building2),
  I('GraduationCap', 'Learner', 'People & devices', 'learner student course education', GraduationCap),
  // Business
  I('CreditCard', 'Payment', 'Business', 'payment card stripe paypal checkout billing', CreditCard),
  I('Wallet', 'Wallet', 'Business', 'wallet balance account', Wallet),
  I('Coins', 'Money', 'Business', 'money coins currency ledger', Coins),
  I('Landmark', 'Bank', 'Business', 'bank finance', Landmark),
  I('Receipt', 'Invoice', 'Business', 'receipt invoice order', Receipt),
  I('ShoppingCart', 'Cart', 'Business', 'cart shopping basket ecommerce', ShoppingCart),
  I('Store', 'Store', 'Business', 'store shop merchant', Store),
  I('Truck', 'Shipping', 'Business', 'shipping delivery truck logistics', Truck),
  I('Ticket', 'Ticket', 'Business', 'ticket booking event', Ticket),
  I('Tag', 'Tag / price', 'Business', 'tag price label', Tag),
  I('Scale', 'Compliance', 'Business', 'compliance legal law gdpr scale', Scale),
  I('Megaphone', 'Marketing', 'Business', 'marketing campaign announce', Megaphone),
  I('Newspaper', 'News / feed', 'Business', 'news feed article', Newspaper),
  I('Calendar', 'Calendar', 'Business', 'calendar date booking appointment', Calendar),
  I('Kanban', 'Board', 'Business', 'kanban board tasks', Kanban),
  I('ClipboardList', 'List', 'Business', 'list clipboard checklist', ClipboardList),
  I('ListChecks', 'Checklist', 'Business', 'checklist tasks done', ListChecks),
  I('Car', 'Car', 'Business', 'car ride vehicle', Car),
  I('Plane', 'Travel', 'Business', 'plane travel flight', Plane),
  I('Map', 'Map', 'Business', 'map location geo', MapIcon),
  I('MapPin', 'Location', 'Business', 'location pin place geo', MapPin),
  // Marks
  I('TriangleAlert', 'Warning', 'Marks', 'warning caution risk problem', TriangleAlert),
  I('CircleCheck', 'OK', 'Marks', 'ok check done success pass', CircleCheck),
  I('CircleX', 'Error', 'Marks', 'error fail x wrong', CircleX),
  I('Info', 'Info', 'Marks', 'info note', Info),
  I('CircleHelp', 'Question', 'Marks', 'question help unknown', CircleHelp),
  I('Lightbulb', 'Idea', 'Marks', 'idea lightbulb tip', Lightbulb),
  I('Star', 'Star', 'Marks', 'star important favorite', Star),
  I('Heart', 'Heart / like', 'Marks', 'heart like favorite', Heart),
  I('Flag', 'Flag', 'Marks', 'flag milestone', Flag),
  I('Bookmark', 'Bookmark', 'Marks', 'bookmark save', Bookmark),
  I('Clock', 'Time', 'Marks', 'clock time', Clock),
  I('Trash2', 'Delete', 'Marks', 'delete trash remove', Trash2),
  I('Upload', 'Upload arrow', 'Marks', 'upload', Upload),
  I('Download', 'Download arrow', 'Marks', 'download', Download),
];

/** One colour per group, from the DGH palette. A colour the learner picks overrides it. */
export const GROUP_COLORS: Record<string, string> = {
  'Compute': '#c2410c', 'Data': '#1d4ed8', 'Messaging': '#be185d', 'Networking': '#6d28d9', 'Security': '#b91c1c',
  'Operations': '#0f766e', 'People & devices': '#334155', 'Business': '#15803d', 'Marks': '#a16207',
};
export const groupColor = (group: string | undefined): string => (group && GROUP_COLORS[group]) || '#334155';

const BY_ID: Record<string, SketchIcon> = Object.fromEntries(SKETCH_ICONS.map(i => [i.id, i]));
export function sketchIcon(id: string | undefined): SketchIcon | null { return (id && BY_ID[id]) || null; }

/** Icons matching every word of the query (label, group and search words), best matches first. */
export function searchIcons(query: string): SketchIcon[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return SKETCH_ICONS;
  const scored: { icon: SketchIcon; score: number }[] = [];
  for (const icon of SKETCH_ICONS) {
    const label = icon.label.toLowerCase(), hay = `${label} ${icon.group.toLowerCase()} ${icon.keys}`;
    if (!words.every(w => hay.includes(w))) continue;
    const q = words.join(' ');
    const score = label === q ? 0 : label.startsWith(q) ? 1 : (' ' + icon.keys + ' ').includes(' ' + q + ' ') ? 2 : 3;
    scored.push({ icon, score });
  }
  return scored.sort((a, b) => a.score - b.score).map(s => s.icon);
}

/** The icon drawn on each canvas block type, so a diagram reads at a glance. */
export const BLOCK_ICON: Record<string, string> = {
  client: 'Laptop', cdn: 'Globe', loadBalancer: 'Split', apiGateway: 'DoorOpen', appServer: 'Server', worker: 'ServerCog',
  realtimeGateway: 'Radio', authService: 'KeyRound', idService: 'Fingerprint', cache: 'Zap', sqlDatabase: 'Database',
  nosqlStore: 'Boxes', objectStorage: 'Archive', searchIndex: 'Search', queue: 'Inbox', scheduler: 'CalendarClock',
  externalService: 'Plug', monitoring: 'Activity', secretsManager: 'LockKeyhole',
  llmApi: 'Sparkles', gpuModelServer: 'Microchip', modelGateway: 'Router', semanticCache: 'DatabaseZap',
  embeddingService: 'Brain', vectorDatabase: 'Layers', reranker: 'ListOrdered', guardrails: 'ShieldCheck',
  agentOrchestrator: 'Bot', featureStore: 'Table', modelRegistry: 'Archive', trainingPipeline: 'GraduationCap',
  evaluationPipeline: 'Gauge',
};
export function blockIcon(type: string): SketchIcon | null { return sketchIcon(BLOCK_ICON[type]); }

/** Block type colours (the same as the canvas's .dc-type--* colours). */
export const BLOCK_COLOR: Record<string, string> = {
  client: '#64748b', cdn: '#0e7490', loadBalancer: '#0e7490', apiGateway: '#0e7490', appServer: '#1b5bd9', worker: '#1b5bd9',
  realtimeGateway: '#1b5bd9', authService: '#1b5bd9', idService: '#1b5bd9', cache: '#c2410c', sqlDatabase: '#7c3aed', nosqlStore: '#7c3aed',
  objectStorage: '#7c3aed', searchIndex: '#7c3aed', queue: '#be185d', scheduler: '#be185d', externalService: '#475569',
  monitoring: '#4d7c0f', secretsManager: '#4d7c0f', llmApi: '#a16207',
  gpuModelServer: '#a16207',
  modelGateway: '#a16207',
  semanticCache: '#a16207',
  embeddingService: '#a16207',
  vectorDatabase: '#a16207',
  reranker: '#a16207',
  guardrails: '#a16207',
  agentOrchestrator: '#a16207',
  featureStore: '#a16207',
  modelRegistry: '#a16207',
  trainingPipeline: '#a16207',
  evaluationPipeline: '#a16207',
};

const esc = (v: string | number) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** An icon as SVG markup (24 × 24), stroked in `color`. */
export function iconSvgBody(node: IconNode, color: string): string {
  const inner = node.map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')}/>`).join('');
  return `<g fill="none" stroke="${esc(color)}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`;
}

/**
 * The block icons as an Iconify-style pack for Mermaid ("dgh:sql-database"…), so diagrams in
 * model answers show the same icons and colours as the canvas.
 */
export function blockIconPack(): { prefix: string; width: number; height: number; icons: Record<string, { body: string }> } {
  const icons: Record<string, { body: string }> = {};
  for (const [type, id] of Object.entries(BLOCK_ICON)) {
    const ic = sketchIcon(id);
    if (ic) icons[type.replace(/[A-Z]/g, c => '-' + c.toLowerCase())] = { body: iconSvgBody(ic.node, BLOCK_COLOR[type] ?? '#334155') };
  }
  return { prefix: 'dgh', width: 24, height: 24, icons };
}
