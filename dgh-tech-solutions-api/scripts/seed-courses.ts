/**
 * Seeds starter courses so the catalog and enrollment flow can be reviewed.
 * Non-destructive: does nothing if any course already exists.
 *
 *   npx ts-node scripts/seed-courses.ts
 *
 * Every value (titles, prices, dates, instructor) is placeholder content —
 * edit or unpublish the courses from Admin → Courses before going live.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db';
import Course from '../models/Course';

const day = 24 * 60 * 60 * 1000;
const inDays = (n: number) => new Date(Date.now() + n * day);

const instructor = {
  name: 'DGH Tech Solutions',
  title: 'Instructor team',
  bio: 'Courses are taught by working engineers who build production web applications, cloud infrastructure and AI integrations for clients.',
  avatarUrl: '',
  linkedinUrl: '',
};

const courses = [
  {
    title: 'Full-Stack Web Development with Angular & Node.js',
    subtitle: 'Build and deploy a production-ready web application from database to UI.',
    description:
      'A project-based program covering the complete stack used in modern business applications. You will design a REST API with Node.js and Express, model data in MongoDB, build a responsive Angular front end, add authentication and payments, and deploy with Docker and CI/CD.',
    category: 'Web Development',
    level: 'Intermediate',
    tags: ['Angular', 'Node.js', 'MongoDB', 'TypeScript', 'Docker'],
    outcomes: [
      'Design and build REST APIs with Express and TypeScript',
      'Model relational and document data in MongoDB with Mongoose',
      'Build responsive, accessible Angular applications with standalone components and signals',
      'Implement JWT authentication, role-based access and Stripe payments',
      'Containerise and deploy an application with Docker and GitHub Actions',
    ],
    requirements: ['Comfortable with JavaScript fundamentals', 'A laptop that can run Node.js 18+'],
    audience: ['Front-end developers moving to full-stack', 'Junior developers preparing for mid-level roles', 'Career changers with some coding experience'],
    tools: ['Angular', 'Node.js', 'Express', 'MongoDB', 'Docker', 'GitHub Actions'],
    curriculum: [
      { title: 'Foundations & tooling', summary: 'Project setup, TypeScript essentials, Git workflow.', lessons: [
        { title: 'Course overview and project brief', duration: '8 min', isPreview: true },
        { title: 'TypeScript for full-stack developers', duration: '24 min', isPreview: false },
        { title: 'Monorepo setup and environment config', duration: '18 min', isPreview: false },
      ] },
      { title: 'Building the API', summary: 'Express architecture, validation, error handling.', lessons: [
        { title: 'Routing and controllers', duration: '22 min', isPreview: false },
        { title: 'Validation and error middleware', duration: '19 min', isPreview: false },
        { title: 'MongoDB data modelling', duration: '31 min', isPreview: false },
      ] },
      { title: 'Angular front end', summary: 'Components, routing, forms and state with signals.', lessons: [
        { title: 'Standalone components and routing', duration: '26 min', isPreview: false },
        { title: 'Reactive forms and validation', duration: '21 min', isPreview: false },
        { title: 'State management with signals', duration: '17 min', isPreview: false },
      ] },
      { title: 'Auth, payments & deployment', summary: 'JWT, Stripe Checkout, Docker, CI/CD.', lessons: [
        { title: 'JWT authentication end to end', duration: '28 min', isPreview: false },
        { title: 'Stripe Checkout integration', duration: '23 min', isPreview: false },
        { title: 'Docker and GitHub Actions deployment', duration: '29 min', isPreview: false },
      ] },
    ],
    faqs: [
      { question: 'What is the difference between self-paced and live?', answer: 'Self-paced gives you on-demand access to all recorded lessons and projects. Live adds scheduled online classes with an instructor, code reviews and a cohort to learn with.' },
      { question: 'Do I get a certificate?', answer: 'Yes. You receive a certificate of completion after finishing the final project.' },
    ],
    selfPaced: { enabled: true, price: 149, salePrice: 99, durationHours: 32, lessonCount: 48, accessDays: 0,
      includes: ['32 hours of on-demand video', 'Downloadable source code', 'Practice quizzes per module', 'Certificate of completion'] },
    live: { enabled: true, price: 599, salePrice: 499, durationWeeks: 8, sessionsPerWeek: 2, sessionLength: '2 hours',
      includes: ['16 live instructor-led sessions', 'Weekly code reviews', 'Session recordings', 'Everything in self-paced'],
      cohorts: [
        { label: 'Weekend batch', startDate: inDays(16), endDate: inDays(72), schedule: 'Sat & Sun · 9:00–11:00 AM', timezone: 'PT', seatsTotal: 25, seatsTaken: 0, status: 'OPEN' },
        { label: 'Weekday evening batch', startDate: inDays(37), endDate: inDays(93), schedule: 'Tue & Thu · 6:30–8:30 PM', timezone: 'PT', seatsTotal: 25, seatsTaken: 0, status: 'OPEN' },
      ] },
    isFeatured: true, sortOrder: 1,
  },
  {
    title: 'AWS Cloud Fundamentals Bootcamp',
    subtitle: 'Hands-on AWS skills for developers: compute, storage, networking and deployment.',
    description: 'An instructor-led bootcamp that takes you from AWS basics to deploying and operating a real application. Each session combines a short concept walkthrough with a guided lab in your own AWS account.',
    category: 'Cloud & DevOps',
    level: 'Beginner',
    tags: ['AWS', 'EC2', 'S3', 'IAM', 'DevOps'],
    outcomes: ['Navigate the AWS console and CLI confidently', 'Secure accounts with IAM users, roles and policies', 'Host applications on EC2 and static sites on S3 + CloudFront', 'Prepare for the AWS Cloud Practitioner exam'],
    requirements: ['Basic command-line familiarity', 'An AWS account (free tier is enough)'],
    audience: ['Developers new to cloud', 'IT professionals moving into DevOps'],
    tools: ['AWS', 'AWS CLI', 'Terraform (intro)'],
    curriculum: [
      { title: 'Cloud and AWS basics', summary: '', lessons: [{ title: 'Regions, AZs and the shared responsibility model', duration: '2 h', isPreview: false }] },
      { title: 'Identity and security', summary: '', lessons: [{ title: 'IAM in practice', duration: '2 h', isPreview: false }] },
      { title: 'Compute and storage', summary: '', lessons: [{ title: 'EC2, S3 and CloudFront lab', duration: '2 h', isPreview: false }] },
      { title: 'Deploying an application', summary: '', lessons: [{ title: 'From repository to running service', duration: '2 h', isPreview: false }] },
    ],
    faqs: [{ question: 'Will this cost me money on AWS?', answer: 'Labs are designed to stay within the AWS free tier. We show you how to clean up resources after each session.' }],
    selfPaced: { enabled: false, price: 0, salePrice: null, durationHours: 0, lessonCount: 0, accessDays: 0, includes: [] },
    live: { enabled: true, price: 399, salePrice: null, durationWeeks: 4, sessionsPerWeek: 2, sessionLength: '2 hours',
      includes: ['8 live sessions with guided labs', 'Exam-style practice questions', 'Session recordings', 'Certificate of completion'],
      cohorts: [
        { label: 'Evening batch', startDate: inDays(23), endDate: inDays(51), schedule: 'Mon & Wed · 6:00–8:00 PM', timezone: 'PT', seatsTotal: 20, seatsTaken: 0, status: 'OPEN' },
      ] },
    isFeatured: true, sortOrder: 2,
  },
  {
    title: 'TypeScript Essentials',
    subtitle: 'The type system, patterns and tooling you need for modern JavaScript projects.',
    description: 'A concise, practical introduction to TypeScript. Learn the type system through small exercises, then apply it to a real codebase.',
    category: 'Web Development',
    level: 'Beginner',
    tags: ['TypeScript', 'JavaScript'],
    outcomes: ['Use primitive, union, intersection and generic types', 'Type functions, objects and classes', 'Configure tsconfig for real projects'],
    requirements: ['Basic JavaScript knowledge'],
    audience: ['JavaScript developers new to TypeScript'],
    tools: ['TypeScript', 'VS Code'],
    curriculum: [
      { title: 'Getting started', summary: '', lessons: [
        { title: 'Why TypeScript', duration: '6 min', isPreview: true },
        { title: 'Basic types', duration: '14 min', isPreview: true },
      ] },
      { title: 'Going further', summary: '', lessons: [
        { title: 'Generics', duration: '18 min', isPreview: false },
        { title: 'Utility types', duration: '12 min', isPreview: false },
      ] },
    ],
    faqs: [],
    selfPaced: { enabled: true, price: 0, salePrice: null, durationHours: 4, lessonCount: 14, accessDays: 0,
      includes: ['4 hours of on-demand video', 'Exercises with solutions'] },
    live: { enabled: false, price: 0, salePrice: null, durationWeeks: 0, sessionsPerWeek: 0, sessionLength: '', includes: [], cohorts: [] },
    isFeatured: true, sortOrder: 3,
  },
  {
    title: 'System Design Interview Preparation',
    subtitle: 'A structured approach to designing scalable systems — and explaining them under pressure.',
    description: 'Learn a repeatable framework for system design interviews and practise it on the problems interviewers ask most often.',
    category: 'Interview Preparation',
    level: 'Advanced',
    tags: ['System Design', 'Architecture', 'Interviews'],
    outcomes: ['Apply a step-by-step framework to any design question', 'Reason about scaling, caching, queues and data partitioning', 'Communicate trade-offs clearly'],
    requirements: ['2+ years of software development experience'],
    audience: ['Engineers preparing for senior interviews'],
    tools: [],
    curriculum: [
      { title: 'The framework', summary: '', lessons: [{ title: 'Requirements, estimates and high-level design', duration: '22 min', isPreview: true }] },
      { title: 'Building blocks', summary: '', lessons: [{ title: 'Caching, queues and databases', duration: '35 min', isPreview: false }] },
      { title: 'Case studies', summary: '', lessons: [{ title: 'URL shortener, news feed, chat', duration: '58 min', isPreview: false }] },
    ],
    faqs: [],
    selfPaced: { enabled: true, price: 79, salePrice: null, durationHours: 12, lessonCount: 22, accessDays: 0,
      includes: ['12 hours of on-demand video', 'Design templates', 'Practice question bank'] },
    live: { enabled: true, price: 349, salePrice: null, durationWeeks: 4, sessionsPerWeek: 1, sessionLength: '2.5 hours',
      includes: ['4 live sessions', 'One mock interview with feedback', 'Everything in self-paced'],
      cohorts: [
        { label: 'Saturday batch', startDate: inDays(30), endDate: inDays(52), schedule: 'Sat · 10:00 AM–12:30 PM', timezone: 'PT', seatsTotal: 15, seatsTaken: 0, status: 'OPEN' },
      ] },
    isFeatured: false, sortOrder: 4,
  },
  {
    title: 'Building AI Assistants for Business Websites',
    subtitle: 'Design, build and ship a production chatbot grounded in your own content.',
    description: 'Learn how to integrate large language models into real products: retrieval over business documents, tool use, guardrails, evaluation and deployment.',
    category: 'AI Integration',
    level: 'Intermediate',
    tags: ['AI', 'LLMs', 'Claude API', 'Node.js'],
    outcomes: ['Integrate an LLM API into a Node.js back end', 'Ground answers in company documents with retrieval', 'Add guardrails and evaluate answer quality'],
    requirements: ['Working knowledge of JavaScript or TypeScript'],
    audience: ['Web developers', 'Technical founders'],
    tools: ['Node.js', 'Claude API', 'Vector search'],
    curriculum: [
      { title: 'LLM fundamentals for developers', summary: '', lessons: [{ title: 'Prompts, tokens and models', duration: '2 h', isPreview: false }] },
      { title: 'Retrieval and tools', summary: '', lessons: [{ title: 'Grounding answers in your content', duration: '2 h', isPreview: false }] },
      { title: 'Shipping to production', summary: '', lessons: [{ title: 'Guardrails, evaluation and deployment', duration: '2 h', isPreview: false }] },
    ],
    faqs: [],
    selfPaced: { enabled: false, price: 0, salePrice: null, durationHours: 0, lessonCount: 0, accessDays: 0, includes: [] },
    live: { enabled: true, price: 449, salePrice: null, durationWeeks: 3, sessionsPerWeek: 2, sessionLength: '2 hours',
      includes: ['6 live build sessions', 'Project review', 'Session recordings'],
      cohorts: [
        { label: 'Weekday batch', startDate: inDays(44), endDate: inDays(65), schedule: 'Tue & Thu · 5:30–7:30 PM', timezone: 'PT', seatsTotal: 20, seatsTaken: 0, status: 'OPEN' },
      ] },
    isFeatured: true, sortOrder: 5,
  },
  {
    title: 'AI Engineering Workshop',
    subtitle: 'A free two-session live workshop on building with large language model APIs.',
    description: 'An introductory, instructor-led workshop. We build a small AI feature end to end — prompt design, calling an LLM API from Node.js, and evaluating the results — with time for questions.',
    category: 'AI Integration',
    level: 'Beginner',
    tags: ['AI', 'LLMs', 'Workshop'],
    outcomes: ['Call an LLM API from a Node.js service', 'Write and iterate on prompts', 'Evaluate output quality with simple checks'],
    requirements: ['Basic JavaScript'],
    audience: ['Developers curious about AI features'],
    tools: ['Node.js', 'Claude API'],
    curriculum: [
      { title: 'Session 1', summary: 'Foundations', lessons: [{ title: 'Prompts, models and tokens', duration: '90 min', isPreview: false }] },
      { title: 'Session 2', summary: 'Build', lessons: [{ title: 'Build and evaluate a small AI feature', duration: '90 min', isPreview: false }] },
    ],
    faqs: [],
    selfPaced: { enabled: false, price: 0, salePrice: null, durationHours: 0, lessonCount: 0, accessDays: 0, includes: [] },
    live: { enabled: true, price: 0, salePrice: null, durationWeeks: 1, sessionsPerWeek: 2, sessionLength: '90 minutes',
      includes: ['2 live sessions', 'Session recordings', 'Starter code'],
      cohorts: [
        { label: 'December workshop', startDate: inDays(12), endDate: inDays(15), schedule: 'Tue & Thu · 5:00–6:30 PM', timezone: 'PT', seatsTotal: 50, seatsTaken: 0, status: 'OPEN', meetingUrl: '' },
      ] },
    isFeatured: false, sortOrder: 7,
  },
  {
    title: 'React for Professional Developers',
    subtitle: 'Modern React with hooks, data fetching, testing and performance.',
    description: 'Go beyond tutorials and learn how React applications are structured and tested in professional teams.',
    category: 'Web Development',
    level: 'Intermediate',
    tags: ['React', 'TypeScript', 'Testing'],
    outcomes: ['Structure React applications for scale', 'Fetch and cache server data', 'Test components with Testing Library'],
    requirements: ['JavaScript and basic React experience'],
    audience: ['Front-end developers'],
    tools: ['React', 'Vite', 'Testing Library'],
    curriculum: [
      { title: 'Modern React', summary: '', lessons: [{ title: 'Hooks in depth', duration: '28 min', isPreview: true }] },
      { title: 'Data and state', summary: '', lessons: [{ title: 'Server state and caching', duration: '25 min', isPreview: false }] },
      { title: 'Quality', summary: '', lessons: [{ title: 'Testing and performance', duration: '33 min', isPreview: false }] },
    ],
    faqs: [],
    selfPaced: { enabled: true, price: 89, salePrice: null, durationHours: 18, lessonCount: 30, accessDays: 0,
      includes: ['18 hours of on-demand video', 'Starter and final project code', 'Certificate of completion'] },
    live: { enabled: false, price: 0, salePrice: null, durationWeeks: 0, sessionsPerWeek: 0, sessionLength: '', includes: [], cohorts: [] },
    isFeatured: false, sortOrder: 6,
  },
];

(async () => {
  await connectDB();
  const existing = await Course.countDocuments();
  if (existing > 0) {
    console.log(`Skipped: ${existing} course(s) already exist. Nothing was changed.`);
  } else {
    for (const c of courses) {
      // Placeholder lesson notes so the learning view has content to show.
      const curriculum = c.curriculum.map((m: any) => ({
        ...m,
        lessons: m.lessons.map((l: any) => ({
          ...l,
          content: l.content ?? `Placeholder notes for "${l.title}". Replace this text, and add a video URL, in Admin → Courses → Curriculum.`,
        })),
      }));
      await Course.create({ ...c, curriculum, instructor, isPublished: true } as any); // loose seed data
    }
    console.log(`Created ${courses.length} sample courses. Review them in Admin → Courses before going live.`);
  }
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
