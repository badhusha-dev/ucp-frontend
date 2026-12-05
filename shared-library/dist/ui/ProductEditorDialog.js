import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
// Add / edit a product: photos (upload, reorder, choose the main one), details, price and stock, and the fields of the
// product's business type (veg / non-veg for a restaurant, fabric and fit for clothing, brand and warranty for electronics ...).
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, } from '@mui/material';
import { AddPhotoAlternateOutlined, AddRounded, ChevronLeftRounded, ChevronRightRounded, CloseRounded, DeleteOutlineRounded, StarRounded, TuneRounded, } from '@mui/icons-material';
import { MAX_PRODUCT_IMAGES, addCombinations, emptyProductForm, emptyVariantRow, formFromProduct, imageFileProblem, marginPercent, moveImage, optionList, productRequest, selectableCategories, validateProductForm, validateVariantRows, variantLabel, variantRequests, variantRowsFrom, variantStockTotal, } from './productCatalog';
import { FOOD_MARK_COLORS, attributeForm, fieldSpan, findType, foodMark, gstHint, usableTypes, validateAttributes, variantPresets, withDerivedFields, } from './businessTypes';
function message(cause, fallback) {
    return cause instanceof Error && cause.message ? cause.message : fallback;
}
/** One field of the product's business type, as the right kind of input. */
function TypeFieldInput({ field, value, error, onChange }) {
    const helper = error ?? field.hint ?? (field.required ? 'Required' : ' ');
    const text = Array.isArray(value) ? '' : value ?? '';
    if (field.kind === 'MULTI_CHOICE') {
        const chosen = Array.isArray(value) ? value : [];
        return (_jsxs(Box, { children: [_jsxs(Typography, { variant: "body2", fontWeight: 700, sx: { mb: 0.75 }, children: [field.label, field.required ? ' *' : ''] }), _jsx(Stack, { direction: "row", flexWrap: "wrap", useFlexGap: true, gap: 0.75, role: "group", "aria-label": field.label, children: field.options.map((option) => {
                        const on = chosen.includes(option);
                        return _jsx(Chip, { label: option, size: "small", color: on ? 'primary' : 'default', variant: on ? 'filled' : 'outlined', "aria-pressed": on, onClick: () => onChange(on ? chosen.filter((c) => c !== option) : [...chosen, option]) }, option);
                    }) }), _jsx(Typography, { variant: "caption", color: error ? 'error' : 'text.secondary', children: error ?? field.hint ?? '' })] }));
    }
    if (field.kind === 'CHOICE' || field.kind === 'YES_NO') {
        const options = field.kind === 'YES_NO' ? [['yes', 'Yes'], ['no', 'No']] : field.options.map((o) => [o, o]);
        return (_jsxs(TextField, { select: true, size: "small", fullWidth: true, label: field.label, required: field.required, value: text, onChange: (e) => onChange(e.target.value), error: !!error, helperText: helper, SelectProps: { displayEmpty: true }, InputLabelProps: { shrink: true }, children: [_jsx(MenuItem, { value: "", children: _jsx("em", { children: field.required ? 'Choose…' : 'Not set' }) }), options.map(([v, label]) => _jsx(MenuItem, { value: v, children: label }, v))] }));
    }
    const numeric = field.kind === 'NUMBER' || field.kind === 'WHOLE';
    return (_jsx(TextField, { size: "small", fullWidth: true, label: field.label, required: field.required, value: text, onChange: (e) => onChange(e.target.value), error: !!error, helperText: helper, multiline: field.kind === 'LONG_TEXT', minRows: field.kind === 'LONG_TEXT' ? 2 : undefined, type: field.kind === 'DATE' ? 'date' : 'text', inputMode: numeric ? 'decimal' : undefined, InputLabelProps: field.kind === 'DATE' ? { shrink: true } : undefined, InputProps: field.unit ? { endAdornment: _jsx(InputAdornment, { position: "end", children: field.unit }) } : undefined }));
}
export function ProductEditorDialog({ open, product, api, categories, canManageStock, onHand, currency, settings = null, onClose, onSaved }) {
    const [form, setForm] = useState(emptyProductForm());
    const [loadedStock, setLoadedStock] = useState('');
    const [errors, setErrors] = useState({});
    const [failure, setFailure] = useState('');
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(0);
    const [uploadProblems, setUploadProblems] = useState([]);
    const [dragging, setDragging] = useState(false);
    const fileInput = useRef(null);
    // Variants (size / colour options), offered when the screen's API supports them.
    const variantsSupported = typeof api.variants === 'function';
    const [rows, setRows] = useState([]);
    const [variantsLoaded, setVariantsLoaded] = useState(false);
    const [variantErrors, setVariantErrors] = useState({});
    const [colors, setColors] = useState('');
    const [sizes, setSizes] = useState('');
    const [showOptions, setShowOptions] = useState(false);
    const [attributeErrors, setAttributeErrors] = useState({});
    useEffect(() => {
        if (!open)
            return;
        setErrors({});
        setFailure('');
        setUploadProblems([]);
        setRows([]);
        setVariantErrors({});
        setColors('');
        setSizes('');
        setShowOptions(false);
        setAttributeErrors({});
        setVariantsLoaded(!product);
        if (!product) {
            setForm(emptyProductForm());
            setLoadedStock('');
            return;
        }
        let active = true;
        const stockText = onHand === undefined ? '' : String(onHand);
        setForm(formFromProduct(product, [], onHand));
        setLoadedStock(stockText);
        setLoading(true);
        api.images(product.id)
            .then((images) => { if (active)
            setForm((current) => ({ ...current, images })); })
            .catch((cause) => { if (active)
            setFailure(message(cause, 'The photos could not be loaded.')); })
            .finally(() => { if (active)
            setLoading(false); });
        if (api.variants) {
            api.variants(product.id)
                .then((list) => { if (active) {
                setRows(variantRowsFrom(list));
                setVariantsLoaded(true);
            } })
                .catch((cause) => { if (active)
                setFailure(message(cause, 'The variants could not be loaded; saving keeps them as they are.')); });
        }
        return () => { active = false; };
    }, [open, product, api, onHand]);
    // The business type: the product's own, or the client's main type for a new product (settings may arrive after opening).
    useEffect(() => {
        if (!open || !settings)
            return;
        setForm((current) => {
            if (current.productType)
                return current;
            const code = product?.productType || settings.mainType;
            const type = findType(settings, code);
            return { ...current, productType: code, saleUnit: current.saleUnit || type?.defaultUnit || '',
                attributes: product ? attributeForm(product.attributes) : current.attributes };
        });
    }, [open, settings, product]);
    const type = findType(settings, form.productType);
    const types = usableTypes(settings, product?.productType);
    const presets = variantPresets(type);
    const setAttribute = (key, value) => {
        setForm((current) => ({ ...current, attributes: withDerivedFields(type, { ...current.attributes, [key]: value }) }));
        setAttributeErrors((current) => { if (!current[key])
            return current; const next = { ...current }; delete next[key]; return next; });
    };
    const changeType = (code) => {
        const next = findType(settings, code);
        // Keep a unit the person picked if the new type sells in it; otherwise (or if it was the old type's default) use the new default.
        setForm((current) => {
            const before = findType(settings, current.productType);
            const keep = next && current.saleUnit && next.units.includes(current.saleUnit) && current.saleUnit !== before?.defaultUnit;
            return { ...current, productType: code, saleUnit: keep ? current.saleUnit : next?.defaultUnit ?? '' };
        });
        setAttributeErrors({});
    };
    const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
    const addFiles = async (files) => {
        const list = Array.from(files);
        const room = MAX_PRODUCT_IMAGES - form.images.length;
        const problems = [];
        if (list.length > room)
            problems.push(`A product can have ${MAX_PRODUCT_IMAGES} photos; ${list.length - Math.max(room, 0)} were not added.`);
        const accepted = list.slice(0, Math.max(room, 0)).filter((file) => {
            const problem = imageFileProblem(file);
            if (problem)
                problems.push(problem);
            return !problem;
        });
        setUploadProblems(problems);
        for (const file of accepted) {
            setUploading((n) => n + 1);
            try {
                const image = await api.uploadImage(file);
                setForm((current) => ({ ...current, images: [...current.images, image].slice(0, MAX_PRODUCT_IMAGES) }));
            }
            catch (cause) {
                setUploadProblems((current) => [...current, `${file.name}: ${message(cause, 'upload failed')}`]);
            }
            finally {
                setUploading((n) => n - 1);
            }
        }
    };
    const setRow = (key, field, value) => setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));
    const save = async () => {
        const found = validateProductForm(form, { stock: canManageStock && rows.length === 0 });
        setErrors(found);
        const foundVariants = validateVariantRows(rows, { stock: canManageStock, productSku: form.sku });
        setVariantErrors(foundVariants);
        const foundAttributes = validateAttributes(type, form.attributes);
        setAttributeErrors(foundAttributes);
        if (Object.keys(found).length > 0 || Object.keys(foundVariants).length > 0 || Object.keys(foundAttributes).length > 0) {
            if (Object.keys(foundVariants).length > 0)
                setFailure('Check the variants marked below.');
            else if (Object.keys(foundAttributes).length > 0)
                setFailure(`Check the ${type?.name ?? 'product'} details marked below.`);
            return;
        }
        setSaving(true);
        setFailure('');
        try {
            const body = productRequest(form, { stock: canManageStock, loadedStock: product ? loadedStock : undefined, type });
            if (variantsSupported && variantsLoaded) {
                body.variants = variantRequests(rows, { stock: canManageStock });
                if (rows.length > 0)
                    delete body.stockOnHand; // with variants, the product's stock is their total
            }
            const result = product ? await api.update(product.id, body) : await api.create(body);
            onSaved(result, !product);
        }
        catch (cause) {
            setFailure(message(cause, 'The product could not be saved.'));
        }
        finally {
            setSaving(false);
        }
    };
    const margin = marginPercent(form.price, form.costPrice);
    const variantTotal = variantStockTotal(rows);
    const busy = saving || uploading > 0;
    return (_jsxs(Dialog, { open: open, onClose: busy ? undefined : onClose, fullWidth: true, maxWidth: "md", "aria-labelledby": "product-editor-title", children: [_jsxs(DialogTitle, { id: "product-editor-title", sx: { pr: 7, fontWeight: 800 }, children: [product ? `Edit ${product.name}` : 'Add product', _jsx(IconButton, { "aria-label": "Close", onClick: onClose, disabled: busy, sx: { position: 'absolute', right: 12, top: 12 }, children: _jsx(CloseRounded, {}) })] }), _jsxs(DialogContent, { dividers: true, children: [_jsxs(Box, { sx: { display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '320px 1fr' } }, children: [_jsxs(Box, { children: [_jsx(Typography, { fontWeight: 800, sx: { mb: 0.5 }, children: "Photos" }), _jsxs(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mb: 1.5 }, children: ["Up to ", MAX_PRODUCT_IMAGES, " PNG, JPEG or GIF images, 5 MB each. The first is the main photo on the storefront and the till."] }), _jsxs(Box, { role: "button", tabIndex: 0, "aria-label": "Add photos", onClick: () => fileInput.current?.click(), onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            fileInput.current?.click();
                                        } }, onDragOver: (e) => { e.preventDefault(); setDragging(true); }, onDragLeave: () => setDragging(false), onDrop: (e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files?.length)
                                            void addFiles(e.dataTransfer.files); }, sx: { border: '2px dashed', borderColor: dragging ? 'primary.main' : 'divider', bgcolor: dragging ? 'rgba(79,70,229,.06)' : '#F8FAFC',
                                            borderRadius: 3, p: 2.5, textAlign: 'center', cursor: 'pointer', transition: 'all .15s', '&:hover': { borderColor: 'primary.main' },
                                            opacity: form.images.length >= MAX_PRODUCT_IMAGES ? 0.5 : 1 }, children: [_jsx(AddPhotoAlternateOutlined, { color: "primary", sx: { fontSize: 34 } }), _jsx(Typography, { fontWeight: 700, children: "Drop photos here or click to choose" }), _jsxs(Typography, { variant: "caption", color: "text.secondary", children: [form.images.length, " of ", MAX_PRODUCT_IMAGES, " added"] }), _jsx("input", { ref: fileInput, type: "file", hidden: true, multiple: true, accept: "image/png,image/jpeg,image/gif", onChange: (e) => { if (e.target.files?.length)
                                                    void addFiles(e.target.files); e.target.value = ''; } })] }), uploadProblems.map((problem) => _jsx(Alert, { severity: "warning", sx: { mt: 1, py: 0 }, children: problem }, problem)), _jsxs(Box, { sx: { mt: 1.5, display: 'grid', gap: 1, gridTemplateColumns: 'repeat(3, 1fr)' }, children: [form.images.map((image, index) => (_jsxs(Box, { sx: { position: 'relative', borderRadius: 2, overflow: 'hidden', border: '2px solid', aspectRatio: '1',
                                                    borderColor: index === 0 ? 'primary.main' : 'divider', bgcolor: '#fff' }, children: [_jsx(Box, { component: "img", src: image.url, alt: `Photo ${index + 1}`, sx: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } }), index === 0 && (_jsx(Box, { sx: { position: 'absolute', top: 4, left: 4, px: 0.75, borderRadius: 1, bgcolor: 'primary.main', color: '#fff', fontSize: 11, fontWeight: 800 }, children: "Main" })), _jsxs(Stack, { direction: "row", justifyContent: "space-between", sx: { position: 'absolute', left: 0, right: 0, bottom: 0, bgcolor: 'rgba(15,23,42,.62)' }, children: [_jsx(Tooltip, { title: "Move left", children: _jsx("span", { children: _jsx(IconButton, { size: "small", sx: { color: '#fff' }, disabled: index === 0, "aria-label": "Move photo left", onClick: () => setForm((c) => ({ ...c, images: moveImage(c.images, index, index - 1) })), children: _jsx(ChevronLeftRounded, { fontSize: "small" }) }) }) }), index !== 0 && (_jsx(Tooltip, { title: "Make main photo", children: _jsx(IconButton, { size: "small", sx: { color: '#FDE68A' }, "aria-label": "Make main photo", onClick: () => setForm((c) => ({ ...c, images: moveImage(c.images, index, 0) })), children: _jsx(StarRounded, { fontSize: "small" }) }) })), _jsx(Tooltip, { title: "Remove", children: _jsx(IconButton, { size: "small", sx: { color: '#FCA5A5' }, "aria-label": "Remove photo", onClick: () => setForm((c) => ({ ...c, images: c.images.filter((i) => i.id !== image.id) })), children: _jsx(DeleteOutlineRounded, { fontSize: "small" }) }) }), _jsx(Tooltip, { title: "Move right", children: _jsx("span", { children: _jsx(IconButton, { size: "small", sx: { color: '#fff' }, disabled: index === form.images.length - 1, "aria-label": "Move photo right", onClick: () => setForm((c) => ({ ...c, images: moveImage(c.images, index, index + 1) })), children: _jsx(ChevronRightRounded, { fontSize: "small" }) }) }) })] })] }, image.id))), Array.from({ length: uploading }).map((_, i) => (_jsx(Box, { sx: { aspectRatio: '1', borderRadius: 2, border: '1px dashed', borderColor: 'divider', display: 'grid', placeItems: 'center' }, children: _jsx(CircularProgress, { size: 22 }) }, `up-${i}`)))] }), loading && _jsx(Typography, { variant: "caption", color: "text.secondary", children: "Loading photos\u2026" }), form.images.length === 0 && (_jsx(TextField, { fullWidth: true, size: "small", sx: { mt: 1.5 }, label: "Or an image link (optional)", value: form.imageUrl, onChange: set('imageUrl'), error: !!errors.imageUrl, helperText: errors.imageUrl ?? ' ', placeholder: "https://\u2026" }))] }), _jsxs(Stack, { spacing: 2, children: [_jsx(TextField, { label: "Product name", required: true, autoFocus: true, value: form.name, onChange: set('name'), error: !!errors.name, helperText: errors.name }), _jsxs(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }, children: [_jsx(TextField, { label: "SKU / barcode", value: form.sku, onChange: set('sku'), error: !!errors.sku, helperText: errors.sku ?? 'Scanned at the till; must be unique', inputProps: { maxLength: 64 } }), _jsxs(TextField, { select: true, label: "Category", value: form.categoryId, onChange: set('categoryId'), SelectProps: { displayEmpty: true }, InputLabelProps: { shrink: true }, children: [_jsx(MenuItem, { value: "", children: "Uncategorized" }), selectableCategories(categories, product?.category?.id).map((category) => (_jsxs(MenuItem, { value: String(category.id), children: [category.name, category.active === false ? ' (hidden)' : ''] }, category.id)))] })] }), _jsx(TextField, { label: "Description", multiline: true, minRows: 3, value: form.description, onChange: set('description'), error: !!errors.description, helperText: errors.description ?? 'Shown on the product page of the storefront' }), _jsxs(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }, children: [_jsx(TextField, { label: "Selling price", required: true, value: form.price, onChange: set('price'), inputMode: "decimal", error: !!errors.price, helperText: errors.price ?? 'Before tax', InputProps: { startAdornment: _jsx(InputAdornment, { position: "start", children: currency }) } }), _jsx(TextField, { label: "Cost price", value: form.costPrice, onChange: set('costPrice'), inputMode: "decimal", error: !!errors.costPrice, helperText: errors.costPrice ?? (margin === null ? 'Optional, for margin reports' : `Margin ${margin}%`), InputProps: { startAdornment: _jsx(InputAdornment, { position: "start", children: currency }) } })] }), _jsxs(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }, children: [_jsx(TextField, { label: product ? 'Stock on hand' : 'Opening stock', value: rows.length > 0 ? String(variantTotal) : form.stockOnHand, onChange: set('stockOnHand'), inputMode: "numeric", disabled: !canManageStock || rows.length > 0, error: !!errors.stockOnHand, helperText: errors.stockOnHand ?? (rows.length > 0 ? (product && onHand !== undefined && onHand !== variantTotal && variantsLoaded
                                                    ? `Stock has ${onHand} on hand; the variants add up to ${variantTotal}. Saving changed variant counts sets it to their total.` : 'Total of the variants below') : !canManageStock ? 'Your role cannot change stock' : product ? 'Changing it records a stock adjustment' : 'Units you have now (optional)') }), _jsx(TextField, { label: "Low-stock alert at", value: form.reorderThreshold, onChange: set('reorderThreshold'), inputMode: "numeric", error: !!errors.reorderThreshold, helperText: errors.reorderThreshold ?? 'Flag the product when stock falls to this' })] }), failure && _jsx(Alert, { severity: "error", children: failure })] })] }), type && (_jsxs(Box, { sx: { mt: 3 }, "aria-label": "Business type details", children: [_jsx(Divider, { sx: { mb: 2 } }), _jsxs(Stack, { direction: { xs: 'column', sm: 'row' }, justifyContent: "space-between", alignItems: { sm: 'flex-start' }, gap: 1.5, sx: { mb: 2 }, children: [_jsxs(Box, { sx: { minWidth: 0 }, children: [_jsxs(Stack, { direction: "row", spacing: 1, alignItems: "center", children: [_jsxs(Typography, { fontWeight: 800, children: [type.name, " details"] }), foodMark(form.attributes) && (_jsx(Box, { "aria-label": `${String(form.attributes.food_type)} mark`, title: String(form.attributes.food_type), sx: { width: 16, height: 16, border: '2px solid', borderColor: FOOD_MARK_COLORS[foodMark(form.attributes)], borderRadius: 0.5, display: 'grid', placeItems: 'center' }, children: _jsx(Box, { sx: { width: 7, height: 7, borderRadius: '50%', bgcolor: FOOD_MARK_COLORS[foodMark(form.attributes)] } }) }))] }), _jsx(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block' }, children: type.description }), gstHint(type) && _jsx(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mt: 0.5 }, children: gstHint(type) })] }), _jsxs(Stack, { direction: "row", spacing: 1.5, sx: { flexShrink: 0 }, children: [types.length > 1 && (_jsx(TextField, { select: true, size: "small", label: "Product type", value: form.productType, onChange: (e) => changeType(e.target.value), sx: { minWidth: 200 }, children: types.map((t) => _jsx(MenuItem, { value: t.code, children: t.name }, t.code)) })), _jsx(TextField, { select: true, size: "small", label: "Sold per", value: form.saleUnit || type.defaultUnit, onChange: set('saleUnit'), sx: { minWidth: 110 }, children: type.units.map((u) => _jsx(MenuItem, { value: u, children: u }, u)) })] })] }), type.fields.length === 0
                                ? _jsx(Typography, { variant: "body2", color: "text.secondary", children: "This type has no extra fields." })
                                : (_jsx(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }, children: type.fields.map((field) => (_jsx(Box, { sx: { gridColumn: { sm: fieldSpan(field) === 2 ? '1 / -1' : 'auto' } }, children: _jsx(TypeFieldInput, { field: field, value: form.attributes[field.key], error: attributeErrors[field.key], onChange: (v) => setAttribute(field.key, v) }) }, field.key))) })), (type.fields.some((f) => f.pos) || type.serialTracking || type.prescriptionCheck) && (_jsxs(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mt: 1 }, children: [[type.fields.some((f) => f.pos) ? `The till shows ${type.fields.filter((f) => f.pos).map((f) => f.label).join(', ')}` : '',
                                        type.serialTracking ? (form.attributes.track_serial === 'yes' ? `the till asks for the ${type.code === 'MOBILES' ? 'IMEI' : 'serial number'} of each unit sold` : '') : '',
                                        type.prescriptionCheck && form.attributes.prescription_required === 'yes' ? 'the till asks for the prescription before selling' : '']
                                        .filter(Boolean).join('; '), type.fields.some((f) => !f.storefront) ? `. Not shown to shoppers: ${type.fields.filter((f) => !f.storefront).map((f) => f.label).join(', ')}.` : '.'] }))] })), variantsSupported && (_jsxs(Box, { sx: { mt: 3 }, children: [_jsx(Divider, { sx: { mb: 2 } }), _jsxs(Stack, { direction: { xs: 'column', sm: 'row' }, justifyContent: "space-between", alignItems: { sm: 'center' }, gap: 1, sx: { mb: 1.5 }, children: [_jsxs(Box, { children: [_jsx(Typography, { fontWeight: 800, children: "Variants" }), _jsxs(Typography, { variant: "caption", color: "text.secondary", children: ["Sizes, colours or other options, each with its own SKU, price and stock. ", rows.length > 0 ? `${rows.length} variant${rows.length === 1 ? '' : 's'}, ${variantTotal} in stock.` : 'Leave empty for a product without options.'] })] }), _jsxs(Stack, { direction: "row", spacing: 1, children: [_jsx(Button, { size: "small", startIcon: _jsx(TuneRounded, {}), disabled: !variantsLoaded, onClick: () => { if (!showOptions && !colors && !sizes) {
                                                    setColors(presets.colors);
                                                    setSizes(presets.sizes);
                                                } setShowOptions((v) => !v); }, children: "Add options" }), _jsx(Button, { size: "small", startIcon: _jsx(AddRounded, {}), disabled: !variantsLoaded, onClick: () => setRows((current) => [...current, emptyVariantRow(form.price)]), children: "Add variant" })] })] }), !variantsLoaded && product && _jsx(Typography, { variant: "caption", color: "text.secondary", children: "Loading variants\u2026" }), showOptions && (_jsxs(Box, { sx: { display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr auto' }, alignItems: 'start', mb: 2, p: 1.5, borderRadius: 2, bgcolor: '#F8FAFC' }, children: [_jsx(TextField, { size: "small", label: `${presets.colorLabel} options`, placeholder: "Black, White, Navy", value: colors, onChange: (e) => setColors(e.target.value), helperText: "Separate with commas" }), _jsx(TextField, { size: "small", label: `${presets.sizeLabel} options`, placeholder: "S, M, L, XL", value: sizes, onChange: (e) => setSizes(e.target.value), helperText: "Separate with commas" }), _jsxs(Button, { variant: "outlined", sx: { mt: 0.25 }, disabled: optionList(colors).length + optionList(sizes).length === 0, onClick: () => { setRows((current) => addCombinations(current, optionList(colors), optionList(sizes), form.sku || form.name, form.price)); setShowOptions(false); }, children: ["Create ", Math.max(optionList(colors).length, 1) * Math.max(optionList(sizes).length, 1), " variant", Math.max(optionList(colors).length, 1) * Math.max(optionList(sizes).length, 1) === 1 ? '' : 's'] })] })), variantErrors[''] && _jsx(Alert, { severity: "error", sx: { mb: 1 }, children: variantErrors[''] }), rows.length > 0 && (_jsxs(TableContainer, { sx: { border: '1px solid', borderColor: 'divider', borderRadius: 2 }, children: [_jsxs(Table, { size: "small", "aria-label": "Variants", children: [_jsx(TableHead, { children: _jsxs(TableRow, { children: [_jsx(TableCell, { children: presets.colorLabel }), _jsx(TableCell, { children: presets.sizeLabel }), _jsx(TableCell, { children: "SKU" }), _jsx(TableCell, { sx: { width: 130 }, children: "Price" }), _jsx(TableCell, { sx: { width: 100 }, children: "Stock" }), _jsx(TableCell, { sx: { width: 120 }, children: "Photo" }), _jsx(TableCell, { sx: { width: 48 } })] }) }), _jsx(TableBody, { children: rows.map((row) => {
                                                    const problem = variantErrors[row.key];
                                                    return (_jsxs(TableRow, { sx: { verticalAlign: 'top', '& td': { borderBottomColor: problem ? 'transparent' : undefined } }, children: [_jsx(TableCell, { children: _jsx(TextField, { size: "small", variant: "standard", value: row.color, onChange: (e) => setRow(row.key, 'color', e.target.value), inputProps: { 'aria-label': presets.colorLabel, maxLength: 50 }, placeholder: "\u2014" }) }), _jsx(TableCell, { children: _jsx(TextField, { size: "small", variant: "standard", value: row.size, onChange: (e) => setRow(row.key, 'size', e.target.value), inputProps: { 'aria-label': presets.sizeLabel, maxLength: 50 }, placeholder: "\u2014" }) }), _jsx(TableCell, { children: _jsx(TextField, { size: "small", variant: "standard", value: row.sku, onChange: (e) => setRow(row.key, 'sku', e.target.value), inputProps: { 'aria-label': `SKU of ${variantLabel(row.color, row.size) || 'variant'}`, maxLength: 64 }, error: !!problem }) }), _jsx(TableCell, { children: _jsx(TextField, { size: "small", variant: "standard", value: row.price, onChange: (e) => setRow(row.key, 'price', e.target.value), inputMode: "decimal", placeholder: form.price || '0', inputProps: { 'aria-label': 'Variant price' }, InputProps: { startAdornment: _jsx(InputAdornment, { position: "start", children: currency }) } }) }), _jsx(TableCell, { children: _jsx(TextField, { size: "small", variant: "standard", value: row.stock, onChange: (e) => setRow(row.key, 'stock', e.target.value), inputMode: "numeric", placeholder: row.loadedStock ?? '0', disabled: !canManageStock, inputProps: { 'aria-label': 'Variant stock' } }) }), _jsx(TableCell, { children: _jsxs(TextField, { select: true, size: "small", variant: "standard", value: row.imageUrl, onChange: (e) => setRow(row.key, 'imageUrl', e.target.value), SelectProps: { displayEmpty: true }, inputProps: { 'aria-label': 'Variant photo' }, disabled: form.images.length === 0, sx: { minWidth: 90 }, children: [_jsx(MenuItem, { value: "", children: "Main photo" }), form.images.map((image, index) => (_jsxs(MenuItem, { value: image.url, children: [_jsx(Box, { component: "img", src: image.url, alt: "", sx: { width: 28, height: 28, objectFit: 'cover', borderRadius: 0.5, mr: 1 } }), "Photo ", index + 1] }, image.id)))] }) }), _jsx(TableCell, { children: _jsx(Tooltip, { title: "Remove variant", children: _jsx(IconButton, { size: "small", "aria-label": `Remove ${variantLabel(row.color, row.size) || 'variant'}`, onClick: () => setRows((current) => current.filter((r) => r.key !== row.key)), children: _jsx(DeleteOutlineRounded, { fontSize: "small" }) }) }) })] }, row.key));
                                                }) })] }), Object.entries(variantErrors).filter(([key]) => key !== '').map(([key, text]) => {
                                        const row = rows.find((r) => r.key === key);
                                        return _jsxs(Alert, { severity: "error", sx: { borderRadius: 0, py: 0 }, children: [(row && (variantLabel(row.color, row.size) || row.name || row.sku)) || 'Variant', ": ", text] }, key);
                                    })] })), rows.length > 0 && (_jsx(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mt: 1 }, children: "An empty price uses the product price. The storefront lets shoppers pick a variant; the till and orders sell the product, so correct variant stock here after sales." }))] }))] }), _jsxs(DialogActions, { sx: { px: 3, py: 2 }, children: [_jsx(Button, { onClick: onClose, disabled: busy, children: "Cancel" }), _jsx(Button, { variant: "contained", onClick: () => void save(), disabled: busy, sx: { minWidth: 160, fontWeight: 800 }, children: saving ? 'Saving…' : uploading > 0 ? 'Uploading photos…' : product ? 'Save changes' : 'Create product' })] })] }));
}
