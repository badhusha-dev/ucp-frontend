export type FieldKind = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'WHOLE' | 'YES_NO' | 'CHOICE' | 'MULTI_CHOICE' | 'DATE';
export interface TypeField {
    key: string;
    label: string;
    kind: FieldKind;
    options: string[];
    unit?: string | null;
    required: boolean;
    /** Shown to shoppers on the product page. */
    storefront: boolean;
    /** Shown on the till tile. */
    pos: boolean;
    hint?: string | null;
}
export interface BusinessType {
    code: string;
    name: string;
    description: string;
    fields: TypeField[];
    /** Variants have two option slots; each type names them ("Portion", "Storage") and offers preset values. */
    colorLabel: string;
    colorPresets: string[];
    sizeLabel: string;
    sizePresets: string[];
    defaultUnit: string;
    units: string[];
    suggestedGstRate?: number | null;
    suggestedHsn?: string | null;
    gstNote?: string | null;
    serialTracking: boolean;
    prescriptionCheck: boolean;
}
export interface CatalogSettings {
    mainType: string;
    extraTypes: string[];
    /** TYPE.field entries the client switched off. */
    hiddenFields: string[];
    /** The client's types (main first) plus any type still on products, with hidden fields removed. */
    types: BusinessType[];
    productsByType: Record<string, number>;
    configured: boolean;
    updatedBy?: string | null;
    updatedAt?: string | null;
}
export interface CatalogSettingsRequest {
    mainType: string;
    extraTypes: string[];
    hiddenFields: string[];
}
/** Form values: text for most fields, 'yes' / 'no' / '' for yes-no, a list for multi-choice. */
export type AttributeValue = string | string[];
export type AttributeForm = Record<string, AttributeValue>;
export declare const GENERAL = "GENERAL";
/** Types a product can use: the client's types; a type no longer chosen stays offered on a product that has it. */
export declare function usableTypes(settings: CatalogSettings | null, currentCode?: string | null): BusinessType[];
export declare function findType(settings: CatalogSettings | null, code?: string | null): BusinessType | null;
/**
 * A client may sell every kind the platform offers, so there is no limit on extra types: each one is a known code
 * (the server rejects unknown ones) and the product form simply offers them all.
 */
export declare function setupProblem(mainType: string, _extraTypes: string[]): string;
export declare function setupRequest(mainType: string, extraTypes: string[], hiddenFields: string[]): CatalogSettingsRequest;
export declare function toggleHidden(hidden: string[], typeCode: string, key: string): string[];
/** Types removed in the new setup that products still use: those products keep their type but no new ones get it. */
export declare function removedTypesInUse(settings: CatalogSettings | null, mainType: string, extraTypes: string[]): {
    code: string;
    count: number;
}[];
/** Values from the server as form values (booleans become yes / no, numbers text, lists stay lists). */
export declare function attributeForm(values: Record<string, unknown> | null | undefined): AttributeForm;
/** Problems per field key, matching what the server checks. */
export declare function validateAttributes(type: BusinessType | null, form: AttributeForm): Record<string, string>;
/** The fields to send: only the type's own, blanks left out (the server converts text to numbers and yes / no). */
export declare function attributesRequest(type: BusinessType | null, form: AttributeForm): Record<string, string | string[]>;
/** Scheduled medicines (H, H1, X) always need a prescription, as the server enforces. */
export declare function withDerivedFields(type: BusinessType | null, form: AttributeForm): AttributeForm;
/** How a value reads: "250 g", "Gluten, Milk", "Yes". */
export declare function displayValue(field: TypeField, value: unknown): string;
export type FoodMark = 'veg' | 'non-veg' | 'egg';
/** The green / red / brown mark food in India carries, from the veg / non-veg field. */
export declare function foodMark(attributes: Record<string, unknown> | null | undefined): FoodMark | null;
export declare const FOOD_MARK_COLORS: Record<FoodMark, string>;
/** Variant option presets for the type, filled into the "Add options" boxes. */
export declare function variantPresets(type: BusinessType | null): {
    colorLabel: string;
    sizeLabel: string;
    colors: string;
    sizes: string;
};
/** Fields laid out two per row, long text and multi-choice on a row of their own. */
export declare function fieldSpan(field: TypeField): 1 | 2;
/** The GST hint for a type: "Suggested GST 5% · HSN 996331. Restaurant service is ...". */
export declare function gstHint(type: BusinessType | null): string;
