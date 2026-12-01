// Shown at the old address of a screen that is now run per client from the Super Admin portal (3013).
// Import by path ('@ecommerce/shared-library/src/ui/MovedToSuperAdmin') so it uses the screen's own MUI and theme.
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { AdminPanelSettingsRounded, OpenInNewRounded } from '@mui/icons-material';

/** The Super Admin portal's address: VITE_SUPER_ADMIN_URL, or port 3013 on this host when run locally. */
export function superAdminPortalUrl(env: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {},
                                    loc: { protocol: string; hostname: string } = globalThis.location ?? { protocol: 'http:', hostname: 'localhost' }): string {
  return env.VITE_SUPER_ADMIN_URL || `${loc.protocol}//${loc.hostname}:3013`;
}

export function MovedToSuperAdmin({ screen }: { screen: string }) {
  const url = superAdminPortalUrl();
  return (
    <Box sx={{ py: 6, px: 2, display: 'grid', placeItems: 'center' }}>
      <Paper variant="outlined" sx={{ p: { xs: 3, md: 4 }, maxWidth: 560, borderRadius: 3 }}>
        <Stack spacing={2} alignItems="flex-start">
          <AdminPanelSettingsRounded color="primary" sx={{ fontSize: 40 }} />
          <Typography variant="h5" sx={{ fontWeight: 800 }}>{screen} moved to the Super Admin portal</Typography>
          <Typography color="text.secondary">
            {screen} is now managed by platform staff for each client, in the Super Admin portal under <b>Client workspace</b>.
            Ask your platform administrator if something here needs changing.
          </Typography>
          <Alert severity="info" sx={{ width: '100%' }}>Your client&rsquo;s settings and data are unchanged; only where they are managed has moved.</Alert>
          <Button variant="outlined" href={url} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewRounded />}>Open the Super Admin portal</Button>
        </Stack>
      </Paper>
    </Box>
  );
}
