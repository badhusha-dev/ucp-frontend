import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
// Categories in Catalog Management: list (with product counts), add, rename, change the web address, hide, reorder and
// delete (moving the products elsewhere first). Shared starter categories are listed but read-only.
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, LinearProgress, MenuItem, Paper, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography, } from '@mui/material';
import { AddRounded, ArrowDownwardRounded, ArrowUpwardRounded, CloseRounded, DeleteOutlineRounded, EditOutlined } from '@mui/icons-material';
import { categoryProblem, categorySlug, moveCategory, moveTargets } from './productCatalog';
const emptyForm = { name: '', slug: '', description: '', active: true };
function text(cause, fallback) {
    return cause instanceof Error && cause.message ? cause.message : fallback;
}
export function CategoryManagerDialog({ api, open, canManage, onClose }) {
    const [list, setList] = useState([]);
    const [loading, setLoading] = useState(false);
    const [failure, setFailure] = useState('');
    const [notice, setNotice] = useState('');
    const [form, setForm] = useState(null);
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(null);
    const [moveTo, setMoveTo] = useState('');
    const [changed, setChanged] = useState(false);
    const load = useCallback(async () => {
        setLoading(true);
        setFailure('');
        try {
            setList(await api.categories());
        }
        catch (cause) {
            setFailure(text(cause, 'Categories could not be loaded.'));
        }
        finally {
            setLoading(false);
        }
    }, [api]);
    useEffect(() => {
        if (!open)
            return;
        setForm(null);
        setDeleting(null);
        setNotice('');
        setChanged(false);
        void load();
    }, [open, load]);
    const done = (message) => { setNotice(message); setChanged(true); void load(); };
    const save = async () => {
        if (!form)
            return;
        const problem = categoryProblem(form.name, form.slug, list, form.id);
        setFormError(problem);
        if (problem)
            return;
        setSaving(true);
        try {
            const body = { name: form.name.trim(), description: form.description.trim() || null, active: form.active, ...(form.slug.trim() ? { slug: form.slug.trim() } : {}) };
            if (form.id && api.updateCategory)
                await api.updateCategory(form.id, body);
            else if (api.createCategory)
                await api.createCategory(body);
            setForm(null);
            done(form.id ? `${body.name} saved.` : `${body.name} added. Choose it for products in the product editor.`);
        }
        catch (cause) {
            setFormError(text(cause, 'The category could not be saved.'));
        }
        finally {
            setSaving(false);
        }
    };
    const toggleHidden = async (category) => {
        if (!api.updateCategory)
            return;
        try {
            await api.updateCategory(category.id, { active: category.active === false });
            done(category.active === false ? `${category.name} is shown again.` : `${category.name} is hidden. Its products keep it; it is no longer offered or shown in the shop.`);
        }
        catch (cause) {
            setFailure(text(cause, 'That did not work.'));
        }
    };
    const reorder = async (category, direction) => {
        if (!api.reorderCategories)
            return;
        try {
            setList(await api.reorderCategories(moveCategory(list, category.id, direction)));
            setChanged(true);
        }
        catch (cause) {
            setFailure(text(cause, 'The order could not be changed.'));
        }
    };
    const remove = async () => {
        if (!deleting || !api.deleteCategory)
            return;
        const count = deleting.productCount ?? 0;
        setSaving(true);
        try {
            const result = await api.deleteCategory(deleting.id, count > 0 ? (moveTo === 'none' ? 'none' : Number(moveTo)) : undefined);
            const target = moveTo === 'none' ? 'Uncategorized' : list.find((c) => String(c.id) === moveTo)?.name;
            setDeleting(null);
            done(result.productsMoved > 0 ? `${deleting.name} deleted; ${result.productsMoved} product${result.productsMoved === 1 ? '' : 's'} moved to ${target}.` : `${deleting.name} deleted.`);
        }
        catch (cause) {
            setFailure(text(cause, 'The category could not be deleted.'));
            setDeleting(null);
        }
        finally {
            setSaving(false);
        }
    };
    const own = list.filter((c) => !c.shared);
    const ownIds = own.map((c) => c.id);
    return (_jsxs(Dialog, { open: open, onClose: () => onClose(changed), fullWidth: true, maxWidth: "md", "aria-labelledby": "category-manager-title", children: [_jsxs(DialogTitle, { id: "category-manager-title", sx: { fontWeight: 800, pr: 7 }, children: ["Categories", _jsx(IconButton, { "aria-label": "Close", onClick: () => onClose(changed), sx: { position: 'absolute', right: 12, top: 12 }, children: _jsx(CloseRounded, {}) })] }), _jsxs(DialogContent, { dividers: true, children: [_jsxs(Stack, { direction: { xs: 'column', sm: 'row' }, justifyContent: "space-between", gap: 1, sx: { mb: 2 }, children: [_jsx(Typography, { color: "text.secondary", sx: { maxWidth: 560 }, children: "Group products for the storefront menu, filters, promotions and reports. Your categories are only visible to your business; shared starter categories can be used but not changed." }), canManage && api.createCategory && _jsx(Button, { variant: "contained", startIcon: _jsx(AddRounded, {}), onClick: () => { setForm({ ...emptyForm }); setFormError(''); }, sx: { whiteSpace: 'nowrap', alignSelf: 'flex-start' }, children: "Add category" })] }), loading && _jsx(LinearProgress, { sx: { mb: 1 } }), failure && _jsx(Alert, { severity: "error", onClose: () => setFailure(''), sx: { mb: 1.5 }, children: failure }), notice && _jsx(Alert, { severity: "success", onClose: () => setNotice(''), sx: { mb: 1.5 }, children: notice }), form && (_jsxs(Paper, { variant: "outlined", sx: { p: 2, mb: 2, borderRadius: 2, borderColor: 'primary.main' }, children: [_jsx(Typography, { fontWeight: 800, sx: { mb: 1.5 }, children: form.id ? 'Edit category' : 'New category' }), _jsxs(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }, children: [_jsx(TextField, { label: "Name", required: true, autoFocus: true, value: form.name, inputProps: { maxLength: 100 }, onChange: (e) => setForm({ ...form, name: e.target.value }) }), _jsx(TextField, { label: "Web address name", value: form.slug, inputProps: { maxLength: 100 }, placeholder: form.id ? '' : categorySlug(form.name) || 'made from the name', onChange: (e) => setForm({ ...form, slug: e.target.value }), helperText: form.slug.trim() ? `Shown as …/${categorySlug(form.slug)}` : form.id ? 'Leave empty to keep the current address' : 'Made from the name when left empty' }), _jsx(TextField, { label: "Description", value: form.description, inputProps: { maxLength: 255 }, sx: { gridColumn: { sm: '1 / -1' } }, onChange: (e) => setForm({ ...form, description: e.target.value }), helperText: "Optional, up to 255 characters" })] }), _jsx(FormControlLabel, { sx: { mt: 1 }, control: _jsx(Switch, { checked: form.active, onChange: (e) => setForm({ ...form, active: e.target.checked }) }), label: form.active ? 'Shown in the shop and the product editor' : 'Hidden' }), formError && _jsx(Alert, { severity: "error", sx: { mt: 1 }, children: formError }), _jsxs(Stack, { direction: "row", spacing: 1, sx: { mt: 1.5 }, children: [_jsx(Button, { variant: "contained", disabled: saving, onClick: () => void save(), children: saving ? 'Saving…' : form.id ? 'Save' : 'Add' }), _jsx(Button, { onClick: () => setForm(null), disabled: saving, children: "Cancel" })] })] })), _jsx(TableContainer, { component: Paper, variant: "outlined", sx: { borderRadius: 2 }, children: _jsxs(Table, { size: "small", "aria-label": "Categories", children: [_jsx(TableHead, { children: _jsxs(TableRow, { children: [_jsx(TableCell, { children: "Category" }), _jsx(TableCell, { children: "Web address" }), _jsx(TableCell, { align: "right", children: "Products" }), _jsx(TableCell, { children: "Status" }), _jsx(TableCell, { align: "right", children: "Actions" })] }) }), _jsxs(TableBody, { children: [list.map((category) => {
                                            const index = ownIds.indexOf(category.id);
                                            return (_jsxs(TableRow, { hover: true, sx: { opacity: category.active === false ? 0.6 : 1 }, children: [_jsxs(TableCell, { children: [_jsx(Typography, { fontWeight: 700, children: category.name }), category.description && _jsx(Typography, { variant: "caption", color: "text.secondary", children: category.description })] }), _jsx(TableCell, { children: _jsx(Typography, { variant: "body2", color: "text.secondary", children: category.slug }) }), _jsx(TableCell, { align: "right", children: category.productCount ?? 0 }), _jsx(TableCell, { children: category.shared ? _jsx(Chip, { size: "small", label: "Shared", variant: "outlined" })
                                                            : _jsx(Chip, { size: "small", label: category.active === false ? 'Hidden' : 'Shown', color: category.active === false ? 'default' : 'success' }) }), _jsx(TableCell, { align: "right", children: canManage && !category.shared ? (_jsxs(Stack, { direction: "row", justifyContent: "flex-end", spacing: 0.25, children: [_jsx(Tooltip, { title: "Move up", children: _jsx("span", { children: _jsx(IconButton, { size: "small", disabled: index <= 0, "aria-label": `Move ${category.name} up`, onClick: () => void reorder(category, -1), children: _jsx(ArrowUpwardRounded, { fontSize: "small" }) }) }) }), _jsx(Tooltip, { title: "Move down", children: _jsx("span", { children: _jsx(IconButton, { size: "small", disabled: index < 0 || index >= ownIds.length - 1, "aria-label": `Move ${category.name} down`, onClick: () => void reorder(category, 1), children: _jsx(ArrowDownwardRounded, { fontSize: "small" }) }) }) }), _jsx(Tooltip, { title: "Edit", children: _jsx(IconButton, { size: "small", "aria-label": `Edit ${category.name}`, onClick: () => { setForm({ id: category.id, name: category.name, slug: '', description: category.description ?? '', active: category.active !== false }); setFormError(''); }, children: _jsx(EditOutlined, { fontSize: "small" }) }) }), _jsx(Button, { size: "small", onClick: () => void toggleHidden(category), children: category.active === false ? 'Show' : 'Hide' }), _jsx(Tooltip, { title: "Delete", children: _jsx(IconButton, { size: "small", color: "error", "aria-label": `Delete ${category.name}`, onClick: () => { setDeleting(category); setMoveTo(''); }, children: _jsx(DeleteOutlineRounded, { fontSize: "small" }) }) })] })) : _jsx(Typography, { variant: "caption", color: "text.secondary", children: category.shared ? 'Read-only' : '' }) })] }, category.id));
                                        }), !loading && list.length === 0 && _jsx(TableRow, { children: _jsx(TableCell, { colSpan: 5, children: _jsx(Typography, { color: "text.secondary", sx: { py: 2, textAlign: 'center' }, children: "No categories yet. Add your first one." }) }) })] })] }) }), own.length === 0 && list.length > 0 && canManage && _jsx(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mt: 1 }, children: "You have no categories of your own yet." })] }), _jsx(DialogActions, { sx: { px: 3, py: 1.5 }, children: _jsx(Button, { onClick: () => onClose(changed), children: "Done" }) }), _jsxs(Dialog, { open: !!deleting, onClose: saving ? undefined : () => setDeleting(null), maxWidth: "xs", fullWidth: true, children: [_jsxs(DialogTitle, { sx: { fontWeight: 800 }, children: ["Delete ", deleting?.name, "?"] }), _jsxs(DialogContent, { children: [(deleting?.productCount ?? 0) > 0 ? (_jsxs(_Fragment, { children: [_jsxs(Typography, { sx: { mb: 2 }, children: [deleting?.productCount, " product", deleting?.productCount === 1 ? ' is' : 's are', " in this category. Move ", deleting?.productCount === 1 ? 'it' : 'them', " to:"] }), _jsxs(TextField, { select: true, fullWidth: true, label: "Move products to", value: moveTo, onChange: (e) => setMoveTo(e.target.value), children: [_jsx(MenuItem, { value: "none", children: "Uncategorized" }), deleting && moveTargets(list, deleting.id).map((c) => _jsxs(MenuItem, { value: String(c.id), children: [c.name, c.shared ? ' (shared)' : ''] }, c.id))] })] })) : _jsx(Typography, { children: "No products are in it." }), _jsx(Typography, { variant: "body2", color: "text.secondary", sx: { mt: 2 }, children: "This cannot be undone. To keep it on its products but stop using it, hide it instead. A category used by a running promotion cannot be deleted." })] }), _jsxs(DialogActions, { children: [_jsx(Button, { onClick: () => setDeleting(null), disabled: saving, children: "Cancel" }), _jsx(Button, { color: "error", variant: "contained", disabled: saving || ((deleting?.productCount ?? 0) > 0 && !moveTo), onClick: () => void remove(), children: saving ? 'Deleting…' : 'Delete' })] })] })] }));
}
