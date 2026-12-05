import { type BusinessType, type CatalogSettings, type CatalogSettingsRequest } from './businessTypes';
interface Props {
    open: boolean;
    canManage: boolean;
    settings: CatalogSettings | null;
    /** Every business type the platform offers. */
    allTypes: BusinessType[];
    onSave: (body: CatalogSettingsRequest) => Promise<CatalogSettings>;
    onClose: (saved: CatalogSettings | null) => void;
}
export declare function BusinessSetupDialog({ open, canManage, settings, allTypes, onSave, onClose }: Props): import("react").JSX.Element;
export {};
