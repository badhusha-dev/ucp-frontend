import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Loading, empty and error states for UCP screens, so a screen never shows a bare spinner or a blank area.
// Import by path ('@ecommerce/shared-library/src/ui/StateViews') so each micro-frontend bundles it with its own MUI
// and its own theme applies.
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { UCP_COLORS } from './adminTheme';
/** Placeholder shaped like the content that is on its way (a row of cards, a table or a few lines). */
export function LoadingState({ layout = 'lines', rows = 4, label = 'Loading' }) {
    return (_jsxs(Box, { role: "status", "aria-live": "polite", "aria-label": label, sx: { py: 1 }, children: [layout === 'cards' && (_jsx(Box, { sx: { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }, children: Array.from({ length: rows }).map((_, i) => (_jsxs(Paper, { variant: "outlined", sx: { p: 2 }, children: [_jsx(Skeleton, { width: "60%", height: 18 }), _jsx(Skeleton, { width: "40%", height: 40 })] }, i))) })), layout === 'table' && (_jsxs(Paper, { variant: "outlined", sx: { p: 2 }, children: [_jsx(Skeleton, { height: 28, sx: { mb: 1 } }), Array.from({ length: rows }).map((_, i) => _jsx(Skeleton, { height: 22 }, i))] })), layout === 'lines' && (_jsx(Stack, { spacing: 1, children: Array.from({ length: rows }).map((_, i) => _jsx(Skeleton, { width: `${90 - i * 12}%`, height: 22 }, i)) }))] }));
}
/** Nothing to show yet, said in words, with an optional next step. */
export function EmptyState({ title, hint, action, compact = false }) {
    return (_jsxs(Paper, { variant: "outlined", sx: { py: compact ? 2.5 : 5, px: 3, textAlign: 'center', borderStyle: 'dashed', bgcolor: UCP_COLORS.canvas }, children: [_jsx(Box, { "aria-hidden": true, sx: { width: 44, height: 44, mx: 'auto', mb: 1.5, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: '#EEF2FF', color: UCP_COLORS.primary, fontSize: 22, fontWeight: 800 }, children: "\u2205" }), _jsx(Typography, { variant: "subtitle1", sx: { fontWeight: 700 }, children: title }), hint && _jsx(Typography, { variant: "body2", color: "text.secondary", sx: { mt: 0.5, maxWidth: 460, mx: 'auto' }, children: hint }), action && _jsx(Button, { variant: "outlined", size: "small", sx: { mt: 2 }, onClick: action.onClick, children: action.label })] }));
}
/** A failed load, with what went wrong and a way to try again. */
export function ErrorState({ message, onRetry, title = 'This could not be loaded' }) {
    return (_jsx(Paper, { role: "alert", variant: "outlined", sx: { p: 2.5, borderColor: '#FECACA', bgcolor: '#FEF2F2' }, children: _jsxs(Stack, { direction: { xs: 'column', sm: 'row' }, spacing: 2, alignItems: { sm: 'center' }, justifyContent: "space-between", children: [_jsxs(Box, { children: [_jsx(Typography, { variant: "subtitle2", sx: { color: UCP_COLORS.critical }, children: title }), _jsx(Typography, { variant: "body2", sx: { color: '#7F1D1D', mt: 0.25 }, children: message })] }), onRetry && _jsx(Button, { variant: "contained", color: "error", size: "small", onClick: onRetry, sx: { flexShrink: 0 }, children: "Try again" })] }) }));
}
