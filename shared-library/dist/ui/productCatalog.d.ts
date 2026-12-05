import type { AttributeForm, BusinessType, CatalogSettings, CatalogSettingsRequest } from './businessTypes';
export interface CatalogCategory {
    id: number;
    name: string;
    slug?: string;
    description?: string | null;
    sortOrder?: number;
    /** false: hidden, kept on its products but not offered for others or shown in shops. */
    active?: boolean;
    /** A starter category every client shares; read-only. */
    shared?: boolean;
    /** How many of this client's products are in it (Catalog Management list only). */
    productCount?: number;
}
export interface CategoryRequest {
    name?: string;
    slug?: string;
    description?: string | null;
    sortOrder?: number;
    active?: boolean;
}
export interface CatalogImage {
    id: string;
    url: string;
    width?: number;
    height?: number;
}
export interface AdminProduct {
    id: number;
    sku?: string | null;
    name: string;
    description?: string | null;
    price: number;
    costPrice?: number | null;
    reorderThreshold?: number | null;
    imageUrl?: string | null;
    active: boolean;
    category?: CatalogCategory | null;
    /** Business type code (RESTAURANT, CLOTHING ...); its fields are in attributes. */
    productType?: string | null;
    saleUnit?: string | null;
    attributes?: Record<string, unknown> | null;
    /** Shopper-facing fields as label / value pairs. */
    specs?: {
        key: string;
        label: string;
        value: string;
    }[];
}
export type ProductStatus = 'active' | 'archived' | 'all';
export interface ProductRequest {
    name: string;
    sku: string | null;
    description: string | null;
    price: number;
    costPrice: number | null;
    reorderThreshold: number;
    categoryId: number | null;
    imageIds: string[];
    imageUrl: string | null;
    stockOnHand?: number;
    /** The full list of variants (replaces the current ones); left out to keep them as they are. */
    variants?: VariantRequest[];
    /** Business type, its fields and the unit the price is for (sent when the screen knows the client's business types). */
    productType?: string;
    saleUnit?: string | null;
    attributes?: Record<string, string | string[]>;
}
export interface SaveResult {
    product: AdminProduct;
    warning?: string | null;
}
/** What each screen supplies: the E-commerce Admin calls /api/products/admin, the POS calls /api/pos/products. */
export interface CatalogAdminApi {
    list(params: {
        query: string;
        status: ProductStatus;
        page: number;
        size: number;
    }): Promise<{
        items: AdminProduct[];
        total: number;
    }>;
    categories(): Promise<CatalogCategory[]>;
    images(productId: number): Promise<CatalogImage[]>;
    /** Units on hand per product id (missing ids are untracked). */
    stock(productIds: number[]): Promise<Record<number, number>>;
    uploadImage(file: File): Promise<CatalogImage>;
    create(body: ProductRequest): Promise<SaveResult>;
    update(id: number, body: ProductRequest): Promise<SaveResult>;
    archive(id: number): Promise<void>;
    restore(id: number): Promise<void>;
    variants?(productId: number): Promise<AdminVariant[]>;
    bulkUpdate?(change: BulkChange): Promise<BulkOutcome>;
    exportCatalog?(format: FileFormat, status: ProductStatus): Promise<DownloadedFile>;
    importTemplate?(format: FileFormat): Promise<DownloadedFile>;
    importCatalog?(file: File, dryRun: boolean): Promise<ImportReport>;
    createCategory?(body: CategoryRequest): Promise<CatalogCategory>;
    updateCategory?(id: number, body: CategoryRequest): Promise<CatalogCategory>;
    reorderCategories?(ids: number[]): Promise<CatalogCategory[]>;
    /** moveTo: a category id or 'none', needed when the category has products. */
    deleteCategory?(id: number, moveTo?: number | 'none'): Promise<{
        productsMoved: number;
    }>;
    catalogSettings?(): Promise<CatalogSettings>;
    /** Every business type the platform offers (for Business setup). */
    businessTypes?(): Promise<BusinessType[]>;
    saveCatalogSettings?(body: CatalogSettingsRequest): Promise<CatalogSettings>;
}
/** The web address name the server makes from a category name: "Tea & Coffee" -> "tea-coffee". */
export declare function categorySlug(text: string): string;
/** Why a category name / address cannot be saved, or '' when it can (same rules as the server). */
export declare function categoryProblem(name: string, slug: string, all: CatalogCategory[], editingId?: number): string;
/** Categories offered in the product editor: not hidden, plus the product's current one even if hidden. */
export declare function selectableCategories(all: CatalogCategory[], currentId?: number | null): CatalogCategory[];
/** Where a deleted category's products can go: any other category that is not hidden. */
export declare function moveTargets(all: CatalogCategory[], deletingId: number): CatalogCategory[];
/** Moves one of the client's own categories up or down; shared categories keep their place. Returns own ids in order. */
export declare function moveCategory(all: CatalogCategory[], id: number, direction: -1 | 1): number[];
export type FileFormat = 'csv' | 'xlsx';
export interface DownloadedFile {
    blob: Blob;
    filename: string;
}
export interface AdminVariant {
    id: number;
    sku: string;
    name?: string | null;
    color?: string | null;
    size?: string | null;
    price: number;
    priceAdjustment?: number;
    stockQuantity: number;
    imageUrl?: string | null;
}
export interface VariantRequest {
    id?: number;
    sku: string;
    name: string | null;
    color: string | null;
    size: string | null;
    price: number | null;
    stockQuantity?: number;
    imageUrl: string | null;
}
/** One editable variant row; text fields as typed. {@code loadedStock} is what the server had (undefined for a new row). */
export interface VariantRow {
    key: string;
    id?: number;
    sku: string;
    color: string;
    size: string;
    name: string;
    price: string;
    stock: string;
    imageUrl: string;
    loadedStock?: string;
}
export declare function variantRowsFrom(variants: AdminVariant[]): VariantRow[];
export declare function emptyVariantRow(price?: string): VariantRow;
export declare function variantLabel(color: string, size: string): string;
/** Splits "Red, Blue; Green" into ["Red", "Blue", "Green"] without duplicates. */
export declare function optionList(text: string): string[];
/**
 * Adds a row for every colour × size combination not already present, with a suggested SKU
 * (PRODUCTSKU-COLOUR-SIZE) and the product price. Existing rows are kept as they are.
 */
