// Order Management > Settings > Checkout: tax, delivery and the ways shoppers can pay on the storefront.
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { Loading, useLoad, useNotice } from './common';
import { orderApi } from './controlApi';
import { businessCurrency } from '@ecommerce/shared-library/src/ui/money';
import { settingsBody, settingsForm, settingsProblems, type CheckoutSettingsForm } from '../checkoutModel';

export function CheckoutSettingsPanel({ can }: { can: (p: string) => boolean }) {
  const s = useLoad(() => orderApi.checkoutSettings(), []);
  const [form, setForm] = useState<CheckoutSettingsForm | null>(null);
  const [dirty, setDirty] = useState(false);
  const { run, view } = useNotice();
  const editable = can('order:settings');

  useEffect(() => {
    if (!s.data) return;
    const f = settingsForm(s.data);
    // A store that never saved settings starts in the business currency.
    if (!s.data.configured) f.currency = businessCurrency();
    setForm(f);
    setDirty(false);
  }, [s.data]);

  if (s.loading || s.error || !form || !s.data) return <Loading loading={s.loading} error={s.error} onRetry={s.reload} />;
  const problems = settingsProblems(form);
  const set = <K extends keyof CheckoutSettingsForm>(key: K, value: CheckoutSettingsForm[K]) => { setForm({ ...form, [key]: value }); setDirty(true); };
  const field = (key: keyof CheckoutSettingsForm, label: string, opts: { money?: boolean; suffix?: string; helper?: string; multiline?: boolean } = {}) => (
    <TextField size="small" fullWidth label={label} disabled={!editable} value={form[key] as string} multiline={opts.multiline} minRows={opts.multiline ? 3 : undefined}
      onChange={(e) => set(key, e.target.value as never)} error={!!problems[key]} helperText={problems[key] ?? opts.helper ?? ' '} inputMode={opts.money || opts.suffix ? 'decimal' : undefined}
      InputProps={{ ...(opts.money ? { startAdornment: <InputAdornment position="start">{form.currency || '—'}</InputAdornment> } : {}),
        ...(opts.suffix ? { endAdornment: <InputAdornment position="end">{opts.suffix}</InputAdornment> } : {}) }} />
  );
  const toggle = (key: keyof CheckoutSettingsForm, label: React.ReactNode) => (
    <FormControlLabel control={<Checkbox disabled={!editable} checked={form[key] as boolean} onChange={(e) => set(key, e.target.checked as never)} />} label={label} />
  );
  const online = s.data;

  return (
    <Paper variant="outlined" sx={{ p: 2.5, maxWidth: 760 }} component="section" aria-labelledby="checkout-settings-title">
      {view}
      <Typography id="checkout-settings-title" variant="h6" sx={{ fontWeight: 800 }}>Checkout</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>What the storefront charges on top of item prices, and how shoppers can pay. The server applies these to every order.</Typography>
      {!editable && <Alert severity="info" sx={{ mb: 2 }}>Read only. Changing checkout settings needs the order:settings permission.</Alert>}

      <Typography variant="subtitle2" sx={{ mb: 1 }}>Tax and delivery</Typography>
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' } }}>
        {field('currency', 'Currency', { helper: 'Charged in this currency' })}
        {field('taxRatePercent', 'Tax rate', { suffix: '%' })}
        {field('taxLabel', 'Tax label', { helper: 'GST, VAT, Sales tax…' })}
      </Box>
      {toggle('pricesIncludeTax', 'Product prices already include tax (tax is shown, not added)')}
      <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, mt: 1 }}>
        {field('deliveryFee', 'Delivery fee', { money: true })}
        {field('freeDeliveryOver', 'Free delivery from', { money: true, helper: 'Empty: always charge' })}
        {field('minOrderAmount', 'Minimum order', { money: true, helper: 'Empty: no minimum' })}
      </Box>

      <Divider sx={{ my: 2 }} />
      <Typography variant="subtitle2" sx={{ mb: 1 }}>Ways to pay</Typography>
      <Stack spacing={1}>
        <Box>
          {toggle('onlineEnabled', <Stack direction="row" spacing={1} alignItems="center" component="span"><span>Online payment (Razorpay: cards, UPI, netbanking, wallets)</span>
            {online.onlineConfigured ? <Chip size="small" color={online.onlineTestMode ? 'warning' : 'success'} label={online.onlineTestMode ? 'Test keys' : 'Live keys'} />
              : <Chip size="small" label="Not set up" />}</Stack>)}
          {!online.onlineConfigured && form.onlineEnabled && (
            <Alert severity="warning" sx={{ ml: 4 }}>Razorpay keys are not configured, so shoppers do not see this option. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server environment.</Alert>
          )}
          {online.onlineConfigured && !online.webhookConfigured && (
            <Alert severity="info" sx={{ ml: 4 }}>No webhook secret (RAZORPAY_WEBHOOK_SECRET): payments are confirmed from the shopper&rsquo;s browser and re-checked with Razorpay before an unpaid order is cancelled.</Alert>
          )}
          {form.onlineEnabled && <Box sx={{ ml: 4, mt: 1, maxWidth: 260 }}>{field('onlineWindowMinutes', 'Time to pay', { suffix: 'min', helper: 'Unpaid online orders are cancelled after this' })}</Box>}
        </Box>
        <Box>
          {toggle('codEnabled', 'Cash on delivery')}
          {form.codEnabled && <Box sx={{ ml: 4, maxWidth: 260 }}>{field('codMaxAmount', 'Up to', { money: true, helper: 'Empty: any amount' })}</Box>}
          {problems.codEnabled && <Typography variant="caption" color="error" sx={{ ml: 4 }}>{problems.codEnabled}</Typography>}
        </Box>
        <Box>
          {toggle('upiEnabled', 'UPI to the store (QR code; shopper enters the UTR; staff confirm)')}
          {form.upiEnabled && <Box sx={{ ml: 4, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
            {field('upiVpa', 'Store UPI ID')}{field('upiPayeeName', 'Payee name (optional)')}</Box>}
        </Box>
        <Box>
          {toggle('bankTransferEnabled', 'Bank transfer (staff confirm when it arrives)')}
          {form.bankTransferEnabled && <Box sx={{ ml: 4 }}>{field('bankDetails', 'Account details shown to shoppers', { multiline: true, helper: 'Account name, number, IFSC / sort code, bank' })}</Box>}
        </Box>
      </Stack>
      {editable && (
        <Stack direction="row" spacing={1.5} sx={{ mt: 2 }}>
          <Button variant="contained" disabled={!dirty || Object.keys(problems).length > 0}
            onClick={() => run(() => orderApi.saveCheckoutSettings(settingsBody(form)), 'Checkout settings saved.', () => { void s.reload(); })}>Save checkout settings</Button>
          {dirty && <Button onClick={() => { setForm(settingsForm(s.data!)); setDirty(false); }}>Undo changes</Button>}
        </Stack>
      )}
    </Paper>
  );
}
