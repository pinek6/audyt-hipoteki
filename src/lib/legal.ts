/**
 * Who runs the service and who receives leads. Shown in the terms, privacy policy and consent texts.
 * Fill these in via environment variables before a public launch (placeholders make gaps visible).
 */
export const OPERATOR = {
    name: process.env.NEXT_PUBLIC_OPERATOR_NAME || '[uzupełnij: nazwa firmy / imię i nazwisko przedsiębiorcy]',
    address: process.env.NEXT_PUBLIC_OPERATOR_ADDRESS || '[uzupełnij: adres siedziby]',
    taxId: process.env.NEXT_PUBLIC_OPERATOR_NIP || '[uzupełnij: NIP]',
    email: process.env.NEXT_PUBLIC_OPERATOR_EMAIL || '[uzupełnij: e-mail kontaktowy]',
};

/** Licensed mortgage intermediary that receives leads (must be in the KNF register). */
export const LEAD_PARTNER = {
    name: process.env.NEXT_PUBLIC_LEAD_PARTNER_NAME || '[uzupełnij: nazwa pośrednika kredytu hipotecznego]',
    knfRegistryNo: process.env.NEXT_PUBLIC_LEAD_PARTNER_KNF || '[uzupełnij: nr w rejestrze KNF]',
};

/**
 * Lead hand-off to the intermediary is offered only once the partner is configured
 * (signed agreement + KNF register entry). Until then the UI hides it and the action rejects it.
 */
export const LEADS_ENABLED = Boolean(
    process.env.NEXT_PUBLIC_LEAD_PARTNER_NAME?.trim() && process.env.NEXT_PUBLIC_LEAD_PARTNER_KNF?.trim()
);

/** Address for beta feedback (the operator's contact e-mail), or null when not configured. */
export const FEEDBACK_EMAIL = process.env.NEXT_PUBLIC_OPERATOR_EMAIL?.trim() || null;

/** Anonymous beta survey (Google Form). */
export const FEEDBACK_FORM_URL = 'https://forms.gle/x9QvbgfzUQEN75wi6';

/** Version of the terms and privacy policy shown on the pages. */
export const LEGAL_DOCS_VERSION = '2026-12-01';
