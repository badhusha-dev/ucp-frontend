import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Product catalog administration: search, filter, add, edit (photos, price, stock), archive and restore.
// Shared by Catalog Management (E-commerce Admin) and the POS Products screen; each passes its own API adapter.
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, InputAdornment, LinearProgress, Menu, MenuItem, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, } from '@mui/material';
import { AddRounded, ArchiveOutlined, CategoryOutlined, StorefrontOutlined, DownloadRounded, EditOutlined, ImageOutlined, RefreshRounded, RestoreRounded, SearchRounded, UploadFileRounded, } from '@mui/icons-material';
import { formatAmount } from './format';
import { EmptyState, ErrorState, LoadingState } from './StateViews';
import { ProductEditorDialog } from './ProductEditorDialog';
import { CategoryManagerDialog } from './CategoryManagerDialog';
import { BusinessSetupDialog } from './BusinessSetupDialog';
import { FOOD_MARK_COLORS, foodMark } from './businessTypes';
import { BULK_ACTIONS, bulkChange, bulkProblem, bulkSummary, importFileProblem, importHeadline, importRowsForReview, stockTone, } from './productCatalog';
import { businessCurrency } from './money';
const STATUS_LABELS = { active: 'Active', archived: 'Archived', all: 'All' };
function errorText(cause, fallback) {
    return cause instanceof Error && cause.message ? cause.message : fallback;
}
/** Saves a downloaded file in the browser. */
export function saveFile(file) {
    const url = URL.createObjectURL(file.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000); // revoking at once can cancel the download
}
const ACTION_LABELS = {
    CREATE: { label: 'New', color: 'success' }, UPDATE: { label: 'Update', color: 'info' }, UNCHANGED: { label: 'No change', color: 'default' },
    VARIANT: { label: 'Variant', color: 'default' }, ERROR: { label: 'Problem', color: 'error' },
};
/** Import: choose a CSV or Excel file, see what would change (nothing is saved), then import it all at once. */
function CatalogImportDialog({ api, open, onClose, onImported }) {
    const [file, setFile] = useState(null);
    const [report, setReport] = useState(null);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState('');
    const input = useRef(null);
    useEffect(() => { if (open) {
        setFile(null);
        setReport(null);
        setFailure('');
    } }, [open]);
    const check = async (chosen) => {
        const problem = importFileProblem(chosen);
        setFile(chosen);
        setReport(null);
        setFailure(problem ?? '');
        if (problem || !api.importCatalog)
            return;
        setBusy(true);
        try {
            setReport(await api.importCatalog(chosen, true));
        }
        catch (cause) {
            setFailure(errorText(cause, 'The file could not be checked.'));
        }
        finally {
            setBusy(false);
        }
    };
    const commit = async () => {
        if (!file || !api.importCatalog)
            return;
        setBusy(true);
        setFailure('');
        try {
            const result = await api.importCatalog(file, false);
            if (result.committed)
                onImported(result);
            else
                setReport(result);
        }
        catch (cause) {
            setFailure(errorText(cause, 'The file could not be imported.'));
        }
        finally {
            setBusy(false);
        }
    };
    const template = async (format) => {
        if (!api.importTemplate)
            return;
        try {
            saveFile(await api.importTemplate(format));
        }
        catch (cause) {
            setFailure(errorText(cause, 'The template could not be downloaded.'));
        }
    };
    const rows = report ? importRowsForReview(report) : [];
    const changes = report ? report.created + report.updated : 0;
    return (_jsxs(Dialog, { open: open, onClose: busy ? undefined : onClose, fullWidth: true, maxWidth: "md", "aria-labelledby": "catalog-import-title", children: [_jsx(DialogTitle, { id: "catalog-import-title", sx: { fontWeight: 800 }, children: "Import products" }), _jsxs(DialogContent, { dividers: true, children: [_jsxs(Typography, { color: "text.secondary", sx: { mb: 1.5 }, children: ["Upload a CSV or Excel (.xlsx) file with one row per product. Rows are matched by ", _jsx("b", { children: "id" }), " (from an export) or ", _jsx("b", { children: "sku" }), ": matching products are updated, others are added. Empty cells keep the current value. A ", _jsx("b", { children: "category" }), " the catalog doesn't have yet is added for you. For variants, add rows with ", _jsx("b", { children: "parent_sku" }), " set to the product's SKU; they replace that product's variants."] }), _jsxs(Stack, { direction: "row", spacing: 1, sx: { mb: 2 }, children: [_jsx(Button, { size: "small", startIcon: _jsx(DownloadRounded, {}), onClick: () => void template('xlsx'), children: "Excel template" }), _jsx(Button, { size: "small", startIcon: _jsx(DownloadRounded, {}), onClick: () => void template('csv'), children: "CSV template" })] }), _jsxs(Box, { role: "button", tabIndex: 0, "aria-label": "Choose a file to import", onClick: () => input.current?.click(), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            input.current?.click();
                        } }, onDragOver: (e) => e.preventDefault(), onDrop: (e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f)
                            void check(f); }, sx: { border: '2px dashed', borderColor: 'divider', borderRadius: 3, p: 2.5, textAlign: 'center', cursor: 'pointer', bgcolor: '#F8FAFC', '&:hover': { borderColor: 'primary.main' } }, children: [_jsx(UploadFileRounded, { color: "primary", sx: { fontSize: 32 } }), _jsx(Typography, { fontWeight: 700, children: file ? file.name : 'Drop a file here or click to choose' }), _jsx(Typography, { variant: "caption", color: "text.secondary", children: "CSV or .xlsx, up to 5 MB and 5,000 rows. Choosing a file only checks it." }), _jsx("input", { ref: input, type: "file", hidden: true, accept: ".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", onChange: (e) => { const f = e.target.files?.[0]; if (f)
                                    void check(f); e.target.value = ''; } })] }), busy && _jsx(LinearProgress, { sx: { mt: 2 } }), failure && _jsx(Alert, { severity: "error", sx: { mt: 2 }, children: failure }), report && (_jsxs(Box, { sx: { mt: 2 }, children: [_jsx(Alert, { severity: report.errorRows > 0 ? 'error' : changes === 0 ? 'info' : 'success', sx: { mb: 1.5 }, children: importHeadline(report) }), _jsxs(Stack, { direction: "row", spacing: 1, flexWrap: "wrap", useFlexGap: true, sx: { mb: 1.5 }, children: [_jsx(Chip, { size: "small", color: "success", label: `${report.created} new` }), _jsx(Chip, { size: "small", color: "info", label: `${report.updated} updated` }), _jsx(Chip, { size: "small", label: `${report.unchanged} unchanged` }), report.variantRows > 0 && _jsx(Chip, { size: "small", label: `${report.variantRows} variant rows` }), (report.newCategories?.length ?? 0) > 0 && _jsx(Chip, { size: "small", color: "secondary", label: `${report.newCategories.length} new categor${report.newCategories.length === 1 ? 'y' : 'ies'}` }), report.errorRows > 0 && _jsx(Chip, { size: "small", color: "error", label: `${report.errorRows} with problems` })] }), report.warnings.map((w) => _jsx(Alert, { severity: "warning", sx: { mb: 1, py: 0 }, children: w }, w)), (report.newCategories?.length ?? 0) > 0 && (_jsxs(Alert, { severity: "info", sx: { mb: 1, py: 0 }, children: [report.committed ? 'Added categories: ' : 'These categories will be added: ', report.newCategories.join(', ')] })), _jsx(TableContainer, { component: Paper, variant: "outlined", sx: { maxHeight: 340 }, children: _jsxs(Table, { size: "small", stickyHeader: true, "aria-label": "Rows in the file", children: [_jsx(TableHead, { children: _jsxs(TableRow, { children: [_jsx(TableCell, { children: "Line" }), _jsx(TableCell, { children: "SKU" }), _jsx(TableCell, { children: "Product" }), _jsx(TableCell, { children: "Result" }), _jsx(TableCell, { children: "Problem" })] }) }), _jsx(TableBody, { children: rows.slice(0, 300).map((row) => (_jsxs(TableRow, { children: [_jsx(TableCell, { children: row.line }), _jsxs(TableCell, { children: [row.sku || '—', row.parentSku && _jsxs(Typography, { variant: "caption", display: "block", color: "text.secondary", children: ["of ", row.parentSku] })] }), _jsx(TableCell, { children: row.name || '—' }), _jsx(TableCell, { children: _jsx(Chip, { size: "small", label: ACTION_LABELS[row.action]?.label ?? row.action, color: ACTION_LABELS[row.action]?.color ?? 'default' }) }), _jsx(TableCell, { sx: { color: 'error.main' }, children: row.errors.join(' ') })] }, `${row.line}-${row.sku}`))) })] }) }), rows.length > 300 && _jsxs(Typography, { variant: "caption", color: "text.secondary", children: ["Showing the first 300 of ", rows.length, " rows (problems first)."] })] }))] }), _jsxs(DialogActions, { sx: { px: 3, py: 2 }, children: [_jsx(Button, { onClick: onClose, disabled: busy, children: "Close" }), _jsx(Button, { variant: "contained", disabled: busy || !report || report.errorRows > 0 || changes === 0, onClick: () => void commit(), sx: { fontWeight: 800 }, children: busy && report ? 'Importing…' : `Import ${changes} product${changes === 1 ? '' : 's'}` })] })] }));
}
export function ProductCatalogManager({ api, canManage, canManageStock, currency = businessCurrency(), title = 'Products', subtitle }) {
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [status, setStatus] = useState('active');
    const [page, setPage] = useState(0);
    const [size, setSize] = useState(25);
    const [items, setItems] = useState([]);
    const [total, setTotal] = useState(0);
    const [stock, setStock] = useState({});
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [failure, setFailure] = useState('');
    const [editing, setEditing] = useState(null);
    const [editorOpen, setEditorOpen] = useState(false);
    const [confirm, setConfirm] = useState(null);
    const [notice, setNotice] = useState(null);
    // Bulk edit and import / export, when the screen's API offers them.
    const canBulk = canManage && typeof api.bulkUpdate === 'function';
    const [selected, setSelected] = useState(new Set());
    const [bulkAction, setBulkAction] = useState('');
    const [bulkValue, setBulkValue] = useState('');
    const [bulkCategory, setBulkCategory] = useState('');
    const [bulkConfirm, setBulkConfirm] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [exportMenu, setExportMenu] = useState(null);
    useEffect(() => { const t = window.setTimeout(() => { setDebounced(query.trim()); setPage(0); }, 300); return () => window.clearTimeout(t); }, [query]);
    const loadCategories = useCallback(() => { api.categories().then(setCategories).catch(() => setCategories([])); }, [api]);
    useEffect(() => { loadCategories(); }, [loadCategories]);
    const [categoriesOpen, setCategoriesOpen] = useState(false);
    // Business types: the client's setup decides each product's extra fields.
    const [settings, setSettings] = useState(null);
    const [allTypes, setAllTypes] = useState([]);
    const [setupOpen, setSetupOpen] = useState(false);
    const loadSettings = useCallback(() => {
        if (!api.catalogSettings)
            return;
        api.catalogSettings().then(setSettings).catch(() => setSettings(null));
    }, [api]);
    useEffect(() => { loadSettings(); }, [loadSettings]);
    const openSetup = () => {
        setSetupOpen(true);
        if (api.businessTypes && allTypes.length === 0)
            api.businessTypes().then(setAllTypes).catch(() => setAllTypes([]));
    };
    const typeName = (code) => settings?.types.find((t) => t.code === (code || settings.mainType))?.name ?? '';
    const mixedTypes = (settings?.types.length ?? 0) > 1;
    const load = useCallback(async () => {
        setLoading(true);
        setFailure('');
        try {
            const result = await api.list({ query: debounced, status, page, size });
            setItems(result.items);
            setTotal(result.total);
            if (result.items.length) {
                api.stock(result.items.map((p) => p.id)).then(setStock).catch(() => setStock({}));
            }
        }
        catch (cause) {
            setFailure(cause instanceof Error ? cause.message : 'Products could not be loaded.');
        }
        finally {
            setLoading(false);
        }
    }, [api, debounced, status, page, size]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => { setSelected(new Set()); }, [debounced, status, page, size]);
    const toggle = (id) => setSelected((current) => { const next = new Set(current); if (next.has(id))
        next.delete(id);
    else
        next.add(id); return next; });
    const pageIds = items.map((p) => p.id);
    const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
    const someOnPage = pageIds.some((id) => selected.has(id));
    const bulkSpec = BULK_ACTIONS.find((a) => a.value === bulkAction);
    const bulkIssue = bulkProblem(bulkAction, bulkValue, selected.size);
    const categoryName = categories.find((c) => String(c.id) === bulkCategory)?.name ?? '';
    const applyBulk = async () => {
        if (!api.bulkUpdate || !bulkAction)
            return;
        setBulkBusy(true);
        try {
            const result = await api.bulkUpdate(bulkChange([...selected], bulkAction, bulkValue, bulkCategory));
            setBulkConfirm(false);
            setSelected(new Set());
            setBulkValue('');
            setNotice(result.warning
                ? { text: result.warning, severity: 'warning' }
                : { text: `${result.updated} product${result.updated === 1 ? '' : 's'} updated${result.unchanged ? `, ${result.unchanged} already matched` : ''}.`, severity: 'success' });
            void load();
        }
        catch (cause) {
            setBulkConfirm(false);
            setNotice({ text: errorText(cause, 'The change was not applied.'), severity: 'error' });
        }
        finally {
            setBulkBusy(false);
        }
    };
    const exportAs = async (format) => {
        setExportMenu(null);
        if (!api.exportCatalog)
            return;
        try {
            saveFile(await api.exportCatalog(format, status));
        }
        catch (cause) {
            setNotice({ text: errorText(cause, 'The export failed.'), severity: 'error' });
        }
    };
    const money = (value) => formatAmount(value, currency);
    const openEditor = (product) => { setEditing(product); setEditorOpen(true); };
    const saved = (result, created) => {
        setEditorOpen(false);
        setNotice(result.warning
            ? { text: result.warning, severity: 'warning' }
            : { text: created ? `${result.product.name} added. It is now on the storefront and the till.` : `${result.product.name} saved.`, severity: 'success' });
        void load();
    };
    const archiveOrRestore = async (product) => {
        setConfirm(null);
        try {
            if (product.active)
                await api.archive(product.id);
            else
                await api.restore(product.id);
            setNotice({ text: product.active ? `${product.name} archived. It no longer shows on the storefront or the till.` : `${product.name} restored.`, severity: 'success' });
            void load();
        }
        catch (cause) {
            setNotice({ text: cause instanceof Error ? cause.message : 'That did not work.', severity: 'error' });
        }
    };
    const counts = useMemo(() => ({ shown: items.length }), [items]);
    return (_jsxs(Box, { children: [_jsxs(Stack, { direction: { xs: 'column', sm: 'row' }, justifyContent: "space-between", alignItems: { sm: 'center' }, gap: 2, sx: { mb: 2 }, children: [_jsxs(Box, { children: [_jsx(Typography, { variant: "h5", fontWeight: 850, children: title }), subtitle && _jsx(Typography, { color: "text.secondary", children: subtitle })] }), _jsxs(Stack, { direction: "row", spacing: 1, flexWrap: "wrap", useFlexGap: true, children: [api.saveCatalogSettings && api.businessTypes && (_jsx(Tooltip, { describeChild: true, title: settings ? `${typeName(settings.mainType)}${settings.extraTypes.length ? ` + ${settings.extraTypes.length} more` : ''}` : '', children: _jsx(Button, { variant: "outlined", startIcon: _jsx(StorefrontOutlined, {}), onClick: openSetup, children: "Business setup" }) })), api.createCategory && _jsx(Button, { variant: "outlined", startIcon: _jsx(CategoryOutlined, {}), onClick: () => setCategoriesOpen(true), children: "Categories" }), api.exportCatalog && _jsx(Button, { variant: "outlined", startIcon: _jsx(DownloadRounded, {}), onClick: (e) => setExportMenu(e.currentTarget), children: "Export" }), canManage && api.importCatalog && _jsx(Button, { variant: "outlined", startIcon: _jsx(UploadFileRounded, {}), onClick: () => setImportOpen(true), children: "Import" }), canManage && _jsx(Button, { variant: "contained", startIcon: _jsx(AddRounded, {}), onClick: () => openEditor(null), sx: { fontWeight: 800 }, children: "Add product" })] }), _jsxs(Menu, { anchorEl: exportMenu, open: !!exportMenu, onClose: () => setExportMenu(null), children: [_jsxs(MenuItem, { onClick: () => void exportAs('xlsx'), children: ["Excel (.xlsx) \u2014 ", STATUS_LABELS[status].toLowerCase(), " products"] }), _jsxs(MenuItem, { onClick: () => void exportAs('csv'), children: ["CSV \u2014 ", STATUS_LABELS[status].toLowerCase(), " products"] })] })] }), _jsx(Paper, { variant: "outlined", sx: { p: 1.5, mb: 2, borderRadius: 3 }, children: _jsxs(Stack, { direction: { xs: 'column', md: 'row' }, gap: 1.5, alignItems: { md: 'center' }, children: [_jsx(TextField, { size: "small", value: query, onChange: (e) => setQuery(e.target.value), placeholder: "Search by name or SKU", sx: { flexGrow: 1 }, InputProps: { startAdornment: _jsx(InputAdornment, { position: "start", children: _jsx(SearchRounded, { fontSize: "small" }) }) }, inputProps: { 'aria-label': 'Search products' } }), _jsx(ToggleButtonGroup, { size: "small", exclusive: true, value: status, onChange: (_, v) => { if (v) {
                                setStatus(v);
                                setPage(0);
                            } }, "aria-label": "Product status", children: Object.keys(STATUS_LABELS).map((key) => _jsx(ToggleButton, { value: key, sx: { px: 2 }, children: STATUS_LABELS[key] }, key)) }), _jsx(Tooltip, { title: "Refresh", children: _jsx(IconButton, { onClick: () => void load(), "aria-label": "Refresh products", children: _jsx(RefreshRounded, {}) }) })] }) }), canBulk && selected.size > 0 && (_jsx(Paper, { variant: "outlined", sx: { p: 1.5, mb: 2, borderRadius: 3, borderColor: 'primary.main', bgcolor: 'rgba(79,70,229,.04)' }, "aria-label": "Bulk edit", children: _jsxs(Stack, { direction: { xs: 'column', md: 'row' }, gap: 1.5, alignItems: { md: 'center' }, children: [_jsxs(Typography, { fontWeight: 800, sx: { minWidth: 110 }, children: [selected.size, " selected"] }), _jsx(TextField, { select: true, size: "small", label: "Change", value: bulkAction, onChange: (e) => { setBulkAction(e.target.value); setBulkValue(''); }, sx: { minWidth: 220 }, children: BULK_ACTIONS.filter((a) => !a.stock || canManageStock).map((a) => _jsx(MenuItem, { value: a.value, children: a.label }, a.value)) }), bulkSpec && ['money', 'percent', 'whole'].includes(bulkSpec.input) && (_jsx(TextField, { size: "small", label: bulkSpec.input === 'percent' ? 'Percent' : bulkSpec.input === 'whole' ? 'Number' : 'Amount', value: bulkValue, onChange: (e) => setBulkValue(e.target.value), inputMode: "decimal", sx: { width: 160 }, placeholder: bulkAction === 'PRICE_PERCENT' ? '10 or -5' : bulkAction === 'COST_SET' ? 'empty clears it' : '', InputProps: bulkSpec.input === 'money' ? { startAdornment: _jsx(InputAdornment, { position: "start", children: currency }) }
                                : bulkSpec.input === 'percent' ? { endAdornment: _jsx(InputAdornment, { position: "end", children: "%" }) } : undefined })), bulkSpec?.input === 'category' && (_jsxs(TextField, { select: true, size: "small", label: "Category", value: bulkCategory, onChange: (e) => setBulkCategory(e.target.value), sx: { minWidth: 200 }, SelectProps: { displayEmpty: true }, InputLabelProps: { shrink: true }, children: [_jsx(MenuItem, { value: "", children: "Uncategorized" }), categories.filter((c) => c.active !== false).map((c) => _jsx(MenuItem, { value: String(c.id), children: c.name }, c.id))] })), _jsxs(Stack, { direction: "row", spacing: 1, children: [_jsx(Button, { variant: "contained", disabled: !!bulkIssue, onClick: () => setBulkConfirm(true), children: "Apply" }), _jsx(Button, { onClick: () => setSelected(new Set()), children: "Clear selection" })] }), bulkAction && bulkIssue && bulkIssue !== 'Choose what to change.' && _jsx(Typography, { variant: "caption", color: "error", children: bulkIssue })] }) })), loading && items.length === 0 && _jsx(LoadingState, { layout: "table", rows: 6, label: "Loading products" }), failure && _jsx(ErrorState, { message: failure, onRetry: () => void load() }), !loading && !failure && items.length === 0 && (_jsx(Paper, { variant: "outlined", sx: { borderRadius: 3 }, children: _jsx(EmptyState, { title: debounced ? `No products match "${debounced}"` : status === 'archived' ? 'No archived products' : 'No products yet', hint: canManage && !debounced && status !== 'archived' ? 'Add your first product with a photo and price; it appears on the storefront and the till.' : undefined, action: canManage && !debounced && status !== 'archived' ? { label: 'Add product', onClick: () => openEditor(null) } : undefined }) })), items.length > 0 && !failure && (_jsxs(TableContainer, { component: Paper, variant: "outlined", sx: { borderRadius: 3 }, children: [_jsxs(Table, { size: "small", "aria-label": "Products", children: [_jsx(TableHead, { children: _jsxs(TableRow, { children: [canBulk && (_jsx(TableCell, { padding: "checkbox", children: _jsx(Checkbox, { size: "small", checked: allOnPage, indeterminate: someOnPage && !allOnPage, inputProps: { 'aria-label': 'Select all products on this page' }, onChange: () => setSelected((current) => { const next = new Set(current); pageIds.forEach((id) => (allOnPage ? next.delete(id) : next.add(id))); return next; }) }) })), _jsx(TableCell, { children: "Product" }), _jsx(TableCell, { sx: { display: { xs: 'none', md: 'table-cell' } }, children: "Category" }), _jsx(TableCell, { align: "right", children: "Price" }), _jsx(TableCell, { align: "right", children: "Stock" }), _jsx(TableCell, { children: "Status" }), _jsx(TableCell, { align: "right", children: "Actions" })] }) }), _jsx(TableBody, { children: items.map((product) => {
                                    const onHand = stock[product.id];
                                    const tone = stockTone(onHand, product.reorderThreshold);
                                    return (_jsxs(TableRow, { hover: true, sx: { cursor: canManage ? 'pointer' : 'default', opacity: product.active ? 1 : 0.65 }, onClick: () => canManage && openEditor(product), selected: selected.has(product.id), children: [canBulk && (_jsx(TableCell, { padding: "checkbox", onClick: (e) => e.stopPropagation(), children: _jsx(Checkbox, { size: "small", checked: selected.has(product.id), onChange: () => toggle(product.id), inputProps: { 'aria-label': `Select ${product.name}` } }) })), _jsx(TableCell, { children: _jsxs(Stack, { direction: "row", spacing: 1.5, alignItems: "center", children: [_jsx(Box, { sx: { width: 52, height: 52, flexShrink: 0, borderRadius: 2, overflow: 'hidden', bgcolor: '#F1F5F9', display: 'grid', placeItems: 'center',
                                                                border: '1px solid', borderColor: 'divider' }, children: product.imageUrl
                                                                ? _jsx(Box, { component: "img", src: product.imageUrl, alt: "", loading: "lazy", sx: { width: 52, height: 52, objectFit: 'cover', display: 'block' } })
                                                                : _jsx(ImageOutlined, { sx: { color: '#94A3B8' } }) }), _jsxs(Box, { sx: { minWidth: 0 }, children: [_jsxs(Stack, { direction: "row", spacing: 0.75, alignItems: "center", sx: { minWidth: 0 }, children: [foodMark(product.attributes) && (_jsx(Box, { "aria-label": String(product.attributes?.food_type), title: String(product.attributes?.food_type), sx: { width: 13, height: 13, flexShrink: 0,
                                                                                border: '2px solid', borderColor: FOOD_MARK_COLORS[foodMark(product.attributes)], borderRadius: 0.4, display: 'grid', placeItems: 'center' }, children: _jsx(Box, { sx: { width: 5, height: 5, borderRadius: '50%', bgcolor: FOOD_MARK_COLORS[foodMark(product.attributes)] } }) })), _jsx(Typography, { fontWeight: 750, noWrap: true, title: product.name, children: product.name })] }), _jsxs(Typography, { variant: "caption", color: "text.secondary", children: [product.sku || `#${product.id}`, mixedTypes && typeName(product.productType) ? ` · ${typeName(product.productType)}` : '', product.saleUnit && product.saleUnit !== 'piece' ? ` · per ${product.saleUnit}` : ''] })] })] }) }), _jsx(TableCell, { sx: { display: { xs: 'none', md: 'table-cell' } }, children: product.category?.name ?? _jsx(Typography, { variant: "body2", color: "text.secondary", children: "Uncategorized" }) }), _jsxs(TableCell, { align: "right", children: [_jsx(Typography, { fontWeight: 700, children: money(product.price) }), product.costPrice !== null && product.costPrice !== undefined && _jsxs(Typography, { variant: "caption", color: "text.secondary", children: ["cost ", money(product.costPrice)] })] }), _jsx(TableCell, { align: "right", children: tone === 'unknown' ? _jsx(Typography, { variant: "body2", color: "text.secondary", children: "\u2014" }) : (_jsx(Chip, { size: "small", label: tone === 'out' ? 'Out of stock' : `${onHand} on hand`, color: tone === 'out' ? 'error' : tone === 'low' ? 'warning' : 'default', variant: tone === 'ok' ? 'outlined' : 'filled' })) }), _jsx(TableCell, { children: _jsx(Chip, { size: "small", label: product.active ? 'Active' : 'Archived', color: product.active ? 'success' : 'default' }) }), _jsx(TableCell, { align: "right", onClick: (e) => e.stopPropagation(), children: canManage && (_jsxs(Stack, { direction: "row", justifyContent: "flex-end", spacing: 0.5, children: [_jsx(Tooltip, { title: "Edit", children: _jsx(IconButton, { size: "small", "aria-label": `Edit ${product.name}`, onClick: () => openEditor(product), children: _jsx(EditOutlined, { fontSize: "small" }) }) }), product.active
                                                            ? _jsx(Tooltip, { title: "Archive", children: _jsx(IconButton, { size: "small", color: "warning", "aria-label": `Archive ${product.name}`, onClick: () => setConfirm(product), children: _jsx(ArchiveOutlined, { fontSize: "small" }) }) })
                                                            : _jsx(Tooltip, { title: "Restore", children: _jsx(IconButton, { size: "small", color: "success", "aria-label": `Restore ${product.name}`, onClick: () => void archiveOrRestore(product), children: _jsx(RestoreRounded, { fontSize: "small" }) }) })] })) })] }, product.id));
                                }) })] }), _jsx(TablePagination, { component: "div", count: total, page: page, rowsPerPage: size, rowsPerPageOptions: [10, 25, 50, 100], onPageChange: (_, next) => setPage(next), onRowsPerPageChange: (e) => { setSize(parseInt(e.target.value, 10)); setPage(0); }, labelDisplayedRows: ({ from, to, count }) => `${from}–${to} of ${count}` })] })), counts.shown > 0 && !canManage && _jsx(Alert, { severity: "info", sx: { mt: 2 }, children: "Your role can view products but not change them." }), _jsx(ProductEditorDialog, { open: editorOpen, product: editing, api: api, categories: categories, canManageStock: canManageStock, onHand: editing ? stock[editing.id] : undefined, currency: currency, settings: settings, onClose: () => setEditorOpen(false), onSaved: saved }), api.saveCatalogSettings && (_jsx(BusinessSetupDialog, { open: setupOpen, canManage: canManage, settings: settings, allTypes: allTypes, onSave: (body) => api.saveCatalogSettings(body), onClose: (updated) => { setSetupOpen(false); if (updated) {
                    setSettings(updated);
                    setNotice({ text: 'Business setup saved. New products use the main type.', severity: 'success' });
                    void load();
                } } })), api.createCategory && (_jsx(CategoryManagerDialog, { api: api, open: categoriesOpen, canManage: canManage, onClose: (changed) => { setCategoriesOpen(false); if (changed) {
                    loadCategories();
                    void load();
                } } })), api.importCatalog && (_jsx(CatalogImportDialog, { api: api, open: importOpen, onClose: () => setImportOpen(false), onImported: (report) => { setImportOpen(false); setNotice({ text: importHeadline(report), severity: report.warnings.length ? 'warning' : 'success' }); if (report.newCategories?.length)
                    loadCategories(); void load(); } })), _jsxs(Dialog, { open: bulkConfirm, onClose: bulkBusy ? undefined : () => setBulkConfirm(false), maxWidth: "xs", fullWidth: true, children: [_jsxs(DialogTitle, { sx: { fontWeight: 800 }, children: ["Apply to ", selected.size, " product", selected.size === 1 ? '' : 's', "?"] }), _jsxs(DialogContent, { children: [_jsx(Typography, { children: bulkAction ? bulkSummary(bulkAction, bulkValue, selected.size, categoryName, currency) : '' }), _jsx(Typography, { variant: "body2", color: "text.secondary", sx: { mt: 1 }, children: "All of them change, or none do if one cannot. Each change is recorded in the product's history." })] }), _jsxs(DialogActions, { children: [_jsx(Button, { onClick: () => setBulkConfirm(false), disabled: bulkBusy, children: "Cancel" }), _jsx(Button, { variant: "contained", color: bulkAction === 'ARCHIVE' ? 'warning' : 'primary', disabled: bulkBusy, onClick: () => void applyBulk(), children: bulkBusy ? 'Applying…' : 'Apply' })] })] }), _jsxs(Dialog, { open: !!confirm, onClose: () => setConfirm(null), maxWidth: "xs", fullWidth: true, children: [_jsxs(DialogTitle, { sx: { fontWeight: 800 }, children: ["Archive ", confirm?.name, "?"] }), _jsx(DialogContent, { children: _jsx(Typography, { color: "text.secondary", children: "It disappears from the storefront and the till. Past orders and receipts keep it, and you can restore it at any time." }) }), _jsxs(DialogActions, { children: [_jsx(Button, { onClick: () => setConfirm(null), children: "Keep it" }), _jsx(Button, { color: "warning", variant: "contained", onClick: () => confirm && void archiveOrRestore(confirm), children: "Archive" })] })] }), _jsx(Snackbar, { open: !!notice, autoHideDuration: notice?.severity === 'warning' ? 8000 : 4000, onClose: () => setNotice(null), anchorOrigin: { vertical: 'bottom', horizontal: 'center' }, children: notice ? _jsx(Alert, { severity: notice.severity, onClose: () => setNotice(null), variant: "filled", sx: { width: '100%' }, children: notice.text }) : _jsx("span", {}) })] }));
}
