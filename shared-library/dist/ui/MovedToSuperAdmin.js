import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
// Shown at the old address of a screen that is now run per client from the Super Admin portal (3013).
// Import by path ('@ecommerce/shared-library/src/ui/MovedToSuperAdmin') so it uses the screen's own MUI and theme.
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { AdminPanelSettingsRounded, OpenInNewRounded } from '@mui/icons-material';
/** The Super Admin portal's address: VITE_SUPER_ADMIN_URL, or port 3013 on this host when run locally. */
export function superAdminPortalUrl(env = import.meta.env ?? {}, loc = globalThis.location ?? { protocol: 'http:', hostname: 'localhost' }) {
    return env.VITE_SUPER_ADMIN_URL || `${loc.protocol}//${loc.hostname}:3013`;
}
export function MovedToSuperAdmin({ screen }) {
    const url = superAdminPortalUrl();
    return (_jsx(Box, { sx: { py: 6, px: 2, display: 'grid', placeItems: 'center' }, children: _jsx(Paper, { variant: "outlined", sx: { p: { xs: 3, md: 4 }, maxWidth: 560, borderRadius: 3 }, children: _jsxs(Stack, { spacing: 2, alignItems: "flex-start", children: [_jsx(AdminPanelSettingsRounded, { color: "primary", sx: { fontSize: 40 } }), _jsxs(Typography, { variant: "h5", sx: { fontWeight: 800 }, children: [screen, " moved to the Super Admin portal"] }), _jsxs(Typography, { color: "text.secondary", children: [screen, " is now managed by platform staff for each client, in the Super Admin portal under ", _jsx("b", { children: "Client workspace" }), ". Ask your platform administrator if something here needs changing."] }), _jsx(Alert, { severity: "info", sx: { width: '100%' }, children: "Your client\u2019s settings and data are unchanged; only where they are managed has moved." }), _jsx(Button, { variant: "outlined", href: url, target: "_blank", rel: "noopener noreferrer", endIcon: _jsx(OpenInNewRounded, {}), children: "Open the Super Admin portal" })] }) }) }));
}
