# Importing large CSV files: model answer

## 1. Clarify the problem and scope

**What we are designing:** customers import CSV files with up to a million rows (contacts, products…). Today the import runs inside the upload request, so it times out, and when it fails nobody knows which rows were bad.

**Users and main use cases**

- A customer uploads a CSV and immediately gets an import id.
- They watch progress and, at the end, see which rows failed and why.

**Facts from the question:** 200 reads/s (mostly progress checks), 50 writes/s (new imports), p99 of 300 ms or less, files up to a million rows, each worker handles 5 imports/s.

**Assumptions**

- Most imports are small; the 5-per-second worker rate is the canvas's figure for a typical file. Large files are split into chunks of 10,000 rows (see section 8) *(assumption)*.
- A row is about 200 bytes, so a million-row file is about 200 MB *(assumption)*.
- Each row has a natural key (for example email or SKU) that identifies it *(assumption)*.

**Out of scope:** column mapping UI, Excel files, scheduled imports.

## 2. Define requirements

**Functional requirements**

1. Upload a CSV and receive an import id at once.
2. Process it in the background: insert/update good rows, record bad rows with the reason.
3. Show progress (rows done, rows failed) and a downloadable error report.
4. Re-running the same import must not create duplicates.
5. Files that can't be processed at all go to a dead-letter queue.

**Non-functional requirements**

- **Scale:** 200 reads/s and 50 writes/s *(from the question)*.
- **Latency:** p99 of 300 ms or less for upload and progress requests *(from the question)*; imports themselves take seconds to minutes.
- **Throughput:** workers keep up; the backlog doesn't grow *(from the task)*.
- **Durability:** an accepted file is kept (in object storage) until the import finishes *(assumption)*.
- **Security:** a customer sees only their own imports; files are deleted after 30 days *(assumption)*.
- **Availability:** no target in the question *(see section 9)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Workers | 50 ÷ (12 × 5) | ≈ 83% (busy) | 12 workers drain 60/s; a thirteenth gives headroom. |
| Queue | 50 ÷ 5,000 | 1% | One partition. |
| Database | 200 ÷ 3,000 + (50 app + 50 worker writes) ÷ 1,000 | 7% + 10% ≈ 17% | On the canvas each worker write stands for one batched insert. |
| One million-row file | 1,000,000 ÷ 1,000 rows per batch | 1,000 batched inserts | Batching is what keeps row writes affordable. |
| App servers | 250 ÷ 2,000 | 12.5% | Two instances. |

Capacities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Upload (store file, create import, enqueue) | 2 + 20 + 10 + 50 + 5 | 87 ms, under 300 ms (plus file transfer time) |
| Progress check | 2 + 20 + 10 | 32 ms |

**What this tells us:** the upload itself is cheap (about 87 ms plus the file transfer), but processing a million-row file is not: it means 1,000 batched inserts. That work cannot live inside an HTTP request, so it moves to workers behind a queue. The workers are the busiest part at about 83%, and the database stays at about 17% because rows are written in batches of 1,000.

## 4. Identify the main flows

1. **Upload a CSV.** The app stores the file in object storage, creates the import record, queues a job, and returns the import id.
2. **Process.** A worker streams the file, validates each row, writes good rows in batches (upserts), and records bad rows with the reason; it updates progress as it goes.
3. **Track progress.** The client polls the import's status and downloads the error report at the end.

**Edge cases**

- **Re-running the same import:** upserts by a natural key (for example email) mean no duplicates.
- **Worker crash halfway:** the job resumes from the last saved row number.
- **Wrong columns or encoding:** the whole file fails early with a clear message; files that can't be read go to the dead-letter queue.
- **A million rows:** processed in batches of 1,000 to keep transactions short.

## 5. Define APIs or system interfaces

```
POST /imports  (multipart: file, type=contacts)
202 { "importId": "imp_4410", "status": "queued" }
400 not a CSV / missing header; 413 file too large

GET /imports/imp_4410
200 { "status": "running", "rowsTotal": 1000000, "rowsDone": 420000, "rowsFailed": 37 }

GET /imports/imp_4410/errors?cursor=…
200 { "errors": [ { "row": 1882, "column": "email", "message": "not a valid email" } ], "nextCursor": … }

GET /imports/imp_4410/errors.csv   → the original rows that failed, plus an "error" column
```

**Import job (queue message):** `{ "importId": "imp_4410", "fileKey": "imports/imp_4410.csv", "chunk": 0 }`.

## 6. Define the data model

```
imports(
  id           text PRIMARY KEY,
  customer_id  bigint NOT NULL,
  file_key     text NOT NULL,
  file_sha256  text NOT NULL,
  status       text NOT NULL,          -- queued | running | completed | failed
  rows_total   int, rows_done int, rows_failed int,
  created_at, finished_at
)
import_errors(import_id, row_number, column_name, message,
              PRIMARY KEY (import_id, row_number))
contacts(customer_id, email, name, ..., UNIQUE (customer_id, email))
```

The file itself lives in **object storage**: large, cheap, and readable as a stream by workers.

**Access patterns**

