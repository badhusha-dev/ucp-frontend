import type { KpiTone } from './format';
export declare function KpiCard({ label, value, tone, hint }: {
    label: string;
    value: string;
    tone?: KpiTone;
    hint?: string;
}): import("react").JSX.Element;
