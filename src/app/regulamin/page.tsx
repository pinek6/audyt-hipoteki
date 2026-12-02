import type { Metadata } from 'next';
import { LegalPage, type LegalSection } from '@/components/legal/LegalPage';
import { LEAD_PARTNER, LEADS_ENABLED, OPERATOR } from '@/lib/legal';

export const metadata: Metadata = { title: 'Regulamin — Audytor Refinansowania' };

// Terms of service required by the Act on providing services by electronic means (UŚUDE, art. 8).
const sections: LegalSection[] = [
    {
        title: 'Usługodawca',
        paragraphs: [
            `Serwis „Audytor Refinansowania” prowadzi ${OPERATOR.name}, ${OPERATOR.address}, NIP ${OPERATOR.taxId}, e-mail: ${OPERATOR.email} („Usługodawca”).`,
        ],
    },
    {
        title: 'Rodzaj i zakres usług',
        paragraphs: [
            'Serwis udostępnia kalkulator, który na podstawie danych wpisanych przez użytkownika szacuje opłacalność refinansowania kredytu hipotecznego, porównując obecny kredyt z wybranymi ofertami banków.',
            'Usługi: (1) audyt — bezpłatny wynik z werdyktem i kluczowymi liczbami; (2) pełny raport — szczegóły ofert i raport PDF, odblokowywany kodem; (3) odczyt danych z wgranego zrzutu ekranu lub dokumentu; (4) „Strażnik Stóp” — powiadomienia e-mail (w wersji testowej: zapis na listę, wysyłka po uruchomieniu funkcji)' +
                (LEADS_ENABLED ? '; (5) przekazanie wyliczeń pośrednikowi kredytowemu na wniosek użytkownika.' : '.'),
        ],
    },
    {
        title: 'Charakter wyliczeń',
        paragraphs: [
            'Wyliczenia mają charakter wyłącznie edukacyjno-analityczny i szacunkowy. Nie stanowią oferty w rozumieniu Kodeksu cywilnego, reklamy kredytu, usługi doradczej ani pośrednictwa kredytowego w rozumieniu ustawy z dnia 23 marca 2017 r. o kredycie hipotecznym oraz o nadzorze nad pośrednikami kredytu hipotecznego i agentami.',
            'Usługodawca nie ocenia zdolności kredytowej. Wiążące warunki kredytu, w tym rzeczywistą roczną stopę oprocentowania (RRSO), określa bank w formularzu informacyjnym i umowie.',
            'Dane o ofertach pochodzą z materiałów banków i zestawień rynkowych; przy każdej ofercie podajemy datę i rodzaj źródła. Mogą być nieaktualne lub niepełne i nie obejmują całego rynku.',
        ],
    },
    {
        title: 'Ranking ofert',
        paragraphs: [
            'Kolejność ofert ustala wyłącznie wyliczony zysk netto w ciągu 5 lat (odsetki, ubezpieczenia i opłaty po odjęciu kosztu zmiany banku); przy zbliżonym wyniku decyduje szacowany koszt do końca kredytu. Banki ani pośrednicy nie płacą za pozycję w rankingu.',
            'Z rankingu wyłączamy oferty, których warunki użytkownik nie spełnia (np. LTV, kwota, wiek), oferty wygasłe oraz oferty „przeniesienia kredytu” banku, w którym użytkownik ma obecny kredyt.',
        ],
    },
    {
        title: 'Warunki korzystania i wymagania techniczne',
        paragraphs: [
            'Do korzystania z serwisu potrzebne jest urządzenie z dostępem do internetu i aktualną przeglądarką z włączonym JavaScriptem. Pobranie raportu wymaga programu do odczytu plików PDF.',
            'Zakazane jest dostarczanie treści o charakterze bezprawnym, w tym danych osób trzecich bez podstawy prawnej. Wgrywając dokument, użytkownik powinien zasłonić dane osobowe, które nie są potrzebne do wyliczeń.',
            'Umowa o świadczenie usługi audytu zostaje zawarta z chwilą uruchomienia audytu i rozwiązana z chwilą opuszczenia serwisu. Usługę „Strażnik Stóp” można zakończyć w każdej chwili, wycofując zgodę.',
        ],
    },
    ...(LEADS_ENABLED ? [{
        title: 'Przekazanie wyliczeń pośrednikowi',
        paragraphs: [
            `Na wyraźny wniosek i za zgodą użytkownika jego imię, numer telefonu i parametry audytu przekazujemy ${LEAD_PARTNER.name} — pośrednikowi kredytu hipotecznego wpisanemu do rejestru KNF (${LEAD_PARTNER.knfRegistryNo}). Usługodawca nie jest pośrednikiem kredytowym i nie uczestniczy w zawieraniu umowy kredytu. Usługodawca może otrzymywać od pośrednika wynagrodzenie za przekazanie kontaktu; nie wpływa ono na ranking ofert.`,
        ],
    }] : []),
    {
        title: 'Odpowiedzialność',
        paragraphs: [
            'Usługodawca dokłada starań, aby wyliczenia były poprawne, a dane aktualne, jednak decyzje finansowe użytkownik podejmuje samodzielnie, po weryfikacji warunków w banku. Postanowienie to nie wyłącza ani nie ogranicza odpowiedzialności wobec konsumentów w zakresie, w jakim nie pozwalają na to przepisy prawa.',
        ],
    },
    {
        title: 'Reklamacje',
        paragraphs: [
            `Reklamacje można składać na adres ${OPERATOR.email}, opisując problem. Odpowiadamy w terminie 14 dni od otrzymania reklamacji.`,
        ],
    },
    {
        title: 'Dane osobowe',
        paragraphs: ['Zasady przetwarzania danych osobowych opisuje Polityka prywatności dostępna w stopce serwisu.'],
    },
    {
        title: 'Postanowienia końcowe',
        paragraphs: [
            'Regulamin jest udostępniony bezpłatnie w formie umożliwiającej jego pobranie i zapisanie. O zmianach informujemy w serwisie z wyprzedzeniem; zmiany nie naruszają praw nabytych. W sprawach nieuregulowanych stosuje się prawo polskie.',
        ],
    },
];

export default function TermsPage() {
    return <LegalPage title="Regulamin serwisu" sections={sections} />;
}
