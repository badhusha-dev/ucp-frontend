import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton,
  InputAdornment, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import {
  AccountBalanceWalletOutlined, CloseRounded, CloudOffRounded, CreditCardRounded, DeleteOutlineRounded, ExpandMoreRounded, PaymentsRounded,
  QrCode2Rounded,
} from '@mui/icons-material';
import type { Settings } from '../api';
import {
  GST_STATES, PAYMENT_LABELS, gstinProblem, isApprovalCode, isCardLast4, isUtr, parseAmount, paymentState, quickCashAmounts, round2, upiPaymentUri,
  type PaymentMethod, type TenderLine,
} from '../posModel';
import type { CustomerDetails } from '../offlineModel';
import { money } from '../format';
import { QrCode } from './QrCode';

const ICONS: Record<PaymentMethod, ReactNode> = {
  CASH: <PaymentsRounded />, CARD: <CreditCardRounded />, UPI: <QrCode2Rounded />, OTHER: <AccountBalanceWalletOutlined />,
};

/** How a tender reads on screen and on the receipt. */
export function tenderDetail(t: { method: PaymentMethod; reference?: string | null; cardLast4?: string | null }): string {
  if (t.method === 'CARD') return [t.cardLast4 ? `•••• ${t.cardLast4}` : '', t.reference ? `appr. ${t.reference}` : ''].filter(Boolean).join(' · ');
  if (t.method === 'UPI') return t.reference ? `UTR ${t.reference}` : '';
  return t.reference ?? '';
}

/**
 * Take payment: one or more tenders (split payment), change from cash, and an optional note on the receipt.
 * Card: the terminal charges the card; the cashier types the approval code and last 4 digits from the slip.
 * UPI: the customer scans the store's QR code (amount filled in) and the cashier types the UTR their app shows.
 * GST stores can add the customer's name, GSTIN and state for the tax invoice.
 */
