/** A role or status key as words: SUPER_ADMIN -> "Super Admin", QA_ANALYST -> "QA Analyst". Unknown or empty -> "". */
export declare function roleLabel(role: string | null | undefined): string;
/** A money amount with thousands separators and two decimals; no currency symbol unless one is given. "—" when unknown. */
export declare function formatAmount(value: unknown, currency?: string | null, locale?: string): string;
/** A whole count with thousands separators. "—" when unknown. */
export declare function formatCount(value: unknown, locale?: string): string;
export type KpiTone = 'neutral' | 'good' | 'attention' | 'critical';
/**
 * How loudly a count should show: a count of problems is only highlighted when it is above zero, so a dashboard of
 * zeros reads calm instead of red. `critical` problems (missed SLAs, failures) outrank `attention` ones (holds, backlog).
 */
export declare function problemTone(value: unknown, severity?: 'attention' | 'critical'): KpiTone;
