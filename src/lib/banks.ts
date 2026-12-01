export interface BankOption {
    /** Stored value; must match bank_offers.bank_name so own-bank offers can be recognised. */
    value: string;
    label: string;
}

/** Banks the user can pick as their current lender (also used to constrain screenshot parsing). */
export const BANK_OPTIONS: readonly BankOption[] = [
    { value: 'PKO BP', label: 'PKO BP' },
    { value: 'Bank Pekao SA', label: 'Bank Pekao SA' },
    { value: 'ING Bank Śląski', label: 'ING Bank Śląski' },
    { value: 'mBank', label: 'mBank' },
    { value: 'Erste Bank Polska', label: 'Erste Bank Polska (dawniej Santander)' },
    { value: 'Bank Millennium', label: 'Bank Millennium' },
    { value: 'BNP Paribas', label: 'BNP Paribas' },
    { value: 'VeloBank', label: 'VeloBank' },
    { value: 'Alior Bank', label: 'Alior Bank' },
    { value: 'Credit Agricole', label: 'Credit Agricole' },
    { value: 'Citi Handlowy', label: 'Citi Handlowy' },
    { value: 'Inny bank', label: 'Inny bank' },
];

export const SUPPORTED_BANKS: readonly string[] = BANK_OPTIONS.map((b) => b.value);
