# A web crawler: model answer

## 1. Clarify the problem and scope

**What we are designing:** the crawler for a search engine: it fetches about 5 billion pages a month, stores them for indexing, follows links to find new pages, never hammers one website, and never fetches the same URL again and again.

**Users and main use cases**

- The crawler keeps fetching pages from a list of URLs (the **frontier**) and adds the links it finds.
- Operators add seed URLs and see crawl progress.
- The indexer (another team) reads the stored pages.

**Facts from the question:** about 2,000 pages a second, a fetch takes up to a few seconds, one request at a time per website, no repeated fetches.

**Assumptions**

- Pages average about 100 KB of HTML *(assumption)*.
- The crawler respects `robots.txt` and waits about 1 second between requests to the same host *(assumption)*.
- Each page is re-crawled on a schedule that depends on how often it changes (news daily, archives monthly) *(assumption)*.

**Out of scope:** building the search index and ranking, running JavaScript on pages, images and video.

## 2. Define requirements

**Functional requirements**

1. Fetch pages from the frontier and store them.
2. Extract links and add new URLs to the frontier.
3. Fetch each URL once per crawl cycle (deduplication).
4. Be polite: one request at a time per host, obey `robots.txt`.

**Non-functional requirements**

- **Scale:** 2,000 pages a second *(from the question)*.
- **Robustness:** slow sites, traps (infinite calendars) and broken pages must not stall the crawler *(assumption)*.
- **Durability:** fetched pages are stored safely for the indexer *(assumption)*.
- **Availability:** no target in the question; the crawler can pause briefly without harm *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Pages per month | 2,000 × 86,400 × 30 | ≈ 5.2 billion | Matches the goal. |
| Fetchers | 2,000 ÷ (260 × 10) | ≈ 77% | Each fetcher keeps about 10 fetches in flight (each waits on the network). |
| Frontier queue | 2,010 ÷ 5,000 | 40% | One partition on the canvas; really partitioned by host. |
| Download bandwidth | 2,000 × 100 KB | ≈ 200 MB/s ≈ 1.6 Gbit/s | Network, not CPU, is the limit. |
| Raw pages per month | 5.2 billion × 100 KB | ≈ 520 TB (much less compressed) | Object storage. |
| Seen-URL store | 2,010 writes × 3 copies ÷ 30,000 | ≈ 20% | Three NoSQL nodes. |
| Seen URLs | tens of billions × ~16 B hash | hundreds of GB | A Bloom filter in memory in front of it saves most lookups. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Add a seed URL | LB 2 + app 20 + enqueue 5 | 27 ms |
| One fetch | the website's response time (500 ms typical, 10 s timeout) | dominated by the website |

**What this tells us:** a crawler waits on other people's servers. Throughput comes from doing many fetches at once (about 2,600 in flight across 260 fetchers), not from fast machines. The hard parts are politeness and avoiding duplicates, not raw load.

## 4. Identify the main flows

1. **Fetch.** A fetcher takes the next URL for a host whose turn it is, checks `robots.txt` (cached), downloads the page with a timeout, and stores it.
2. **Extract.** The fetcher parses links, normalizes them (lowercase host, remove fragments and tracking parameters), and checks each against the seen-set.
3. **Enqueue new URLs.** Unseen URLs are recorded as seen and added to the frontier under their host.
4. **Re-crawl.** The scheduler re-adds URLs whose next crawl time has come.

**Edge cases**

- **Slow or dead site:** a 10-second timeout and backoff; after repeated failures the host is paused for hours.
- **Crawler traps (infinite calendars, session ids in URLs):** limit pages per host per day and URL depth; drop session parameters.
- **Same content at many URLs:** a content hash (or a near-duplicate fingerprint) stores it once.
- **`robots.txt` forbids a path:** skipped; `robots.txt` is cached and refreshed daily.
- **Redirect loops:** follow at most 5 redirects.

## 5. Define APIs or system interfaces

**Operator API:**

```
POST /seeds     { urls: ["https://example.org/"] }   → 202 { added: 1, alreadySeen: 0 }
GET  /stats     → { pagesPerSecond, frontierSize, hostsActive, errorsByType }
```

**Frontier message:** `{ url, host, depth, priority, discoveredFrom }`, keyed by `host`.

**Stored page (for the indexer):** `pages/{yyyy-mm-dd}/{urlHash}.html.gz` plus a small record `{ url, fetchedAt, status, contentHash }`.

## 6. Define the data model

**Seen-set (NoSQL, partitioned by `url_hash`):**

```
partition key: url_hash (SHA-256 of the normalized URL)
fields:        url, last_fetched_at, next_fetch_at, content_hash, status
```

**Raw pages (object storage):** compressed HTML by date and URL hash. **Host state** (in memory per fetcher group): `robots.txt` rules, last request time, error count.

