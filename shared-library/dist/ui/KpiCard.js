import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// A dashboard number with its label: problems above zero stand out, everything else stays calm.
import { Paper, Typography } from '@mui/material';
import { UCP_COLORS } from './adminTheme';
const TONES = {
    neutral: { bar: 'transparent', value: UCP_COLORS.ink, bg: UCP_COLORS.surface },
    good: { bar: '#10B981', value: UCP_COLORS.good, bg: UCP_COLORS.surface },
    attention: { bar: '#F59E0B', value: UCP_COLORS.attention, bg: '#FFFBEB', badge: 'Needs attention' },
    critical: { bar: '#EF4444', value: UCP_COLORS.critical, bg: '#FEF2F2', badge: 'Act now' },
};
export function KpiCard({ label, value, tone = 'neutral', hint }) {
    const t = TONES[tone];
    return (_jsxs(Paper, { variant: "outlined", sx: { p: 2, height: '100%', bgcolor: t.bg, borderLeft: `4px solid ${t.bar === 'transparent' ? UCP_COLORS.border : t.bar}` }, children: [_jsx(Typography, { variant: "body2", color: "text.secondary", sx: { fontWeight: 600 }, children: label }), _jsx(Typography, { sx: { fontSize: '1.75rem', fontWeight: 800, letterSpacing: '-0.02em', color: t.value, mt: 0.5, lineHeight: 1.2 }, children: value }), t.badge && (_jsx(Typography, { component: "span", sx: { display: 'block', fontSize: '0.68rem', fontWeight: 800, color: t.value, textTransform: 'uppercase', letterSpacing: '0.05em', mt: 0.5 }, children: t.badge })), hint && _jsx(Typography, { variant: "caption", color: "text.secondary", children: hint })] }));
}
