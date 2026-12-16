# Ask your data in plain English (text-to-SQL): model answer

## 1. Clarify the problem and scope

**What we are designing:** an analytics assistant where staff ask questions in English, a model writes SQL, and the system runs it safely.

**Users and main use cases**

- An analyst asks "What were last month's sales by region?" and gets a table, with the SQL shown.
- The analyst corrects the question or edits the SQL and runs it again.

**Facts from the question**

- Generated queries run on the primary shop database with the app's full permissions.
- In testing, one query deleted a table; another scanned 2 billion rows.
- 20 questions a second at peak; answers within 8 s.

**Assumptions**

- Generated SQL averages 200 tokens *(the question's number)*.
- The model is given the schema of allowed tables, with descriptions *(assumption)*.

**Out of scope:** charts; scheduled reports.

## 2. Define requirements

**Functional requirements**

1. Turn a question into one read-only SQL query over allowed tables.
2. Check the query before running it.
3. Run it with a time limit and row limit, and show the SQL with the result.

**Non-functional requirements**

- **Safety:** generated SQL can never change data or slow the shop *(from the question)*.
- **Scale:** 20 questions per second *(from the question)*.
- **Latency:** within 8 s *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Model time | 500 + 200 tokens ÷ 50 per second × 1,000 | 4,500 ms | Writing SQL isn't streamed to the user. |
| Total | 20 + 4,500 + 30 (check) + 10 (query) | 4,560 ms | Under 8 s. |
| Model load | 20 ÷ 50 | 40% | |
| Query timeout | 3 s | — | Caps runaway queries. |

Speeds are the course's example numbers. Latency is the canvas's estimate (the query's own time varies; 10 ms is a typical indexed query).

**What this tells us:** the model's writing time dominates; safety checks add only 30 ms.

## 4. Identify the main flows

1. **Ask.** The app server sends the question with the allowed tables' schema and descriptions to the model, asking for one SELECT query.
2. **Check.** The SQL checks parse the query: only SELECT; only allowed tables and columns; a LIMIT (added if missing); no functions with side effects.
3. **Run.** The query runs on the read replica as a read-only database user, with a 3 s timeout.
4. **Show.** The analyst sees the SQL and the result; they can edit either.

**Edge cases**

- **The question is ambiguous** ("best customers"): the model states its assumption ("by total spend") in the answer.
- **The query fails or times out:** the error goes back to the model once to fix; then to the analyst.
- **Personal data columns** (emails, addresses): not in the allowed schema, so the model can't select them.

## 5. Define APIs or system interfaces

```http
POST /api/analytics/questions
{ "question": "What were last month's sales by region?" }
200 OK
{ "sql": "SELECT region, SUM(total) … LIMIT 1000", "columns": ["region", "sales"], "rows": [ … ], "assumptions": [] }
```

Errors: `422` with the reason if the checks reject the query.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| SQL database (replica) | shop tables | Read by a read-only user. |
| Configuration | allowed tables, columns and descriptions | Reviewed by the data team. |
| Logs | `question(id, user, question, sql, rows_returned, duration)` | Audit and improvement. |
| Secrets manager | read-only database credentials | |

## 7. Draw the high-level design

{{diagram}}

**Path:** Client → App server → LLM API → SQL checks → Shop database (read replica, 3 s timeout).

## 8. Deep-dive into the hardest parts

**Defense in depth**

No single protection is enough, because the model's output can't be trusted:

1. **Checks on the SQL:** parse it and allow only SELECT over listed tables, with a LIMIT.
2. **A read-only database user:** even a query that slips past the checks can't change data.
3. **A read replica:** a heavy query slows the replica, not the shop.
4. **A timeout and row limit:** a 2-billion-row scan is stopped at 3 s.

**Getting the SQL right**

- Give the model column descriptions and a few example questions with correct SQL.
- Keep an evaluation set of 200 questions with expected results; compare results, not SQL text.
- Show the SQL, so analysts learn to spot mistakes.

**Alternatives**

- **A semantic layer** (defined metrics like "revenue"): the model chooses metrics and filters instead of writing raw SQL. Safer and more consistent; less flexible.
- **A data warehouse** instead of a replica: better for big analytic queries.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Flexibility vs safety:** raw SQL answers almost anything; strict checks and allowed tables limit it.
- **Speed:** 4.5 s of writing, acceptable for analysis.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Dangerous SQL | "This question can't be answered safely" | Checks + read-only user |
| Slow query | "The query took too long; try narrowing it" | 3 s timeout |
| Wrong SQL | A wrong table | SQL shown; evaluation set |
| Model down | Error message | 10 s timeout |

**Single points of failure:** one app server; no availability target given for this internal tool.

**Security, privacy and abuse protections:** only staff with analytics access; personal columns excluded; every question and query logged; read-only credentials in the secrets manager.

## 10. Cover operations and validate the design

**What to watch:** rejected queries, timeouts, results accuracy on the evaluation set, replica load.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Can't change data | Checks + read-only user |
| Can't slow the shop | Read replica + 3 s timeout + row limit |
| Within 8 s | 4,560 ms |

**Summary:** the model writes one SELECT query, which is checked, then run as a read-only user on a replica with a timeout and row limit.

**Limitations:** results can be wrong while looking right; analysts must check the SQL.

**If requirements grow:** a semantic layer for core metrics; a warehouse for heavy queries.
