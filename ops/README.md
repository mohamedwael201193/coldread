# ops/

Operator parameters for the Coldread deployment. Nothing in the repo reads
`params.json` today (verified 2026-11-29: zero references in `app/`, `api/`,
`contracts/`, `tools/`) — it is the human-owned record of the deployment's
economic and protocol parameters, and the deploy scripts that need these
values take them from their own inline params (see
`contracts/script/deploy.mjs`).

## params.json fields

| Field | Value | Meaning |
| --- | --- | --- |
| `CONTACT_FOR_REMOVAL` | `TBD by owner` | Not set yet — the owner must name a contact before any removal flow. |
| `DRIP_UQOR` | 100000 | Throwaway-account drip, in uQOR. |
| `EMPLOYER_MODE` | `external` | The employer is an outside party, not the builder. |
| `FUNDER_DAILY_CAP_UQOR` | 6000000 | Daily funder cap, in uQOR. |
| `GIG_FEE_AMOUNT` | `0` | See below. |
| `GIG_FEE_CURRENCY` | `QOR (testnet, no monetary value)` | The fee currency, if a fee is ever set. |
| `GIG_FEE_PAYER` | `employer` | The fee payer, if a fee is ever set. |
| `JOB_K` / `JOB_N` | 2 / 3 | Shortlist threshold / panel size. |
| `MAX_APPLICATIONS` | 200 | Per-job application cap. |
| `MAX_SHORTLIST` | 3 | Shortlist cap. |
| `MIN_APPLICANTS` | 6 | Minimum applicants before review. |
| `POW_BITS` | 18 | Proof-of-work difficulty for the throwaway drip. |
| `QCAI_MODE` | `Ethereum/EVM` | Audit mode for the contract. |
| `SEAL_MODE` | `hybrid` | ML-KEM-1024 + X25519 sealing. |

## GIG_FEE_AMOUNT "0" — determination (2026-11-29)

**"0" is correct, as the amount charged — not as a pricing decision.**

- The contract collects no fee: `contracts/src/Coldread.sol` has no fee,
  payment, price, or amount logic of any kind.
- The owner has set no fee: the LAB job's fee is honestly "No fee set by
  the owner yet — LAB demo" (`app/src/data/labJob.json`, the Employer
  page, and the Jobs snapshot all say so), and the Employer page lets the
  owner set one per job.
- Testnet QOR has no monetary value (stated in the currency field and on
  every footer).

So zero is what any gig costs today, and "0" is the true value to record.
Do not read it as "the owner decided the fee is zero" — no such decision
exists. If the owner sets a fee, update `GIG_FEE_AMOUNT` here **and** the
LAB job fee (`app/src/data/labJob.json`) **and** the Employer page copy
together, so the three never disagree.