export declare function addCombinations(rows: VariantRow[], colors: string[], sizes: string[], productSku: string, price: string): VariantRow[];
export type VariantErrors = Record<string, string>;
/** Problems per row key, plus '' for a problem with the list as a whole. Mirrors the server's rules. */
export declare function validateVariantRows(rows: VariantRow[], options: {
    stock: boolean;
    productSku: string;
}): VariantErrors;
/** Request rows. Stock is sent only when the person may change it and it differs from what was loaded (or is set on a new row). */
export declare function variantRequests(rows: VariantRow[], options: {
    stock: boolean;
}): VariantRequest[];
/** Units across the rows (blank counts as what was loaded, or 0). */
export declare function variantStockTotal(rows: VariantRow[]): number;
export type BulkAction = 'PRICE_SET' | 'PRICE_PERCENT' | 'PRICE_AMOUNT' | 'COST_SET' | 'CATEGORY_SET' | 'REORDER_SET' | 'ARCHIVE' | 'RESTORE' | 'STOCK_SET';
export interface BulkChange {
    productIds: number[];
    action: BulkAction;
    value?: number | null;
    categoryId?: number | null;
}
export interface BulkOutcome {
    updated: number;
    unchanged: number;
    warning?: string | null;
}
export declare const BULK_ACTIONS: readonly {
    value: BulkAction;
    label: string;
    input: 'money' | 'percent' | 'whole' | 'category' | 'none';
    stock?: boolean;
}[];
/** Why the bulk change cannot be applied yet, or '' when it can. */
export declare function bulkProblem(action: BulkAction | '', value: string, count: number): string;
export declare function bulkChange(ids: number[], action: BulkAction, value: string, categoryId: string): BulkChange;
/** "Raise the price by 10% on 3 products" — the confirmation line. */
export declare function bulkSummary(action: BulkAction, value: string, count: number, categoryName: string, currency: string): string;
export type ImportAction = 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'VARIANT' | 'ERROR';
export interface ImportRow {
    line: number;
    sku?: string | null;
    parentSku?: string | null;
    name?: string | null;
    action: ImportAction;
    errors: string[];
}
export interface ImportReport {
    dryRun: boolean;
    committed: boolean;
    rows: number;
    created: number;
    updated: number;
    unchanged: number;
    variantRows: number;
    errorRows: number;
    warnings: string[];
    results: ImportRow[];
    /** Categories the file names that the catalog does not have yet; the import adds them. */
    newCategories?: string[];
}
export declare const MAX_IMPORT_BYTES: number;
export declare function importFileProblem(file: {
    name: string;
    size: number;
}): string | null;
/** Rows with problems first, then in file order. */
export declare function importRowsForReview(report: ImportReport): ImportRow[];
export declare function importHeadline(report: ImportReport): string;
export interface ProductForm {
    name: string;
    sku: string;
    description: string;
    price: string;
    costPrice: string;
    reorderThreshold: string;
    categoryId: string;
    stockOnHand: string;
    images: CatalogImage[];
    /** An external image address kept from older products that have no uploaded photo. */
    imageUrl: string;
    /** Business type code; '' until the client's types are known (then the main type for a new product). */
    productType: string;
    saleUnit: string;
    attributes: AttributeForm;
}
export declare const MAX_PRODUCT_IMAGES = 8;
export declare const MAX_IMAGE_BYTES: number;
export declare const ACCEPTED_IMAGE_TYPES: string[];
export declare const UPLOADED_IMAGE_PREFIX = "/api/products/images/";
export declare function emptyProductForm(): ProductForm;
export declare function formFromProduct(product: AdminProduct, images: CatalogImage[], onHand?: number | null): ProductForm;
export type FormErrors = Partial<Record<'name' | 'sku' | 'price' | 'costPrice' | 'reorderThreshold' | 'stockOnHand' | 'imageUrl' | 'description', string>>;
export declare function validateProductForm(form: ProductForm, options: {
    stock: boolean;
}): FormErrors;
/**
 * The request body for saving. Stock is sent only when the person may change it and the field differs from what
 * was loaded (on a new product: when filled in), so saving other details never moves stock.
 */
export declare function productRequest(form: ProductForm, options: {
    stock: boolean;
    loadedStock?: string;
    type?: BusinessType | null;
}): ProductRequest;
/** Gross margin as a percentage of the price, or null when it cannot be worked out. */
export declare function marginPercent(price: string, cost: string): number | null;
/** Why a chosen file cannot be uploaded, or null when it can. */
export declare function imageFileProblem(file: {
    type: string;
    size: number;
    name?: string;
}): string | null;
/** Moves an image to a new position (index 0 is the main image). */
export declare function moveImage(images: CatalogImage[], from: number, to: number): CatalogImage[];
export type StockTone = 'out' | 'low' | 'ok' | 'unknown';
export declare function stockTone(onHand: number | undefined, reorderThreshold: number | null | undefined): StockTone;
