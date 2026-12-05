import { type AdminProduct, type CatalogAdminApi, type CatalogCategory, type SaveResult } from './productCatalog';
import { type CatalogSettings } from './businessTypes';
interface Props {
    open: boolean;
    product: AdminProduct | null;
    api: CatalogAdminApi;
    categories: CatalogCategory[];
    canManageStock: boolean;
    onHand?: number;
    currency: string;
    /** The client's business types; null when the screen does not offer them (the editor then shows no type fields). */
    settings?: CatalogSettings | null;
    onClose: () => void;
    onSaved: (result: SaveResult, created: boolean) => void;
}
export declare function ProductEditorDialog({ open, product, api, categories, canManageStock, onHand, currency, settings, onClose, onSaved }: Props): import("react").JSX.Element;
export {};
