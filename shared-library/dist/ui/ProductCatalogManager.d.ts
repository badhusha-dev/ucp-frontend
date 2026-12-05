import { type CatalogAdminApi, type DownloadedFile } from './productCatalog';
export type { CatalogAdminApi } from './productCatalog';
interface Props {
    api: CatalogAdminApi;
    canManage: boolean;
    canManageStock: boolean;
    currency?: string;
    title?: string;
    subtitle?: string;
}
/** Saves a downloaded file in the browser. */
export declare function saveFile(file: DownloadedFile): void;
export declare function ProductCatalogManager({ api, canManage, canManageStock, currency, title, subtitle }: Props): import("react").JSX.Element;
