# A contact book: model answer

## 1. Clarify the problem and scope

**What we are designing:** a contact book where each user keeps people (name, email, phones, notes), searches them by name and edits them, without duplicates.

**Users and main use cases**

- A user searches their contacts by name and opens one.
- A user adds or edits a contact.

**Facts from the question:** duplicate contacts keep appearing; 500 reads/s, 100 writes/s.

**Assumptions**

- A "duplicate" means the same email twice for the same user *(the task's definition)*.
- A contact can have several phone numbers *(assumption from the question's prompt)*.
- Name search means "starts with" (typing "Ann" finds "Anna Lee") *(assumption)*.

**Out of scope:** sharing contacts, importing from other services, merging existing duplicates (a one-off clean-up).

## 2. Define requirements

**Functional requirements**

1. Add, view, edit and delete contacts (name, email, phones, notes).
2. Search my contacts by name.
3. Reject a second contact with the same email for the same user.

**Non-functional requirements**

- **Scale:** 500 reads/s and 100 writes/s *(from the question)*.
- **Latency:** p99 of 100 ms or less *(from the question)*.
- **Availability:** 99.9% with no single point of failure *(from the question)*.
- **Privacy:** users only see their own contacts *(assumption)*.
- **Durability:** a saved contact is not lost in a failover *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| App servers | 600 ÷ (2 × 1,000) | 30% | Two instances, mainly for redundancy. |
| Database primary | 250 reads ÷ 3,000 + 100 writes ÷ 1,000 | 8% + 10% ≈ 18% | Small. |
| Storage | 2 M users × 300 contacts × 1 KB *(assumption)* | ≈ 600 GB | One SQL database. |
| Latency (p99 estimate) | 2 + 20 + 10 ms | 32 ms | Meets 100 ms. |
| Availability (writes) | 0.9999 × 0.999975 × 0.9999 | ≈ 99.98% | Meets 99.9%. |

Capacities and availabilities are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

**What this tells us:** the load is light (database about 18% busy), so capacity is not the problem. The real problem is **duplicates**: they come from a check-then-insert race, and the fix is a unique key in the database, not more servers. Two app servers and a failover replica meet 99.9%.

## 4. Identify the main flows

1. **Add a contact.** The app server validates the fields and inserts the contact; the database's unique key on (user, email) rejects a duplicate.
2. **Search by name.** The app server queries the user's contacts whose name starts with the typed text.
3. **View, edit, delete.** Each request checks the contact belongs to the user, then reads or writes it.

**Edge cases**

- **Same email added twice:** 409 "you already have this contact", with a link to the existing one.
- **Email with different capitals** (Ana@x.com and ana@x.com): stored lower-cased so the unique key catches it.
- **A contact without an email:** allowed; the unique key ignores empty emails.
- **Editing a contact's email to one that already exists:** 409, same rule.

## 5. Define APIs or system interfaces

```
GET    /contacts?name=ann&cursor=…   → 200 { contacts: [ { id, name, email } ], nextCursor }
GET    /contacts/{id}                → 200 { id, name, email, notes, phones: [ { label, number } ] }
POST   /contacts { name, email, notes, phones[] }   → 201 { id }
PUT    /contacts/{id} { …same fields… }            → 200 { id, updatedAt }
DELETE /contacts/{id}                → 204
```

**Adding a duplicate email**

```
POST /contacts { "name": "Ann L.", "email": "ann@example.com" }
409 Conflict
{ "error": "duplicate_email", "message": "You already have a contact with this email.", "existingId": 311 }
```

Returning the existing contact's id lets the app offer "Open the existing contact" or "Merge". `400` for an invalid email, `404` for a contact that isn't yours.

## 6. Define the data model

```
contacts(
  id          bigint PRIMARY KEY,
  user_id     bigint NOT NULL,
  name        varchar(200) NOT NULL,
  email       varchar(320),          -- stored lowercased
  notes       text,
  updated_at  timestamp,
  UNIQUE (user_id, email)
)
INDEX contacts_user_name ON contacts (user_id, name)

phones(
  id          bigint PRIMARY KEY,
  contact_id  bigint NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  label       varchar(20),            -- mobile, work, home…
  number      varchar(30)
)
INDEX phones_contact ON phones (contact_id)
```

**One table or two for phones?** Two. A contact can have any number of phones; columns like `phone1`, `phone2`, `phone3` limit the count and make searching awkward. A separate `phones` table holds one row per number.

**Access patterns**

- Search by name: `WHERE user_id = :me AND name LIKE 'ann%' ORDER BY name LIMIT 20`. The `(user_id, name)` index handles "starts with". (It can't do "contains": that needs a search index, as in another question.)
- Open a contact: by `id` and `user_id`, then its phones by `contact_id`.

**Why the unique constraint and not just a check in code:** see section 8.

**Access patterns**

- List and search by name: `contacts WHERE user_id = ? AND name LIKE 'Ann%' ORDER BY name`, served by the `(user_id, name)` index.
- Add a contact: one transaction that inserts the contact and its phones; the unique key on `(user_id, email)` rejects a duplicate.
- Edit or delete: by `id`, checking that `user_id` is the signed-in user.

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer:** spreads requests over the app servers.
- **App servers × 2 (stateless):** normalize emails (trim, lowercase), run the transactions and turn a unique-key error into a clear `409`.
- **SQL database (primary + failover replica):** stores contacts and phones, and its unique key is what makes duplicates impossible.

**In short:** a load balancer, two stateless app servers (redundancy) and a SQL database with one replica and automatic failover (no single point of failure). The database settings that matter here: **indexes** and the **unique key** on `(user_id, email)`.

**Add flow**

1. `POST /contacts` reaches an app server.
2. It lowercases and trims the email, then runs one transaction: insert the contact, insert its phones.
3. If the database rejects the insert because of the unique key, the transaction is rolled back and the server returns `409` with the existing contact's id.

**Search flow:** the app server queries by `(user_id, name)` prefix: about 32 ms.

## 8. Deep-dive into the hardest parts

**Why duplicates kept appearing**

The app probably checked "does this email exist?" and then inserted. If a user double-clicks Save, or two devices sync at once, both requests check at the same moment, both see "no", and both insert. This is a *race condition*.

**The fix: let the database enforce it.** `UNIQUE (user_id, email)` makes the database refuse the second row, however the requests interleave. The database checks and inserts as one indivisible step. Code checks can still give a friendly early message, but the constraint is the guarantee.

**Normalizing the email** (lowercase, trim spaces) matters: without it, `Ann@Example.com` and `ann@example.com` would be "different". It must happen before the insert so the constraint compares like with like.

**Edits from two devices:** two devices editing the same contact could overwrite each other. A simple guard is to send the `updatedAt` you loaded and reject the save with `409` if it has changed (*optimistic concurrency*).

**Alternative considered:** checking for a duplicate in the app ("is there already a contact with this email?") and inserting only if not. Two requests from two devices can both check, both find nothing, and both insert. Only the database can make the check and the insert one step, so the unique key is the reliable fix.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Unique constraint:** a tiny cost on each insert (an index lookup), in exchange for a guarantee.
- **Contacts with no email** can't be deduplicated by email; we allow `NULL` email (most databases allow many NULLs in a unique column).
- **Separate phones table:** one more query (or a join) to open a contact, but no limit on phone numbers.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Duplicate email | `409` with a link to the existing contact | By design. |
| One app server fails | Nothing noticeable | Health check removes it. |
| Database primary fails | About 30 s of failed saves; reads continue from the replica | Automatic failover; the app retries saves. |
| Save of contact succeeds but a phone insert fails | Nothing half-saved | One transaction: all or nothing. |

**Availability:** load balancer 99.99% × two app servers (99.9975%) × database with failover 99.99% gives about **99.98%**, above the 99.9% target.

**Security, privacy and abuse protections**

- **Every query filters by the signed-in user's id.**
- **Contacts are personal data:** encrypted at rest, exported or deleted on request (privacy laws).
- **Validation and parameterized queries;** rate limits on bulk adds.

## 10. Cover operations and validate the design

**What to watch**

- `409 duplicate_email` rate: a spike may mean a client resending saves.
- Search p99 (alert above 100 ms) and error rate.
- Database CPU, replication lag and failovers.
- Logs: route, status and time per request; never contact details.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| CRUD on contacts, several phones | `contacts` + `phones` tables; five endpoints. |
| Search by name | `(user_id, name)` index, prefix search. |
| No duplicate emails per user | `UNIQUE (user_id, email)` on normalized email; `409`. |
| 500 reads/s, 100 writes/s | App servers 30%, database about 18%. |
| p99 ≤ 100 ms | Canvas estimate: about 32 ms. |
| 99.9%, no single point of failure | 2 app servers, database failover: ≈ 99.98%. |

**Summary:** the database itself prevents duplicates with a unique key on (user, email); indexes make name search fast; redundant servers and a failover database give 99.9%.

**Next improvement:** full-text search across names, emails and notes (a search index), and a merge tool for duplicates created before the fix.

**Limitations:** prefix search only (not "contains"); no import or sharing.

**If requirements grow:** CSV import through a queue, full-text search, and read replicas.
