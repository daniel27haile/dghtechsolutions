# A payments ledger: model answer

## 1. Clarify the problem and scope

**What we are designing:** the ledger for a wallet app that moves money between accounts, 2,000 transfers a second. Balances must never be wrong: no lost, duplicated or reordered entries, and the full history must be kept for audits.

**Users and main use cases**

- Customers send money to other customers and see their balance and history.
- Auditors and finance staff reconcile and inspect history.

**Facts from the question:** 2,000 transfers/s, p99 of 100 ms or less to accept a transfer.

**Assumptions**

- About 50 million accounts *(assumption)*.
- An account can't go below zero *(assumption)*.
- Each ledger entry is about 200 bytes *(assumption)*.

**Out of scope:** card payments and bank transfers in and out of the wallet (they feed the same ledger as other transfer types).

## 2. Define requirements

**Functional requirements**

1. Accept a transfer request and return its id.
2. Move money: debit the sender, credit the receiver, exactly once.
3. Reject transfers that would overdraw the sender.
4. Show balances and full history.
5. Keep every entry forever; never update or delete one.

**Non-functional requirements**

- **Scale:** 2,000 transfers/s *(from the question)*.
- **Latency:** p99 of 100 ms or less to accept a transfer *(from the question)*; settling takes a moment more.
- **Correctness:** no lost, duplicated or reordered entries *(from the question)*.
- **Durability:** restore to any point in time *(from the task: continuous backups)*.
- **Auditability:** append-only history *(from the question)*.
- **Security:** strong authentication for transfers, fraud checks *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Ledger entries | 2,000 transfers × 2 rows | 4,000 rows/s | Double entry doubles the rows. |
| Per day | 4,000 × 86,400 × 200 bytes | ≈ 70 GB | ≈ 25 TB a year: must be sharded. |
| Ledger database | 2,000 ÷ (4 shards × 1,000 writes/s) | 50% | Four shards by `account_id`. One primary (1,000/s) couldn't keep up. |
| Queue | 2,000 ÷ 5,000 | 40% | Per-key ordering by account. |
| Workers | 2,000 ÷ (50 × 50) | 80% | Fifty. |
| App servers | 2,000 ÷ 3,000 | 67% | |

Capacities are the canvas's teaching numbers. The canvas counts one write per transfer; the two entry rows are written in one transaction.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Accept a transfer | LB 2 + app 20 + enqueue 5 | 27 ms, under 100 ms |

**What this tells us:** 2,000 transfers a second become 4,000 ledger rows a second (double entry), about 70 GB a day and 25 TB a year, which a single primary (1,000 writes a second) can't take. Four shards by `account_id` run at 50%, and 50 workers at 80%. Accepting a transfer is fast (27 ms) because posting happens through a queue ordered per account.

## 4. Identify the main flows

1. **Send money.** The customer submits a transfer with an idempotency key; the app validates it and queues it keyed by the sender's account; it returns 202 with the transfer id.
2. **Post the transfer.** A worker takes it, checks the sender's balance, and appends a debit entry for the sender and a credit entry for the receiver (on the same shard: one transaction; on different shards: two steps, see step 8).
3. **See the balance.** The app reads the account's running balance (kept with the last entry) and recent entries.
4. **Reconcile.** A daily job checks that all entries sum to zero and that balances match their entries.

**Edge cases**

- **Customer presses Send twice:** the same idempotency key returns the same transfer.
- **Transfer delivered twice to workers:** the unique key on `(transfer_id, direction)` rejects the second insert.
- **Two transfers from one account at once:** per-account ordering processes them one after another, so the balance check can't be raced.
- **Insufficient funds:** the transfer is marked `rejected`; no entries are written.
- **Receiver account closed:** rejected before debiting.

## 5. Define APIs or system interfaces

```
POST /transfers
Idempotency-Key: 6f1a…
{ "from": "acc-12", "to": "acc-98", "amountCents": 2500, "currency": "USD", "note": "dinner" }
202 { "transferId": "tr-77…", "status": "pending" }
400 invalid amount | 403 not your account | 409 key reused with a different body

GET /transfers/tr-77…   → 200 { status: "posted" | "rejected", reason? }
GET /accounts/acc-12/balance   → 200 { balanceCents, asOfEntry }
GET /accounts/acc-12/entries?cursor=…   → 200 { entries, nextCursor }
```

## 6. Define the data model

```sql
entries (                                  -- append-only; sharded by account_id
  entry_id      bigint PRIMARY KEY,
  transfer_id   text   NOT NULL,
  account_id    text   NOT NULL,
  direction     text   NOT NULL,           -- 'debit' | 'credit'
  amount_cents  bigint NOT NULL CHECK (amount_cents > 0),
  balance_after bigint NOT NULL,           -- running balance for fast reads
  seq           bigint NOT NULL,           -- per account: 1, 2, 3 …
  created_at    timestamptz NOT NULL,
  UNIQUE (transfer_id, direction),
  UNIQUE (account_id, seq)
)
transfers (transfer_id PK, from_account, to_account, amount_cents, status, idempotency_key UNIQUE, created_at)
```

The database user the app uses can only INSERT into `entries`; no UPDATE or DELETE.

**Access patterns**

