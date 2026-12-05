export interface StorefrontLocalization {
    defaultLocale: string;
    locales: string[];
    defaultCurrency: string;
    currencies: string[];
    exchangeRates: Record<string, number>;
}
export interface ShopperPreferences {
    locale: string;
    currency: string;
}
interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
}
export declare const SHOPPER_PREFERENCES_EVENT = "ucp:shopper-preferences";
export declare function localizationFrom(site: Record<string, unknown> | null | undefined): StorefrontLocalization;
/** The shopper's saved choice, kept only where this storefront still offers it. */
export declare function resolvePreferences(loc: StorefrontLocalization, saved: Partial<ShopperPreferences> | null, browserLocale?: string): ShopperPreferences;
/** 1 for the default currency, the published rate for another, null when the storefront has none. */
export declare function rateFor(loc: StorefrontLocalization, currency: string): number | null;
/** An amount kept in the default currency, converted to the chosen one (falls back to the default if no rate). */
export declare function convertAmount(amount: number, loc: StorefrontLocalization, currency: string): {
    amount: number;
    currency: string;
};
/** A price for display: converted, then formatted in the shopper's language ("€11.50", "₹1,038.75"). */
export declare function formatShopperPrice(amount: unknown, loc: StorefrontLocalization, prefs: ShopperPreferences): string;
/** "English", "Français", "العربية": each language in its own words, falling back to the code. */
export declare function languageName(code: string): string;
export declare function isRightToLeft(locale: string): boolean;
export declare function readShopperPreferences(storage: StorageLike): Partial<ShopperPreferences> | null;
export declare function storeShopperPreferences(prefs: ShopperPreferences, storage: StorageLike): void;
export {};
