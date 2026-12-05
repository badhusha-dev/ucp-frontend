import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Business setup: the client's main kind of business and any extra kinds (a bakery that also runs a cafe counter). Each
// product uses one of them and gets that type's fields. Optional fields the client never uses can be switched off.
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Radio, Stack, Typography, } from '@mui/material';
import { CloseRounded, ExpandLessRounded, ExpandMoreRounded } from '@mui/icons-material';
import { GENERAL, removedTypesInUse, setupProblem, setupRequest, toggleHidden, } from './businessTypes';
export function BusinessSetupDialog({ open, canManage, settings, allTypes, onSave, onClose }) {
    const [main, setMain] = useState(GENERAL);
    const [extras, setExtras] = useState([]);
    const [hidden, setHidden] = useState([]);
    const [expanded, setExpanded] = useState(null);
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState('');
    useEffect(() => {
        if (!open)
            return;
        setMain(settings?.mainType ?? GENERAL);
        setExtras(settings?.extraTypes ?? []);
        setHidden(settings?.hiddenFields ?? []);
        setExpanded(null);
        setFailure('');
    }, [open, settings]);
    const problem = setupProblem(main, extras);
    const removed = useMemo(() => removedTypesInUse(settings, main, extras), [settings, main, extras]);
    const name = (code) => allTypes.find((t) => t.code === code)?.name ?? code;
    const used = [main, ...extras.filter((c) => c !== main)];
    // Every kind the platform offers except the main one; "Sell every kind" ticks them all.
    const allExtraCodes = useMemo(() => allTypes.map((t) => t.code).filter((c) => c !== main), [allTypes, main]);
    const everyKind = allExtraCodes.length > 0 && allExtraCodes.every((c) => extras.includes(c));
    const toggleExtra = (code) => setExtras((current) => current.includes(code) ? current.filter((c) => c !== code) : [...current, code]);
    const save = async () => {
        if (problem) {
            setFailure(problem);
            return;
        }
        setBusy(true);
        setFailure('');
        try {
            onClose(await onSave(setupRequest(main, extras, hidden)));
        }
        catch (cause) {
            setFailure(cause instanceof Error && cause.message ? cause.message : 'The setup could not be saved.');
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs(Dialog, { open: open, onClose: busy ? undefined : () => onClose(null), fullWidth: true, maxWidth: "md", "aria-labelledby": "business-setup-title", children: [_jsxs(DialogTitle, { id: "business-setup-title", sx: { pr: 7, fontWeight: 800 }, children: ["Business setup", _jsx(Typography, { variant: "body2", color: "text.secondary", children: "What you sell decides the fields on each product, the variant options and the unit it is sold in." }), _jsx(IconButton, { "aria-label": "Close", onClick: () => onClose(null), disabled: busy, sx: { position: 'absolute', right: 12, top: 12 }, children: _jsx(CloseRounded, {}) })] }), _jsxs(DialogContent, { dividers: true, children: [_jsxs(Typography, { variant: "body2", color: "text.secondary", sx: { mb: 1.5 }, children: ["Pick the ", _jsx("b", { children: "main" }), " kind of business (new products use it by default), then tick every ", _jsx("b", { children: "extra" }), " kind you also sell \u2014 a shop that sells groceries, clothes and electronics can tick them all."] }), _jsxs(Stack, { direction: "row", alignItems: "center", spacing: 1, sx: { mb: 1.5 }, flexWrap: "wrap", useFlexGap: true, children: [_jsx(FormControlLabel, { disabled: !canManage, control: _jsx(Checkbox, { size: "small", checked: everyKind, onChange: () => setExtras(everyKind ? [] : allExtraCodes) }), label: _jsx(Typography, { variant: "body2", fontWeight: 800, children: "Sell every kind" }) }), _jsx(Chip, { size: "small", label: `${used.length} of ${allTypes.length} kinds selected` })] }), _jsx(Box, { sx: { display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, alignItems: 'start' }, role: "list", "aria-label": "Business types", children: allTypes.map((type) => {
                            const isMain = type.code === main;
                            const isExtra = !isMain && extras.includes(type.code);
                            const count = settings?.productsByType?.[type.code] ?? 0;
                            const open = expanded === type.code;
                            const optional = type.fields.filter((f) => !f.required);
                            return (_jsxs(Box, { role: "listitem", sx: { border: '1px solid', borderColor: isMain ? 'primary.main' : isExtra ? 'primary.light' : 'divider',
                                    bgcolor: isMain ? 'rgba(79,70,229,.05)' : 'transparent', borderRadius: 2, p: 1.25 }, children: [_jsx(Stack, { direction: "row", alignItems: "flex-start", spacing: 1, children: _jsxs(Box, { sx: { flex: 1, minWidth: 0 }, children: [_jsxs(Stack, { direction: "row", spacing: 1, alignItems: "center", flexWrap: "wrap", useFlexGap: true, children: [_jsx(Typography, { fontWeight: 800, children: type.name }), isMain && _jsx(Chip, { size: "small", color: "primary", label: "Main" }), isExtra && _jsx(Chip, { size: "small", variant: "outlined", color: "primary", label: "Extra" }), count > 0 && _jsx(Chip, { size: "small", label: `${count} product${count === 1 ? '' : 's'}` })] }), _jsx(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block' }, children: type.description })] }) }), _jsxs(Stack, { direction: "row", alignItems: "center", spacing: 1, sx: { mt: 0.5 }, children: [_jsx(FormControlLabel, { disabled: !canManage, control: _jsx(Radio, { size: "small", checked: isMain, onChange: () => { setMain(type.code); setExtras((c) => c.filter((x) => x !== type.code)); } }), label: _jsx(Typography, { variant: "body2", children: "Main" }) }), _jsx(FormControlLabel, { disabled: !canManage || isMain, control: _jsx(Checkbox, { size: "small", checked: isExtra, onChange: () => toggleExtra(type.code) }), label: _jsx(Typography, { variant: "body2", children: "Also sell" }) }), _jsx(Box, { sx: { flex: 1 } }), type.fields.length > 0 && (_jsxs(Button, { size: "small", onClick: () => setExpanded(open ? null : type.code), endIcon: open ? _jsx(ExpandLessRounded, {}) : _jsx(ExpandMoreRounded, {}), "aria-expanded": open, children: [type.fields.length, " fields"] }))] }), _jsx(Collapse, { in: open, unmountOnExit: true, children: _jsxs(Box, { sx: { mt: 1, p: 1, borderRadius: 1.5, bgcolor: '#F8FAFC' }, children: [type.fields.map((field) => {
                                                    const off = hidden.includes(`${type.code}.${field.key}`);
                                                    return (_jsxs(Stack, { direction: "row", alignItems: "center", justifyContent: "space-between", sx: { py: 0.25 }, children: [_jsxs(Box, { sx: { minWidth: 0 }, children: [_jsxs(Typography, { variant: "body2", sx: { textDecoration: off ? 'line-through' : 'none', color: off ? 'text.disabled' : 'text.primary' }, children: [field.label, field.unit ? ` (${field.unit})` : ''] }), _jsx(Typography, { variant: "caption", color: "text.secondary", children: [field.required ? 'Required' : 'Optional', field.storefront ? 'shown to shoppers' : 'internal', field.pos ? 'on the till' : ''].filter(Boolean).join(' · ') })] }), !field.required && used.includes(type.code) && (_jsx(FormControlLabel, { disabled: !canManage, labelPlacement: "start", label: _jsx(Typography, { variant: "caption", children: "Use" }), control: _jsx(Checkbox, { size: "small", checked: !off, inputProps: { 'aria-label': `Use ${field.label}` }, onChange: () => setHidden((h) => toggleHidden(h, type.code, field.key)) }) }))] }, field.key));
                                                }), _jsxs(Typography, { variant: "caption", color: "text.secondary", sx: { display: 'block', mt: 0.5 }, children: ["Variants: ", type.colorLabel, type.colorPresets.length ? ` (${type.colorPresets.join(', ')})` : '', " and ", type.sizeLabel, type.sizePresets.length ? ` (${type.sizePresets.join(', ')})` : '', ". Sold per ", type.units.join(', '), ".", optional.length > 0 && !used.includes(type.code) ? ' Choose this type to switch off fields you do not need.' : ''] })] }) })] }, type.code));
                        }) }), removed.length > 0 && (_jsxs(Alert, { severity: "info", sx: { mt: 2 }, children: [removed.map((r) => `${r.count} product${r.count === 1 ? '' : 's'} use ${name(r.code)}`).join('; '), ". They keep their type and stay editable; new products cannot use it."] })), failure && _jsx(Alert, { severity: "error", sx: { mt: 2 }, children: failure })] }), _jsxs(DialogActions, { sx: { px: 3, py: 2 }, children: [_jsxs(Typography, { variant: "body2", color: "text.secondary", sx: { flex: 1 }, children: [name(main), extras.filter((c) => c !== main).length ? ` + ${extras.filter((c) => c !== main).map(name).join(', ')}` : ''] }), _jsx(Button, { onClick: () => onClose(null), disabled: busy, children: "Cancel" }), canManage && _jsx(Button, { variant: "contained", onClick: () => void save(), disabled: busy || !!problem, sx: { fontWeight: 800, minWidth: 140 }, children: busy ? 'Saving…' : 'Save setup' })] })] }));
}
