import type { Metadata } from 'next';
import { LegalPage, type LegalSection } from '@/components/legal/LegalPage';
import { LEAD_PARTNER, LEADS_ENABLED, OPERATOR } from '@/lib/legal';

export const metadata: Metadata = { title: 'Polityka prywatności — Audytor Refinansowania' };

// Information required by GDPR art. 13, per processing purpose.
const sections: LegalSection[] = [
    {
        title: 'Administrator danych',
        paragraphs: [
            `Administratorem danych osobowych jest ${OPERATOR.name}, ${OPERATOR.address}, NIP ${OPERATOR.taxId}. Kontakt w sprawie danych: ${OPERATOR.email}.`,
        ],
    },
    {
        title: 'Jakie dane, w jakim celu i na jakiej podstawie',
        paragraphs: [
            'Audyt: parametry kredytu wpisane w formularzu (kwota, okres, oprocentowanie, wartość nieruchomości, przybliżony dochód, wiek). Nie wymagamy imienia ani adresu. Cel: wykonanie wyliczeń i odtworzenie wyniku (art. 6 ust. 1 lit. b RODO) oraz statystyka i ulepszanie usługi (art. 6 ust. 1 lit. f RODO — prawnie uzasadniony interes).',
            'Wgrany zrzut ekranu lub dokument: przetwarzany wyłącznie w pamięci w celu odczytania parametrów kredytu i nie jest zapisywany (art. 6 ust. 1 lit. b RODO). Do odczytu używamy modelu AI Google Gemini (płatny interfejs API) — prosimy zasłonić dane, które nie są potrzebne.',
            LEADS_ENABLED && `Kontakt z pośrednikiem: imię, numer telefonu, preferowana pora kontaktu i parametry audytu — przekazywane ${LEAD_PARTNER.name} wyłącznie na podstawie Twoich zgód (art. 6 ust. 1 lit. a RODO; zgoda na kontakt telefoniczny — art. 398 Prawa komunikacji elektronicznej).`,
            'Strażnik Stóp: adres e-mail i wybrany próg — na podstawie zgody (art. 6 ust. 1 lit. a RODO; art. 398 Prawa komunikacji elektronicznej).',
            'Formularz „Dostałeś już ofertę z banku?”: anonimowe parametry oferty — prawnie uzasadniony interes w utrzymaniu aktualnych danych (art. 6 ust. 1 lit. f RODO).',
            'Bezpieczeństwo: skrót (hash) adresu IP używany do ograniczania liczby zapytań; samego adresu IP nie zapisujemy (art. 6 ust. 1 lit. f RODO).',
        ],
    },
    {
        title: 'Odbiorcy danych',
        paragraphs: [
            'Dostawcy usług przetwarzający dane w naszym imieniu: Supabase (baza danych, serwery we Frankfurcie, UE), Vercel (hosting), Google (odczyt dokumentów przez Gemini API). Wobec dostawców spoza EOG stosujemy standardowe klauzule umowne lub decyzję stwierdzającą odpowiedni stopień ochrony (EU-US Data Privacy Framework).',
            LEADS_ENABLED && `Pośrednik kredytowy ${LEAD_PARTNER.name} — tylko gdy o to poprosisz i wyrazisz zgody. Pośrednik staje się odrębnym administratorem Twoich danych.`,
        ],
    },
    {
        title: 'Jak długo przechowujemy dane',
        paragraphs: [
            `Audyty: do 24 miesięcy od wykonania, potem anonimizujemy je lub usuwamy.${LEADS_ENABLED ? ' Dane kontaktowe przekazane pośrednikowi: do wycofania zgody, nie dłużej niż 12 miesięcy.' : ''} Strażnik Stóp: do wycofania zgody. Skróty adresów IP: do 2 dni.`,
        ],
    },
    {
        title: 'Twoje prawa',
        paragraphs: [
            'Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia oraz sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie. Zgodę możesz wycofać w każdej chwili — nie wpływa to na zgodność z prawem przetwarzania przed jej wycofaniem.',
            'Masz prawo wnieść skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa).',
            'Podanie danych jest dobrowolne, ale bez parametrów kredytu nie wykonamy audytu.',
        ],
    },
    {
        title: 'Zautomatyzowane decyzje i pliki cookie',
        paragraphs: [
            'Wyliczenia są automatyczne, ale nie wywołują wobec Ciebie skutków prawnych i nie są oceną zdolności kredytowej — decyzję podejmuje bank.',
            'Serwis nie używa plików cookie do śledzenia ani reklam. Przeglądarka może przechowywać dane techniczne niezbędne do działania strony.',
        ],
    },
];

export default function PrivacyPage() {
    return <LegalPage title="Polityka prywatności" sections={sections} />;
}
