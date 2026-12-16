# A shopping cart that never loses an item: model answer

## 1. Clarify the problem and scope

**What we are designing:** cart storage where customers add items from several devices. During a network blip, two copies of a cart can accept changes at the same time. With **last-write-wins** (the later write simply replaces the earlier one), items silently disappear.

**Users and main use cases**

- A customer adds, removes and changes quantities of items from phone and laptop.
- They see the same cart on every device and check out from it.

**Facts from the question:** 6,000 reads/s, 2,000 writes/s, p99 of 50 ms or less, availability of 99.95% or better.

**Assumptions**

- Carts must accept changes even during a network partition between copies *(assumption, which is what causes the conflicts)*.
- A cart holds at most 100 lines *(assumption)*.
- Checkout re-checks price and stock *(assumption)*.

**Out of scope:** checkout and payment (they need strong consistency; see section 8).

## 2. Define requirements

**Functional requirements**

1. Add, remove and change the quantity of cart items.
2. Show the cart on any device.
3. Merge concurrent changes so no added item is silently lost.

**Non-functional requirements**

- **Scale:** 6,000 reads/s and 2,000 writes/s *(from the question)*.
- **Latency:** p99 of 50 ms or less *(from the question)*.
- **Availability:** at least 99.95% *(from the question)*; carts stay writable during failures.
- **Consistency:** eventual: every copy converges to the same cart once changes reach it *(assumption, the right level for carts)*.
- **Durability:** each cart stored on 3 nodes *(assumption)*.
- **Security:** a cart is readable and writable only by its owner (or by an anonymous session id) *(assumption)*.

## 3. Estimate the scale

| Quantity | Formula | Result | What it means |
| --- | --- | --- | --- |
| Store load | (6,000 reads + 2,000 writes × 3 copies) ÷ (3 nodes × 10,000) | 12,000 ÷ 30,000 = 40% | Three nodes. |
| Cart size | 100 lines × ~100 B + merge metadata | ≈ 10–20 kB worst case | Small; CRDT metadata must be cleaned up so it doesn't grow forever. |
| App servers | 8,000 ÷ 10,000 | 80% | Ten instances; an eleventh would add headroom. |

Capacities and availability figures are the canvas's teaching numbers.

Latency figures are the canvas's p99 estimates: it adds each block's time along the slowest path, and counts a cache or CDN miss when 1% or more of requests miss. They are planning numbers, not measurements; real p99 must be measured under load.

| Path | Formula | Canvas estimate |
| --- | --- | --- |
| Read or write | 2 + 20 + 5 | 27 ms, under 50 ms |
| Availability (canvas) | 10 app servers, 3 copies of every cart | ≈ 99.99% (target 99.95%) |

**What this tells us:** load is not the problem: three store nodes run at about 40%, and the app servers at 80%. The question is purely about conflicts. Because the cart must stay writable during a network blip (99.95%), both sides will accept changes, so the design needs a merge rule that never loses an add. A CRDT gives exactly that, and carts are small enough (10 to 20 kB at worst) to carry the extra metadata.

## 4. Identify the main flows

1. **Add or remove an item.** The app applies the operation to the cart on any reachable copy; each add carries a unique tag.
2. **View the cart.** The app reads the copies it can reach and merges them before answering.
3. **After a network split.** When copies reconnect, each merges the other's version; no added item is lost.

**Edge cases**

- **Add on the phone while removing on the laptop:** the remove only cancels the adds it had seen; a concurrent add survives (add-wins).
- **Quantity changed on two devices:** the merge uses a per-item rule (for example the larger quantity or a counter); the customer sees and confirms it.
- **Item out of stock at checkout:** checked then, not in the cart.
- **Cart abandoned:** expires after 30 days.

## 5. Define APIs or system interfaces

Send **operations**, not whole carts:

```
POST   /cart/items { sku: "A12", qty: 1, opId: "dev1-0042" }    → 200 { cart }
DELETE /cart/items/A12?opId=dev2-0017                          → 200 { cart }
PATCH  /cart/items/A12 { qty: 3, opId: "dev1-0043" }           → 200 { cart }
GET    /cart                                                   → 200 { items: [ { sku, qty } ] }
```

Errors: `400` invalid quantity; `404` unknown SKU; `401` for someone else's cart.

`opId` (device id + counter) makes each operation unique, so a retried request isn't applied twice, and lets merges tell operations apart.

## 6. Define the data model

**NoSQL store, partitioned by `user_id`** (or the anonymous session id):

```
key:   cart:{userId}
value: an OR-Set of lines
  adds:    { "A12": [ { tag: "dev1-0042", qty: 1 } ], "B07": [ { tag: "dev2-0011", qty: 2 } ] }
  removes: { "A12": [ "dev1-0040" ] }        -- tags that were removed
```

An **OR-Set** (observed-remove set) is a **CRDT**: a conflict-free replicated data type, a structure with a merge rule that always gives the same result regardless of the order changes arrive in. An item is in the cart if it has an add tag that hasn't been removed.

**Access patterns**

