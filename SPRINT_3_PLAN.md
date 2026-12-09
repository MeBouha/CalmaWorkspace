# Sprint 3 — Planning note

**Calma WorkSpace · prepared 2026-12-07 · for the Sprint Planning meeting**

---

## 1. Where we start

Verified against `main` at `2122168`:

| Fact | State |
|---|---|
| Sprint 2 stories | All 5 delivered (US-07, US-08, US-09, US-10, US-11) |
| Test suite | 187/187 passing, 18 suites |
| CI | Green on every PR since PR #3 |
| Schema | 5 models: `User`, `Room`, `CenterSettings`, `RoomRate`, `Booking` |
| Payments / receipts / notifications / subscriptions | **Nothing exists.** No model, no route, no page |
| Agent pages | Both still placeholders ("disponible au Sprint 3") |
| Board accuracy | **Wrong.** CW-17/18/21 still "In Progress" though delivered; B-02 half-built but whole on one ticket |

Sprint 3 starts from zero on the entire payment epic. That is the honest starting point.

---

## 2. Fix the board before planning

Four board actions, all before the sprint starts. Ten minutes of cleanup, then Start.

### 2.1 Mark three stories Done

**CW-17 (US-07), CW-18 (US-08), CW-21 (US-11)** are delivered. They are merged on `main` at `2122168`, CI green, 187/187 tests. The board still says "In Progress"; it is wrong.

Evidence for each, if anyone asks:

- Merged via PR #4 into `main` @ `2122168`
- CI green: lint, typecheck, 187/187 tests, build
- `src/app/api/bookings/route.ts` and `src/lib/booking-rules.ts` exist on `main`

### 2.2 Split B-02 into two tickets

B-02 said "règles de délai **et** de remboursement". The délai half is shipped. The remboursement half cannot exist yet: there is no `Payment` model, so there is nothing to refund. Marking B-02 Done whole would be a green ticket with an unbuilt half — the same dishonesty as "In Progress with zero commits", just upside down.

**Keep CW-26, retitled to the délai half, and mark it Done:**

> **CW-26 — B-02a — En tant que client, je veux annuler ma réservation selon les règles de délai afin de libérer mon créneau.**
>
> *(Titre au format user story, comme les autres tickets du board.)*
>
> **Livré:** annulation jusqu'à 2h avant le début ; soft cancel (statut `CANCELLED`, la ligne reste en base) ; vérification de propriété (404 pour la réservation d'un autre client) ; refus si déjà annulée (409) ou trop tard (400) ; section « Annulées » dédiée dans Mes réservations. 12 tests.
>
> **Statut:** Done — `main` @ `2122168`.

**Create the refund half, in the Backlog, blocked on US-12:**

> **CW-30 — B-02b — En tant que client, je veux être remboursé selon les règles de remboursement afin de ne pas perdre mon argent en cas d'imprévu.**
>
> **Bloqué par:** US-12 (enregistrer un paiement). On ne peut pas rembourser un paiement que le système ne sait pas enregistrer.
>
> **À décider avant de commencer:** barème de remboursement — 100 % jusqu'à X heures avant le début ? 50 % ? rien en dessous de Y ? C'est une décision produit, pas technique.
>
> **Statut:** To Do — Backlog.

### 2.3 Result

Sprint 3 goes from 8 items to 7. CW-17, CW-18 and CW-21 leave the sprint as Done, CW-26 leaves as Done, and CW-30 lands in the Backlog where it waits for US-12.

---

## 3. Scope: four Musts, three stretch

Sprint 2 delivered 5 stories but only because finished work sat unmerged on branches for days. That is not a velocity we can plan against. Plan for four.

### Committed (Must)

| # | Story | Ticket | Why it is in |
|---|---|---|---|
| 1 | **US-14** — Daily planning per room | CW-24 | Read-only over `Booking`, which is complete and tested. Cheapest real value on the board |
| 2 | **US-12** — Register a payment | CW-22 | The foundation of the payment epic. Nothing else exists without it |
| 3 | **US-13** — Numbered receipt | CW-23 | Depends on US-12. Small once a payment exists |
| 4 | **TS-02** — Demo data + 10-minute scenario | CW-25 | Needed for the defense. One hour, done last |

### Stretch (pull in only if the first four are green by mid-sprint)

| # | Story | Ticket |
|---|---|---|
| 5 | B-03 — Confirmation and reminder | CW-27 |
| 6 | B-04 — Dashboard (occupancy, revenue) | CW-28 |
| 7 | B-01 — Monthly subscription | CW-29 |

**Rule:** a stretch story enters the sprint only when a committed story is merged with CI green. Not when it is "almost done".

---

## 4. Order, and why