export function PaymentDialog({ open, due, currency, settings, busy, error, offline, onClose, onComplete }: {
  open: boolean; due: number; currency: string; settings: Settings; busy: boolean; error: string; offline: boolean;
  onClose: () => void; onComplete: (tenders: TenderLine[], note: string, customer: CustomerDetails) => void;
}) {
  const [tenders, setTenders] = useState<TenderLine[]>([]);
  const [method, setMethod] = useState<PaymentMethod>('CASH');
  const [amountText, setAmountText] = useState('');
  const [reference, setReference] = useState('');
  const [last4, setLast4] = useState('');
  const [note, setNote] = useState('');
  const [customer, setCustomer] = useState<CustomerDetails>({});
  const [customerUserIdText, setCustomerUserIdText] = useState('');

  useEffect(() => {
    if (open) {
      setTenders([]); setMethod('CASH'); setAmountText(round2(due).toFixed(2)); setReference(''); setLast4(''); setNote('');
      setCustomer({ placeOfSupply: settings.stateCode ?? undefined });
      setCustomerUserIdText('');
    }
  }, [open, due, settings.stateCode]);

  const methods = useMemo<PaymentMethod[]>(() => (currency === 'INR' ? ['CASH', 'CARD', 'UPI', 'OTHER'] : ['CASH', 'CARD', 'OTHER']), [currency]);
  const state = useMemo(() => paymentState(due, tenders), [due, tenders]);
  const amount = parseAmount(amountText);
  const m = (value: number) => money(value, currency);
  const tooMuchNonCash = method !== 'CASH' && amount > state.remaining + 0.0001;
  const upiReady = !!settings.upiVpa;
  const gstinIssue = gstinProblem(customer.gstin ?? '');

  // What the current method still needs before the tender can be added.
  const missing = method === 'CARD'
    ? (!isApprovalCode(reference) ? 'Type the approval code from the charge slip.' : !isCardLast4(last4) ? 'Type the card’s last 4 digits from the slip.' : '')
    : method === 'UPI'
      ? (!upiReady ? 'Add the store’s UPI ID in Store settings first.' : !isUtr(reference) ? 'Type the 12-digit UTR from the customer’s UPI app.' : '')
      : '';
  const canAdd = !busy && amount > 0 && !tooMuchNonCash && state.remaining > 0 && !missing;

  const add = (value: number, how: PaymentMethod = method) => {
    if (!(value > 0)) return;
    const tender: TenderLine = { method: how, amount: round2(value) };
    if (how === 'CARD') { tender.reference = reference.trim().toUpperCase(); tender.cardLast4 = last4.trim(); }
    else if (how !== 'CASH' && reference.trim()) tender.reference = reference.trim();
    const next = [...tenders, tender];
    setTenders(next);
    setReference('');
    setLast4('');
    setAmountText(paymentState(due, next).remaining.toFixed(2));
  };

  const complete = () => {
    if (busy || !state.canComplete || gstinIssue) return;
    const details: CustomerDetails = {};
    if (customer.name?.trim()) details.name = customer.name.trim();
    const parsedUserId = parseInt(customerUserIdText.trim(), 10);
    if (Number.isInteger(parsedUserId) && parsedUserId > 0) details.customerUserId = parsedUserId;
    if (settings.gstEnabled) {
      if (customer.gstin?.trim()) details.gstin = customer.gstin.replace(/\s/g, '').toUpperCase();
      else if (customer.placeOfSupply) details.placeOfSupply = customer.placeOfSupply;
    }
    onComplete(tenders, note.trim(), details);
  };

  const upiAmount = amount > 0 && !tooMuchNonCash ? amount : state.remaining;
  const upiUri = upiReady && upiAmount > 0
    ? upiPaymentUri({ vpa: settings.upiVpa as string, payeeName: settings.upiPayeeName || settings.legalName || settings.receiptHeader?.split('\n')[0],
      amount: upiAmount, note: 'Store purchase' })
    : '';

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="pos-payment-title">
      <DialogTitle id="pos-payment-title" sx={{ pr: 7 }}>
        Take payment
        <IconButton aria-label="Close" onClick={onClose} disabled={busy} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {offline && (
            <Alert severity="warning" icon={<CloudOffRounded />}>
              Offline: this sale is saved on this till and sent when the connection is back. The receipt gets a provisional number.
            </Alert>
          )}
          <Box sx={{ textAlign: 'center', py: 1 }}>
            <Typography variant="overline" color="text.secondary">Amount due</Typography>
            <Typography sx={{ fontSize: { xs: 38, sm: 46 }, fontWeight: 800, letterSpacing: '-.03em', lineHeight: 1.1 }}>{m(due)}</Typography>
          </Box>

          <ToggleButtonGroup exclusive fullWidth value={method} onChange={(_, value: PaymentMethod | null) => {
            if (!value) return;
            setMethod(value);
            setReference('');
            setLast4('');
            if (value !== 'CASH' && amount > state.remaining) setAmountText(state.remaining.toFixed(2));
          }} aria-label="Payment method">
            {methods.map((key) => (
              <ToggleButton key={key} value={key} sx={{ py: 1.5, gap: 1, fontWeight: 700 }}>{ICONS[key]}{PAYMENT_LABELS[key]}</ToggleButton>
            ))}
          </ToggleButtonGroup>

          {method === 'CASH' && state.remaining > 0 && (
            <Box>
              <Typography variant="caption" color="text.secondary">Customer hands over</Typography>
              <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 0.75 }}>
                {quickCashAmounts(state.remaining).map((value, index) => (
                  <Chip key={value} label={index === 0 ? `Exact ${m(value)}` : m(value)} onClick={() => add(value, 'CASH')} disabled={busy}
                    color={index === 0 ? 'primary' : 'default'} variant={index === 0 ? 'filled' : 'outlined'} sx={{ fontWeight: 700, height: 38, px: 0.5 }} />
                ))}
              </Stack>
            </Box>
          )}

          <TextField label={`${PAYMENT_LABELS[method]} amount`} value={amountText} onChange={(e) => setAmountText(e.target.value)} inputMode="decimal" fullWidth
            autoFocus error={Number.isNaN(amount) || tooMuchNonCash}
            helperText={tooMuchNonCash ? `Card, UPI and other can be at most ${m(state.remaining)}.` : ' '}
            InputProps={{ startAdornment: <InputAdornment position="start">{currency}</InputAdornment> }}
            onKeyDown={(e) => { if (e.key === 'Enter' && canAdd) add(amount); }} />

          {method === 'CARD' && (
            <Stack spacing={1}>
              <Typography variant="body2" color="text.secondary">Charge the card on the card terminal, then copy two details from its slip.</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
                <TextField label="Approval code" value={reference} onChange={(e) => setReference(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 12))}
                  fullWidth inputProps={{ maxLength: 12, style: { textTransform: 'uppercase' } }}
                  error={!!reference && !isApprovalCode(reference)} helperText="4 to 12 letters or digits" />
                <TextField label="Card last 4 digits" value={last4} onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  inputMode="numeric" fullWidth InputProps={{ startAdornment: <InputAdornment position="start">••••</InputAdornment> }}
                  error={!!last4 && !isCardLast4(last4)} helperText="Never the full card number" />
              </Stack>
            </Stack>
          )}

          {method === 'UPI' && (upiReady ? (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              {upiUri && <QrCode value={upiUri} size={196} label={`UPI QR code for ${m(upiAmount)} to ${settings.upiVpa}`} />}
              <Stack spacing={1.25} sx={{ flexGrow: 1, width: '100%' }}>
                <Typography variant="body2" color="text.secondary">
                  The customer scans this with any UPI app; {m(upiAmount)} to <strong>{settings.upiVpa}</strong> is filled in. When their app shows
                  &ldquo;Payment successful&rdquo;, type the UTR (UPI transaction ID) it shows.
                </Typography>
                <TextField label="UTR (12 digits)" value={reference} onChange={(e) => setReference(e.target.value.replace(/\D/g, '').slice(0, 12))}
                  inputMode="numeric" fullWidth error={!!reference && !isUtr(reference)}
                  helperText={reference && !isUtr(reference) ? `${reference.length} of 12 digits` : 'Check the payment reached the store account before adding it.'} />
              </Stack>
            </Stack>
          ) : <Alert severity="info">Add the store&rsquo;s UPI ID (for example store@okaxis) in Store settings to show a payment QR code here.</Alert>)}

          {method === 'OTHER' && (
            <TextField label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Voucher or wallet reference"
              inputProps={{ maxLength: 80 }} fullWidth />
          )}

          <Button variant="outlined" onClick={() => add(amount)} disabled={!canAdd}>
            Add {PAYMENT_LABELS[method] === 'UPI' ? 'UPI' : PAYMENT_LABELS[method].toLowerCase()} payment
          </Button>
          {missing && amount > 0 && state.remaining > 0 && <Typography variant="caption" color="text.secondary" sx={{ mt: -1.5 }}>{missing}</Typography>}

          {tenders.length > 0 && (
            <Stack spacing={1}>
              {tenders.map((tender, index) => (
                <Stack key={index} direction="row" alignItems="center" spacing={1.5} sx={{ px: 1.5, py: 1, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  {ICONS[tender.method]}
                  <Typography sx={{ flexGrow: 1, fontWeight: 600, minWidth: 0 }} noWrap>
                    {PAYMENT_LABELS[tender.method]}{tenderDetail(tender) ? ` · ${tenderDetail(tender)}` : ''}
                  </Typography>
                  <Typography fontWeight={700}>{m(tender.amount)}</Typography>
                  <IconButton size="small" aria-label={`Remove ${PAYMENT_LABELS[tender.method]} payment`} disabled={busy}
                    onClick={() => { const next = tenders.filter((_, i) => i !== index); setTenders(next); setAmountText(paymentState(due, next).remaining.toFixed(2)); }}>
                    <DeleteOutlineRounded fontSize="small" />
                  </IconButton>
                </Stack>
              ))}
            </Stack>
          )}

          <Divider />
          <Stack direction="row" justifyContent="space-between"><Typography color="text.secondary">Paid</Typography><Typography fontWeight={700}>{m(state.paid)}</Typography></Stack>
          {state.remaining > 0 && (
            <Stack direction="row" justifyContent="space-between"><Typography color="text.secondary">Still to pay</Typography><Typography fontWeight={800} color="warning.main">{m(state.remaining)}</Typography></Stack>
          )}
          {state.change > 0 && (
            <Box sx={{ p: 2, borderRadius: 3, bgcolor: 'rgba(22,163,74,.1)', color: '#166534', textAlign: 'center' }}>
              <Typography variant="overline">Change to give</Typography>
              <Typography sx={{ fontSize: 32, fontWeight: 800 }}>{m(state.change)}</Typography>
            </Box>
          )}
          {state.problem && tenders.length > 0 && <Alert severity="warning">{state.problem}</Alert>}

          <Accordion disableGutters variant="outlined" sx={{ borderRadius: 2, '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreRounded />}>
              <Typography fontWeight={600}>{settings.gstEnabled ? 'Customer details for the GST invoice (optional)' : 'Customer name and note (optional)'}</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Stack spacing={1.5}>
                <TextField size="small" label="Customer name" value={customer.name ?? ''} onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  inputProps={{ maxLength: 120 }} />
                <TextField size="small" label="Customer account ID (for loyalty & CRM)" value={customerUserIdText}
                  onChange={(e) => setCustomerUserIdText(e.target.value.replace(/\D/g, ''))}
                  inputMode="numeric" placeholder="Optional numeric user ID" />
                {settings.gstEnabled && (
                  <>
                    <TextField size="small" label="Customer GSTIN (business purchase)" value={customer.gstin ?? ''}
                      onChange={(e) => setCustomer({ ...customer, gstin: e.target.value.toUpperCase().slice(0, 15) })}
                      error={!!gstinIssue} helperText={gstinIssue || 'Leave empty for a retail customer'} inputProps={{ maxLength: 15 }} />
                    <TextField size="small" select label="Place of supply" value={customer.gstin && !gstinIssue && customer.gstin.length === 15 ? customer.gstin.slice(0, 2) : (customer.placeOfSupply ?? '')}
                      disabled={!!customer.gstin} onChange={(e) => setCustomer({ ...customer, placeOfSupply: e.target.value })}
                      helperText={customer.gstin ? 'Taken from the customer GSTIN' : 'The state the goods are delivered to; another state is charged IGST'}>
                      {GST_STATES.map((s) => <MenuItem key={s.code} value={s.code}>{s.code} · {s.name}</MenuItem>)}
                    </TextField>
                  </>
                )}
                <TextField size="small" label="Note on receipt" value={note} onChange={(e) => setNote(e.target.value)} inputProps={{ maxLength: 200 }} />
              </Stack>
            </AccordionDetails>
          </Accordion>
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={busy}>Back to cart</Button>
        <Button variant="contained" color="success" size="large" disabled={busy || !state.canComplete || !!gstinIssue} onClick={complete}
          sx={{ minWidth: 200, minHeight: 48, fontWeight: 800 }}>
          {busy ? 'Saving…' : offline ? 'Complete sale (offline)' : 'Complete sale'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
