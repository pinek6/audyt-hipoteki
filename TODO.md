# TODO

## ⭐ Offer data — the foundation (highest priority)
The audit is only as good as `bank_offers` and `market_assumptions`. Today they are refreshed by hand
(docs/DATA_UPDATE.md). Goal: the freshest, best-sourced data with an audit trail, and nothing reaches
users without a sanity check and a human approval.

### Automated refresh job
- [ ] **Daily index job** (Vercel Cron): fetch POLSTR 1M, WIBOR 1M/3M/6M and the NBP reference rate,
      update `market_assumptions` (+ `updated_at`, source). Alert if a value moves > 0.25 p.p. or the fetch fails.
- [ ] **Weekly offer job** (Vercel Cron, Monday morning; mBank's promo table changes weekly):
  - [ ] Source registry table (`offer_sources`: bank, URL, type — page / PDF / API, parser, last fetched, content hash)
  - [ ] Fetch each source; skip if the content hash is unchanged; keep the raw snapshot (Supabase Storage) for traceability
  - [ ] Extract parameters with a structured LLM call (same schema as `bank_offers`) — rate, margin, index,
        commission, insurance requirement/cost, valuation fee, bonus, LTV tiers, promo dates
  - [ ] Write **proposed changes** to `bank_offers_staging` with a diff vs. live — never straight to `bank_offers`
  - [ ] Validate with `bankOfferRowSchema` + plausibility vs. last value (e.g. rate change > 0.5 p.p. → flag)
  - [ ] Review & approve (small admin page, or a generated SQL/PR), then publish with `verified_at` and `source_url`
  - [ ] Notify (e-mail/Slack) when: proposals are waiting, a promotion expires within 7 days, a source changed
        layout/failed to parse, `npm run check:offers` finds stale or expired rows
- [ ] Run `npm run check:offers` in CI / the cron and surface the result
- [ ] Respect each site's terms of use and robots.txt; prefer official PDFs/APIs over scraping HTML

### Better and fresher sources (evaluate and rank)
- [ ] **Banks — official documents** (best quality): representative examples ("przykład reprezentatywny"),
      interest-rate tables, promotion terms (regulaminy), fee tariffs (taryfy), Formularz Informacyjny samples.
      Map exact URLs per bank (PKO BP, Pekao, ING, mBank, Erste, Millennium, BNP Paribas, VeloBank, Alior,
      Credit Agricole, Citi, BOŚ, UniCredit, Bank BPS).
- [ ] **Index administrators**: GPW Benchmark (WIBOR, POLSTR — check licensing for commercial display),
      NBP (reference rate, RPP decision calendar → trigger an update after each decision).
- [ ] **Partner / affiliate networks with live offer grids** (often available via panel or feed):
      eBroker Partner, ComperiaLead, Bankier M2M — check for an API/feed and its terms.
- [ ] **Mortgage brokers** (Expander, Notus, Open Finance, Gold Finance, Lendi): partnership for the weekly
      transactional grid — their rates are what clients actually get (often 0.2–0.4 p.p. below public tables).
- [ ] **Market statistics** for sanity checks: AMRON-SARFiN reports (ZBP), BIK mortgage demand, KNF data,
      Bankier.pl monthly ranking (one scenario across banks).
- [ ] **Crowdsourced**: `offer_feedback` (offers users actually got) — compare weekly with `bank_offers`,
      flag banks where the gap exceeds 0.3 p.p.; optionally let users upload a Formularz Informacyjny
      (vision extraction, nothing stored but the numbers).
- [ ] For each source record: freshness (how often it updates), coverage (banks/segments), reliability,
      cost/licence, and whether it gives insurance/fee details — then pick a primary + fallback per bank.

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
- [x] Enable Gemini paid tier with a spending cap (2026-12-02: billing on, 50 PLN budget alert) (priority during overloads; paid-tier data is not used for training)
- [ ] Check `gemini-3.5-flash-lite` accuracy on real bank screenshots (it is the fallback model)
- [ ] Optional: client-side Tesseract.js fallback when Gemini is unavailable

## ⚖️ Legal compliance plan (review with a lawyer before public launch)
Done in code (v1.5): no "rekomendacja"/"niezależny"/"KNF" wording, ranking transparency note, "rates are not
RRSO/not an offer" note, draft terms (/regulamin) and privacy policy (/polityka-prywatnosci), layered privacy
notices at forms, separate phone-contact consent for leads, AI-processing notice at upload, retention job.

### Blockers (before sharing the link publicly)
- [x] **Gemini paid tier** (done 2026-12-02) — the Gemini API terms allow only Paid Services when serving users in the
      EEA/CH/UK, and on the free tier Google may use submitted content. Enable billing (Cloud project with an
      active billing account) — the privacy policy already says "płatny interfejs API".
- [ ] **Operator identity**: register a business (JDG / sp. z o.o.) and fill NEXT_PUBLIC_OPERATOR_* in Vercel —
      the terms and privacy policy show "[uzupełnij]" placeholders until then.
- [x] **Run migration v1.5** and enable pg_cron (done 2026-12-02) so the retention promised in the privacy policy is enforced.
- [ ] **Lawyer review** of /regulamin and /polityka-prywatnosci (drafts, versioned in src/lib/legal.ts).

### Credit law (ustawa o kredycie hipotecznym, Dz.U. 2025 poz. 720)
- [ ] **Lead hand-off for a fee is the main risk**: intermediation = presenting/offering mortgage contracts to
      consumers for remuneration; it requires a KNF licence and register entry. Options: (a) become an agent
      of a licensed intermediary (agent entry filed by the intermediary), (b) flat-fee marketing deal with no
      success fee, (c) keep leads off until decided. Get a written legal opinion first.
- [ ] "Usługi doradcze" (personalised recommendations) are reserved for lenders, intermediaries and agents;
      "doradca/doradztwo" and "niezależny doradca" are restricted terms. Keep wording to "ranking",
      "wyliczenia", "wskazówki" (done) and re-check any new copy.
- [ ] Mortgage advertising rules (art. 7–8: interest rate, RRSO, representative example). We show rates from
      bank materials with a "not an offer / not RRSO" note; if we earn commissions our pages may count as
      advertising — get an opinion; consider showing the bank's RRSO from its representative example.

### Consumer / platform law
- [ ] Ranking transparency (Omnibus — ustawa o prawach konsumenta art. 12a / UOKiK practice): main ranking
      parameters disclosed (done); if anyone ever pays for visibility, label it as paid.
- [ ] Paid report (39 zł): price shown before payment, invoice/receipt, digital-content rules (consent to
      immediate delivery and loss of the 14-day withdrawal right), complaint procedure.
- [ ] Unfair-practice risk (UOKiK): keep claims accurate — dated data sources, no promised savings.

### Data protection (RODO) and e-mail/phone marketing (PKE)
- [ ] Data-processing agreements with Supabase, Vercel and Google (Gemini paid tier); confirm transfer
      mechanisms (SCC / EU-US DPF).
- [ ] Agreement with the lead partner (separate controller; data-sharing terms, deletion on withdrawal).
- [ ] Record of processing activities (art. 30) and a short DPIA screening (financial data + AI).
- [ ] Data-subject requests: process for access/deletion by e-mail; consent withdrawal → delete lead/monitor.
- [ ] Strażnik Stóp e-mails (PKE art. 398): double opt-in and one-click unsubscribe before sending anything.
- [ ] Bankier.pl ranking data: check database/copyright terms before republishing extracted figures; prefer
      banks' own documents (see "Offer data" section).

### Other
- [ ] AI Act: we do not assess creditworthiness (that would be high-risk) — keep it that way and keep the
      AI-processing notice at upload.
- [ ] Accessibility: assess whether the European Accessibility Act applies to this service.

## Business
- [ ] Payment for the full report (currently a beta promo code via `PROMO_CODES`) — see consumer-law items above
- [x] Regular `bank_offers` updates + "Stan na: DD.MM.RRRR" date shown per offer (see docs/DATA_UPDATE.md, `npm run check:offers`)
- [ ] Weekly: re-check mBank promo table; 7.12: PKO promo ends; 20.12: ING promo ends
- [ ] Replace estimated life-insurance costs with official figures per bank (data_notes lists them)
