/**
 * Service lines offered by DGH. Shared by the Services page and the contact form
 * so service options are defined once.
 */
export interface ServiceLine {
  id: string;
  icon: string;
  title: string;
  summary: string;
  outcomes: string[];
  stack: string[];
  /** Contact form inquiry type used by "Discuss this service" links. */
  contactType: 'project' | 'training';
}

export const SERVICE_LINES: readonly ServiceLine[] = [
  {
    id: 'web', icon: 'web', title: 'Websites & web applications', contactType: 'project',
    summary: 'Marketing sites, booking platforms and full-stack business applications — designed, built and deployed end to end.',
    outcomes: ['Responsive, accessible front ends', 'Admin dashboards and content management', 'Payments, bookings and user accounts', 'Deployment, monitoring and handover'],
    stack: ['Angular', 'React', 'Node.js', 'TypeScript', 'MongoDB', 'Stripe'],
  },
  {
    id: 'ai', icon: 'ai', title: 'AI assistant integration', contactType: 'project',
    summary: 'Assistants grounded in your own documentation that answer customer questions, qualify leads and reduce support load.',
    outcomes: ['Retrieval over your documents and FAQs', 'Website chat and internal tools', 'Guardrails and answer-quality checks', 'Usage reporting'],
    stack: ['Claude API', 'OpenAI API', 'Node.js', 'Vector search'],
  },
  {
    id: 'cloud', icon: 'cloud', title: 'Cloud & DevOps', contactType: 'project',
    summary: 'Infrastructure that is secure, observable and inexpensive to run, with releases you can ship with confidence.',
    outcomes: ['AWS architecture and cost review', 'Containerisation with Docker', 'CI/CD pipelines with GitHub Actions', 'Backups, logging and alerting'],
    stack: ['AWS', 'Docker', 'GitHub Actions', 'Nginx', 'Terraform'],
  },
  {
    id: 'api', icon: 'api', title: 'APIs & system integration', contactType: 'project',
    summary: 'Connect the tools your business already uses — CRMs, payment providers and internal systems — through reliable APIs.',
    outcomes: ['REST API design and documentation', 'Third-party integrations and webhooks', 'Data migration between systems', 'Authentication and access control'],
    stack: ['REST', 'Webhooks', 'OAuth', 'Node.js', 'Express'],
  },
  {
    id: 'team', icon: 'team', title: 'Team training', contactType: 'training',
    summary: 'Private live classes for your engineers, built from our course catalog or tailored to the stack your team works in.',
    outcomes: ['Private cohorts on your schedule', 'Curriculum adapted to your codebase', 'Hands-on labs and code reviews', 'Recordings for later reference'],
    stack: ['Web development', 'Cloud', 'AI integration', 'Interview preparation'],
  },
];
