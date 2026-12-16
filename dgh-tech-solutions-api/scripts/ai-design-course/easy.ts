/**
 * AI System Design, Easy level: using a model safely (12 questions). Plan: docs/ai-system-design-plan.md.
 * Conventions and example prices: common.ts.
 */
import { D, DesignExercise, E, N, question, test } from '../design-course/build';
import { AI_COURSE, C, LB, SMALL, app as appN, db, files, llm, mon, queue, sec, worker } from './common';

export { AI_COURSE };
const app = appN();
const q = (s: Parameters<typeof question>[1]) => question('Beginner', s, AI_COURSE);

export const easyQuestions: DesignExercise[] = [
  q({
    n: 1, slug: 'chat-box', topic: 'llm-basics', title: 'A chat box that calls an LLM',
    keywords: ['chatbot', 'llm', 'openai', 'chatgpt', 'api key', 'streaming', 'tokens', 'interview'],
    summary: 'Add an "Ask our assistant" chat box to a help-desk site, without leaking the API key, keeping users waiting, or overspending.',
    scenario: 'A software company adds an "Ask our assistant" chat box to its help pages. A first version was built in a hurry: the web page calls the LLM provider directly with the API key in its code, waits for the whole answer before showing anything, and lets the model write up to 1,000 tokens per answer. Each message sends about 600 input tokens (instructions, the question and a little history).',
    requirements: { readRps: 10, p99Ms: 1500, costPerDay: 400, dailyAverageShare: 0.25, trafficNames: { reads: 'chat messages' } },
    task: [
      'Move the model call to the **App server**: the browser must never call the **LLM API** or hold its key.',
      'Have the app server get the API key from the **Secrets manager** (connect App server → Secrets manager).',
      'Show the first words within **1.5 seconds**: turn on **Streams the answer** on the LLM API.',
      'Stay within **$400 a day**: lower **Max output tokens per answer** to what a help-desk answer needs.',
      'Give the call to the model a **timeout** (select the App server → LLM API connection).',
    ],
    think: [
      'How many model calls a day is that, and what does one call cost? (Section "Cost" in the notes.)',
      'Why is an API key in the web page a problem even if the page is only for signed-in users?',
      'What should the user see if the model is slow, rate-limited or down?',
      'What could a user type to make the assistant misbehave, and how would you limit the damage?',
    ],
    answer: [
      'The browser talks only to your app server; the app server holds the key (from the secrets manager) and calls the model.',
      'Streaming: the user waits about 520 ms (20 ms app server + 500 ms to the first token) instead of the whole answer.',
      'Cost: 10 messages/s × 86,400 s × 25% = 216,000 calls a day; (600 × $1 + 250 × $4) ÷ 1M = $0.0016 a call → $345.60 a day.',
      'Timeouts, a friendly error, and a per-user message limit protect the user and the budget.',
    ],
    starter: D([C, app, sec, llm({ inputTokens: 600 })], ['c>llm']),
    solution: D([C, app, sec, llm({ inputTokens: 600, outputTokens: 250, streaming: true })], [
      'c>app', E('app>llm', { timeoutMs: 15000 }), 'app>sec',
    ]),
    tests: [
      test('The browser never calls the model directly', "assert(!linked('client', 'llmApi'), 'Remove the Client → LLM API connection. A browser that calls the provider must hold the API key, and anyone can copy it from the page and spend your money.');"),
      test('Messages reach the model through the app server', "assert(reaches('client', 'llmApi') && onlyThrough('appServer', 'llmApi'), 'Connect Client → App server → LLM API, so every message passes through your server first.');"),
      test('The app server gets the API key from the secrets manager', "assert(linked('appServer', 'secretsManager'), 'Connect the App server to the Secrets manager: that is where the server gets the provider\\'s API key, so it is never in the code or the page.');"),
      test('The answer streams to the user', "assert(prop(one('llmApi'), 'streaming') === true, 'Turn on \"Streams the answer\" on the LLM API. Without it the user stares at a spinner until the whole answer is written.');"),
      test('The call to the model has a timeout', "var es = edgesBetween('appServer', 'llmApi'); assert(es.length && es.every(function (e) { return e.props.timeoutMs > 0; }), 'Select the App server → LLM API connection and set a timeout, so a stuck call fails with a friendly message instead of hanging.');"),
    ],
    hints: [
      'Delete the Client → LLM API connection, then connect Client → App server → LLM API.',
      'Two settings on the LLM API: "Streams the answer" and "Max output tokens per answer". The Analysis tab shows the cost per day as you change them.',
      'Budget: 216,000 calls a day. $400 ÷ 216,000 ≈ $0.00185 a call. Input costs 600 × $1 ÷ 1M = $0.0006, leaving about $0.00125 for output: about 310 tokens at $4 per 1M. About 250 is plenty for a help-desk answer.',
    ],
  }),

  q({
    n: 2, slug: 'stream-long-answers', topic: 'latency', title: 'Stream a long answer',
    keywords: ['streaming', 'time to first token', 'ttft', 'server-sent events', 'latency budget'],
    summary: 'A writing assistant drafts 800-token emails. Make the first words appear within 800 ms, even with a slow call before the model.',
    scenario: 'A writing assistant turns a few notes into a full email draft of up to 800 tokens. Before calling the model, the app server calls a third-party "tone analysis" API on the notes, which usually takes 300 ms. Users complain that they stare at a spinner for over 16 seconds.',
    requirements: { readRps: 40, p99Ms: 800, dailyAverageShare: 0.3, trafficNames: { reads: 'draft requests' } },
    task: [
      'Turn on **Streams the answer** on the LLM API, so the draft appears as it is written.',
      'Everything before the first token adds to the wait. Protect the first-words budget from the tone API: give the App server → External service connection a **timeout of 200 ms or less** and a **fallback** (draft without the tone hint).',
    ],
    think: [
      'How long does the full draft take to write, and why is that acceptable when it streams?',
      'How many drafts are being streamed at the same moment at peak? (requests/s × seconds each)',
      'What should the page show if the stream breaks halfway?',
    ],
    answer: [
      'Without streaming: 2 + 20 + 300 + 500 + 800 ÷ 50 × 1,000 = 16,822 ms before anything shows.',
      'With streaming and a 100 ms timeout on the tone API: 2 + 20 + 100 + 500 = 622 ms to the first words.',
      'About 40 × 16.5 s ≈ 660 drafts stream at once at peak, so connections stay open for seconds.',
    ],
    starter: D([C, LB, appN(2), N('tone', 'externalService', { latencyMs: 300, availabilityPct: 99.5 }, 'Tone analysis API'), llm({ rateLimit: 100, inputTokens: 400, outputTokens: 800 })],
      ['c>lb', 'lb>app', 'app>tone', 'app>llm']),
    solution: D([C, LB, appN(2), N('tone', 'externalService', { latencyMs: 300, availabilityPct: 99.5 }, 'Tone analysis API'), llm({ rateLimit: 100, inputTokens: 400, outputTokens: 800, streaming: true })],
      ['c>lb', 'lb>app', E('app>tone', { timeoutMs: 100, fallback: true }), E('app>llm', { timeoutMs: 30000 })]),
    tests: [
      test('The answer streams to the user', "assert(prop(one('llmApi'), 'streaming') === true, 'Turn on \"Streams the answer\" on the LLM API: an 800-token draft takes 16 seconds to write.');"),
      test('A slow tone API can\'t eat the first-words budget', "var es = edgesBetween('appServer', 'externalService'); assert(es.every(function (e) { return e.props.timeoutMs > 0 && e.props.timeoutMs <= 200 && e.props.fallback === true; }), 'Select the App server → Tone analysis API connection: set a timeout of 200 ms or less and turn on Fallback, so a slow call is skipped instead of delaying the draft.');"),
    ],
    hints: [
      'Two changes: one setting on the LLM API, two settings on one connection.',
      'Path to the first words: load balancer 2 ms + app server 20 ms + tone API (capped by its timeout) + 500 ms to the first token.',
    ],
  }),

  q({
    n: 3, slug: 'provider-rate-limits', topic: 'rate-limits', title: 'Stay under the provider\'s rate limit',
    keywords: ['429', 'too many requests', 'retries', 'backoff', 'circuit breaker', 'rate limit'],
    summary: 'Launch-week traffic is over the provider\'s limit, and eager retries make it worse. Fix the limit, the retries and per-user limits.',
    scenario: 'A note-taking app launched an "Ask AI" button. At peak it gets 60 AI requests a second, but the account\'s rate limit is 50 a second. The app server retries every failed call 3 times at once, so failures snowball. Nothing stops one user from sending requests in a loop.',
    requirements: { readRps: 60, p99Ms: 1500, dailyAverageShare: 0.3, trafficNames: { reads: 'AI requests' } },
    task: [
      'Ask the provider for a higher limit: set the LLM API **rate limit** so it is **80% busy or less** at peak.',
      'On the App server → LLM API connection, keep at most 3 retries but add **exponential backoff** and a **circuit breaker**.',
      'Set a **rate limit per client** on the API gateway, so one user can\'t use up the account\'s limit.',
    ],
    think: [
      'Why do instant retries make an overloaded service worse (a retry storm)?',
      'What should a user see when they hit their own limit, or when the provider returns 429?',
      'What does a higher rate limit cost? (Usually nothing per request, but some providers need a spending tier.)',
    ],
    answer: [
      '60 ÷ 50 = 120% busy; with 3 instant retries the provider receives up to 4 × 60 = 240 requests/s.',
      'A limit of 100 requests/s puts it at 60%. Backoff spaces retries out; a circuit breaker stops calling while the provider is failing.',
      'A per-user limit (for example 1 request a second) stops one user or script from using the whole account.',
    ],
    starter: D([C, N('gw', 'apiGateway'), appN(1), llm({ rateLimit: 50, outputTokens: 300, streaming: true })],
      ['c>gw', 'gw>app', E('app>llm', { retries: 3 })]),
    solution: D([C, N('gw', 'apiGateway', { rateLimit: 1, auth: true }), appN(1), llm({ rateLimit: 100, outputTokens: 300, streaming: true })],
      ['c>gw', 'gw>app', E('app>llm', { retries: 2, backoff: true, circuitBreaker: true, timeoutMs: 15000 })]),
    tests: [
      test('The model has headroom at peak (80% busy or less)', "var m = one('llmApi'); assert(m.utilisation <= 0.8, 'The LLM API is ' + pct(m.utilisation) + ' busy. Raise its rate limit (a higher tier from the provider) so peak traffic uses 80% or less.');"),
      test('Retries back off and a circuit breaker stops retry storms', "var es = edgesBetween('appServer', 'llmApi'); assert(es.length && es.every(function (e) { return e.props.retries <= 3 && (e.props.retries === 0 || e.props.backoff === true) && e.props.circuitBreaker === true; }), 'On the App server → LLM API connection: at most 3 retries, with exponential backoff, and a circuit breaker.');"),
      test('Each user has a rate limit', "var g = one('apiGateway'); assert(g && prop(g, 'rateLimit') > 0, 'Set \"Rate limit per client\" on the API gateway, so one user can\\'t use up the whole account.');"),
    ],
    hints: [
      'Rate limit: 60 ÷ 0.8 = 75 requests/s at least.',
      'Connection settings: Retries, Exponential backoff with jitter, Circuit breaker.',
    ],
  }),

  q({
    n: 4, slug: 'cache-repeated-questions', topic: 'caching', title: 'Cache repeated questions',
    keywords: ['cache', 'faq', 'cost', 'hit rate', 'llm cache'],
    summary: 'Most questions to a bank\'s help bot are word-for-word repeats. Cache their answers and halve the bill.',
    scenario: 'A bank\'s help bot shows "suggested questions" buttons, so 60% of the questions it receives are word-for-word repeats of about 200 common ones. Every question still goes to the model, and the bill is three times the budget. Each call sends 400 input tokens and gets up to 200 back.',
    requirements: { readRps: 40, p99Ms: 1500, costPerDay: 600, dailyAverageShare: 0.3, trafficNames: { reads: 'questions' } },
    task: [
      'Put a **Cache** between the App server and the LLM API (App server → Cache → LLM API): a repeated question is answered from the cache, and only misses reach the model.',
      'Set its **hit rate** to the share of repeats, and an **expiry (TTL)** so answers refresh when policies change.',
    ],
    think: [
      'Which questions are safe to cache, and which must never be (anything about the user\'s own account)?',
      'What TTL fits answers about fees and opening hours?',
      'Why does an exact-match cache miss "what\'s the fee?" vs "what is the fee"?',
    ],
    answer: [
      'Calls per day: 40 × 86,400 × 0.3 = 1,036,800. Cost per call: (400 × $1 + 200 × $4) ÷ 1M = $0.0012 → $1,244.16 a day.',
      'With 60% hits only 414,720 calls reach the model: $497.66 a day.',
      'Only cache general questions; personal ones (balances, transactions) skip the cache.',
    ],
    starter: D([C, app, llm({ inputTokens: 400, outputTokens: 200, streaming: true })], ['c>app', 'app>llm']),
    solution: D([C, app, N('cache', 'cache', { hitRate: 0.6, ttlSeconds: 86400 }, 'Answer cache'), llm({ inputTokens: 400, outputTokens: 200, streaming: true })],
      ['c>app', 'app>cache', 'cache>llm']),
    tests: [
      test('Questions check the cache before the model', "assert(linked('appServer', 'cache') && linked('cache', 'llmApi') && !linked('appServer', 'llmApi'), 'Connect App server → Cache → LLM API (and remove App server → LLM API), so only cache misses reach the model.');"),
      test('Cached answers expire', "assert(prop(one('cache'), 'ttlSeconds') > 0, 'Give the cache an expiry (TTL), so answers refresh when fees or policies change.');"),
    ],
    hints: [
      'A cache with a connection behind it passes only its misses on.',
      'Budget: $600 ÷ $0.0012 = 500,000 model calls a day at most, out of 1,036,800 questions.',
    ],
  }),

  q({
    n: 5, slug: 'summarise-in-background', topic: 'async', title: 'Summarize uploads in the background',
    keywords: ['queue', 'background job', 'async', 'summarization', 'worker'],
    summary: 'Summarizing a contract takes 6 seconds. Keep uploads fast by moving the model call behind a queue.',
    scenario: 'A contracts app summarizes every uploaded contract (about 3,000 input tokens, a 300-token summary). Today the app server stores the file, calls the model and waits for the summary before answering, so each upload takes over 6 seconds. Users are happy to get the summary within a minute, with a notification.',
    requirements: { writeRps: 20, p99Ms: 300, costPerDay: 2000, dailyAverageShare: 0.2, trafficNames: { writes: 'uploads' } },
    task: [
      'Store the file, record the upload, put a **summary job on a queue** and answer straight away.',
      '**Workers** take jobs from the queue, call the model and save the summary. Size them so the backlog doesn\'t grow.',
      'Turn on the queue\'s **dead-letter queue**, so a contract that keeps failing doesn\'t block the rest.',
    ],
    think: [
      'What does the user see between uploading and the summary being ready?',
      'What if the model fails for one contract? For all of them for 10 minutes?',
      'How do you avoid summarizing the same contract twice if a job is retried?',
    ],
    answer: [
      'Upload path: 2 + 20 + 50 (storage) + 5 (queue) + 10 (database) = 87 ms. The 6.5-second model call is off the path.',
      'Calls per day: 20 × 86,400 × 0.2 = 345,600 × (3,000 × $1 + 300 × $4) ÷ 1M = $1,451.52.',
      'Workers: 4 × 10 jobs/s = 40 ≥ 20, so the backlog shrinks.',
    ],
    starter: D([C, LB, appN(2), files, llm({ inputTokens: 3000, outputTokens: 300 }), db()],
      ['c>lb', 'lb>app', 'app>files', 'app>llm', 'app>db']),
    solution: D([C, LB, appN(2), files, queue({ dlq: true }, 'q', 'Summary jobs'), worker(4, 10), llm({ inputTokens: 3000, outputTokens: 300 }), db()],
      ['c>lb', 'lb>app', 'app>files', 'app>db', 'app>q', 'q>w', E('w>llm', { timeoutMs: 30000, retries: 2, backoff: true }), 'w>db']),
    tests: [
      test('The model isn\'t on the upload path', "assert(!reaches('client', 'llmApi', { sync: true }), 'The upload waits for the model. Put a queue between the app server and the model, and let workers call it.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
      test('Failing jobs go to a dead-letter queue', "assert(all('queue').every(function (q) { return prop(q, 'dlq') === true; }), 'Turn on the dead-letter queue, so a contract that keeps failing is moved aside.');"),
      test('Workers save the summaries', "assert(linked('worker', 'sqlDatabase'), 'Connect the workers to the database, so each summary is saved.');"),
    ],
    hints: [
      'App server → Message queue → Worker → LLM API, and Worker → SQL database.',
      'Each worker here handles 10 jobs a second (it waits on many model calls at once).',
    ],
  }),

  q({
    n: 6, slug: 'moderate-with-guardrails', topic: 'safety', title: 'Check what goes in and comes out',
    keywords: ['guardrails', 'moderation', 'content safety', 'pii', 'prompt injection'],
    summary: 'A cooking assistant gets 2,500 messages a second. Check every message before the model and every answer after it, without slowing it down.',
    scenario: 'A large recipe site has an AI cooking assistant. Some users paste personal details or try to make it give dangerous advice ("how do I can food without heating it?"). Every message goes straight to the model, and its answers go straight to the user.',
    requirements: { readRps: 2500, p99Ms: 1000, dailyAverageShare: 0.3, trafficNames: { reads: 'messages' } },
    task: [
      'Add **Guardrails**, called by the App server, with **Checks input** and **Checks output** turned on.',
      'Give them enough **instances** for 2,500 messages a second.',
    ],
    think: [
      'What should happen when the input check blocks a message? When the output check blocks an answer halfway through a stream?',
      'What can a guardrail miss, and what limits the damage then?',
      'Which personal data should be removed before the model sees it?',
    ],
    answer: [
      'Each check adds 30 ms: 2 + 20 + 60 + 500 = 582 ms to the first words.',
      'Guardrails handle 2,000 messages/s each: 2 instances = 62.5% busy.',
      'Output is checked in chunks as it streams; a blocked chunk ends the answer with a safe message.',
    ],
    starter: D([C, LB, appN(4), llm({ rateLimit: 4000, outputTokens: 300, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, appN(4), N('guard', 'guardrails', { instances: 2, checkInput: true, checkOutput: true }), llm({ rateLimit: 4000, outputTokens: 300, streaming: true })],
      ['c>lb', 'lb>app', 'app>guard', 'app>llm']),
    tests: [
      test('Messages and answers are checked', "var g = need('guardrails', 'Guardrails'); assert(linked('appServer', 'guardrails'), 'Connect the App server to the Guardrails.'); assert(prop(g, 'checkInput') === true && prop(g, 'checkOutput') === true, 'Turn on both Checks input and Checks output on the Guardrails.');"),
    ],
    hints: [
      'Guardrails is in the AI group. Each instance checks 2,000 messages a second.',
      '2,500 ÷ 2,000 → 2 instances.',
    ],
  }),

  q({
    n: 7, slug: 'tag-photos-with-vision', topic: 'async', title: 'Tag photos with a vision model',
    keywords: ['vision model', 'image tagging', 'multimodal', 'queue', 'object storage'],
    summary: 'Sellers upload 50 listing photos a second. Tag each one with a vision model, without slowing uploads or overspending.',
    scenario: 'A marketplace wants search tags ("red", "leather", "handbag") for every listing photo. Sending a photo to a vision model costs about 800 input tokens; the tags are under 50 tokens. Today the upload waits for the model.',
    requirements: { writeRps: 50, p99Ms: 300, costPerDay: 1500, dailyAverageShare: 0.3, trafficNames: { writes: 'photo uploads' } },
    task: [
      'Store the photo in **Object storage**, queue a tagging job and answer straight away.',
      'Workers call a **vision** model (set **Kind of model**) and save the tags in the database.',
    ],
    think: [
      'Why send a link to the stored photo, or a resized copy, rather than the original upload?',
      'What happens to search for a listing until its tags arrive?',
      'How would you check the tags are good enough (wrong tags hurt search)?',
    ],
    answer: [
      'Upload path: 2 + 20 + 50 + 5 + 10 = 87 ms.',
      'Calls per day: 50 × 86,400 × 0.3 = 1,296,000 × (800 × $1 + 50 × $4) ÷ 1M = $1,296.',
      'Workers: 2 × 30 = 60 jobs/s ≥ 50.',
    ],
    starter: D([C, LB, appN(2), files, llm({ rateLimit: 100, inputTokens: 800, outputTokens: 50 }), db()],
      ['c>lb', 'lb>app', 'app>files', 'app>llm', 'app>db']),
    solution: D([C, LB, appN(2), files, queue({ dlq: true }, 'q', 'Tagging jobs'), worker(2, 30), llm({ rateLimit: 100, inputTokens: 800, outputTokens: 50, modelKind: 'vision' }, 'llm', 'Vision model'), db()],
      ['c>lb', 'lb>app', 'app>files', 'app>db', 'app>q', 'q>w', E('w>llm', { timeoutMs: 10000, retries: 2, backoff: true }), 'w>db']),
    tests: [
      test('The model reads images', "assert(all('llmApi').every(function (m) { return prop(m, 'modelKind') === 'vision'; }), 'Set Kind of model to Vision on the LLM API: a text-only model can\\'t read photos.');"),
      test('The model isn\'t on the upload path', "assert(!reaches('client', 'llmApi', { sync: true }), 'The upload waits for the model. Queue a job and let workers call the model.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
      test('Workers save the tags', "assert(linked('worker', 'sqlDatabase'), 'Connect the workers to the database, so the tags are saved.');"),
    ],
    hints: ['The same shape as "Summarize uploads in the background", with a vision model.', '50 jobs a second: 2 workers at 30 jobs/s each.'],
  }),

  q({
    n: 8, slug: 'semantic-faq-search', topic: 'embeddings', title: 'Search by meaning with embeddings',
    keywords: ['embeddings', 'vector database', 'semantic search', 'similarity search', 'faq'],
    summary: 'Keyword search doesn\'t match "can\'t log in" to "reset your password". Search by meaning with embeddings and a vector database.',
    scenario: 'A help center has 5,000 articles. People search in their own words ("can\'t log in", "charged twice") and keyword search often finds nothing. Editors update about 2 articles a second at busy times (a big import), and search must stay fast.',
    requirements: { readRps: 500, writeRps: 2, p99Ms: 100, trafficNames: { reads: 'searches', writes: 'article updates' } },
    task: [
      'For each search, the App server turns the query into an embedding (**Embedding service**) and finds the nearest articles in a **Vector database**.',
      'When an article changes, a queued job re-embeds it: Queue → Worker → Embedding service and Vector database.',
    ],
    think: [
      'What is an embedding, in one sentence?',
      'Why split long articles into chunks before embedding them?',
      'When is keyword search still better (error codes, product names)?',
    ],
    answer: [
      'Search path: 2 + 20 + 20 (embed the query) + 10 (vector search) + 10 (load the articles) = 62 ms.',
      'Vector database: 500 queries ÷ 1,000 per copy = 50% busy.',
      'Updates are embedded in the background, so editors never wait.',
    ],
    starter: D([C, LB, app, N('search', 'searchIndex', {}, 'Keyword search'), db()], ['c>lb', 'lb>app', 'app>search', 'app>db']),
    solution: D([C, LB, app, N('embed', 'embeddingService'), N('vdb', 'vectorDatabase'), db(), queue({}, 'q', 'Re-embed jobs'), worker(1, 50)],
      ['c>lb', 'lb>app', 'app>embed', 'app>vdb', 'app>db', 'app>q', 'q>w', 'w>embed', 'w>vdb']),
    tests: [
      test('Searches use embeddings and a vector database', "need('embeddingService', 'an Embedding service'); need('vectorDatabase', 'a Vector database'); assert(linked('appServer', 'embeddingService') && linked('appServer', 'vectorDatabase'), 'Connect the App server to the Embedding service (to embed the query) and to the Vector database (to find the nearest articles).');"),
      test('Changed articles are re-embedded in the background', "assert(reaches('queue', 'vectorDatabase') && reaches('queue', 'embeddingService'), 'Send article updates through a queue to workers that call the Embedding service and update the Vector database.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['The Embedding service and Vector database are in the AI group.', 'The keyword search index isn\'t needed for this question; you can delete it.'],
  }),

  q({
    n: 9, slug: 'pick-a-model-size', topic: 'cost', title: 'Pick a model size for the job',
    keywords: ['model selection', 'small model', 'cost', 'classification', 'latency'],
    summary: 'Sorting support tickets into 12 categories doesn\'t need the largest model. Meet the budget and the deadline with a smaller one.',
    scenario: 'A help desk sorts each incoming ticket into one of 12 categories. Each call sends the ticket and instructions (1,000 input tokens) and gets back a category name (20 tokens). On a test set of 500 labeled tickets, the large model is 96% right and a small model 94%; the team needs 92%. The agent screen waits for the category.',
    requirements: { readRps: 200, p99Ms: 800, costPerDay: 700, dailyAverageShare: 0.3, trafficNames: { reads: 'tickets' } },
    task: [
      'Switch the LLM API to the **small model**: price per 1M input tokens **$0.10**, per 1M output tokens **$0.40**, time to first token **300 ms**, output speed **150 tokens/s** (example numbers).',
      'Keep **Max output tokens** to what a category name needs.',
    ],
    think: [
      'Why is a 2-point accuracy drop acceptable here, and when wouldn\'t it be?',
      'How would you notice if the small model got worse later?',
      'What would you do with tickets the small model is unsure about?',
    ],
    answer: [
      'Large: 5,184,000 calls × (1,000 × $1 + 20 × $4) ÷ 1M = $5,598.72 a day; 20 + 500 + 400 = 920 ms.',
      'Small: 5,184,000 × (1,000 × $0.10 + 20 × $0.40) ÷ 1M = $559.87 a day; 20 + 300 + 133 = 453 ms.',
      'Both pass the 92% bar on the test set, so the small model meets every requirement at a tenth of the cost.',
    ],
    starter: D([C, app, llm({ rateLimit: 300, inputTokens: 1000, outputTokens: 20 })], ['c>app', 'app>llm']),
    solution: D([C, app, llm({ rateLimit: 300, inputTokens: 1000, outputTokens: 20, ...SMALL }, 'llm', 'Small model')], ['c>app', E('app>llm', { timeoutMs: 2000 })]),
    tests: [
      test('Answers stay short (a category name)', "assert(prop(one('llmApi'), 'outputTokens') <= 50, 'Set Max output tokens to 50 or less: the answer is one category name.');"),
    ],
    hints: ['Change four settings on the LLM API: two prices, time to first token and output speed.', 'Calls per day: 200 × 86,400 × 0.3 = 5,184,000.'],
  }),

  q({
    n: 10, slug: 'monitor-model-calls', topic: 'operations', title: 'Monitor model calls and spending',
    keywords: ['monitoring', 'observability', 'alerts', 'tokens', 'cost tracking'],
    summary: 'An AI feature was overloaded for two hours and nobody noticed. Fix the capacity, then add monitoring and alerts.',
    scenario: 'A slide-deck app has an "improve this slide" button. Last week it was over the provider\'s rate limit for two hours at peak, and nobody noticed until users complained. There is no monitoring at all, so nobody can say how many tokens it uses or what it costs.',
    requirements: { readRps: 100, p99Ms: 1500, costPerDay: 3000, dailyAverageShare: 0.3, trafficNames: { reads: 'requests' } },
    task: [
      'Fix the overload: raise the LLM API **rate limit** to fit the peak.',
      'Add **Monitoring**, connect the App server to it, and turn on **Alerts on user-facing symptoms** and **Distributed traces**.',
    ],
    think: [
      'Which numbers would you put on the dashboard for an AI feature? (Think tokens and cost, not just errors.)',
      'Which alerts would have caught last week\'s problem in minutes?',
      'What must never be written to the logs?',
    ],
    answer: [
      '100 requests/s against a limit of 50 = 200% busy. A limit of 150 = 67%.',
      'Cost: 2,592,000 calls × (500 × $1 + 150 × $4) ÷ 1M = $2,851.20 a day.',
      'Alert on 429s, p99 time to first token, error rate and spend per hour against the daily budget.',
    ],
    starter: D([C, LB, appN(2), llm({ rateLimit: 50, outputTokens: 150, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, appN(2), llm({ rateLimit: 150, outputTokens: 150, streaming: true }), mon({ alerts: true, traces: true })],
      ['c>lb', 'lb>app', E('app>llm', { timeoutMs: 15000 }), 'app>mon']),
    tests: [
      test('Model calls are monitored, with alerts', "var m = need('monitoring', 'Monitoring'); assert(linked('appServer', 'monitoring'), 'Connect the App server to Monitoring, so every model call is measured.'); assert(prop(m, 'alerts') === true && prop(m, 'traces') === true, 'Turn on Alerts and Distributed traces on Monitoring.');"),
    ],
    hints: ['100 ÷ 0.8 = 125 requests/s at least.', 'Monitoring is in the Operations group.'],
  }),

  q({
    n: 11, slug: 'smart-reply-suggestions', topic: 'latency', title: 'Smart reply suggestions',
    keywords: ['smart reply', 'suggestions', 'small model', 'timeout', 'fallback'],
    summary: 'Show three short reply suggestions in a chat app within 300 ms, or show nothing at all.',
    scenario: 'A messaging app shows three short suggested replies ("Sounds good!", "On my way") under each new message. Suggestions are useless if they arrive after the user starts typing, so they must appear within 300 ms or not at all. Each call sends the last few messages (200 tokens) and gets about 30 tokens back.',
    requirements: { readRps: 2000, p99Ms: 300, costPerDay: 2000, dailyAverageShare: 0.3, trafficNames: { reads: 'suggestion requests' } },
    task: [
      'Use the **small model** (example: $0.10 / $0.40 per 1M tokens) with a fast start: **150 ms** to the first token and **300 tokens/s**.',
      'On the App server → LLM API connection, set a **timeout of 300 ms or less** with a **fallback** (show no suggestions).',
    ],
    think: [
      'Why is "show nothing" the right fallback here?',
      'Should the suggestions stream? (Three short replies are shown together.)',
      'What privacy promise do users need before their messages are sent to a model?',
    ],
    answer: [
      'Large model: 500 + 30 ÷ 50 × 1,000 = 1,100 ms. Small, fast model: 150 + 100 = 250 ms; with the path, 272 ms.',
      'Cost: 51,840,000 calls × (200 × $0.10 + 30 × $0.40) ÷ 1M = $1,658.88 a day.',
      'A 250 ms timeout with a fallback means a slow call never delays the chat.',
    ],
    starter: D([C, LB, appN(3), llm({ rateLimit: 3000, inputTokens: 200, outputTokens: 30 })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, appN(3), llm({ rateLimit: 3000, inputTokens: 200, outputTokens: 30, inputPrice: 0.1, outputPrice: 0.4, firstTokenMs: 150, tokensPerSecond: 300 }, 'llm', 'Small fast model')],
      ['c>lb', 'lb>app', E('app>llm', { timeoutMs: 250, fallback: true })]),
    tests: [
      test('Slow suggestions are dropped, not waited for', "var es = edgesBetween('appServer', 'llmApi'); assert(es.length && es.every(function (e) { return e.props.timeoutMs > 0 && e.props.timeoutMs <= 300 && e.props.fallback === true; }), 'On the App server → LLM API connection, set a timeout of 300 ms or less and turn on Fallback (show no suggestions).');"),
    ],
    hints: ['Six settings: two prices, time to first token, output speed on the model; timeout and fallback on the connection.', 'Time on the path: 2 + 20 + 150 + 30 ÷ 300 × 1,000.'],
  }),

  q({
    n: 12, slug: 'overnight-batch-classification', topic: 'batch', title: 'Classify a million tickets overnight',
    keywords: ['batch', 'batch api', 'scheduler', 'offline', 'cost', 'dead-letter queue'],
    summary: 'Re-label a million old support tickets every night, at half price, without hand-holding.',
    scenario: 'Every night, a scheduled job re-labels about a million support tickets with the latest categories, over 8 hours (35 tickets a second). Nobody waits for any single answer. Today one worker calls the model directly at full price, and a single bad ticket stops the run. Support agents look up tickets during the day.',
    requirements: { readRps: 50, p99Ms: 200, jobsRps: 35, costPerDay: 250, dailyAverageShare: 0.33, trafficNames: { reads: 'ticket lookups' } },
    task: [
      'Send the night\'s jobs through a **queue** with a **dead-letter queue**, to workers that call the model.',
      'Turn on **Batch mode** on the LLM API: half price, answers within hours.',
    ],
    think: [
      'Why does batch pricing suit this job and not a chat box?',
      'How does a restarted run avoid re-labeling tickets it already did?',
      'How would you know in the morning that the run finished?',
    ],
    answer: [
      'Calls: 35 × 86,400 × 0.33 = 997,920 (the 8-hour night). Cost per call: (300 × $1 + 20 × $4) ÷ 1M = $0.00038.',
      'Full price: $379.21 a night. Batch mode: $189.60.',
      'The dead-letter queue sets aside bad tickets so the rest finish.',
    ],
    starter: D([C, app, db(), N('sched', 'scheduler', {}, 'Nightly job'), worker(1, 50), llm({ rateLimit: 100, inputTokens: 300, outputTokens: 20 })],
      ['c>app', 'app>db', 'sched>w', 'w>llm', 'w>db']),
    solution: D([C, app, db(), N('sched', 'scheduler', {}, 'Nightly job'), queue({ dlq: true }, 'q', 'Label jobs'), worker(1, 50), llm({ rateLimit: 100, inputTokens: 300, outputTokens: 20, batchMode: true })],
      ['c>app', 'app>db', 'sched>q', 'q>w', E('w>llm', { retries: 3, backoff: true }), 'w>db']),
    tests: [
      test('Jobs go through a queue with a dead-letter queue', "assert(reaches('scheduler', 'queue') && all('queue').every(function (q) { return prop(q, 'dlq') === true; }), 'Send the scheduler\\'s jobs to a queue with a dead-letter queue, so one bad ticket can\\'t stop the run.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
      test('The model runs in batch mode', "assert(prop(one('llmApi'), 'batchMode') === true, 'Turn on Batch mode on the LLM API: nobody is waiting, so pay half price.');"),
    ],
    hints: ['Scheduler → Message queue → Worker → LLM API.', 'Batch mode is a setting on the LLM API.'],
  }),
];