**Access patterns**

- New link: check the Bloom filter, then `seen[url_hash]`; if absent, insert it and enqueue the URL.
- After a fetch: update `last_fetched_at`, `content_hash` and `next_fetch_at`.
- Re-crawl: the scheduler scans for `next_fetch_at <= now` in batches.
- Indexer: reads new pages from object storage by date.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and seed URL API:** lets operators add seeds and read progress.
- **Scheduler:** re-adds URLs whose next crawl time has come.
- **URL frontier (queue, per-key ordering by host, dead-letter queue):** keeps each host's URLs in line so a host is fetched one request at a time.
- **Fetchers × 260:** download pages with timeouts and backoff, extract links and store the results.
- **Websites (external):** outside our control; slow, broken or hostile at times.
- **Raw pages (object storage):** the fetched HTML for the indexer.
- **Seen URLs (NoSQL, 3 nodes):** which URLs are known and when to fetch them next.

**Crawl flow**

1. A fetcher takes the next URL from a host whose turn has come (about 1 s since its last request).
2. It checks `robots.txt` and fetches the page with a 10 s timeout and up to 2 retries with backoff.
3. It stores the page in object storage and updates the seen-set.
4. It extracts links; each unseen one is recorded and added to the frontier under its host.

## 8. Deep-dive into the hardest parts

**Politeness without slowing down.** Hammering one site would get the crawler blocked and could hurt the site. Keying the frontier by host keeps each host's URLs in order, so one host is fetched one request at a time with a delay, while thousands of different hosts are fetched in parallel. Real crawlers keep a back queue per host and a heap of "next allowed time" per host; the per-key ordered queue is the same idea.

**Deduplication at two levels.** URL duplicates: normalize each URL and keep a seen-set keyed by its hash; a Bloom filter in memory answers "definitely new" for most links without a lookup (it can say "maybe seen" wrongly, never "new" wrongly, so at worst a page is skipped). Content duplicates: the same page under many URLs is found by its content hash, or by a SimHash fingerprint for near-duplicates, so it is stored and indexed once.

**Prioritizing.** Five billion pages a month is still not the whole web. A priority (based on links pointing to the page and how often it changes) decides what is fetched first and how often it is re-fetched; important news pages daily, deep archives rarely.

**Alternative considered:** fetchers each picking URLs from a shared database table. It is simple, but nothing stops two fetchers from hitting the same host at once (impolite) or claiming the same URL (duplicates), and 2,000 claims a second on one table becomes the bottleneck.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Per-host ordering:** polite and simple, but a host with millions of pages is crawled slowly by design.
- **Bloom filter:** saves most seen-set lookups, at the cost of rarely skipping a new page.
- **Storing raw HTML:** lets the indexer re-process pages later, at the cost of storage.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| A website times out | That page is retried later | Timeout, backoff, dead-letter queue after retries. |
| A fetcher crashes | Nothing | Its URLs are redelivered; the seen-set check stops duplicates. |
| Seen-set node down | Nothing | 3 copies. |
| Crawler trap | Wasted fetches on one host | Per-host page budget and depth limit. |

**Availability:** the question sets no availability target, and nobody waits on the crawler in real time. If it pauses, the frontier keeps its URLs and the crawl resumes; the queue, three-copy seen-set and object storage leave no single point of failure.

**Security, privacy and abuse protections**

- **Obey `robots.txt`** and identify the crawler in its User-Agent with a contact page.
- **Treat every page as hostile:** parse in a sandbox, cap page size and redirects, never execute scripts.
- **Respect removal requests** and avoid collecting personal data that sites mark as private.

## 10. Cover operations and validate the design

**What to watch**

- Pages fetched per second and fetch error rate by type (timeouts, 4xx, 5xx).
- Frontier size and the number of active hosts.
- Duplicate rate (URLs and content).
- Hosts paused for errors, and complaints about crawl rate.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| 2,000 pages/s | 260 fetchers with about 10 fetches in flight each (77%). |
| One request at a time per site | Frontier ordered by host. |
| No repeated fetches | Normalized URLs, Bloom filter + seen-set; content hashes. |
| Slow and broken sites | 10 s timeout, retries with backoff, dead-letter queue. |
| Pages stored | Object storage by date for the indexer. |

**Summary:** keep a URL frontier ordered by host so each site is fetched politely while thousands of sites are crawled in parallel, fetch with timeouts and backoff, store pages in object storage, and skip duplicates with a seen-set and content hashes.

**Next improvement:** a priority per URL (importance and change rate) to decide what to fetch first and how often to re-fetch it.

**Limitations:** pages that need JavaScript to show content aren't rendered; large sites are crawled slowly by design.

**If requirements grow:** fetchers in several regions near the sites they crawl, rendering of JavaScript pages in a separate pool, and incremental re-crawls driven by change detection.
