# Pull fields out of invoices: model answer

## 1. Clarify the problem and scope

**What we are designing:** a pipeline that reads invoice scans with a vision model, returns structured fields, and sends unsure results to people before payment.

**Users and main use cases**

- A company uploads invoices; most are read and approved automatically.
- An accounts clerk reviews the unsure ones, corrects fields and approves.

**Facts from the question**

- 30 invoices a second at peak, averaging 30%.
- Fields: supplier, invoice number, dates, totals, line items.
- Mistakes cost money: unsure results must be checked by a person.
- Upload answered within 300 ms; budget $2,500 a day.

**Assumptions**

- An invoice page is about 1,500 input tokens as an image; the JSON result about 300 tokens *(the question's numbers)*.
- About 15% of invoices need review *(assumption)*.

**Out of scope:** paying invoices; matching them to purchase orders.

## 2. Define requirements

**Functional requirements**

1. Accept invoices and confirm at once.
2. Extract fields into a fixed JSON format.
3. Check results automatically; send unsure ones to a review queue.
4. Record the final, approved fields.

**Non-functional requirements**

- **Scale:** 30 invoices per second at peak *(from the question)*.
- **Latency:** upload within 300 ms *(from the question)*.
- **Cost:** $2,500 a day *(from the question)*.
- **Accuracy:** no unchecked wrong totals reach payment *(from the question)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Invoices per day | 30 × 86,400 × 0.3 | 777,600 | |
| Cost per invoice | (1,500 × $1 + 300 × $4) ÷ 1M | $0.0027 | |
| Cost per day | 777,600 × $0.0027 | $2,099.52 | Under $2,500. |
| Upload path | 2 + 20 + 50 + 5 + 10 | 87 ms | |
| Extraction workers | 30 ÷ (2 × 30) | 50% busy | |
| Model load | 30 ÷ 100 | 30% | |
| For review | 777,600 × 15% | ≈ 117,000 a day | Sizes the clerk team. |

Prices are the course's example numbers; the review share is an assumption.

**What this tells us:** the model is affordable; the people reviewing are the real cost. Better checks that safely auto-approve more invoices save the most money.

## 4. Identify the main flows

1. **Upload.** Store the file, record the invoice, queue an extraction job. 87 ms.
2. **Extract.** A worker sends the image to the vision model, asking for the fixed JSON format with a confidence for each field.
3. **Check.** The result goes to the review queue. The review step runs automatic checks: line items add up to the total, dates are valid, the invoice number isn't a duplicate, the supplier is known. All pass and confidence is high → approved. Otherwise → held for a person.
4. **Review.** A clerk sees the image next to the fields, corrects and approves.

**Edge cases**

- **Multi-page invoices:** each page sent; line items joined.
- **Invalid JSON from the model:** retried once with the error; then to review.
- **Duplicate invoice** (same supplier and number): held for review, never auto-approved.
- **Handwritten or blurry:** low confidence → review.

## 5. Define APIs or system interfaces

```http
POST /api/invoices
{ "fileUrl": "…" }
202 Accepted
{ "invoiceId": "inv_77", "status": "processing" }
```

**Model output format (enforced):**

```json
{ "supplier": "Acme Ltd", "invoiceNumber": "A-1043", "issueDate": "2026-11-02", "dueDate": "2026-12-02",
  "total": 1250.00, "currency": "GBP", "lines": [ { "description": "…", "amount": 1000.00 } ],
  "confidence": { "total": 0.98, "invoiceNumber": 0.91 } }
```

`POST /api/review/inv_77/approve { fields }` records the clerk's version.

## 6. Define the data model

| Store | Record | Notes |
| --- | --- | --- |
| Object storage | invoice files | |
| SQL database | `invoices(id, file_url, status, fields, extracted_fields, reviewed_by)` | Both the model's and the final fields kept. |
| Queues | extraction jobs; review | Each with a dead-letter queue. |

Keeping the model's version and the clerk's correction gives a labeled set for evaluating changes.

## 7. Draw the high-level design

{{diagram}}

**Upload path:** Client → Load balancer → App server → Object storage, Extraction jobs queue, SQL database. 87 ms.

**Background:** Worker → Vision model → Review queue → Review step → SQL database.

## 8. Deep-dive into the hardest parts

**Deciding what needs a person**

The model's confidence alone isn't reliable. Automatic checks catch most real errors:

- **Arithmetic:** line items and tax add up to the total.
- **Consistency:** due date after issue date; currency matches the supplier.
- **History:** the supplier is known; the amount is within the usual range for them.

We tune the confidence threshold on reviewed invoices: lower the threshold until wrong auto-approvals start appearing, then step back.

**Improving over time**

Every correction is a labeled example. Monthly, we measure field accuracy, adjust instructions, and add examples of common mistakes to the evaluation set.

**Alternatives**

- **Traditional OCR plus templates per supplier:** accurate for known layouts, breaks on new ones.
- **Review everything:** safe but slow and expensive.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **Automation vs safety:** a stricter threshold means more reviews, fewer mistakes.
- **One model call per invoice:** simple and cheap; multi-page invoices cost more.

**What happens when things fail**

| Failure | What users see | Protection |
| --- | --- | --- |
| Model down | Invoices wait | Retries, queue |
| Invalid output | Invoice goes to review | Format check |
| Wrong but confident result | Caught by arithmetic and history checks | Automatic checks |

**Single points of failure:** one review-step worker; it's quick work (60% busy), and failure only delays approvals.

**Security, privacy and abuse protections:** invoices contain bank details: encrypted storage, access per company; bank-detail changes for a known supplier always go to review (a common fraud).

## 10. Cover operations and validate the design

**What to watch:** auto-approval rate, field accuracy on reviewed invoices, review backlog, cost per invoice.

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Structured fields | Vision model with a fixed JSON format |
| Unsure results checked | Automatic checks and review queue |
| Upload within 300 ms | 87 ms |
| $2,500 a day | $2,099.52 |

**Summary:** a vision model reads each invoice into fixed JSON; automatic checks approve the clear ones and send the rest to clerks.

**Limitations:** some invoices always need people; confidence scores need tuning.

**If requirements grow:** match invoices to purchase orders automatically; a cheaper model for known suppliers.
