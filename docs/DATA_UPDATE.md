# Updating bank offers and market data

The audit is only as good as `bank_offers` and `market_assumptions`. This is the routine.

## When

| Trigger | What to update |
|---|---|
| Every **Monday** | mBank promo table (changes weekly) |
| Every **2 weeks** | All active offers |
| After every **RPP decision** | `market_assumptions` index values, then offers |
| When `npm run check:offers` warns | The offers it lists |
| Before a promotion's `valid_until` | Check whether it was extended — expired offers drop out of audits automatically |

## Where to look (in this order)

1. **The bank's official page** — "przykład reprezentatywny", promotion terms (regulamin), fee table (taryfa).
   Use `data_confidence = 'official'`.
2. **Bankier.pl monthly ranking** — all banks priced on one scenario (bank submissions).
   Use `data_confidence = 'aggregator'`.
3. Other aggregators (kredytpolska.pl, finwire.pl) — only to fill gaps, `aggregator`.
4. Anything inferred (typical insurance cost, typical valuation fee) — `estimate`, and say so in `data_notes`.

Also review `offer_feedback` (offers users actually received) — large gaps vs. our rates mean our data is off.

Core banks: PKO BP, Pekao, ING, mBank, Erste (formerly Santander), Millennium, BNP Paribas, VeloBank, Alior, Credit Agricole.

## What to record per offer

| Column | Rule |
|---|---|
| `nominal_rate`, `margin_after_fixed`, `commission_pct`, `life_ins_*` | **Fractions**: 5.57% → `0.0557`, 0.03%/month → `0.0003` |
| `reference_index_after` | `POLSTR_1M`, `WIBOR_1M`, `WIBOR_3M` or `WIBOR_6M` |
| `life_ins_required_months` | Months the monthly premium is paid; `0` = none |
| `cashback_bonus_pln` / `cashback_per_100k_pln` + `cashback_cap_pln` | Flat bonus / bonus per full 100 000 zł with a cap |
| `new_clients_only` | `true` for "przenieś kredyt" offers (own-bank borrowers are excluded) |
| `valid_until` | Promotion end, or your next review date if the bank gives none |
| `source_name`, `source_url`, `verified_at` | Always. `verified_at` = the day you checked the source |
| `data_notes` | Which values are official and which are estimates |

Keep LTV tiers as separate rows (e.g. `max_ltv 0.80` and `min_ltv 0.80 / max_ltv 0.90`).
Do not delete old offers — set `is_active = false` so audits stored in the past stay explainable.

## Market assumptions

Update `polstr_1m`, `wibor_1m`, `wibor_3m`, `wibor_6m` (fractions) and `post_fixed_rate`
(= WIBOR 6M + ~1.90% average margin, used only when the borrower doesn't know their margin).
Sources: finwire.pl/polstr, finwire.pl/stopy-procentowe, GPW Benchmark.

## Check

```
npm run check:offers
```

Read-only. Errors (values outside sane ranges — usually a percent typed instead of a fraction) mean the
row is skipped by the app; warnings list expired, stale (> 21 days) or unsourced offers.