- Accept: `INSERT INTO transfers (status = 'pending')`; a repeated `idempotency_key` returns the same transfer; enqueue it keyed by `account_id`.
- Post (same shard): in one transaction, insert the debit and the credit with the next `seq` and `balance_after` per account.
- Balance: the latest `balance_after` for the account (`ORDER BY seq DESC LIMIT 1`).
- History: `entries WHERE account_id = ? ORDER BY seq DESC`.
- Reconciliation: every day, all entries must sum to zero and each `balance_after` must match the running sum.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers:** check and accept transfers.
- **Queue (ordered by `account_id`):** keeps each account's transfers in order and absorbs bursts.
- **Workers × 50:** post the debit and credit entries; unique `transfer_id` stops a redelivery from posting twice.
- **Ledger database (4 shards by `account_id`, each with a failover replica):** append-only entries with continuous backups.

- **Accept:** Client → LB → App → **Queue** (ordering key `account_id`).
- **Post:** Queue → **Workers** → **Ledger database**: 4 shards by `account_id`, each with a failover replica, append-only, unique `transfer_id`, continuous backups.

**Transfer flow**

1. The app checks the request and records the transfer as `pending`, about 27 ms.
2. A worker takes it in account order and writes the debit and credit in one transaction (same shard).
3. For accounts on different shards, it debits first and writes an outbox row; a relay then credits the receiver (the saga in section 8).
4. The transfer becomes `posted`, and both balances update.

## 8. Deep-dive into the hardest parts

**Why double-entry instead of updating a balance column.** With `UPDATE accounts SET balance = balance - 25`, the history is gone: if a bug or a retry changes a balance, nobody can tell what happened. With double-entry, every transfer writes two rows that sum to zero (a debit and a credit). The balance is the sum of an account's entries; the running `balance_after` is just a cached copy. Errors become **detectable**: if all entries don't sum to zero, something is wrong, and the rows show exactly where. Mistakes are fixed by new reversing entries, never by editing.

**A transfer between accounts on different shards.** One database transaction can't span shards. Use a small saga:

1. On the sender's shard, in one transaction: append the debit and mark the transfer `debited`. Also write an outbox row "credit acc-98 for tr-77".
2. A relay delivers the credit to the receiver's shard, where it is appended (the unique key makes repeats harmless).
3. Mark the transfer `posted`.

Between steps 1 and 2 the money is "in flight" for milliseconds; it is never lost, because the outbox guarantees the credit happens. A daily reconciliation checks that every debit has its credit.

**Alternatives:** two-phase commit across shards (exact but slow and blocking if the coordinator fails); a single unsharded database (simplest, but 1,000 writes/s isn't enough).

**Alternative considered:** a `balance` column updated in place. It is simpler and faster to read, but every change destroys history, so a bug or a duplicate retry can change money with no record of what happened, which is unacceptable for audits.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Asynchronous posting:** handles bursts and keeps ordering, but the customer sees "pending" for a moment.
- **Append-only:** perfect history, but storage grows forever (25 TB a year), and corrections are extra entries.
- **Sharding by account:** scales writes, but cross-shard transfers need the saga.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Worker crash mid-transfer | "Pending" a little longer | Redelivery; unique keys stop duplicates. |
| Shard primary fails | Transfers for those accounts wait | Failover to the replica; queue holds the work. |
| Relay down (cross-shard) | Receiver credited late | Outbox rows wait; relay catches up. |
| Bug writes wrong entries | Wrong balances | Detect by reconciliation; fix with reversing entries; point-in-time restore if needed. |

**Availability:** no availability number is given; correctness comes first. A shard primary failing pauses transfers for its accounts while it fails over to the replica, and the queue holds the work meanwhile. Continuous backups allow a restore to any moment if a bug writes wrong entries.

**Security, privacy and abuse protections**

- **Strong authentication** for sending (and step-up checks for large amounts); the sender account comes from the session.
- **Fraud and velocity checks** before posting; limits per day.
- **Append-only enforced by database permissions,** with tamper-evident hashing of entries for audits.
- **Financial data encrypted** at rest and in backups; staff access logged.

## 10. Cover operations and validate the design

**What to watch**

- Time from accepted to posted (p99), and pending transfers older than a minute.
- Reconciliation differences (must be zero).
- Queue lag per partition and shard load (50%).
- Rejected transfers by reason.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Accept a transfer | App → queue, idempotency key. |
| Exactly once | Unique `(transfer_id, direction)`. |
| In order | Queue ordered per `account_id`; per-account `seq`. |
| No overdraft | Balance checked while posting, one at a time per account. |
| History forever | Append-only entries, continuous backups. |
| 2,000 transfers/s | 4 shards at 50%; workers 80%. |
| p99 ≤ 100 ms | Canvas estimate: 27 ms to accept. |

**Summary:** an append-only, double-entry ledger sharded by account, fed by a queue ordered per account, with unique transfer ids for exactly-once effect, a saga for cross-shard transfers, and daily reconciliation.

**Next improvement:** tamper-evident hash chains checked by the daily reconciliation, and automatic resharding as accounts grow.

**Limitations:** transfers settle asynchronously; cross-shard transfers are briefly in flight; storage grows without end.

**If requirements grow:** more shards (moving accounts with the directory pattern), archiving old entries with periodic balance snapshots, and multi-currency entries.
