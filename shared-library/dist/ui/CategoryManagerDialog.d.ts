import { type CatalogAdminApi } from './productCatalog';
interface Props {
    api: CatalogAdminApi;
    open: boolean;
    canManage: boolean;
    onClose: (changed: boolean) => void;
}
export declare function CategoryManagerDialog({ api, open, canManage, onClose }: Props): import("react").JSX.Element;
export {};
