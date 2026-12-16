/**
 * AI System Design, Medium level: retrieval, agents and evaluation (14 questions).
 * Conventions and example prices: common.ts.
 */
import { D, DesignExercise, E, N, question, test } from '../design-course/build';
import { AI_COURSE, C, LB, SMALL, app, db, files, llm, queue, worker } from './common';

const q = (s: Parameters<typeof question>[1]) => question('Intermediate', s, AI_COURSE);
const embed = (instances = 1) => N('embed', 'embeddingService', { instances });
const vdb = (props: Record<string, number | string | boolean> = {}) => N('vdb', 'vectorDatabase', props);
const reads = { traffic: 'reads' }, writes = { traffic: 'writes' };

export const mediumQuestions: DesignExercise[] = [
  q({
    n: 1, slug: 'rag-document-assistant', topic: 'rag', title: 'Answer from your own documents (RAG)',
    keywords: ['rag', 'retrieval augmented generation', 'grounding', 'embeddings', 'vector database', 'hallucination', 'interview'],
    summary: 'An HR assistant makes up policies. Ground every answer in the company\'s own documents with retrieval.',
    scenario: 'A company\'s HR assistant answers employees\' questions ("How many days of parental leave do I get?"). It calls the model with only the question, so it answers from general knowledge and sometimes invents policies. The company\'s 2,000 policy pages are already split into chunks, embedded and stored in a vector database.',
    requirements: { readRps: 30, p99Ms: 1500, costPerDay: 3000, dailyAverageShare: 0.25, trafficNames: { reads: 'questions' } },
    task: [
      'Before calling the model, the App server **embeds the question** (Embedding service) and **retrieves the 5 most relevant chunks** (Vector database).',
      'Send the chunks with the question: raise the LLM API\'s **input tokens** to about **3,000** (5 chunks of ~500 tokens + instructions and question).',
    ],
    think: [
      'What should the instructions say when the retrieved chunks don\'t answer the question?',
      'How does the answer show which policy it came from (citations)?',
      'Why does retrieval reduce made-up answers but not remove them?',
    ],
    answer: [
      'Path: 2 + 20 + 20 (embed) + 10 (retrieve) + 500 = 552 ms to the first words.',
      'Cost: 30 × 86,400 × 0.25 = 648,000 calls × (3,000 × $1 + 300 × $4) ÷ 1M = $2,721.60 a day.',
      'The model is told to answer only from the chunks and cite them, and to say "I couldn\'t find that" otherwise.',
    ],
    starter: D([C, LB, app(2), embed(), vdb(), llm({ inputTokens: 500, outputTokens: 300, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(2), embed(), vdb(), llm({ inputTokens: 3000, outputTokens: 300, streaming: true })],
      ['c>lb', 'lb>app', 'app>embed', 'app>vdb', E('app>llm', { timeoutMs: 15000 })]),
    tests: [
      test('Answers are grounded in retrieved documents', "assert(linked('appServer', 'embeddingService') && linked('appServer', 'vectorDatabase'), 'Connect the App server to the Embedding service and the Vector database, so it retrieves policy chunks before calling the model.');"),
      test('The retrieved chunks are sent to the model', "assert(prop(one('llmApi'), 'inputTokens') >= 2000, 'Raise the LLM API\\'s input tokens: 5 chunks of about 500 tokens plus the question need about 3,000.');"),
    ],
    hints: ['The Embedding service and Vector database are already on the canvas; connect them.', 'Cost per call: 3,000 × $1 + 300 × $4, per million.'],
  }),

  q({
    n: 2, slug: 'rag-ingestion-pipeline', topic: 'rag', title: 'Keep the document index up to date',
    keywords: ['ingestion', 'chunking', 'embedding pipeline', 'vector index', 'sharding', 'rag'],
    summary: 'Documents change 50 times a second and the index holds 300 million chunks. Build the pipeline that keeps retrieval current.',
    scenario: 'A legal research product retrieves from 300 million document chunks. Publishers update about 50 documents a second; today the app server embeds and writes each update while the publisher waits, into a vector database with a single shard that can\'t hold them all. Lawyers search 200 times a second.',
    requirements: { readRps: 200, writeRps: 50, p99Ms: 300, trafficNames: { reads: 'searches', writes: 'document updates' } },
    task: [
      'Store each update in **Object storage** and put an **ingestion job on a queue** (with a dead-letter queue); **workers** chunk, embed and upsert into the vector database.',
      'Give the Vector database enough **shards** for 300 million vectors (about 100 million per shard).',
      'Mark connections by traffic: searches go to the Embedding service and Vector database; updates go to storage and the queue.',
    ],
    think: [
      'How big should chunks be, and should they overlap?',
      'How do you replace an updated document\'s old chunks without a moment where it has none?',
      'What happens to search quality if the embedding model changes?',
    ],
    answer: [
      'Shards: 300 million ÷ 100 million per shard = 3.',
      'Update path: 2 + 20 + 50 + 5 = 77 ms; embedding happens in the background.',
      'Workers replace a document\'s chunks by document ID and version, so a search sees the old or the new version, never a mix.',
    ],
    starter: D([C, LB, app(2), embed(2), vdb({ vectorsMillions: 300 })], ['c>lb', 'lb>app', 'app>embed', 'app>vdb']),
    solution: D([C, LB, app(2), files, queue({ dlq: true }, 'q', 'Ingestion jobs'), worker(2, 50), embed(2), vdb({ vectorsMillions: 300, nodes: 3 })],
      ['c>lb', 'lb>app', E('app>embed', reads), E('app>vdb', reads), E('app>files', writes), E('app>q', writes), 'q>w', 'w>embed', 'w>vdb']),
    tests: [
      test('Updates are embedded in the background', "assert(reaches('queue', 'embeddingService') && reaches('queue', 'vectorDatabase'), 'Send updates through a queue to workers that call the Embedding service and write to the Vector database.'); assert(all('queue').every(function (q) { return prop(q, 'dlq') === true; }), 'Turn on the dead-letter queue.');"),
      test('Every shard fits its vectors', "var v = one('vectorDatabase'); assert(prop(v, 'vectorsMillions') / prop(v, 'nodes') <= 100, 'The Vector database holds ' + prop(v, 'vectorsMillions') + ' million vectors on ' + prop(v, 'nodes') + ' shard(s); one shard fits about 100 million. Add shards.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['Select a connection and set "Carries" to Reads only or Writes only.', '300 million vectors ÷ 100 million per shard.'],
  }),

  q({
    n: 3, slug: 'semantic-cache', topic: 'caching', title: 'A semantic cache in front of the model',
    keywords: ['semantic cache', 'embedding cache', 'similarity', 'cost reduction', 'llm cache'],
    summary: 'Travelers ask the same things in different words, so an exact cache rarely hits. Match by meaning instead.',
    scenario: 'A travel site\'s assistant gets 300 questions a second. Many mean the same thing ("baggage allowance on economy?", "how many bags can I bring in economy") but an exact-match cache hits only 5% of the time. Tests on a week of real questions show a semantic cache would answer 40% of them at a similarity threshold of 0.95, with almost no wrong matches.',
    requirements: { readRps: 300, p99Ms: 1500, costPerDay: 7000, dailyAverageShare: 0.3, trafficNames: { reads: 'questions' } },
    task: [
      'Replace the exact cache with a **Semantic cache** between the App server and the LLM API.',
      'Set its **hit rate** to 0.4 and keep the **similarity threshold** at 0.9 or higher.',
    ],
    think: [
      'What goes wrong if the threshold is too low? Give an example of two similar questions with different answers.',
      'Which questions must never be served from the cache?',
      'How do you remove cached answers when a policy (baggage rules) changes?',
    ],
    answer: [
      'Calls: 300 × 86,400 × 0.3 = 7,776,000; cost per call (600 × $1 + 200 × $4) ÷ 1M = $0.0014.',
      'Exact cache (5%): $10,342.08 a day. Semantic cache (40%): $6,531.84.',
      'A hit costs one embedding and a lookup (25 ms) instead of a model call.',
    ],
    starter: D([C, LB, app(1), N('cache', 'cache', { hitRate: 0.05 }, 'Exact cache'), llm({ rateLimit: 400, inputTokens: 600, outputTokens: 200, streaming: true })],
      ['c>lb', 'lb>app', 'app>cache', 'cache>llm']),
    solution: D([C, LB, app(1), N('scache', 'semanticCache', { hitRate: 0.4, similarity: 0.95 }), llm({ rateLimit: 400, inputTokens: 600, outputTokens: 200, streaming: true })],
      ['c>lb', 'lb>app', 'app>scache', 'scache>llm']),
    tests: [
      test('A semantic cache sits in front of the model', "assert(linked('appServer', 'semanticCache') && linked('semanticCache', 'llmApi') && !linked('appServer', 'llmApi'), 'Connect App server → Semantic cache → LLM API, so only misses reach the model.');"),
      test('The similarity threshold is strict enough', "assert(prop(one('semanticCache'), 'similarity') >= 0.9, 'Keep the similarity threshold at 0.9 or higher: a loose threshold answers different questions with the same answer.');"),
    ],
    hints: ['Semantic cache is in the AI group.', 'Budget: $7,000 ÷ $0.0014 = 5 million model calls at most, out of 7.8 million.'],
  }),

  q({
    n: 4, slug: 'fallback-provider', topic: 'reliability', title: 'A fallback model and a second provider',
    keywords: ['fallback', 'failover', 'multi-provider', 'model gateway', 'availability', 'llm router'],
    summary: 'A provider outage takes the assistant down. Reach 99.95% with a model gateway that fails over to a second provider.',
    scenario: 'A customer-service assistant is now part of the product, with a 99.95% availability target. It calls one provider, which is about 99.9% available, so a single provider outage means an outage for every customer. Both of the company\'s providers have accounts and limits of 200 requests a second.',
    requirements: { readRps: 100, p99Ms: 1500, availability: 99.95, trafficNames: { reads: 'messages' } },
    task: [
      'Put a **Model gateway** (failover routing) between the App servers and the models, with **two instances**.',
      'Connect it to **two LLM APIs** (two providers), each with a rate limit that can take all the traffic alone.',
    ],
    think: [
      'How does the gateway decide a provider is down? How does it decide it is back?',
      'The two models answer differently. How do you keep the assistant\'s behavior acceptable on the backup?',
      'Why must the backup be able to take 100% of the traffic, not 50%?',
    ],
    answer: [
      'One provider: 0.9999 × 0.999975 × 0.999 ≈ 99.89%. Two providers in failover: about 99.987%.',
      'Gateway with 2 instances: not a single point of failure.',
      'Each provider\'s limit (200/s) covers the full 100/s if the other fails.',
    ],
    starter: D([C, LB, app(2), llm({ rateLimit: 200, outputTokens: 300, streaming: true }, 'llm', 'Provider A')], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(2), N('mgw', 'modelGateway', { instances: 2, routing: 'failover' }), llm({ rateLimit: 200, outputTokens: 300, streaming: true }, 'llm', 'Provider A'), llm({ rateLimit: 200, outputTokens: 300, streaming: true }, 'llm2', 'Provider B')],
      ['c>lb', 'lb>app', 'app>mgw', E('mgw>llm', { timeoutMs: 10000, circuitBreaker: true }), E('mgw>llm2', { timeoutMs: 10000, circuitBreaker: true })]),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('A model gateway routes to two providers', "var g = need('modelGateway', 'a Model gateway'); assert(outEdges(g.id).filter(function (e) { return byId(e.to).type === 'llmApi'; }).length >= 2, 'Connect the Model gateway to two LLM APIs (two providers).');"),
      test('Each provider can take all the traffic alone', "all('llmApi').forEach(function (m) { assert(prop(m, 'rateLimit') * 0.8 >= REQ.readRps, m.label + ' has a rate limit of ' + prop(m, 'rateLimit') + '/s. If the other provider fails it must take all ' + REQ.readRps + '/s at 80% or less.'); });"),
    ],
    hints: ['Model gateway is in the AI group. Set Instances to 2.', 'Failover sends everything to the first connection; the second takes over when it fails.'],
  }),

  q({
    n: 5, slug: 'support-agent-with-tools', topic: 'agents', title: 'A support agent with tools',
    keywords: ['agent', 'tool use', 'function calling', 'agentic', 'refunds', 'step limit', 'human in the loop'],
    summary: 'A support agent looks up orders and issues refunds. Without limits it loops, overspends and refunds anyone. Make it safe.',
    scenario: 'An online shop\'s support agent reads the customer\'s message, decides what to do, calls tools (look up an order in the orders database, issue a refund through the payments provider) and repeats until it can answer. It has no step limit, can call any internal API, and issues refunds without asking anyone. A confused agent once looped for 40 steps.',
    requirements: { readRps: 20, p99Ms: 4000, costPerDay: 6000, dailyAverageShare: 0.3, trafficNames: { reads: 'support chats' } },
    task: [
      'Set a **step limit** of 8 or fewer on the Agent orchestrator.',
      'Turn on **Only allowed tools** and **Asks a person before risky actions** (refunds).',
      'Fit the model\'s **rate limit** and the **budget**: each chat makes one model call per step.',
    ],
    think: [
      'Which tools does a support agent need, with whose permissions?',
      'What counts as a "risky action" here, and what does the person approving it see?',
      'What happens when the agent reaches its step limit without an answer?',
    ],
    answer: [
      'Model calls: 20 chats/s × 5 steps = 100/s; with no limit it\'s counted as 10 steps, 200/s, and the starter\'s limit of 150 is overloaded.',
      'Cost: 100 × 86,400 × 0.3 = 2,592,000 calls × (1,500 × $1 + 150 × $4) ÷ 1M = $5,443.20.',
      'Time: 2 + 20 + 10 + 5 × 500 + 10 + 200 = 2,742 ms to the first words of the final answer.',
    ],
    starter: D([C, LB, app(2), N('agent', 'agentOrchestrator', { instances: 2 }), llm({ rateLimit: 150, inputTokens: 1500, outputTokens: 150, streaming: true }), db({}, 'db', 'Orders DB'), N('pay', 'externalService', { latencyMs: 200, availabilityPct: 99.9 }, 'Payments (refunds)')],
      ['c>lb', 'lb>app', 'app>agent', 'agent>llm', 'agent>db', 'agent>pay']),
    solution: D([C, LB, app(2), N('agent', 'agentOrchestrator', { instances: 2, maxSteps: 5, toolAllowlist: true, approval: true }), llm({ rateLimit: 150, inputTokens: 1500, outputTokens: 150, streaming: true }), db({}, 'db', 'Orders DB'), N('pay', 'externalService', { latencyMs: 200, availabilityPct: 99.9 }, 'Payments (refunds)')],
      ['c>lb', 'lb>app', 'app>agent', E('agent>llm', { timeoutMs: 15000 }), 'agent>db', E('agent>pay', { timeoutMs: 2000, idempotencyKey: true })]),
    tests: [
      test('The agent has a step limit of 8 or fewer', "var a = need('agentOrchestrator', 'an Agent orchestrator'); assert(prop(a, 'maxSteps') >= 1 && prop(a, 'maxSteps') <= 8, 'Set a step limit between 1 and 8 on the Agent orchestrator.');"),
      test('Tools are limited and refunds need approval', "var a = one('agentOrchestrator'); assert(prop(a, 'toolAllowlist') === true, 'Turn on Only allowed tools: the agent should call only the order lookup and refund tools.'); assert(prop(a, 'approval') === true, 'Turn on Asks a person before risky actions, so refunds are approved.');"),
      test('Refunds can\'t be issued twice', "assert(edgesBetween('agentOrchestrator', 'externalService').every(function (e) { return e.props.idempotencyKey === true; }), 'Send an idempotency key with refund calls, so a retried step can\\'t refund twice.');"),
    ],
    hints: ['Agent settings: Step limit, Only allowed tools, Asks a person before risky actions.', 'Model calls per second = chats per second × steps.'],
  }),

  q({
    n: 6, slug: 'hybrid-search-reranker', topic: 'search', title: 'Hybrid search with a reranker',
    keywords: ['hybrid search', 'bm25', 'keyword search', 'vector search', 'reranking', 'cross-encoder'],
    summary: 'Vector search misses exact error codes; keyword search misses meaning. Combine both and rerank the results.',
    scenario: 'A developer documentation site uses vector search only. Searches by meaning work, but exact terms (error codes like "E1043", function names) often miss. The team wants both kinds of match, then the best 10 results at the top. 700 searches a second at peak, 200 ms p99.',
    requirements: { readRps: 700, p99Ms: 200, trafficNames: { reads: 'searches' } },
    task: [
      'Add a keyword **Search index** next to the vector search, so the App server queries both.',
      'Add a **Reranker** that re-orders the combined results. Size it: one instance reranks 500 searches a second.',
    ],
    think: [
      'How do you merge two result lists with different kinds of scores?',
      'Why rerank only the top 50 instead of everything?',
      'Could the keyword and vector searches run at the same time? What would that save?',
    ],
    answer: [
      'Path: 2 + 20 + 15 (keyword) + 20 (embed) + 10 (vector) + 50 (rerank) = 117 ms. Running the two searches in parallel would save about 15 ms.',
      'Reranker: 700 ÷ 500 → 2 instances, 70% busy.',
      'Merge with reciprocal rank fusion (by position, not score), then rerank the top 50.',
    ],
    starter: D([C, LB, app(1), embed(), vdb()], ['c>lb', 'lb>app', 'app>embed', 'app>vdb']),
    solution: D([C, LB, app(1), N('search', 'searchIndex', {}, 'Keyword search'), embed(), vdb(), N('rerank', 'reranker', { instances: 2 })],
      ['c>lb', 'lb>app', 'app>search', 'app>embed', 'app>vdb', 'app>rerank']),
    tests: [
      test('Searches use keywords and meaning', "assert(linked('appServer', 'searchIndex') && linked('appServer', 'vectorDatabase'), 'Connect the App server to both a keyword Search index and the Vector database.');"),
      test('Results are reranked', "need('reranker', 'a Reranker'); assert(linked('appServer', 'reranker'), 'Connect the App server to the Reranker, so it re-orders the combined results.');"),
    ],
    hints: ['Search index is in the Data group; Reranker in AI.', '700 ÷ 500 = 1.4 → 2 instances.'],
  }),

  q({
    n: 7, slug: 'conversation-memory', topic: 'memory', title: 'Conversation memory that stays affordable',
    keywords: ['memory', 'chat history', 'context window', 'summarization', 'conversation state'],
    summary: 'A tutoring assistant sends the whole conversation every time: 8,000 tokens a message. Store history, summarize it in the background and send less.',
    scenario: 'A language-tutoring assistant keeps long conversations. Each message sends the whole history (about 8,000 input tokens and growing), so cost is far over budget, and history is lost when the app server restarts because it\'s kept in memory.',
    requirements: { readRps: 50, writeRps: 50, p99Ms: 1500, costPerDay: 5000, dailyAverageShare: 0.3, trafficNames: { reads: 'messages', writes: 'messages saved' } },
    task: [
      'Store each conversation in a **NoSQL store** (by conversation ID).',
      'After each message, a **background job** (queue → worker) updates a short summary with a **small model**.',
      'Send the model the summary plus the last few messages: about **2,000 input tokens**.',
    ],
    think: [
      'What belongs in the summary of a tutoring conversation (the learner\'s level, mistakes they keep making)?',
      'What is lost when old messages are summarized, and when does that matter?',
      'How long should conversations be kept, and how can a learner delete theirs?',
    ],
    answer: [
      'Full history: 1,296,000 calls × (8,000 × $1 + 300 × $4) ÷ 1M = $11,923.20 a day.',
      'Summary + recent: (2,000 × $1 + 300 × $4) ÷ 1M = $0.0032 → $4,147.20, plus summaries with the small model: 1,296,000 × (2,000 × $0.10 + 200 × $0.40) ÷ 1M = $362.88.',
      'Total $4,510.08, under $5,000.',
    ],
    starter: D([C, LB, app(2), llm({ inputTokens: 8000, outputTokens: 300, streaming: true, rateLimit: 100 })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(2), N('kv', 'nosqlStore', { partitionKey: 'conversation_id' }, 'Conversations'), queue({ dlq: true }, 'q', 'Summary jobs'), worker(1, 100),
      llm({ inputTokens: 2000, outputTokens: 300, streaming: true, rateLimit: 100 }), llm({ inputTokens: 2000, outputTokens: 200, rateLimit: 100, ...SMALL }, 'small', 'Small model (summaries)')],
      ['c>lb', 'lb>app', 'app>kv', E('app>llm', { ...reads, timeoutMs: 15000 }), E('app>q', writes), 'q>w', 'w>small', 'w>kv']),
    tests: [
      test('Conversations are stored, not kept in memory', "assert(linked('appServer', 'nosqlStore') || linked('appServer', 'sqlDatabase'), 'Store conversations in a database (a NoSQL store keyed by conversation ID), so a restart doesn\\'t lose them.');"),
      test('Summaries are made in the background', "assert(reaches('queue', 'llmApi'), 'Queue a summary job after each message, and let workers call a small model.');"),
      test('The chat model gets a short context', "assert(edgesBetween('appServer', 'llmApi').every(function (e) { return prop(byId(e.to), 'inputTokens') <= 2500; }), 'Send the summary and the last few messages (about 2,000 tokens), not the whole history.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['Mark App server → LLM API as Reads only and App server → queue as Writes only.', 'The summary model is a second LLM API with the small model\'s prices.'],
  }),

  q({
    n: 8, slug: 'evaluate-prompts-and-models', topic: 'evaluation', title: 'Evaluate prompts and models before release',
    keywords: ['evaluation', 'evals', 'llm as judge', 'a/b test', 'canary', 'prompt versioning', 'regression'],
    summary: 'A prompt change made answers worse and nobody noticed for a week. Add evaluation that gates releases, and roll out gradually.',
    scenario: 'A team edits its assistant\'s instructions (its prompt) every few days and releases the change to everyone at once. Last month a change made answers worse; it took a week of complaints to notice. There\'s no record of which prompt version produced which answer.',
    requirements: { readRps: 100, p99Ms: 1500, trafficNames: { reads: 'questions' } },
    task: [
      'Add a **Model registry** that keeps every prompt and model version, with **canary** releases; the App server reads the current version from it.',
      'Add an **Evaluation pipeline** that **samples live traffic** (a share above 0) and **blocks releases** that score worse; connect the App server to it.',
    ],
    think: [
      'What goes in an evaluation set, and how big should it be?',
      'How can you score answers automatically, and when do you still need people?',
      'What does a canary release of a prompt look like, and what makes you roll it back?',
    ],
    answer: [
      'Every release is scored offline on a fixed test set first; it ships only if it scores at least as well.',
      'Then 5% of users get it (canary); live samples are scored and compared with the old version before going to 100%.',
      'Each answer is logged with its prompt version, so a bad answer can be traced.',
    ],
    starter: D([C, LB, app(2), llm({ rateLimit: 200, outputTokens: 300, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(2), llm({ rateLimit: 200, outputTokens: 300, streaming: true }), N('reg', 'modelRegistry', { rollout: 'canary' }, 'Prompt & model registry'), N('eval', 'evaluationPipeline', { sampleRate: 0.02, gatesReleases: true }), files],
      ['c>lb', 'lb>app', E('app>llm', { timeoutMs: 15000 }), 'app>reg', 'app>eval', 'eval>files', 'eval>reg']),
    tests: [
      test('Releases are versioned and rolled out gradually', "var r = need('modelRegistry', 'a Model registry'); assert(linked('appServer', 'modelRegistry'), 'Connect the App server to the Model registry, so it uses (and logs) the current prompt version.'); assert(prop(r, 'rollout') !== 'all-at-once', 'Release new versions gradually: set Releases to Canary or Shadow.');"),
      test('Live answers are evaluated and releases are gated', "var e = need('evaluationPipeline', 'an Evaluation pipeline'); assert(linked('appServer', 'evaluationPipeline'), 'Connect the App server to the Evaluation pipeline, so it can sample live answers.'); assert(prop(e, 'sampleRate') > 0 && prop(e, 'gatesReleases') === true, 'Sample some live traffic and turn on Blocks releases that score worse.');"),
    ],
    hints: ['Both blocks are in the AI group, off the request path.', 'A sample rate of 0.01–0.05 is plenty at 100 questions a second.'],
  }),

  q({
    n: 9, slug: 'self-host-open-model', topic: 'serving', title: 'Serve an open model on your own GPUs',
    keywords: ['self-hosting', 'gpu', 'open model', 'inference server', 'batching', 'vllm', 'cost'],
    summary: 'At 100 requests a second the API bill is $7,344 a day. Serve an open model on rented GPUs instead, and size the fleet.',
    scenario: 'A writing tool calls a hosted model 100 times a second at peak (300-token answers). An open model tested as good enough. Rented GPUs cost $2 an hour each (example price). With batching, one GPU writes about 2,100 tokens a second in total.',
    requirements: { readRps: 100, p99Ms: 1000, costPerDay: 1000, dailyAverageShare: 0.5, trafficNames: { reads: 'requests' } },
    task: [
      'Replace the LLM API with a **GPU model server** with **batching** on and **streaming** on, and max output tokens 300.',
      'Choose the number of **GPUs** so they\'re **80% busy or less** at peak.',
    ],
    think: [
      'Why does batching raise throughput, and what does it cost?',
      'GPUs are paid by the hour, busy or idle. What happens to cost at night?',
      'At what traffic would the hosted API be cheaper again?',
    ],
    answer: [
      'One GPU: 2,100 tokens/s ÷ 300 tokens = 7 answers/s. 100 ÷ 7 = 14.3 → 18 GPUs keeps them at 79%.',
      'GPUs: 18 × 24 × $2 = $864 a day, busy or idle. The API: 100 × 86,400 × 0.5 = 4,320,000 calls × (500 × $1 + 300 × $4) ÷ 1M = $7,344 a day.',
      'First words: 2 + 20 + 200 + 50 (batching) = 272 ms.',
    ],
    starter: D([C, LB, app(1), llm({ rateLimit: 200, outputTokens: 300, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(1), N('gpu', 'gpuModelServer', { instances: 18, outputTokens: 300, streaming: true, batching: true })], ['c>lb', 'lb>app', E('app>gpu', { timeoutMs: 15000 })]),
    tests: [
      test('The model runs on your own GPUs, batched', "var g = need('gpuModelServer', 'a GPU model server'); assert(!has('llmApi'), 'Remove the hosted LLM API: the open model replaces it.'); assert(prop(g, 'batching') === true, 'Turn on batching: it triples what each GPU can do.');"),
      test('GPUs are 80% busy or less at peak', "var g = one('gpuModelServer'); assert(g.utilisation <= 0.8, 'The GPUs are ' + pct(g.utilisation) + ' busy. Add GPUs.');"),
    ],
    hints: ['Throughput per GPU with batching: 700 × 3 = 2,100 tokens/s.', 'GPUs needed: 100 answers/s ÷ (2,100 ÷ 300) ÷ 0.8.'],
  }),

  q({
    n: 10, slug: 'recommendation-feed', topic: 'recommendations', title: 'A recommendation feed',
    keywords: ['recommendation system', 'feed ranking', 'candidate generation', 'two-tower', 'feature store', 'interview'],
    summary: 'Pick the best 20 items for each user from millions, in 150 ms: retrieve candidates, then rank them.',
    scenario: 'A video app shows each user a personalized feed. Today a SQL query sorts all videos by a popularity score for everyone, so the feed isn\'t personal and the database is struggling. Users open the feed 3,000 times a second; they also generate 500 events a second (views, likes, skips).',
    requirements: { readRps: 3000, writeRps: 500, p99Ms: 150, trafficNames: { reads: 'feed requests', writes: 'events' } },
    task: [
      'Retrieve about 500 **candidates** per request from a **Vector database** (user and video embeddings), then **rank** them with a **Reranker** (a ranking model) using fresh **features** from a **Feature store**.',
      'Send events through a **queue** to workers that update the Feature store.',
      'Size the vector database copies and ranking instances for 3,000 requests a second.',
    ],
    think: [
      'Why two stages (retrieve, then rank) instead of ranking all videos?',
      'Which features matter for ranking (recent views, likes, video age)?',
      'How do you avoid showing the same few popular videos to everyone?',
    ],
    answer: [
      'Path: 2 + 20 + 2 (features) + 10 (candidates) + 50 (ranking) + 10 (video details) = 94 ms. App servers: 3,500 requests a second (feeds and events) ÷ 5,000 = 70%.',
      'Vector database: 3,000 ÷ 1,000 per copy → 4 copies (75%). Ranking: 3,000 ÷ 500 → 8 instances (75%).',
      'Events update features within seconds, so a skip changes the next feed.',
    ],
    starter: D([C, LB, app(5), db({ replicas: 2 })], ['c>lb', 'lb>app', 'app>db']),
    solution: D([C, LB, app(5), N('fs', 'featureStore', { nodes: 1 }), vdb({ replicas: 4 }), N('rank', 'reranker', { instances: 8 }, 'Ranking model'), queue({}, 'q', 'Events'), worker(2, 500), db({ replicas: 2 })],
      ['c>lb', 'lb>app', E('app>fs', reads), E('app>vdb', reads), E('app>rank', reads), E('app>q', writes), 'q>w', 'w>fs', E('app>db', reads)]),
    tests: [
      test('Candidates are retrieved, then ranked', "assert(linked('appServer', 'vectorDatabase') && linked('appServer', 'reranker'), 'Retrieve candidates from a Vector database, then rank them with a ranking model (Reranker).');"),
      test('Ranking uses fresh features', "assert(linked('appServer', 'featureStore') && reaches('queue', 'featureStore'), 'Read features from a Feature store, and update it from events through a queue.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['Mark the feed connections Reads only and App server → queue Writes only.', 'Vector database copies are "Copies of each shard".'],
  }),

  q({
    n: 11, slug: 'text-to-sql', topic: 'tools', title: 'Ask your data in plain English (text-to-SQL)',
    keywords: ['text to sql', 'nl2sql', 'analytics assistant', 'read replica', 'sql validation'],
    summary: 'Analysts ask questions in English; the model writes SQL. Keep it read-only, bounded, and off the production database.',
    scenario: 'An analytics assistant lets staff ask "What were last month\'s sales by region?". The model writes a SQL query and the app server runs it. Today queries run on the primary database that serves the shop, with the app\'s full permissions; one generated query deleted a table in testing, and another scanned 2 billion rows.',
    requirements: { readRps: 20, p99Ms: 8000, trafficNames: { reads: 'questions' } },
    task: [
      'Run generated queries on a **read replica** only (give the database at least 1 replica) with a **query timeout** on the App server → database connection.',
      'Check every generated query before it runs: add **Guardrails** with **Checks output** (read-only, allowed tables, a row limit).',
    ],
    think: [
      'Which checks catch a dangerous query (DELETE, DROP, no LIMIT, tables with personal data)?',
      'How do you show the analyst the SQL and let them correct the question?',
      'Why is a read-only database user still needed if you check the SQL?',
    ],
    answer: [
      'Path: 20 + 4,500 (model writes 200 tokens of SQL) + 30 (check) + 10 (query) = 4,560 ms.',
      'Defense in depth: SQL checks, a read-only database user on a replica, a timeout and a row limit.',
      'The analyst sees the SQL and the result, and can edit either.',
    ],
    starter: D([C, app(1), llm({ outputTokens: 200 }), db({}, 'db', 'Shop database')], ['c>app', 'app>llm', 'app>db']),
    solution: D([C, app(1), llm({ outputTokens: 200 }), N('guard', 'guardrails', { checkOutput: true }, 'SQL checks'), db({ replicas: 1, failover: true }, 'db', 'Shop database'), N('sec', 'secretsManager')],
      ['c>app', E('app>llm', { timeoutMs: 10000 }), 'app>guard', E('app>db', { timeoutMs: 3000 }), 'app>sec']),
    tests: [
      test('Generated SQL is checked before it runs', "var g = need('guardrails', 'Guardrails (SQL checks)'); assert(linked('appServer', 'guardrails') && prop(g, 'checkOutput') === true, 'Connect the App server to Guardrails with Checks output on: every generated query is checked before it runs.');"),
      test('Queries run on a replica, with a timeout', "var d = one('sqlDatabase'); assert(prop(d, 'replicas') >= 1, 'Give the database a read replica, so generated queries don\\'t slow the shop.'); assert(edgesBetween('appServer', 'sqlDatabase').every(function (e) { return e.props.timeoutMs > 0; }), 'Set a query timeout on the App server → database connection.');"),
    ],
    hints: ['Guardrails: turn on Checks output only.', 'Database: Read replicas 1; connection: Timeout.'],
  }),

  q({
    n: 12, slug: 'meeting-notes', topic: 'speech', title: 'Transcribe and summarize meetings',
    keywords: ['speech to text', 'transcription', 'whisper', 'audio', 'summarization', 'meeting notes'],
    summary: 'Turn hour-long recordings into a transcript and notes: speech-to-text, then a summary, in the background.',
    scenario: 'A meetings app records calls and wants a transcript and a one-page summary for each. About one hour of audio arrives every second at peak (a recording finishes, and its file is uploaded). Transcribing an hour takes a few minutes. Example prices: an hour of audio is about 60,000 input tokens at $5 per million for the speech-to-text model; the transcript (about 10,000 tokens) is then summarized by a text model.',
    requirements: { writeRps: 1, p99Ms: 300, costPerDay: 9000, dailyAverageShare: 0.3, trafficNames: { writes: 'recordings' } },
    task: [
      'Store the recording, queue a job and answer at once.',
      'Workers send the audio to a **speech-to-text** model (set **Kind of model**), then the transcript to a text model for the summary, and save both.',
    ],
    think: [
      'How do you transcribe a recording longer than the model accepts (split into chunks; where to split)?',
      'How do you label who said what (speaker labels)?',
      'Recordings are personal data. Who may hear or read them, and for how long are they kept?',
    ],
    answer: [
      'Upload path: 2 + 20 + 50 + 5 + 10 = 87 ms.',
      'Recordings per day: 1 × 86,400 × 0.3 = 25,920. Speech-to-text: (60,000 × $5 + 10,000 × $0.40) ÷ 1M = $0.304 each → $7,879.68. Summary: (12,000 × $1 + 800 × $4) ÷ 1M = $0.0152 each → $393.98.',
      'Total $8,273.66 a day: transcription is 95% of it.',
    ],
    starter: D([C, LB, app(2), files, db(), llm({ inputTokens: 60000, outputTokens: 10000, inputPrice: 5, outputPrice: 0.4 }, 'stt', 'Transcription model')],
      ['c>lb', 'lb>app', 'app>files', 'app>stt', 'app>db']),
    solution: D([C, LB, app(2), files, db(), queue({ dlq: true }, 'q', 'Recording jobs'), worker(1, 10),
      llm({ inputTokens: 60000, outputTokens: 10000, inputPrice: 5, outputPrice: 0.4, modelKind: 'speech-to-text', batchMode: false }, 'stt', 'Speech-to-text model'),
      llm({ inputTokens: 12000, outputTokens: 800 }, 'llm', 'Summary model')],
      ['c>lb', 'lb>app', 'app>files', 'app>db', 'app>q', 'q>w', E('w>stt', { timeoutMs: 600000, retries: 2, backoff: true }), E('w>llm', { timeoutMs: 60000 }), 'w>db']),
    tests: [
      test('Audio goes to a speech-to-text model', "assert(all('llmApi').some(function (m) { return prop(m, 'modelKind') === 'speech-to-text'; }), 'Set Kind of model to Speech to text on the transcription model.');"),
      test('Transcription isn\'t on the upload path', "assert(!reaches('client', 'llmApi', { sync: true }), 'Queue a job for each recording; workers transcribe it in the background.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['Worker → Speech-to-text model, Worker → Summary model, Worker → SQL database.', 'The summary model is a second LLM API (12,000 input tokens: the transcript plus instructions).'],
  }),

  q({
    n: 13, slug: 'document-extraction', topic: 'extraction', title: 'Pull fields out of invoices',
    keywords: ['document ai', 'ocr', 'information extraction', 'structured output', 'json', 'human in the loop', 'invoices'],
    summary: 'Read supplier, date, totals and line items from invoice scans with a vision model, and send unsure results to people.',
    scenario: 'An accounts-payable product receives 30 invoices a second at peak (PDF scans and photos). It needs the supplier, invoice number, dates, totals and line items as structured data. Mistakes cost money, so results the model is unsure about must be checked by a person before payment.',
    requirements: { writeRps: 30, p99Ms: 300, costPerDay: 2500, dailyAverageShare: 0.3, trafficNames: { writes: 'invoices' } },
    task: [
      'Store each invoice and queue an extraction job; workers call a **vision** model that returns a fixed **JSON** format, and save the result.',
      'Send every result through a second **review queue** whose consumer auto-approves confident results and holds the rest for a person.',
    ],
    think: [
      'Which checks catch a wrong extraction without a person (totals add up, invoice number format, known supplier)?',
      'What confidence level sends a result to review, and how do you tune it?',
      'How do reviewers\' corrections improve the system over time?',
    ],
    answer: [
      'Calls: 30 × 86,400 × 0.3 = 777,600 × (1,500 × $1 + 300 × $4) ÷ 1M = $2,099.52 a day.',
      'Upload path: 2 + 20 + 50 + 5 + 10 = 87 ms.',
      'Results that fail checks or have low confidence wait in the review queue; the rest are approved automatically.',
    ],
    starter: D([C, LB, app(2), files, db(), llm({ inputTokens: 1500, outputTokens: 300, rateLimit: 100 })], ['c>lb', 'lb>app', 'app>files', 'app>llm', 'app>db']),
    solution: D([C, LB, app(2), files, db(), queue({ dlq: true }, 'q', 'Extraction jobs'), worker(2, 30),
      llm({ inputTokens: 1500, outputTokens: 300, rateLimit: 100, modelKind: 'vision' }, 'llm', 'Vision model'),
      queue({ dlq: true }, 'review', 'Review queue'), worker(1, 50, 'rw', 'Review step')],
      ['c>lb', 'lb>app', 'app>files', 'app>db', 'app>q', 'q>w', E('w>llm', { timeoutMs: 30000, retries: 2, backoff: true }), 'w>review', 'review>rw', 'rw>db']),
    tests: [
      test('A vision model reads the invoices', "assert(all('llmApi').every(function (m) { return prop(m, 'modelKind') === 'vision'; }), 'Set Kind of model to Vision: invoices are images.');"),
      test('Results go through a review step', "assert(has('queue', 2), 'Add a second queue for review: unsure results wait there for a person.'); assert(reaches('worker', 'queue'), 'Send extraction results from the workers to the review queue.');"),
      test('The queues keep up (their backlogs don\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['Two queues: extraction jobs, then review.', 'Extraction workers: 2 × 30 jobs/s = 60 ≥ 30.'],
  }),

  q({
    n: 14, slug: 'token-quotas-billing', topic: 'billing', title: 'Per-customer token quotas and usage billing',
    keywords: ['quotas', 'usage based billing', 'metering', 'multi-tenant', 'tokens', 'saas'],
    summary: 'A SaaS product charges customers for AI use. Enforce each plan\'s monthly quota and record usage for billing.',
    scenario: 'A SaaS product added AI features and now charges by usage: each plan includes a monthly token allowance, and overage is billed. Today any customer can use unlimited tokens and nothing records usage per customer. 200 AI requests a second at peak, one usage record per request.',
    requirements: { readRps: 200, writeRps: 200, p99Ms: 1500, availability: 99.8, trafficNames: { reads: 'AI requests', writes: 'usage records' } },
    task: [
      'Route model calls through a **Model gateway** (2 instances) with **Quotas per team or customer** and **Logs every call** turned on.',
      'Send usage records through a **queue** to a worker that writes them to the billing database.',
    ],
    think: [
      'What happens at exactly 100% of a quota: block, slow down, or allow overage?',
      'Why count usage from the provider\'s token counts rather than estimating?',
      'How do you make sure a usage record is never counted twice or lost?',
    ],
    answer: [
      'The gateway checks the customer\'s remaining quota (a fast counter) before each call and adds the actual tokens after.',
      'Usage records go through a queue so billing writes never slow requests; each has a unique request ID, so duplicates are ignored.',
      'Two gateway instances and two app servers leave the provider (99.9%) as the only weak link: about 99.89% overall, above the 99.8% target.',
    ],
    starter: D([C, LB, app(2), llm({ rateLimit: 300, outputTokens: 300, streaming: true })], ['c>lb', 'lb>app', 'app>llm']),
    solution: D([C, LB, app(2), N('mgw', 'modelGateway', { instances: 2, quotas: true, auditLog: true }), llm({ rateLimit: 300, outputTokens: 300, streaming: true }),
      queue({ dlq: true }, 'q', 'Usage records'), worker(1, 500), db({ replicas: 1, failover: true }, 'db', 'Billing DB')],
      ['c>lb', 'lb>app', E('app>mgw', reads), E('mgw>llm', { timeoutMs: 15000 }), E('app>q', writes), 'q>w', 'w>db']),
    standard: ['load', 'latency', 'availability', 'spof'],
    tests: [
      test('A gateway enforces quotas and logs every call', "var g = need('modelGateway', 'a Model gateway'); assert(prop(g, 'quotas') === true && prop(g, 'auditLog') === true, 'Turn on Quotas per team or customer and Logs every call on the Model gateway.');"),
      test('Usage is recorded through a queue', "assert(reaches('queue', 'sqlDatabase'), 'Send usage records through a queue to a worker that writes them to the billing database.');"),
      test('The queue keeps up (its backlog doesn\'t grow)', 'checkQueueKeepsUp();'),
    ],
    hints: ['App server → Model gateway is Reads only; App server → queue is Writes only.', 'Billing DB: a replica with automatic failover.'],
  }),
];
