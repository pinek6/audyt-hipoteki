/**
 * Polish UI copy. All user-facing text lives here so the application code stays in English.
 */
import type {
    AuditAssumption,
    OfferRateType,
    OfferWarning,
    RejectionReason,
    Verdict,
} from '@/lib/refinanceEngine';
import type { ActionErrorCode } from '@/app/actions/auditActions';
import type { ScreenshotErrorCode } from '@/app/api/parse-screenshot/route';
import type { Recommendation } from '@/lib/report/recommendations';
import { LEAD_PARTNER, OPERATOR } from '@/lib/legal';

/** Bump whenever consentText changes, so stored consents can be traced to the exact wording. */
export const CONSENT_VERSION = '2026-12-01.2';
/** Same rule for the monitoring consent text. */
export const MONITOR_CONSENT_VERSION = '2026-12-01.2';

const pln = (value: number) => `${Math.round(value).toLocaleString('pl-PL')} zł`;
/** Signed amount: "+1 200 zł" / "−300 zł". */
const signedPln = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${pln(Math.abs(value))}`;
const pct = (value: number, digits = 2) => `${(value * 100).toFixed(digits).replace('.', ',')}%`;

function monthsPl(n: number): string {
    return `${n} mies.`;
}

function yearsAndMonthsPl(totalMonths: number): string {
    const years = Math.floor(totalMonths / 12);
    const months = totalMonths % 12;
    if (years === 0) return monthsPl(months);
    if (months === 0) return `${years} lat`;
    return `${years} lat i ${months} mies.`;
}

export const pl = {
    meta: {
        title: 'Kredyt Radar — czy refinansowanie hipoteki się opłaca?',
        description:
            'Kalkulator opłacalności refinansowania kredytu hipotecznego w Polsce — koszty, ubezpieczenia, próg zwrotu.',
    },
    header: {
        title: 'Kredyt Radar',
        tagline: 'Kalkulator opłacalności refinansowania kredytu hipotecznego',
        badge: 'Narzędzie edukacyjne',
    },
    footer:
        'Narzędzie ma charakter wyłącznie edukacyjno-analityczny. Wyliczenia nie stanowią oferty w rozumieniu Kodeksu cywilnego, reklamy kredytu, usługi doradczej ani pośrednictwa kredytowego w rozumieniu ustawy o kredycie hipotecznym. Ostateczne warunki, w tym RRSO, określa bank.',
    footerLinks: { terms: 'Regulamin', privacy: 'Polityka prywatności', contact: 'Kontakt' },
    beta: {
        label: 'Wersja testowa',
        text: 'Wyliczenia mogą zawierać błędy, a oferty banków są aktualizowane ręcznie. Każda uwaga pomaga:',
        survey: 'wypełnij ankietę (1 min)',
        or: 'lub',
        cta: 'napisz do nas',
        mailSubject: 'Kredyt Radar — opinia z testu',
    },
    privacyNotice: 'Administratorem danych jest operator serwisu. Szczegóły, w tym Twoje prawa: ',
    form: {
        title: 'Parametry Twojego obecnego kredytu',
        importedTag: 'z pliku',
        exampleTag: 'przykład',
        exampleBanner: 'To przykładowe dane — wpisz swoje albo wrzuć plik. Pola w żółtej przerywanej ramce mają jeszcze wartości przykładowe.',
        exampleConfirm: (principal: string) =>
            `Kwota kredytu to wciąż przykład (${principal}). Wpisz swoją albo kliknij ponownie, żeby policzyć przykład.`,
        exampleConfirmButton: 'Policz przykład',
        importedInDetails: (n: number) => `${n} z pliku`,
        basicsTitle: 'Podstawowe dane',
        basicsHint: 'Znajdziesz je w aplikacji banku w szczegółach kredytu.',
        detailsTitle: 'Doprecyzuj wynik',
        detailsHint: 'Opcjonalne — marża, nadpłaty, ubezpieczenie, dochód. Domyślne wartości są bezpieczne.',
        groups: {
            loan: 'Obecny kredyt',
            insurance: 'Ubezpieczenie na życie w obecnym banku',
            borrower: 'Ty i nieruchomość',
            borrowerHint: '— do sprawdzenia warunków banków',
        },
        monthlyOverpayment: 'Nadpłata (zł/mc)',
        or: 'lub wpisz ręcznie',
        hints: {
            interestRate: 'Oprocentowanie nominalne, nie RRSO.',
            propertyValue: 'Szacunkowa dzisiejsza wartość — potrzebna do LTV.',
            monthlyInsurance: 'Tylko ubezpieczenie na życie / spłaty narzucone przez bank — bez ubezpieczenia mieszkania. Przy „% salda” wpisz obecną składkę z harmonogramu.',
            monthlyOverpayment: 'Planowana nadpłata: ile średnio nadpłacasz co miesiąc. Liczymy ją po obu stronach — przy szybkiej spłacie zysk ze zmiany banku jest dużo mniejszy.',
            insuranceMode: 'Wiele banków liczy składkę jako % salda kredytu (np. 0,0725% miesięcznie) — wtedy maleje wraz ze spłatą. Sprawdź w umowie (sekcja o kosztach / ubezpieczeniu).',
            insurancePct: 'Stawka miesięczna z umowy, np. „0,0725% sumy ubezpieczenia za okres miesięczny”.',
            insuranceRecalc: 'W którym miesiącu bank co roku przelicza składkę od aktualnego salda (np. nowy harmonogram w kwietniu). Do tego czasu liczymy obecną składkę.',
            earlyRepaymentFee: 'Zwykle 0%. Przy stopie zmiennej po 3 latach ustawowo 0%; przy stałej bank może naliczyć rekompensatę — sprawdź umowę.',
            currentMargin: 'Z umowy lub aplikacji banku. Bez niej przyjmiemy średnią rynkową.',
            oldestAge: 'Banki ograniczają wiek na koniec kredytu (70–75 lat).',
        },
        currentBank: 'Obecny bank',
        rateType: 'Rodzaj stopy teraz',
        rateTypeFixed: 'Stała (okresowo stała)',
        rateTypeVariable: 'Zmienna (WIBOR / POLSTR)',
        fixedRateEndDate: 'Data końca obecnej stałej stopy (opcjonalnie)',
        remainingPrincipal: 'Pozostały kapitał (zł)',
        remainingMonths: 'Pozostało rat (mies.)',
        interestRate: 'Obecne oprocentowanie (%)',
        monthlyInsurance: 'Obecna składka (zł/mc)',
        insuranceMode: 'Sposób naliczania',
        insuranceModeAmount: 'Stała kwota',
        insuranceModePct: '% salda kredytu',
        insurancePct: 'Stawka (% salda/mc)',
        insurancePctPlaceholder: 'np. 0,0725',
        insuranceRecalc: 'Miesiąc przeliczenia',
        insuranceRecalcMonthly: 'co miesiąc',
        insuranceRecalcYearly: (month: string) => month,
        months: ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'],
        propertyValue: 'Wartość nieruchomości (zł)',
        earlyRepaymentFee: 'Prowizja wyjścia (%)',
        currentLtv: 'Twoje aktualne LTV:',
        bestOffersLtv: '(Najlepsze oferty)',
        propertyType: 'Nieruchomość',
        propertyApartment: 'Mieszkanie',
        propertyHouse: 'Dom',
        netIncome: 'Dochód netto',
        oldestAge: 'Wiek (najst.)',
        installmentType: 'Rodzaj rat',
        installmentEqual: 'Równe',
        installmentDecreasing: 'Malejące',
        incomeSource: 'Źródło dochodu',
        incomeUop: 'Umowa o pracę',
        incomeJdg: 'Działalność (JDG)',
        currentMargin: 'Marża z umowy (%)',
        currentMarginPlaceholder: 'np. 1,99',
        referenceIndex: 'Wskaźnik w umowie',
        referenceIndexUnknown: 'Nie wiem',
        referenceIndices: { WIBOR_3M: 'WIBOR 3M', WIBOR_6M: 'WIBOR 6M', WIBOR_1M: 'WIBOR 1M', POLSTR_1M: 'POLSTR 1M' },
        ecoHome: 'Dom / mieszkanie energooszczędne (świadectwo EP ≤ 63)',
        subsidies: 'Kredyt z dopłatami rządowymi (np. Bezpieczny Kredyt 2%)',
        subsidiesShort: 'Kredyt z dopłatami (np. BK 2%)',
        summary: (principal: number, ratePct: number, months: number, bank: string) =>
            `${bank} • ${pln(principal)} • ${ratePct.toFixed(2).replace('.', ',')}% • ${months} rat`,
        edit: 'Zmień dane',
        hideForm: 'Zwiń',
        submit: 'Sprawdź, czy opłaca się refinansować',
        submitting: 'Przeliczam oferty i koszty...',
    },
    screenshot: {
        analyzing: 'Analizuję dokument...',
        title: 'Wrzuć dokument lub zrzut ekranu z danymi Twojego kredytu',
        chooseFile: 'Wybierz plik',
        pasteInfix: ' albo wklej ',
        documents: 'np. harmonogram spłat, umowa, szczegóły kredytu — obraz, PDF, TXT, CSV (do 4 MB)',
        hint: 'Plik analizuje model AI (Google Gemini) i nie jest zapisywany. Zasłoń imię, PESEL i numer rachunku.',
        imported: (fields: string[]) => `Wczytano: ${fields.join(', ')}. Sprawdź podświetlone pola.`,
        noLoanDetails: 'Nie udało się znaleźć szczegółów kredytu. Sprawdź, czy wgrałeś właściwy plik.',
        fieldNames: {
            currentBank: 'bank',
            remainingPrincipal: 'kapitał',
            remainingMonths: 'liczba rat',
            currentInterestRatePct: 'oprocentowanie',
            currentRateType: 'typ stopy',
            fixedRateEndDate: 'koniec stałej stopy',
            currentMonthlyInsurance: 'ubezpieczenie',
            hasGovernmentSubsidies: 'dopłaty',
            currentMarginPct: 'marża',
            currentReferenceIndex: 'wskaźnik',
            installmentType: 'rodzaj rat',
        } as Record<string, string>,
        errors: {
            MISSING_API_KEY: 'Odczyt dokumentów jest chwilowo niedostępny (brak konfiguracji serwera).',
            NO_FILE: 'Nie przesłano pliku.',
            UNSUPPORTED_FILE_TYPE: 'Obsługiwane pliki: obrazy (PNG, JPG, WEBP, HEIC), PDF, TXT i CSV.',
            FILE_TOO_LARGE: 'Plik jest za duży (maksymalnie 4 MB). Zrób zrzut ekranu lub wyeksportuj harmonogram do CSV.',
            RATE_LIMITED: 'Przekroczono limit analiz plików. Spróbuj ponownie za godzinę lub wpisz dane ręcznie.',
            TIMEOUT: 'Przekroczono czas analizy dokumentu. Spróbuj wgrać mniejszy plik albo zrzut ekranu.',
            MODEL_BUSY: 'Usługa rozpoznawania obrazu jest chwilowo przeciążona. Spróbuj ponownie za minutę lub wpisz dane ręcznie.',
            ANALYSIS_FAILED: 'Nie udało się przeanalizować dokumentu. Wpisz dane ręcznie.',
        } satisfies Record<ScreenshotErrorCode, string>,
        genericError: 'Nie udało się odczytać dokumentu.',
    },
    actionErrors: {
        INVALID_INPUT: 'Sprawdź poprawność wpisanych danych.',
        RATE_LIMITED: 'Zbyt wiele prób w krótkim czasie. Spróbuj ponownie za chwilę.',
        OFFERS_UNAVAILABLE: 'Nie udało się pobrać ofert bankowych. Spróbuj ponownie za chwilę.',
        SAVE_FAILED: 'Nie udało się zapisać danych. Spróbuj ponownie.',
        NOT_FOUND: 'Nie znaleziono audytu. Uruchom audyt ponownie.',
        INVALID_PROMO_CODE: 'Nieprawidłowy kod promocyjny.',
        UNLOCK_FAILED: 'Nie udało się odblokować raportu.',
        CONSENT_REQUIRED: 'Zaznacz zgodę na przekazanie danych.',
    } satisfies Record<ActionErrorCode, string>,
    unexpectedError: 'Wystąpił nieoczekiwany błąd. Spróbuj ponownie.',
    emptyState: {
        title: 'Wprowadź dane kredytu, aby uruchomić audyt',
        body: 'Algorytm sprawdzi aktualne oferty polskich banków, uwzględni koszt wyceny, wpisu do hipoteki i obowiązkowych ubezpieczeń oraz policzy próg zwrotu.',
    },
    verdict: {
        titles: {
            STRONGLY_RECOMMENDED: 'ZDECYDOWANIE OPŁACA SIĘ REFINANSOWAĆ',
            WORTH_CONSIDERING: 'WARTO ROZWAŻYĆ REFINANSOWANIE',
            NOT_WORTH_IT: 'NIE OPŁACA SIĘ REFINANSOWAĆ',
            SUBSIDY_BLOCKED: 'STOP — KREDYT Z DOPŁATAMI RZĄDOWYMI (NP. BK 2%)',
        } satisfies Record<Verdict, string>,
        subsidyBlocked:
            'Przeniesienie kredytu objętego dopłatami rządowymi (Bezpieczny Kredyt 2% / MdM) do innego banku oznacza bezpowrotną utratę dopłat do rat. W 99% przypadków refinansowanie takiego kredytu jest skrajnie nieopłacalne — zamiast tego rozważ jego nadpłacanie (zgodnie z limitami z umowy).',
        notWorthIt:
            'Obecne warunki Twojego kredytu są na tyle dobre (lub pozostały kapitał jest na tyle niski), że koszty przeniesienia nie zwrócą się w rozsądnym czasie.',
        breakEvenPhrase: (months: number | null) =>
            months === 0
                ? 'już od 1. dnia (premia bankowa pokrywa koszty startu)'
                : months === null
                  ? 'dopiero po ponad 5 latach'
                  : `po ${monthsPl(months)}`,
        stronglyRecommended: (breakEven: string, netSavings: number) =>
            `Przeniesienie kredytu zwróci się ${breakEven}, a w ciągu 5 lat zostawi w Twojej kieszeni ok. ${pln(netSavings)} czystego zysku po odjęciu wszystkich kosztów.`,
        worthConsidering: (breakEven: string, netSavings: number) =>
            `Zmiana przyniesie ok. ${pln(netSavings)} zysku netto w 5 lat (zwrot kosztów wejścia ${breakEven}). Dobry punkt wyjścia także do negocjacji z obecnym bankiem.`,
        fixedEndingSoon: (months: number) =>
            ` Uwaga: obecna stała stopa kończy Ci się za ${monthsPl(months)} — symulacja uwzględnia przejście na stawkę rynkową po tym terminie.`,
        score: (score: number) => `Ocena oferty: ${score.toFixed(1).replace('.', ',')} / 10`,
        summary: (ltv: number, offers: number) => `LTV: ${pct(ltv, 1)} • Dopasowano ofert: ${offers}`,
        netSavings5Y: 'Zysk netto (5 lat)',
        monthlySaving: 'Oszczędność / mc',
        switchingCost: 'Koszt zmiany',
        switchingBonus: 'Premia na start',
        breakEven: 'Zwrot po',
        breakEvenDayOne: 'Od 1. dnia',
        breakEvenNone: 'Brak',
        goldenMiddle: (fromInstallment: number, toInstallment: number, monthsSaved: number) => ({
            label: 'Strategia „Złotego Środka”:',
            body: `Jeśli obniżysz ratę z ${pln(fromInstallment)} na ${pln(toInstallment)}, ale nadal będziesz przelewać starą kwotę (nadpłacając różnicę), spłacisz kredyt o ${yearsAndMonthsPl(monthsSaved)} szybciej!`,
        }),
        assumptionsTitle: 'Założenia symulacji',
    },
    assumptions: (a: AuditAssumption): string => {
        switch (a.code) {
            case 'CREDITWORTHINESS_NOT_VERIFIED':
                return 'Oszczędność jest wyliczona przy założeniu pozytywnej oceny zdolności kredytowej i czystej historii w BIK.';
            case 'CURRENT_VARIABLE_RATE_HELD_CONSTANT':
                return 'Twoje obecne oprocentowanie zmienne przyjęto jako stałe przez 5 lat — realna rata zmieni się razem z WIBOR/POLSTR.';
            case 'FIXED_END_DATE_UNKNOWN':
                return 'Nie podano daty końca stałej stopy — w symulacji 5-letniej przyjęto obecną stopę, a w kosztach do końca kredytu jej zmianę po 5 latach.';
            case 'CURRENT_RATE_RESETS':
                return a.basis === 'CONTRACT_MARGIN'
                    ? `Po ${monthsPl(a.monthsUntilReset)} Twoja obecna stała stopa wygasa — dalej przyjęto dzisiejszy wskaźnik + marżę z Twojej umowy, razem ${pct(a.postFixedRate)}.`
                    : `Po ${monthsPl(a.monthsUntilReset)} Twoja obecna stała stopa wygasa — dalej przyjęto szacunkową stawkę rynkową ${pct(a.postFixedRate)}. Podaj marżę z umowy w „Doprecyzuj wynik”, aby wynik był dokładniejszy.`;
            case 'VARIABLE_OFFERS_HELD_CONSTANT':
                return 'Oferty o zmiennym oprocentowaniu przeliczono przy dzisiejszej stawce utrzymanej przez 5 lat.';
            case 'PROPERTY_INSURANCE_EXCLUDED':
                return 'Ubezpieczenie mieszkania pominięto po obu stronach — masz je w każdym banku, więc nie zmienia wyniku.';
            case 'BRIDGE_INSURANCE_EXCLUDED':
                return 'Pominięto ubezpieczenie pomostowe (podwyższona marża do czasu wpisu hipoteki) — od 2022 r. bank zwraca je po wpisie.';
            case 'MONTHLY_OVERPAYMENT':
                return a.payoffMonths
                    ? `Uwzględniono nadpłatę ${pln(a.amount)} miesięcznie po obu stronach — przy tym tempie obecny kredyt spłacisz za ok. ${yearsAndMonthsPl(a.payoffMonths)}, więc koszty liczymy tylko do spłaty.`
                    : `Uwzględniono nadpłatę ${pln(a.amount)} miesięcznie po obu stronach (z przeliczeniem raty po każdej nadpłacie).`;
            case 'CURRENT_INSURANCE_BALANCE_BASED':
                return a.recalcMonth
                    ? `Obecne ubezpieczenie liczone jako ${pct(a.monthlyPct, 4)} salda miesięcznie, przeliczane co roku (${pl.form.months[a.recalcMonth - 1]}) — do przeliczenia przyjęto obecną składkę.`
                    : `Obecne ubezpieczenie liczone jako ${pct(a.monthlyPct, 4)} salda miesięcznie — maleje razem z kapitałem.`;
            case 'LIFETIME_INDEX_HELD_CONSTANT':
                return `Koszt do końca kredytu liczony przy dzisiejszym POLSTR 1M (${pct(a.polstr)}) + marży banku, a ubezpieczenia — po obu stronach — tylko przez pierwsze 5 lat. Przyszłe stopy mogą się różnić.`;
        }
    },
    offers: {
        title: 'Top dopasowane oferty rynkowe',
        unlocked: 'Pełny raport odblokowany',
        locked: 'Nazwy banków ukryte',
        lockedDetails:
            'Nazwy banków, oprocentowanie i marże, raty, pełny rozkład kosztów, haczyki i uwagi do ofert oraz raport PDF — po odblokowaniu.',
        rank: (n: number) => `#${n} W RANKINGU`,
        hiddenName: (n: number, rateType: OfferRateType) => `Bank #${n} (${pl.offers.rateTypeLabel(rateType)})`,
        rateTypeLabel: (rateType: OfferRateType) =>
            ({
                FIXED_5Y: 'Stała 5 lat',
                FIXED_7Y: 'Stała 7 lat',
                FIXED_10Y: 'Stała 10 lat',
                VARIABLE: 'Zmienna POLSTR',
            })[rateType],
        nominalRate: 'Stopa nominalna:',
        afterFixed: (rateType: OfferRateType, index: string, margin: number) => {
            const years = { FIXED_5Y: 5, FIXED_7Y: 7, FIXED_10Y: 10, VARIABLE: 0 }[rateType];
            const label = years > 0 ? `Po ${years} latach` : 'Wskaźnik';
            return `${label}: ${index.replace('_', ' ')} + ${pct(margin)} marży`;
        },
        firstMonthOutflow: 'Rata + ubezp. (1. mc):',
        entryBalance: 'Bilans wejścia:',
        entryBonus: (value: number) => `+${pln(Math.abs(value))} premii`,
        entryCost: (value: number) => `${pln(value)} kosztu`,
        auditorNotes: 'Uwagi do oferty:',
        lifetime: 'Do końca kredytu:',
        dataAsOf: (date: string) => `Stan na ${date.split('-').reverse().join('.')}`,
        dataConfidence: { official: 'dane z banku', aggregator: 'dane z zestawienia rynkowego', estimate: 'dane szacunkowe' },
        source: 'źródło',
        warning: (w: OfferWarning): string => {
            switch (w.code) {
                case 'REQUIRES_EXISTING_ACCOUNT':
                    return `Wymaga posiadania konta (ROR) w tym banku od min. ${monthsPl(w.months)}`;
                case 'SAME_BANK_AS_CURRENT':
                    return 'To oferta Twojego obecnego banku — zamiast refinansowania możesz negocjować aneks.';
                case 'TERM_SHORTENED_FOR_AGE':
                    return `Okres spłaty skrócony do ${yearsAndMonthsPl(w.termMonths)} (limit wieku ${w.maxAge} lat na koniec kredytu) — rata będzie wyższa.`;
                case 'JDG_MIN_MONTHS':
                    return `Przy działalności gospodarczej bank zwykle wymaga min. ${monthsPl(w.months)} jej prowadzenia.`;
                case 'PARTLY_ESTIMATED_DATA':
                    return 'Część parametrów (np. koszt ubezpieczenia) pochodzi z zestawień rynkowych — potwierdź je w banku.';
                case 'OVERPAYMENT_FEE_RISK':
                    return 'Planujesz nadpłaty, a to oferta ze stałą stopą — bank może pobierać rekompensatę za nadpłaty w okresie stałej stopy. Sprawdź warunki przed złożeniem wniosku; wyliczenie jej nie uwzględnia.';
                case 'LIFETIME_LOSS':
                    return `Zysk dotyczy tylko najbliższych lat — w całym okresie kredytu ta zmiana kosztowałaby ok. ${pln(w.lifetimeLoss)} więcej (np. obecna marża po okresie stałej stopy jest niższa niż w tej ofercie). Rozważ zmianę tylko z planem ponownego refinansowania po okresie stałej stopy.`;
                case 'SAVINGS_MAINLY_FROM_INSURANCE':
                    return `Zysk wynika głównie z tańszego ubezpieczenia (${signedPln(w.insuranceSavings)} w 5 lat), a nie z oprocentowania (${signedPln(w.interestSavings)}). Sprawdź najpierw, czy możesz obniżyć lub wypowiedzieć obecne ubezpieczenie bez zmiany banku.`;
            }
        },
        rejectedSummary: (count: number) => `Odrzucone oferty: ${count}`,
        rejection: (r: RejectionReason): string => {
            switch (r.code) {
                case 'FIXED_TO_VARIABLE_NOT_ALLOWED':
                    return 'reguła KNF — brak możliwości przejścia ze stałej stopy na zmienną';
                case 'LTV_OUT_OF_RANGE':
                    return r.minLtv > 0
                        ? `wariant dla LTV ${pct(r.minLtv, 0)}–${pct(r.maxLtv, 0)}, a Twoje LTV to ${pct(r.ltv, 1)}`
                        : `LTV ${pct(r.ltv, 1)} powyżej limitu oferty (${pct(r.maxLtv, 0)})`;
                case 'BORROWER_AGE_LIMIT':
                    return `limit wieku kredytobiorcy (${r.maxAge} lat na koniec kredytu)`;
                case 'LOAN_AMOUNT_OUT_OF_RANGE':
                    return `kwota kredytu poza zakresem oferty (${pln(r.minAmount)} – ${pln(r.maxAmount)})`;
                case 'REQUIRES_ECO_HOME':
                    return 'wymaga nieruchomości energooszczędnej (EKO)';
                case 'MIN_MONTHLY_INFLOW':
                    return `wymaga min. ${pln(r.minInflow)} wpływu miesięcznie`;
                case 'OFFER_EXPIRED':
                    return `promocja zakończyła się ${r.validUntil}`;
                case 'SAME_BANK_NOT_ELIGIBLE':
                    return 'oferta tylko dla klientów innych banków — w obecnym banku negocjuj aneks';
                case 'JDG_NOT_ACCEPTED':
                    return 'oferta nie obejmuje dochodów z działalności gospodarczej';
            }
        },
    },
    comparison: {
        title: 'Obecny kredyt a refinansowanie',
        subtitle: 'Symulacja na najbliższe 5 lat. Wybierz ofertę, aby porównać warianty.',
        lockedSubtitle: 'Łączny koszt w ciągu 5 lat: obecny kredyt a najlepsza oferta.',
        lockedNote:
            'Po odblokowaniu: porównanie wszystkich ofert, rata miesięczna i łączny koszt, tabela „obecnie vs po zmianie” oraz koszt do końca kredytu.',
        offerChip: (rank: number, name: string | null) => (name ? `#${rank} ${name}` : `Oferta #${rank}`),
        tabs: { cost: 'Łączny koszt', payment: 'Rata miesięczna' },
        tabHints: {
            cost: 'Odsetki + ubezpieczenia + opłaty narastająco. Linia oferty startuje od kosztu zmiany banku — gdzie linie się przecinają, zmiana zaczyna się opłacać.',
            payment: 'Rata kapitałowo-odsetkowa + ubezpieczenia i opłaty w każdym miesiącu.',
        },
        keyboardHint: 'Użyj strzałek, aby przeglądać miesiące',
        seriesCurrent: 'Obecny kredyt',
        seriesNew: 'Po refinansowaniu',
        axisMonths: 'miesiące',
        monthLabel: (m: number) => (m === 0 ? 'Start (koszt zmiany)' : `Miesiąc ${m}`),
        difference: 'Różnica',
        breakEven: (m: number) => `zwrot po ${monthsPl(m)}`,
        rateReset: 'koniec stałej stopy',
        chartAria: (tab: string) => `Wykres: ${tab} — obecny kredyt a refinansowanie w ciągu 5 lat`,
        table: {
            caption: 'Porównanie wariantów',
            row: 'Parametr',
            current: 'Obecnie',
            after: 'Po zmianie',
            difference: 'Różnica',
            rate: 'Oprocentowanie',
            firstPayment: 'Rata + ubezpieczenia (1. mies.)',
            firstInstallment: 'w tym rata kredytu',
            firstInsurance: 'w tym ubezpieczenia i opłaty',
            bonus: (value: number) => `premia ${pln(Math.abs(value))}`,
            switchingCost: 'Jednorazowy koszt zmiany',
            cost5y: 'Odsetki i ubezpieczenia (5 lat)',
            total5y: 'Razem koszt (5 lat)',
            term: 'Okres spłaty',
        },
        termValue: (months: number) => yearsAndMonthsPl(months),
        lifetimeRow: 'Odsetki i ubezpieczenia do końca kredytu*',
        lifetimeFootnote: '* Szacunek: po okresie stałej stopy dzisiejszy wskaźnik + marża banku (dla obecnego kredytu: marża z umowy lub średnia rynkowa).',
        longTermAlternative: (rank: number, extra: number) =>
            `Uwaga: oferta #${rank} jest droższa w pierwszych 5 latach, ale dzięki niższej marży po okresie stałej stopy do końca kredytu może zaoszczędzić dodatkowo ok. ${pln(extra)}.`,
    },
    monitoring: {
        eyebrow: 'Strażnik Stóp • beta • bezpłatnie',
        title: 'Powiadomimy Cię, gdy refinansowanie zacznie się opłacać',
        intro: 'Dziś zmiana banku Ci się nie zwróci. Rynek jednak się zmienia — RPP obniża stopy, banki wprowadzają promocje i premie za przeniesienie kredytu.',
        betaNote:
            'Wersja testowa: wysyłkę powiadomień właśnie uruchamiamy. Zapisz się — pierwszą wiadomość dostaniesz, gdy funkcja ruszy, a do tego czasu nie wyślemy nic.',
        bullets: [
            'Co miesiąc przeliczymy Twój kredyt na aktualnych ofertach banków.',
            'Napiszemy tylko wtedy, gdy zysk netto przekroczy wybrany próg — zero spamu.',
            'Wypiszesz się jednym kliknięciem z każdej wiadomości.',
        ],
        fixedEndReminder: (months: number) =>
            `Twoja stała stopa kończy się za ${monthsPl(months)} — przypomnimy Ci o tym z wyprzedzeniem, zanim bank zaproponuje aneks.`,
        email: 'Adres e-mail',
        emailPlaceholder: 'np. jan@example.com',
        threshold: 'Powiadom mnie, gdy zysk netto w 5 lat przekroczy',
        consentText:
            `Wyrażam zgodę na otrzymywanie od ${OPERATOR.name} na podany adres e-mail powiadomień o opłacalności refinansowania mojego kredytu (Strażnik Stóp). Zgodę mogę wycofać w każdej chwili — linkiem w każdej wiadomości lub pisząc na ${OPERATOR.email}.`,
        submit: 'Włącz powiadomienia',
        submitting: 'Zapisuję...',
        success: (email: string) =>
            `Zapisano! Gdy uruchomimy powiadomienia, napiszemy na ${email}, jeśli refinansowanie zacznie się opłacać.`,
        details: 'Pokaż szczegóły wyliczeń',
        detailsHint: 'Wykres, porównanie i oferty, które sprawdziliśmy',
        expertLink: 'Chcesz negocjować obniżkę marży w obecnym banku? Poproś o kontakt pośrednika kredytowego (0 zł)',
    },
    report: {
        download: 'Pobierz raport PDF',
        cardTitle: 'Twój pełny raport jest gotowy',
        cardText: 'Top 3 banki, rozkład kosztów, haczyki do sprawdzenia i wskazówki do rozmowy z bankiem — w jednym PDF do wydruku.',
        downloading: 'Przygotowuję PDF...',
        downloadError: 'Nie udało się wygenerować raportu. Spróbuj ponownie.',
        locked: 'Raport PDF jest dostępny po odblokowaniu pełnego raportu.',
        fileName: (date: string) => `kredyt-radar-raport-${date}.pdf`,
        brand: 'Kredyt Radar',
        title: 'Raport z audytu kredytu hipotecznego',
        meta: (date: string, id: string) => `Data audytu: ${date} • Nr raportu: ${id}`,
        sections: {
            summary: 'Podsumowanie',
            currentLoan: 'Twój obecny kredyt',
            comparison: 'Obecny kredyt a najlepsza oferta',
            chart: 'Zysk ze zmiany banku narastająco (5 lat)',
            offers: 'Najlepiej dopasowane oferty',
            switchingCost: 'Jednorazowy koszt zmiany banku',
            recommendations: 'Wskazówki i kolejne kroki',
            documents: 'Dokumenty, które warto przygotować',
            assumptions: 'Założenia i zastrzeżenia',
        },
        loanFields: {
            bank: 'Bank',
            principal: 'Pozostały kapitał',
            term: 'Pozostały okres',
            rate: 'Oprocentowanie',
            rateType: 'Rodzaj stopy',
            fixedEnd: 'Koniec stałej stopy',
            propertyValue: 'Wartość nieruchomości',
            ltv: 'LTV',
            insurance: 'Ubezpieczenia (mies.)',
            exitFee: 'Prowizja za wcześniejszą spłatę',
        },
        allOffers: {
            title: 'Zestawienie: obecny kredyt i wszystkie korzystniejsze oferty',
            intro: (n: number) =>
                `${n === 1 ? 'Jedna oferta daje' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} oferty dają` : `${n} ofert daje`} zysk netto w ciągu 5 lat. Kolejność jak w rankingu; wartości miesięczne dotyczą 1. miesiąca.`,
            variant: 'Wariant',
            currentLoan: 'Obecny kredyt',
            rate: 'Oprocent.',
            installment: 'Rata',
            insurance: 'Ubezp.',
            switchingCost: 'Koszt zmiany',
            cost5y: 'Koszt 5 lat*',
            net5y: 'Zysk 5 lat',
            netLifetime: 'Zysk do końca*',
            moreOffers: (n: number) => `Pokazano 5 najlepszych z ${n} korzystniejszych ofert — pozostałe są w aplikacji.`,
            footnote:
                'Ubezp. = ubezpieczenia i opłaty w 1. miesiącu. Zysk 5 lat = zysk netto po kosztach zmiany. * Koszt 5 lat = odsetki, ubezpieczenia i opłaty w ciągu 5 lat wraz z jednorazowym kosztem zmiany banku. Zysk do końca: szacunek przy dzisiejszych stopach (po okresie stałej stopy wskaźnik + marża). „Premia” w kolumnie kosztu zmiany: bank dopłaca więcej, niż wynoszą koszty przeniesienia.',
        },
        rateTypes: { FIXED: 'stała (okresowo)', VARIABLE: 'zmienna' },
        notProvided: 'nie podano',
        breakdown: {
            valuationFee: 'Wycena nieruchomości (operat)',
            courtAndTaxFee: 'Opłaty sądowe i PCC (wpis, wykreślenie hipoteki)',
            newBankCommission: 'Prowizja nowego banku',
            oldBankExitFee: 'Prowizja za wcześniejszą spłatę w obecnym banku',
            firstYearLifeInsUpfront: 'Ubezpieczenie na życie płatne z góry (1. rok)',
            cashbackBonus: 'Premia od nowego banku',
            total: 'Razem',
        },
        chartCaption:
            'Poniżej zera: zmiana jeszcze się nie zwróciła. Przecięcie z zerem: moment zwrotu kosztów. Ostatni punkt: zysk netto po 5 latach.',
        recommendations: (r: Recommendation): string => {
            switch (r.code) {
                case 'COMPARE_TOP_OFFERS':
                    return `Złóż wnioski równolegle w ${r.count === 1 ? 'najlepszym banku' : `${r.count} najlepszych bankach`} z rankingu. Ostateczne warunki zależą od oceny zdolności kredytowej — kilka decyzji daje pole do negocjacji.`;
                case 'NEGOTIATE_CURRENT_BANK':
                    return 'Pokaż te wyliczenia w obecnym banku i poproś o aneks obniżający marżę lub oprocentowanie. Aneks nie wymaga wyceny ani opłat sądowych.';
                case 'FIXED_ENDING_SOON':
                    return `Twoja stała stopa kończy się za ${monthsPl(r.months)}. Zaplanuj zmianę tak, aby nowy kredyt ruszył przed tym terminem — po nim bank może zaproponować mniej korzystny aneks.`;
                case 'CHECK_EXIT_FEE':
                    return `Obecny bank może pobrać ok. ${pln(r.amount)} za wcześniejszą spłatę. Sprawdź w umowie, do kiedy obowiązuje ta prowizja — czasem opłaca się poczekać kilka miesięcy.`;
                case 'CUT_CURRENT_INSURANCE':
                    return `Najpierw sprawdź tańszą drogę: ${pln(r.insuranceSavings)} z wyliczonego zysku to różnica w ubezpieczeniach, a w odsetkach ${signedPln(r.interestSavings)}. Zapytaj obecny bank, czy składkę można przeliczyć od aktualnego salda (np. po nadpłatach) albo wypowiedzieć ubezpieczenie, i sprawdź w umowie, czy rezygnacja nie podnosi marży. Potem przelicz audyt z nową kwotą ubezpieczenia.`;
                case 'REVIEW_INSURANCE':
                    return 'Porównaj warunki ubezpieczenia na życie: jak długo jest wymagane, czy możesz przedstawić własną polisę i ile kosztuje po pierwszym roku.';
                case 'MARGIN_AFTER_FIXED':
                    return `Po okresie stałej stopy oprocentowanie wyniesie ${r.index.replace('_', ' ')} + ${pct(r.margin)} marży. To ta marża będzie obowiązywać przez resztę kredytu — porównuj ją między bankami.`;
                case 'REFUND_UPFRONT_COSTS':
                    return 'Po spłacie obecnego kredytu poproś stary bank o zwrot proporcjonalnej części kosztów zapłaconych z góry, np. prowizji lub ubezpieczenia (art. 39 ustawy o kredycie hipotecznym).';
                case 'GOLDEN_MIDDLE':
                    return `Strategia „Złotego Środka”: po zmianie płać dalej dotychczasową ratę, a różnicę przeznaczaj na nadpłatę. Spłacisz kredyt ok. ${yearsAndMonthsPl(r.monthsSaved)} szybciej i oszczędzisz ok. ${pln(r.interestSaved)} odsetek.`;
                case 'ENABLE_MONITORING':
                    return 'Dziś zmiana banku się nie opłaca. Włącz Strażnika Stóp w aplikacji — powiadomimy Cię, gdy oferty rynkowe sprawią, że refinansowanie zacznie się opłacać.';
                case 'REVISIT_BEFORE_FIXED_END':
                    return `Wróć do audytu za ok. ${monthsPl(r.months)} — na kilka miesięcy przed końcem stałej stopy — zanim bank zaproponuje nowy aneks.`;
                case 'CONSIDER_OVERPAYMENT':
                    return 'Jeśli masz nadwyżki, rozważ nadpłatę kredytu w obecnym banku (sprawdź limity i ewentualne opłaty w umowie). Nadpłata skraca okres lub obniża ratę bez kosztów zmiany banku.';
                case 'KEEP_SUBSIDY':
                    return 'Nie przenoś kredytu z dopłatami rządowymi — utracisz dopłaty do rat. Zachowaj obecną umowę.';
                case 'LONG_TERM_ALTERNATIVE':
                    return `Rozważ też ofertę #${r.rank}: w pierwszych 5 latach wychodzi nieco drożej, ale dzięki niższej marży po okresie stałej stopy do końca kredytu może zaoszczędzić dodatkowo ok. ${pln(r.extra)}.`;
                case 'LIFETIME_GAIN_DESPITE_5Y':
                    return `W ciągu 5 lat zmiana się nie zwraca, ale w perspektywie całego kredytu mogłaby dać ok. ${pln(r.lifetime)} (przy dzisiejszych stopach). Wróć do audytu przed końcem stałej stopy — wtedy rachunek może się odwrócić.`;
                case 'PROVIDE_CONTRACT_MARGIN':
                    return 'Twoja stała stopa kończy się w ciągu 5 lat, a nie podałeś marży z umowy — przyjęliśmy średnią rynkową. Sprawdź marżę w umowie i przelicz audyt, by wynik był dokładniejszy.';
            }
        },
        documents: [
            'Zaświadczenie z obecnego banku o saldzie zadłużenia i numerze rachunku do spłaty',
            'Umowa kredytu wraz ze wszystkimi aneksami',
            'Harmonogram spłat lub potwierdzenie terminowej spłaty rat',
            'Numer księgi wieczystej nieruchomości',
            'Dokumenty dochodowe: zaświadczenie o zarobkach (umowa o pracę) lub PIT/KPiR za ostatni rok (działalność)',
            'Wyciągi z konta z ostatnich 3–6 miesięcy',
            'Dowód osobisty wszystkich kredytobiorców',
        ],
        disclaimer:
            'Raport ma charakter wyłącznie edukacyjno-analityczny. Nie stanowi oferty w rozumieniu Kodeksu cywilnego, doradztwa ani usługi pośrednictwa kredytowego w rozumieniu ustawy o kredycie hipotecznym. Wyliczenia opierają się na podanych danych i ofertach bankowych aktualnych w dniu audytu; ostateczne warunki zależą od decyzji banku.',
        page: (n: number, total: number) => `Strona ${n} z ${total}`,
    },
    feedback: {
        title: 'Dostałeś już ofertę z banku?',
        intro: 'Podziel się nią anonimowo — pomożesz nam utrzymać aktualne dane dla innych kredytobiorców.',
        bank: 'Bank',
        rate: 'Oprocentowanie (%)',
        fixedPeriod: 'Okres stałej stopy',
        fixedPeriods: { 0: 'Zmienna', 5: '5 lat', 7: '7 lat', 10: '10 lat' },
        margin: 'Marża (%) — opcjonalnie',
        commission: 'Prowizja (%) — opcjonalnie',
        comment: 'Uwagi (opcjonalnie)',
        submit: 'Wyślij',
        thanks: 'Dziękujemy! Twoja oferta pomoże nam poprawić dane.',
    },
    rankingInfo:
        'Jak powstaje ranking: kolejność ustala wyłącznie wyliczony zysk netto w 5 lat (przy zbliżonym wyniku — koszt do końca kredytu). Banki nie płacą za pozycję. Porównujemy wybrane oferty głównych banków, nie cały rynek.',
    ratesNotice:
        'Stawki pochodzą z materiałów banków i zestawień rynkowych. Nie są ofertą ani reklamą kredytu — wiążące warunki i RRSO podaje bank w formularzu informacyjnym.',
    stale: 'Zmieniłeś dane — wynik dotyczy poprzednich parametrów.',
    recalculate: 'Przelicz ponownie',
    howItWorks: [
        { title: 'Wpisz lub wklej dane', body: 'Kilka liczb z aplikacji banku albo zrzut ekranu.' },
        { title: 'Porównamy oferty', body: 'Koszty wyceny, wpisu, ubezpieczeń i premie banków.' },
        { title: 'Zobacz werdykt', body: 'Zysk netto w 5 lat, próg zwrotu i wykres porównawczy.' },
    ],
    unlock: {
        title: 'Odblokuj nazwy Top 3 banków, pełny rozkład kosztów, listę haczyków i raport PDF ze wskazówkami',
        betaHint: 'Wersja testowa: wpisz kod START, aby odblokować pełny raport.',
        placeholder: 'Wpisz kod np. START',
        button: 'Odblokuj raport',
        success: 'Raport odblokowany!',
    },
    lead: {
        cta: 'Poproś o kontakt licencjonowanego pośrednika kredytowego (0 zł)',
    },
    leadModal: {
        title: 'Kontakt z pośrednikiem kredytowym',
        intro: `Twoje wyliczenia otrzyma ${LEAD_PARTNER.name} — pośrednik kredytu hipotecznego wpisany do rejestru KNF (${LEAD_PARTNER.knfRegistryNo}). Sprawdzi zdolność kredytową i oferty banków. Twoje dane nie trafią do innych podmiotów.`,
        name: 'Imię',
        phone: 'Numer telefonu',
        phonePlaceholder: 'np. 500 600 700',
        contactTime: 'Preferowana godzina kontaktu',
        contactTimes: ['09:00 - 12:00', '12:00 - 16:00', '16:00 - 19:00', 'Dowolna pora'],
        consentText: `Wyrażam zgodę na przekazanie mojego imienia, numeru telefonu i parametrów audytu do ${LEAD_PARTNER.name} w celu przygotowania propozycji refinansowania kredytu.`,
        phoneConsentText: `Wyrażam zgodę na kontakt telefoniczny ze strony ${LEAD_PARTNER.name} w tej sprawie.`,
        withdrawalNote: `Zgody są dobrowolne i możesz je wycofać w każdej chwili, pisząc na ${OPERATOR.email}.`,
        success: 'Twoje wyliczenia zostały przekazane pośrednikowi. Skontaktuje się z Tobą w wybranym czasie.',
        cancel: 'Anuluj',
        submit: 'Wyślij zapytanie',
    },
    format: { pln, pct },
};