- Start an import: store the file in object storage, `INSERT INTO imports (status = 'queued')`, enqueue the import id.
- Worker: stream the file, then for each batch of 1,000 rows `INSERT ... ON CONFLICT (customer_id, natural_key) DO UPDATE` (an upsert), and add bad rows to `import_errors`.
- Progress: `UPDATE imports SET rows_done = rows_done + ?, rows_failed = rows_failed + ?` after each batch; the client reads `imports WHERE id = ?`.
- Error report: `import_errors WHERE import_id = ? ORDER BY row_number`, downloadable as a CSV.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** accept the upload, create the import and return `202` straight away.
- **Object storage:** keeps the uploaded file so workers can stream it and retries can start again from the same bytes.
- **Queue (with a dead-letter queue):** holds import jobs until a worker is free; a file that fails 3 times goes to the dead-letter queue.
- **Workers × 12:** validate rows, upsert good rows in batches and record bad rows with the reason.
- **SQL database:** the imported data, the `imports` progress row and the `import_errors` list.

**Upload flow**

1. The client uploads the file; the app stores it in object storage.
2. The app creates the `imports` row (`queued`) and enqueues a job.
3. It returns `202` with the import id, about 87 ms plus the transfer time.

**Processing flow**

1. A worker takes the job and marks the import `running`.
2. It streams the file, validating each row.
3. Every 1,000 good rows it runs one batched upsert; bad rows go to `import_errors`.
4. After each batch it updates the progress counters.
5. At the end it marks the import `completed` (or `failed` if the file can't be read after 3 attempts).

## 8. Deep-dive into the hardest parts

**Showing progress and errors.** The worker updates `rows_done` and `rows_failed` after each batch (every 1,000 rows, so 1,000 small updates for a million rows, not a million). The page polls `GET /imports/{id}` every 2 seconds. Row-level errors are stored with the row number and column, so the customer can download exactly the failing rows, fix them and re-import only those.

**Making a re-run safe.** A worker may crash halfway and the job is redelivered, or the customer uploads the same file again. Protections:

- **Upsert by natural key:** `INSERT … ON CONFLICT (customer_id, email) DO UPDATE`. Importing the same row twice leaves one row with the latest values.
- **Resume from a checkpoint:** progress is saved per batch, so a redelivered job continues from `rows_done` instead of starting over.
- **Duplicate files:** `file_sha256` lets the API warn "you imported this file 5 minutes ago" before creating a second import.
- `import_errors` has primary key `(import_id, row_number)`, so re-processing a batch doesn't duplicate error rows.

**Very large files.** For a million rows, split the work: a first job counts rows and enqueues chunk jobs of 10,000 rows each (byte ranges in the file). Then many workers process one file in parallel, and a crash repeats at most one chunk.

**Alternative considered:** keep the import in the request but make it faster (bigger timeouts, bulk insert). A million rows still takes minutes, the connection can drop at any point, and there is still nowhere to report which rows were bad, so it only moves the timeout further away.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Async import:** no timeouts and clear progress, but the customer waits for completion instead of getting an immediate result.
- **Partial success:** good rows are saved even when some fail. That's friendlier than all-or-nothing, but the data is briefly incomplete. Offer "validate only" mode for customers who need all-or-nothing.
- **Upserts:** safe re-runs, but an import can overwrite newer edits; show "updated N, created M" so customers notice.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Worker crash mid-file | Progress pauses briefly | Redelivery resumes from the checkpoint; upserts make repeats harmless. |
| Unreadable file | Status `failed` with a reason | Dead-letter queue after 3 attempts; support can inspect it. |
| Bad rows | Listed in errors | Error report download. |
| Database down | Uploads and imports pause | Jobs stay queued; single point of failure (no availability target); next step: replica with failover. |
| Spike of imports | Imports start later | Queue buffers; add workers. |

**Availability:** the question sets no availability target. Object storage and the queue keep uploaded files and jobs safe; the single database is the weak point. While it is down, uploads and imports pause and jobs wait in the queue. Next step: a replica with failover.

**Security, privacy and abuse protections**

- **Files are private,** scanned, and deleted after 30 days.
- **Import into the customer's account only;** tenant id from the session, never from the file.
- **Formula injection:** cells starting with `=`, `+` or `@` are escaped in the error report so spreadsheets don't run them.

## 10. Cover operations and validate the design

**What to watch**

- Queue depth and oldest job age.
- Import duration per 100,000 rows.
- Failure rate by reason, and dead-letter count (alert above 0).
- Database write load during big imports.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Import id at once | Store file, enqueue, `202`. |
| Good rows saved, bad rows recorded | Batched upserts + `import_errors`. |
| Progress and error report | Counters per batch; error endpoints and CSV. |
| Safe re-run | Upserts, checkpoints, unique error rows, file hash. |
| Unprocessable files | Dead-letter queue. |
| 200 reads/s, 50 writes/s | Workers 83% (13 recommended), DB 17%, app 12.5%. |
| p99 ≤ 300 ms | Canvas estimate: 87 ms upload, 32 ms progress. |

**Summary:** store the file, queue the import, and let workers stream it in batches with upserts, checkpoints and row-level errors, so imports never time out and failures are visible and fixable.

**Next improvement:** chunked parallel processing for very large files, direct-to-storage uploads, and a database replica with failover.

**Limitations:** one worker per file, so a very large file takes minutes.

**If requirements grow:** split large files into chunks processed in parallel, and support more formats.