- Add an item: append an add tag (`opId`) for the product to `cart:{userId}` on any reachable copy.
- Remove an item: record the add tags this device has seen as removed.
- Read the cart: read the reachable copies and merge them; an item is in the cart if it has an add tag that isn't removed.
- Clean-up: when all copies agree, compact removed tags (tombstones).

## 7. Draw the high-level design

{{diagram}}

**What each block does**

- **Load balancer and app servers × 10:** apply cart operations and merge copies on read.
- **NoSQL cart store (3 nodes, 3 copies):** carts partitioned by `user_id`; any copy accepts writes, and copies exchange changes in the background.

Client → Load balancer → 10 App servers → **NoSQL cart store** (3 nodes, partitioned by `user_id`, 3 copies, **CRDT merging**).

**Add-to-cart flow**

1. The device sends the add with a unique `opId`.
2. The app adds the tag to the cart on any copy it can reach and returns, about 27 ms.
3. Copies exchange the change in the background.

**After a network blip**

1. The two sides have each accepted changes.
2. When they reconnect, each merges the other's version with the CRDT rule.
3. The result is the same everywhere, and no added item is lost.

## 8. Deep-dive into the hardest parts

**Added on one device, removed on another, at the same moment: what should the cart show?** It depends on what the remove *saw*:

- The phone removes item A12, which it saw with add tag `t1`. At the same moment the laptop adds A12 again, creating a new tag `t2`.
- OR-Set rule: a remove deletes only the tags it **observed** (`t1`). Tag `t2` was never seen by the remove, so it survives.
- **Result: A12 stays in the cart (add wins).**

For a cart that's the right bias: an unexpected extra item is easy to remove at checkout, while a silently missing item loses a sale and confuses the customer. Quantities can be merged per tag (or with a counter CRDT); the rule must be the same on every copy.

**Version vectors as the alternative.** A **version vector** records how many changes each copy has seen. On read, if two versions are concurrent (neither has seen the other's changes), the store returns both ("siblings") and the app merges them, for example by taking the union of items. This detects conflicts without losing either side, but the app must write the merge logic. CRDTs build the merge into the data type.

**Why availability beats strict consistency for a cart, but not for payment.**

- **Cart:** refusing "add to cart" during a blip loses a sale for sure. A rare merge oddity (an item that comes back) is cheap to fix. So choose **availability**: always accept the change and merge later (the AP side of the CAP theorem).
- **Payment and stock at checkout:** charging twice or selling stock you don't have can't be merged away later. Those must be **consistent**: a single authority (one database primary, a transaction or idempotency key) that refuses to proceed when it can't be sure. Checkout reads the merged cart, then re-checks prices and stock against the consistent system.

**Alternative considered:** strong consistency: a write needs a majority of copies. It never produces conflicts, but during a partition the minority side can't save changes, so a customer sees "try again" when adding to their cart, which costs sales for a problem a merge rule can solve.

## 9. Review trade-offs, failures, and protections

**Trade-offs**

- **CRDT merge:** no lost adds and always writable, but removed items can occasionally reappear, and tombstones (records of removed tags) must be cleaned up.
- **Eventual consistency:** devices may disagree for a moment after a blip.
- **Operations instead of whole carts:** smaller writes and correct merges; slightly more complex API.

**Failures**

| Failure | What users see | Recovery |
| --- | --- | --- |
| Network partition between copies | Both sides keep working | CRDT merge when reconnected. |
| One store node down | Nothing | Other copies serve reads and writes. |
| Duplicate request (retry) | Applied once | `opId` tag already present. |
| App server down | Nothing | Nine others (at about 89%; add an eleventh). |

**Availability:** ten app servers and 3 copies of every cart give about **99.99%** on the canvas, above the 99.95% target. During a partition both sides keep accepting changes, which is the point of the design. Checkout and payment still use strongly consistent storage.

**Security, privacy and abuse protections**

- **Carts belong to a signed-in user or a signed anonymous id;** no one can open another cart.
- **Prices are never taken from the cart;** checkout recalculates them.
- **Limits** on items per cart stop abuse.

## 10. Cover operations and validate the design

**What to watch**

- Conflicting versions merged per minute.
- Cart size and tombstone count.
- p99 per operation and store node health.
- Items that "came back" after removal (support tickets).

**Final check**

| Requirement | How the design meets it |
| --- | --- |
| Add, remove, change quantity | Operation API with `opId`. |
| Same cart on every device | Merged read; copies converge. |
| No silently lost items | OR-Set CRDT: add wins over an unseen remove. |
| 6,000 reads/s, 2,000 writes/s | Store 40%, app 80%. |
| p99 ≤ 50 ms | Canvas estimate: about 27 ms. |
| 99.95% | Canvas ≈ 99.99%; always writable. |

**Summary:** store carts as a CRDT partitioned by user, accept changes on any copy, and merge so concurrent adds are never lost; keep strict consistency for checkout and payment.

**Next improvement:** an eleventh app server, regular tombstone cleanup, and a "recently removed" undo so add-wins surprises are easy to fix.

**Limitations:** merge metadata (tags) grows; it is compacted when copies agree.

**If requirements grow:** a store in each region with the same CRDT merge, and saved-for-later lists with the same model.