**US-14 first, not US-12.** It needs no new model and no migration. It gives the follow-up agent a working page instead of a placeholder on day 2, which is visible progress early in the sprint instead of a cliff at the end.

**US-12 second.** The real work: new `Payment` model, migration, route, and the payment agent's screen.

**US-13 third.** A receipt without a payment is a blank PDF. It only makes sense after US-12 lands.

**TS-02 last.** It touches seed and demo flow, which depend on everything above existing.

---

## 5. Per-story notes

### US-14 — Daily planning per room (CW-24)

- Page for `FOLLOW_UP_AGENT` at `/agent/planning`, replacing the placeholder.
- Read-only list of the day's bookings grouped by room: client, slot, participants, status.
- No new model. Query `Booking` filtered by day, ordered by room then start time.
- **Acceptance:** an agent sees today's bookings per room, with client name and status; cancelled bookings are visibly marked; a day with no bookings shows a clear empty state.

### US-12 — Register a payment (CW-22)

- New `Payment` model (see appendix).
- Route `POST /api/agent/payments`, `PAYMENT_AGENT` only.
- Records amount, method, date, and the booking it settles.
- **Acceptance:** the agent can record a payment against a booking; the amount is validated (positive, in millimes); the booking cannot be paid twice beyond its total; 401/403/400 covered by tests.

### US-13 — Numbered receipt (CW-23)

- Sequential, gap-free receipt number per payment.
- Printable view.
- **Acceptance:** each payment gets exactly one receipt number; numbers never repeat; the receipt shows client, room, slot, amount paid, and date.

### TS-02 — Demo data and scenario (CW-25)

- Seed covers: a client with past and upcoming bookings, a paid booking with a receipt, an unpaid booking, a cancelled booking.
- A written 10-minute demo script.
- **Acceptance:** `npm run prisma:seed` twice in a row leaves a consistent state; the script can be followed without touching the database.

---

## 6. Definition of Done

Unchanged, and now enforced by CI. A story is Done only when:

- Merged to `main` through a PR, reviewed by a teammate
- `lint`, `typecheck`, `test`, `build` all green in CI
- Tests written by the author, covering success / 401 / 403 / 400 on every route touched
- Demonstrable in the Sprint Review with a real account

See `DEFINITION_OF_DONE.md`. **"Code written but not pushed" is not Done.**

---

## 7. Risks

| Risk | Mitigation |
|---|---|
| Payment model needs a migration while others touch the schema | Land the `Payment` migration in its own small PR, merged first, announced in the group chat |
| US-13 numbering races if two payments are recorded at once | Generate the number inside a transaction; test it |
| Work sits on branches unmerged, like Sprint 2 | At each daily, ask "is there a PR?" — not "how is it going?" |
| Scope creep from the three stretch stories | They enter only when a committed story is green |

---

## 8. What to say at the Planning

> Four Musts. US-14 first because it is read-only and fast, then payment and receipt, then the demo data. The three Should/Coulds are stretch — we pull them in only if we are ahead. And from now on, no story is Done without a green PR.

---

## Appendix — proposed `Payment` model

Not applied yet. This is the starting point for US-12, to be reviewed by whoever takes the story.

```prisma
/// US-12: a payment recorded by the payment agent against a booking.
/// Amounts are integer millimes (1 TND = 1000), like RoomRate and Booking.
model Payment {
  id            String   @id @default(cuid())
  bookingId     String
  /// The payment agent who recorded it.
  agentId       String
  amountMillimes Int
  /// CASH | CARD | TRANSFER — kept as a string for now, like Booking.status.
  method        String   @default("CASH")
  paidAt        DateTime @default(now())
  createdAt     DateTime @default(now())
  /// US-13: sequential receipt number, unique. Null until the receipt is issued.
  receiptNumber Int?     @unique
  booking       Booking  @relation(fields: [bookingId], references: [id])
  agent         User     @relation(fields: [agentId], references: [id])

  @@index([bookingId])
  @@index([paidAt])
}
```

Required additions elsewhere:

- `Booking`: add `payments Payment[]`
- `User`: add `paymentsRecorded Payment[]`

Design notes for the reviewer:

- **Millimes, not float.** Consistent with `RoomRate` and `Booking.totalMillimes`.
- **`method` as a string**, matching how `Booking.status` is handled. An enum can come later without a data migration if the values stay the same.
- **`receiptNumber` nullable and unique.** Nullable because a payment can exist before its receipt is issued; unique because two payments must never share a number.
- **No `refunded` field yet.** Refunds belong to B-02's refund rules, which need this model to exist first. Do not invent the field now.
- **Overpayment rule** must be decided explicitly: does the system reject a payment that exceeds `Booking.totalMillimes`, or allow it? Recommend rejecting, and testing it.
