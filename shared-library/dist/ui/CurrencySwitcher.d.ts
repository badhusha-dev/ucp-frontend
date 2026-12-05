/**
 * Lets a person show every screen in another of the business's currencies. Shown only when the business offers more
 * than one. Amounts are converted for display; the page reloads so every application picks the new currency up.
 */
export declare function CurrencySwitcher({ dark }: {
    dark?: boolean;
}): import("react").JSX.Element | null;
