# TODO

## Strażnik Stóp — e-mail delivery (blocked: no e-mail provider yet)
Sign-ups are already stored in `rate_monitors` (since v1.3). The UI promises a monthly
re-check, so this should ship within a month of going live.

- [ ] Pick an e-mail provider (e.g. Resend) and set up a sending domain (SPF/DKIM)
- [ ] Double opt-in: confirmation e-mail with a token; only confirmed sign-ups get alerts
- [ ] Unsubscribe link in every e-mail (token-based, one click) — required, and promised in the UI
- [ ] Monthly Vercel Cron: re-run `runRefinanceAudit` for each active monitor on current `bank_offers`;
      send only when net savings ≥ `target_min_net_savings_5y` and break-even ≤ `target_max_break_even_months`
- [ ] Reminder ~4 months before `fixed_rate_end_date` (shown in the UI when the date is known)
- [ ] Update `last_checked_at` / `last_notified_at`; avoid re-sending the same alert

## Screenshot parsing
- [ ] Enable Gemini paid tier with a spending cap (priority during overloads; paid-tier data is not used for training)
- [ ] Check `gemini-3.5-flash-lite` accuracy on real bank screenshots (it is the fallback model)
- [ ] Optional: client-side Tesseract.js fallback when Gemini is unavailable

## Business / legal
- [ ] Legal review: partner-lead hand-off vs. credit intermediation rules (ustawa o kredycie hipotecznym)
- [ ] Payment for the full report (currently a beta promo code via `PROMO_CODES`)
- [x] Regular `bank_offers` updates + "Stan na: DD.MM.RRRR" date shown per offer (see docs/DATA_UPDATE.md, `npm run check:offers`)
- [ ] Weekly: re-check mBank promo table; 7.12: PKO promo ends; 20.12: ING promo ends
- [ ] Replace estimated life-insurance costs with official figures per bank (data_notes lists them)
