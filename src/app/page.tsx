'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  TrendingDown,
  AlertOctagon,
  Lock,
  Unlock,
  PhoneCall,
  CheckCircle2,
  Calculator,
  Sparkles,
} from 'lucide-react';
import {
  executeRefinanceAudit,
  unlockAuditWithPromoCode,
  submitPartnerLead,
} from './actions/auditActions';
import type { AuditResult } from '@/lib/refinanceEngine';

export default function HomePage() {
  const [currentBank, setCurrentBank] = useState('PKO BP');
  const [remainingPrincipal, setRemainingPrincipal] = useState(426101);
  const [remainingMonths, setRemainingMonths] = useState(278);
  const [currentInterestRatePct, setCurrentInterestRatePct] = useState(8.03);
  const [currentRateType, setCurrentRateType] = useState<'FIXED' | 'VARIABLE'>('FIXED');
  const [fixedRateEndDate, setFixedRateEndDate] = useState('');
  const [hasGovernmentSubsidies, setHasGovernmentSubsidies] = useState(false);
  const [oldestBorrowerAge, setOldestBorrowerAge] = useState(38);
  const [installmentType] = useState<'EQUAL' | 'DECREASING'>('EQUAL');
  const [currentEarlyFeePct, setCurrentEarlyFeePct] = useState(0);
  const [currentMonthlyInsurance, setCurrentMonthlyInsurance] = useState(0);
  const [propertyValue, setPropertyValue] = useState(650000);
  const [propertyType, setPropertyType] = useState<'APARTMENT' | 'HOUSE'>('APARTMENT');
  const [isEcoHome, setIsEcoHome] = useState(false);
  const [incomeSource] = useState<'UOP' | 'JDG'>('UOP');
  const [monthlyNetIncome, setMonthlyNetIncome] = useState(8000);

  const [loading, setLoading] = useState(false);
  const [auditId, setAuditId] = useState<string | null>(null);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);

  const [promoCode, setPromoCode] = useState('');
  const [promoMsg, setPromoMsg] = useState('');

  const [showLeadModal, setShowLeadModal] = useState(false);
  const [leadName, setLeadName] = useState('');
  const [leadPhone, setLeadPhone] = useState('');
  const [leadTime, setLeadTime] = useState('16:00 - 19:00');
  const [rodoAccepted, setRodoAccepted] = useState(false);
  const [leadSentMsg, setLeadSentMsg] = useState('');

  const liveLtv = propertyValue > 0 ? (remainingPrincipal / propertyValue) * 100 : 0;

  async function handleRunAudit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setIsUnlocked(false);
    setPromoMsg('');
    setLeadSentMsg('');

    try {
      const response = await executeRefinanceAudit({
        currentBank,
        remainingPrincipal: Number(remainingPrincipal),
        remainingMonths: Number(remainingMonths),
        currentInterestRate: Number(currentInterestRatePct) / 100,
        currentRateType,
        fixedRateEndDate: currentRateType === 'FIXED' && fixedRateEndDate ? fixedRateEndDate : undefined,
        hasGovernmentSubsidies,
        oldestBorrowerAge: Number(oldestBorrowerAge) || undefined,
        installmentType,
        currentEarlyRepaymentFeePct: Number(currentEarlyFeePct) / 100,
        currentMonthlyInsurance: Number(currentMonthlyInsurance),
        propertyValue: Number(propertyValue),
        propertyType,
        isEcoHome,
        incomeSource,
        monthlyNetIncome: Number(monthlyNetIncome),
      });
      setAuditId(response.auditId);
      setResult(response.result);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Wystąpił błąd podczas audytu');
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlock() {
    if (!auditId) return;
    const res = await unlockAuditWithPromoCode(auditId, promoCode);
    setPromoMsg(res.message);
    if (res.success) setIsUnlocked(true);
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!auditId || !rodoAccepted) return;
    const res = await submitPartnerLead({
      auditId,
      userName: leadName,
      userPhone: leadPhone,
      preferredContactTime: leadTime,
    });
    setLeadSentMsg(res.message);
    if (res.success) {
      setTimeout(() => setShowLeadModal(false), 1800);
    }
  }

  return (
      <main className="min-h-screen bg-slate-50 text-slate-900">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold leading-tight text-slate-900">
                  Audytor Refinansowania AI
                </h1>
                <p className="text-xs text-slate-500">
                  Niezależna matematyka kredytowa • Zero telefonów od call center
                </p>
              </div>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
            Rynek PL • Reguły KNF
          </span>
          </div>
        </header>

        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-12">
          {/* LEWA KOLUMNA: FORMULARZ */}
          <section className="lg:col-span-5">
            <form
                onSubmit={handleRunAudit}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Calculator className="h-5 w-5 text-emerald-600" />
                <h2 className="font-semibold text-slate-800">Parametry Twojego obecnego kredytu</h2>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Obecny bank</label>
                  <select
                      value={currentBank}
                      onChange={(e) => setCurrentBank(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option>PKO BP</option>
                    <option>Bank Pekao SA</option>
                    <option>ING Bank Śląski</option>
                    <option>mBank</option>
                    <option>Santander</option>
                    <option>Bank Millennium</option>
                    <option>BNP Paribas</option>
                    <option>VeloBank</option>
                    <option>Alior Bank</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Rodzaj stopy teraz
                  </label>
                  <select
                      value={currentRateType}
                      onChange={(e) => setCurrentRateType(e.target.value as 'FIXED' | 'VARIABLE')}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="FIXED">Stała (okresowo stała)</option>
                    <option value="VARIABLE">Zmienna (WIBOR / POLSTR)</option>
                  </select>
                </div>
              </div>

              {currentRateType === 'FIXED' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Data końca obecnej stałej stopy (opcjonalnie)
                    </label>
                    <input
                        type="date"
                        value={fixedRateEndDate}
                        onChange={(e) => setFixedRateEndDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pozostały kapitał (zł)
                  </label>
                  <input
                      type="number"
                      required
                      min={20000}
                      value={remainingPrincipal}
                      onChange={(e) => setRemainingPrincipal(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Pozostało rat (mies.)
                  </label>
                  <input
                      type="number"
                      required
                      min={12}
                      max={420}
                      value={remainingMonths}
                      onChange={(e) => setRemainingMonths(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Obecne oprocentowanie (%)
                  </label>
                  <input
                      type="number"
                      step="0.01"
                      required
                      min={1}
                      max={20}
                      value={currentInterestRatePct}
                      onChange={(e) => setCurrentInterestRatePct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Obecne ubezpieczenia (zł/mc)
                  </label>
                  <input
                      type="number"
                      min={0}
                      value={currentMonthlyInsurance}
                      onChange={(e) => setCurrentMonthlyInsurance(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Wartość nieruchomości (zł)
                  </label>
                  <input
                      type="number"
                      required
                      min={50000}
                      value={propertyValue}
                      onChange={(e) => setPropertyValue(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Prowizja wyjścia (%)
                  </label>
                  <input
                      type="number"
                      step="0.1"
                      min={0}
                      max={3}
                      value={currentEarlyFeePct}
                      onChange={(e) => setCurrentEarlyFeePct(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-600">Twoje aktualne LTV:</span>
                <span
                    className={`font-bold ${
                        liveLtv <= 80 ? 'text-emerald-600' : liveLtv <= 90 ? 'text-amber-600' : 'text-red-600'
                    }`}
                >
                {liveLtv.toFixed(1)}% {liveLtv <= 80 ? '(Najlepsze oferty)' : ''}
              </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nieruchomość</label>
                  <select
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value as 'APARTMENT' | 'HOUSE')}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="APARTMENT">Mieszkanie</option>
                    <option value="HOUSE">Dom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Dochód netto
                  </label>
                  <input
                      type="number"
                      min={1000}
                      value={monthlyNetIncome}
                      onChange={(e) => setMonthlyNetIncome(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Wiek (najst.)
                  </label>
                  <input
                      type="number"
                      min={18}
                      max={75}
                      value={oldestBorrowerAge}
                      onChange={(e) => setOldestBorrowerAge(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                      type="checkbox"
                      checked={isEcoHome}
                      onChange={(e) => setIsEcoHome(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                  />
                  Dom / mieszkanie energooszczędne (świadectwo EP ≤ 63)
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-amber-800 cursor-pointer">
                  <input
                      type="checkbox"
                      checked={hasGovernmentSubsidies}
                      onChange={(e) => setHasGovernmentSubsidies(e.target.checked)}
                      className="rounded border-amber-400 text-amber-600"
                  />
                  Kredyt z dopłatami rządowymi (np. Bezpieczny Kredyt 2%)
                </label>
              </div>

              <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {loading ? 'Przeliczam oferty i koszty...' : 'Sprawdź, czy opłaca się refinansować'}
              </button>
            </form>
          </section>

          {/* PRAWA KOLUMNA: WERDYKT AUDYTORA */}
          <section className="lg:col-span-7 space-y-6">
            {!result ? (
                <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
                  <TrendingDown className="h-12 w-12 text-emerald-500 mb-3" />
                  <h3 className="text-lg font-semibold text-slate-800">
                    Wprowadź dane kredytu, aby uruchomić audyt
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-slate-500">
                    Algorytm sprawdzi aktualne oferty polskich banków, uwzględni koszt wyceny, wpisu do
                    hipoteki i obowiązkowych ubezpieczeń oraz policzy próg zwrotu.
                  </p>
                </div>
            ) : result.verdict === 'SUBSIDY_BLOCKED' ? (
                <div className="rounded-2xl border-2 border-red-300 bg-red-50 p-6 shadow-sm space-y-3">
                  <div className="flex items-center gap-2.5 text-red-700">
                    <AlertOctagon className="h-7 w-7 shrink-0" />
                    <h2 className="text-xl font-extrabold">{result.verdictTitle}</h2>
                  </div>
                  <p className="text-sm leading-relaxed text-red-900">{result.verdictExplanation}</p>
                </div>
            ) : (
                <>
                  <div
                      className={`rounded-2xl border p-6 shadow-sm ${
                          result.verdict === 'STRONGLY_RECOMMENDED'
                              ? 'border-emerald-300 bg-emerald-50/60'
                              : result.verdict === 'WORTH_CONSIDERING'
                                  ? 'border-amber-300 bg-amber-50/60'
                                  : 'border-slate-300 bg-white'
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold uppercase tracking-wide text-slate-800 shadow-xs">
                    Ocena Audytora: {result.auditScore} / 10
                  </span>
                      <span className="text-xs text-slate-500">
                    LTV: {(result.ltv * 100).toFixed(1)}% • Dopasowano ofert: {result.rankedOffers.length}
                  </span>
                    </div>

                    <h2 className="mt-3 text-2xl font-extrabold text-slate-900">
                      {result.verdictTitle}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-700">
                      {result.verdictExplanation}
                    </p>

                    {result.bestOffer && (
                        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                            <p className="text-xs text-slate-500">Zysk netto (5 lat)</p>
                            <p
                                className={`mt-1 text-lg font-bold ${
                                    result.bestOffer.netSavings5Y > 0 ? 'text-emerald-600' : 'text-red-600'
                                }`}
                            >
                              {result.bestOffer.netSavings5Y > 0 ? '+' : ''}
                              {Math.round(result.bestOffer.netSavings5Y).toLocaleString('pl-PL')} zł
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                            <p className="text-xs text-slate-500">Oszczędność / mies.</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">
                              {Math.round(result.bestOffer.monthlySavingFirstMonth).toLocaleString('pl-PL')} zł
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                            <p className="text-xs text-slate-500">
                              {result.bestOffer.switchingCostTotal < 0 ? 'Premia na start' : 'Koszt przeniesienia'}
                            </p>
                            <p
                                className={`mt-1 text-lg font-bold ${
                                    result.bestOffer.switchingCostTotal < 0 ? 'text-emerald-600' : 'text-slate-900'
                                }`}
                            >
                              {result.bestOffer.switchingCostTotal < 0
                                  ? `+${Math.abs(Math.round(result.bestOffer.switchingCostTotal))} zł`
                                  : `${Math.round(result.bestOffer.switchingCostTotal).toLocaleString('pl-PL')} zł`}
                            </p>
                          </div>
                          <div className="rounded-xl bg-white p-3 border border-slate-200/80">
                            <p className="text-xs text-slate-500">Zwrot po</p>
                            <p className="mt-1 text-lg font-bold text-slate-900">
                              {result.bestOffer.breakEvenMonths === 0
                                  ? 'Od 1. dnia'
                                  : result.bestOffer.breakEvenMonths
                                      ? `${result.bestOffer.breakEvenMonths} mies.`
                                      : 'Brak'}
                            </p>
                          </div>
                        </div>
                    )}

                    {result.bestOffer && result.bestOffer.goldenMiddleMonthsSaved > 6 && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-white/90 p-3.5 border border-emerald-200 text-xs text-slate-700">
                          <Sparkles className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                          <div>
                            <strong>Strategia „Złotego Środka”:</strong> Jeśli obniżysz ratę z{' '}
                            <strong>{Math.round(result.currentFirstMonthInstallment)} zł</strong> na{' '}
                            <strong>{Math.round(result.bestOffer.firstMonthInstallment)} zł</strong>, ale
                            nadal będziesz przelewać starą kwotę (nadpłacając różnicę), spłacisz kredyt{' '}
                            <strong>
                              o {Math.floor(result.bestOffer.goldenMiddleMonthsSaved / 12)} lat i{' '}
                              {result.bestOffer.goldenMiddleMonthsSaved % 12} mies. szybciej
                            </strong>
                            !
                          </div>
                        </div>
                    )}
                  </div>

                  {/* Lista Top 3 ofert */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-bold text-slate-900">Top dopasowane oferty rynkowe</h3>
                      {isUnlocked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                      <Unlock className="h-3.5 w-3.5" /> Pełny raport odblokowany
                    </span>
                      ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600">
                      <Lock className="h-3.5 w-3.5" /> Nazwy banków ukryte
                    </span>
                      )}
                    </div>

                    <div className="space-y-3">
                      {result.rankedOffers.slice(0, 3).map((offer, idx) => (
                          <div
                              key={offer.offerId}
                              className="rounded-xl border border-slate-200 p-4 hover:border-slate-300 transition"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                          <span className="text-xs font-semibold text-emerald-700">
                            #{idx + 1} REKOMENDACJA
                          </span>
                                <h4 className="text-base font-bold text-slate-900">
                                  {isUnlocked
                                      ? `${offer.bankName} — ${offer.offerName}`
                                      : `Bank #${idx + 1} (${offer.rateType === 'VARIABLE' ? 'Zmienna POLSTR' : 'Stała 5 lat'})`}
                                </h4>
                              </div>
                              <div className="text-right">
                                <p className="text-xs text-slate-500">Zysk netto (5 lat)</p>
                                <p
                                    className={`text-base font-bold ${
                                        offer.netSavings5Y > 0 ? 'text-emerald-600' : 'text-red-600'
                                    }`}
                                >
                                  {offer.netSavings5Y > 0 ? '+' : ''}
                                  {Math.round(offer.netSavings5Y).toLocaleString('pl-PL')} zł
                                </p>
                              </div>
                            </div>

                            <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
                              <div>
                                <span className="text-slate-500">Stopa nominalna:</span>{' '}
                                <strong>{(offer.nominalRate * 100).toFixed(2)}%</strong>
                                {offer.marginAfterFixed !== null && (
                                    <span className="block text-[11px] text-slate-500">
                              Po 5 latach: {offer.referenceIndexAfter.replace('_', ' ')} +{' '}
                                      {(offer.marginAfterFixed * 100).toFixed(2)}%
                            </span>
                                )}
                              </div>
                              <div>
                                <span className="text-slate-500">Rata + ubezp. (1. mc):</span>{' '}
                                <strong>{Math.round(offer.firstMonthTotalOutflow)} zł</strong>
                              </div>
                              <div>
                                <span className="text-slate-500">Bilans wejścia:</span>{' '}
                                <strong>
                                  {offer.switchingCostTotal < 0
                                      ? `+${Math.abs(Math.round(offer.switchingCostTotal))} zł premii`
                                      : `${Math.round(offer.switchingCostTotal)} zł kosztu`}
                                </strong>
                              </div>
                            </div>

                            {isUnlocked && offer.notesForUser && (
                                <p className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                                  <strong>Analiza audytora:</strong> {offer.notesForUser}
                                </p>
                            )}
                          </div>
                      ))}
                    </div>

                    {/* Sekcja Monetyzacji */}
                    <div className="border-t border-slate-100 pt-4 space-y-3">
                      {!isUnlocked && (
                          <div className="rounded-xl bg-slate-900 p-4 text-white">
                            <p className="text-sm font-semibold">
                              Odblokuj nazwy Top 3 banków, pełny rozkład kosztów ubezpieczeń i listę haczyków
                            </p>
                            <p className="mt-1 text-xs text-slate-300">
                              Wersja beta dla testów: wpisz kod <strong>START</strong>, aby odblokować
                              raport za 0 zł (docelowo 39 zł).
                            </p>
                            <div className="mt-3 flex gap-2">
                              <input
                                  type="text"
                                  placeholder="Wpisz kod np. START"
                                  value={promoCode}
                                  onChange={(e) => setPromoCode(e.target.value)}
                                  className="rounded-lg bg-white/10 border border-white/20 px-3 py-2 text-xs text-white placeholder:text-slate-400"
                              />
                              <button
                                  type="button"
                                  onClick={handleUnlock}
                                  className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                              >
                                Odblokuj raport
                              </button>
                            </div>
                            {promoMsg && <p className="mt-2 text-xs text-emerald-300">{promoMsg}</p>}
                          </div>
                      )}

                      <button
                          type="button"
                          onClick={() => setShowLeadModal(true)}
                          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600 bg-white py-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition"
                      >
                        <PhoneCall className="h-4 w-4" />
                        Przekaż moje wyliczenia do 1 zweryfikowanego eksperta (0 zł, bez spamu)
                      </button>
                    </div>
                  </div>
                </>
            )}
          </section>
        </div>

        {/* Disclaimer prawny */}
        <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500 px-4">
          Narzędzie ma charakter wyłącznie edukacyjno-analityczny i nie stanowi oferty w rozumieniu
          Kodeksu Cywilnego ani usługi pośrednictwa kredytowego w rozumieniu Ustawy o kredycie
          hipotecznym.
        </footer>

        {/* Modal leada B2B */}
        {showLeadModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <form
                  onSubmit={handleLeadSubmit}
                  className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
              >
                <h3 className="text-lg font-bold text-slate-900">
                  Przekazanie audytu do eksperta kredytowego
                </h3>
                <p className="text-xs text-slate-600">
                  Ekspert otrzyma Twoje gotowe wyliczenia i sprawdzi zdolność pod wybrany wariant. Zero
                  przekazywania numeru do call center.
                </p>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Imię</label>
                  <input
                      type="text"
                      required
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Numer telefonu
                  </label>
                  <input
                      type="tel"
                      required
                      placeholder="np. 500 600 700"
                      value={leadPhone}
                      onChange={(e) => setLeadPhone(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Preferowana godzina kontaktu
                  </label>
                  <select
                      value={leadTime}
                      onChange={(e) => setLeadTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option>09:00 - 12:00</option>
                    <option>12:00 - 16:00</option>
                    <option>16:00 - 19:00</option>
                    <option>Dowolna pora</option>
                  </select>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                      type="checkbox"
                      required
                      checked={rodoAccepted}
                      onChange={(e) => setRodoAccepted(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300"
                  />
                  Wyrażam zgodę na przekazanie parametrów mojego audytu oraz numeru telefonu do jednego
                  zweryfikowanego pośrednika kredytowego w celu przygotowania oferty refinansowania.
                </label>

                {leadSentMsg && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      {leadSentMsg}
                    </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                      type="button"
                      onClick={() => setShowLeadModal(false)}
                      className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Anuluj
                  </button>
                  <button
                      type="submit"
                      className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Wyślij zapytanie
                  </button>
                </div>
              </form>
            </div>
        )}
      </main>
  );
}