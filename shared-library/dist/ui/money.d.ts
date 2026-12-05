export declare const BUSINESS_CURRENCIES: string[];
interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
/** Remembers the business currency (from a token claim); ignores anything that is not a 3-letter code. */
export declare function rememberBusinessCurrency(currency: unknown, store?: StorageLike | null): void;
/** The business currency for this session, USD until one is known. */
export declare function businessCurrency(store?: StorageLike | null): string;
export declare function currencyLocale(currency: string): string;
/** Remembers the business's extra display currencies (code -> rate from the business currency, from the token). */
export declare function rememberDisplayRates(rates: unknown, store?: StorageLike | null): void;
export declare function displayRates(store?: StorageLike | null): Record<string, number>;
/** The business currency first, then the currencies people may switch the screens to. */
export declare function availableDisplayCurrencies(store?: StorageLike | null): string[];
/** The currency the screens are shown in: the person's choice when the business offers it, else the business currency. */
export declare function displayCurrency(store?: StorageLike | null, prefs?: StorageLike | null): string;
/** Saves the person's display currency for this browser. */
export declare function chooseDisplayCurrency(currency: string, prefs?: StorageLike | null): void;
/**
 * An amount for display. Amounts in the business currency are converted to the chosen display currency with the
 * business's rate; other currencies are shown as they are. "₹1,23,456.50", "RM 1,234.50"; "—" when missing.
 */
export declare function formatMoney(amount: unknown, currency?: string): string;
/** The currency symbol alone, for input adornments ("₹", "RM", "$"). */
export declare function currencySymbol(currency?: string): string;
export {};
