---
type: decision
date: 2026-11-04
dependsOn: ["[[rules/order-limit]]"]
---

# Every order ships in one box

## Decision

One box for each order. The largest box holds 50 items, and [an order never has more](/rules/order-limit.md).

## Rejected

- **One box for each item:** the customer pays for every parcel.
- **The smallest number of boxes:** somebody has to work it out for each order, and one is always enough.
