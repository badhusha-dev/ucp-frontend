// Books screens: trial balance (with each account's ledger), vouchers, day book, ageing, GST summary,
// profit and loss and balance sheet. They read /api/accounting/admin/books and /finance; the server checks permissions.
import { businessCurrency, formatMoney, requestToken } from '@ecommerce/shared-library';
import { EmptyState, ErrorState, LoadingState } from '@ecommerce/shared-library/src/ui/StateViews';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Grid, IconButton, MenuItem, Paper, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableFooter,
  TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import { AddRounded, DeleteOutlineRounded, ExpandLessRounded, ExpandMoreRounded, RefreshRounded } from '@mui/icons-material';
import axios from 'axios';
import { dateInput, tokenHasAccountingPermission } from './accountingSession';
import {
  AGEING_BUCKETS, VOUCHER_TYPES, drCr, emptyVoucher, financialYearStart, gstPreview, hasGst, lineTotals, voucherLabel,
  voucherProblem, voucherRequest, type VoucherForm,
} from './booksModel';

const api = axios.create(); // Same origin: nginx (containers) and the Vite dev proxy forward /api to the gateway.
api.interceptors.request.use((config) => {
  const token = requestToken((config.baseURL || '') + (config.url || ''));
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

type Row = Record<string, any>;
const BOOKS = '/api/accounting/admin/books';
const FINANCE = '/api/accounting/admin/finance';
const today = () => dateInput(new Date());
const daysAgo = (days: number) => dateInput(new Date(Date.now() - days * 86_400_000));
const dateText = (value: unknown) => String(value ?? '').slice(0, 10);
const canWrite = () => tokenHasAccountingPermission(requestToken(FINANCE), 'accounting:write');
const messageOf = (e: any): string => {
  const data = e?.response?.data;
  if (typeof data === 'string' && data.trim()) return data;
  if (data && typeof data === 'object') return String(data.message || data.error || data.detail || `Request failed (${e?.response?.status ?? 'error'})`);
  return e?.message || 'Request failed';
};

function useLoad<T>(url: string | null, params?: Record<string, unknown>) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const key = JSON.stringify(params ?? {});
  useEffect(() => {
    if (!url) return undefined;
    let alive = true;
    setBusy(true); setError('');
    api.get(url, { params })
      .then((r) => { if (alive) setData(r.data); })
      .catch((e) => { if (alive) setError(messageOf(e)); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, key, refresh]);
  return { data, busy, error, reload: () => setRefresh((v) => v + 1) };
}

/** The currency the books are kept in; every report asks for it so amounts are never shown in the wrong one. */
function useBooksCurrency(): string {
  const { data } = useLoad<Row>(`${FINANCE}/config`);
  return String(data?.baseCurrency || businessCurrency());
}

function Heading({ title, detail, action }: { title: string; detail: string; action?: React.ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ xs: 'flex-start', sm: 'center' }} spacing={2} sx={{ mb: 3 }}>
      <Box><Typography variant="h4" fontWeight={800}>{title}</Typography><Typography color="text.secondary">{detail}</Typography></Box>
      {action}
    </Stack>
  );
}

function Status({ busy, error, onRetry }: { busy: boolean; error: string; onRetry: () => void }) {
  if (error) return <Box sx={{ mb: 2 }}><ErrorState message={error} onRetry={onRetry} /></Box>;
  if (busy) return <LoadingState layout="cards" rows={3} label="Loading the books" />;
  return null;
}

function Filters({ children, onRefresh }: { children: React.ReactNode; onRefresh: () => void }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2 }}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
        {children}
        <Box sx={{ flex: 1 }} />
        <Tooltip title="Refresh"><IconButton onClick={onRefresh} aria-label="Refresh"><RefreshRounded /></IconButton></Tooltip>
      </Stack>
    </Paper>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <TextField size="small" type="date" label={label} value={value} onChange={(e) => onChange(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ minWidth: 170 }} />;
}

const num = { textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const;
const head = { fontWeight: 800, whiteSpace: 'nowrap' } as const;

function Amount({ value, currency, strong }: { value: unknown; currency: string; strong?: boolean }) {
  const n = Number(value || 0);
  return <span style={{ fontWeight: strong ? 800 : undefined, color: n < 0 ? '#B42318' : undefined }}>{formatMoney(n, currency)}</span>;
}

function SideAmount({ debit, credit, currency }: { debit: unknown; credit: unknown; currency: string }) {
  const v = drCr(debit, credit);
  return v.side ? <>{formatMoney(v.amount, currency)} <Typography component="span" variant="caption" color="text.secondary">{v.side}</Typography></> : <>—</>;
}

// ----------------------------------------------------------------------------------------------- trial balance

export function TrialBalancePage() {
  const currency = useBooksCurrency();
  const [start, setStart] = useState(financialYearStart());
  const [end, setEnd] = useState(today());
  const [includeZero, setIncludeZero] = useState(false);
  const [ledgerFor, setLedgerFor] = useState<Row | null>(null);
  const { data, busy, error, reload } = useLoad<Row>(`${BOOKS}/trial-balance`, { startDate: start || undefined, endDate: end, currency, includeZero });
  const accounts: Row[] = data?.accounts ?? [];
  return (
    <Box>
      <Heading title="Trial balance" detail={`Every account's opening balance, movements and closing balance, in ${currency}. Select an account to see its ledger.`}
        action={data ? <Chip color={data.balanced ? 'success' : 'error'} label={data.balanced ? 'Debits equal credits' : 'Not balanced'} /> : undefined} />
      <Filters onRefresh={reload}>
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
        <FormControlLabel control={<Switch checked={includeZero} onChange={(e) => setIncludeZero(e.target.checked)} />} label="Show accounts with no balance" />
      </Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={head}>Code</TableCell><TableCell sx={head}>Account</TableCell><TableCell sx={head}>Type</TableCell>
                <TableCell sx={{ ...head, ...num }}>Opening</TableCell><TableCell sx={{ ...head, ...num }}>Debit</TableCell>
                <TableCell sx={{ ...head, ...num }}>Credit</TableCell><TableCell sx={{ ...head, ...num }}>Closing</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {accounts.map((r) => (
                <TableRow hover key={r.accountCode} sx={{ cursor: 'pointer' }} onClick={() => setLedgerFor(r)}>
                  <TableCell>{r.accountCode}</TableCell>
                  <TableCell sx={{ fontWeight: 650 }}>{r.accountName}</TableCell>
                  <TableCell><Chip size="small" variant="outlined" label={r.accountType} /></TableCell>
                  <TableCell sx={num}><Amount value={r.openingBalance} currency={currency} /></TableCell>
                  <TableCell sx={num}><Amount value={r.periodDebit} currency={currency} /></TableCell>
                  <TableCell sx={num}><Amount value={r.periodCredit} currency={currency} /></TableCell>
                  <TableCell sx={num}><SideAmount debit={r.closingDebit} credit={r.closingCredit} currency={currency} /></TableCell>
                </TableRow>
              ))}
              {!accounts.length && <TableRow><TableCell colSpan={7}><EmptyState compact title="No postings in this period." hint="Widen the dates, or turn on accounts with no balance." /></TableCell></TableRow>}
            </TableBody>
            {accounts.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} sx={head}>Total</TableCell>
                  <TableCell sx={{ ...head, ...num }}><Amount value={data.totalPeriodDebit} currency={currency} strong /></TableCell>
                  <TableCell sx={{ ...head, ...num }}><Amount value={data.totalPeriodCredit} currency={currency} strong /></TableCell>
                  <TableCell sx={{ ...head, ...num }}>
                    {formatMoney(Number(data.totalClosingDebit || 0), currency)} Dr / {formatMoney(Number(data.totalClosingCredit || 0), currency)} Cr
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </TableContainer>
      )}
      {ledgerFor && <AccountLedgerDialog account={ledgerFor} start={start} end={end} currency={currency} onClose={() => setLedgerFor(null)} />}
    </Box>
  );
}

function AccountLedgerDialog({ account, start, end, currency, onClose }: { account: Row; start: string; end: string; currency: string; onClose: () => void }) {
  const { data, busy, error, reload } = useLoad<Row>(`${BOOKS}/accounts/${encodeURIComponent(account.accountCode)}/ledger`, { startDate: start || undefined, endDate: end, currency });
  const entries: Row[] = data?.entries ?? [];
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>
        {account.accountCode} · {account.accountName}
        <Typography variant="body2" color="text.secondary">Account ledger in {currency}, {start || 'from the start'} to {end}</Typography>
      </DialogTitle>
      <DialogContent dividers>
        <Status busy={busy && !data} error={error} onRetry={reload} />
        {data && (
          <>
            <Stack direction="row" spacing={3} sx={{ mb: 2 }}>
              <Typography>Opening: <b>{formatMoney(Number(data.openingBalance || 0), currency)}</b></Typography>
              <Typography>Closing: <b>{formatMoney(Number(data.closingBalance || 0), currency)}</b></Typography>
              <Typography color="text.secondary">Normal balance: {data.normalBalance === 'CREDIT' ? 'Credit' : 'Debit'}</Typography>
            </Stack>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead><TableRow>
                  <TableCell sx={head}>Date</TableCell><TableCell sx={head}>Entry</TableCell><TableCell sx={head}>Description</TableCell><TableCell sx={head}>Reference</TableCell>
                  <TableCell sx={{ ...head, ...num }}>Debit</TableCell><TableCell sx={{ ...head, ...num }}>Credit</TableCell><TableCell sx={{ ...head, ...num }}>Balance</TableCell>
                </TableRow></TableHead>
                <TableBody>
                  {entries.map((e, i) => (
                    <TableRow key={`${e.entryId}-${i}`}>
                      <TableCell>{dateText(e.date)}</TableCell><TableCell>{e.entryNumber}</TableCell>
                      <TableCell>{e.lineDescription || e.description}</TableCell>
                      <TableCell>{e.referenceType ? `${e.referenceType} ${e.referenceId ?? ''}` : '—'}</TableCell>
                      <TableCell sx={num}>{Number(e.debit) ? formatMoney(Number(e.debit), currency) : ''}</TableCell>
                      <TableCell sx={num}>{Number(e.credit) ? formatMoney(Number(e.credit), currency) : ''}</TableCell>
                      <TableCell sx={num}><Amount value={e.runningBalance} currency={currency} /></TableCell>
                    </TableRow>
                  ))}
                  {!entries.length && <TableRow><TableCell colSpan={7}><EmptyState compact title="No entries on this account in the period." /></TableCell></TableRow>}
                </TableBody>
              </Table>
            </TableContainer>
            {data.truncated && <Alert severity="info" sx={{ mt: 2 }}>Showing the first entries only. Narrow the dates to see the rest.</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

// ----------------------------------------------------------------------------------------------------- vouchers

export function VouchersPage() {
  const currency = useBooksCurrency();
  const [type, setType] = useState('');
  const [start, setStart] = useState(daysAgo(30));
  const [end, setEnd] = useState(today());
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const { data, busy, error, reload } = useLoad<Row[]>(`${FINANCE}/vouchers`, { type: type || undefined, startDate: start, endDate: end });
  const rows = data ?? [];
  return (
    <Box>
      <Heading title="Vouchers" detail="Receipts, payments, sales, purchases, contra and journal vouchers. Each one posts a balanced journal straight to the books."
        action={canWrite() ? <Button variant="contained" startIcon={<AddRounded />} onClick={() => setCreating(true)}>New voucher</Button> : undefined} />
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
      <Filters onRefresh={reload}>
        <TextField select size="small" label="Type" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 170 }}>
          <MenuItem value="">All types</MenuItem>
          {VOUCHER_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
        </TextField>
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
      </Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={head}>Date</TableCell><TableCell sx={head}>Number</TableCell><TableCell sx={head}>Type</TableCell>
              <TableCell sx={head}>Party</TableCell><TableCell sx={head}>Narration</TableCell>
              <TableCell sx={{ ...head, ...num }}>Amount</TableCell><TableCell sx={{ ...head, ...num }}>GST</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {rows.map((v) => (
                <TableRow hover key={v.id} sx={{ cursor: 'pointer' }} onClick={() => setViewing(Number(v.id))}>
                  <TableCell>{dateText(v.date)}</TableCell><TableCell sx={{ fontWeight: 700 }}>{v.number}</TableCell>
                  <TableCell><Chip size="small" label={voucherLabel(v.type)} /></TableCell>
                  <TableCell>{v.party || '—'}</TableCell><TableCell>{v.narration || '—'}</TableCell>
                  <TableCell sx={num}><Amount value={v.amount} currency={v.currency || currency} /></TableCell>
                  <TableCell sx={num}>{Number(v.taxAmount) ? formatMoney(Number(v.taxAmount), v.currency || currency) : '—'}</TableCell>
                </TableRow>
              ))}
              {!rows.length && <TableRow><TableCell colSpan={7}><EmptyState compact title="No vouchers in this period." hint={canWrite() ? 'Use New voucher to record a receipt, payment, sale or purchase.' : 'Change the type or the dates above.'} /></TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {creating && <NewVoucherDialog currency={currency} onClose={() => setCreating(false)}
        onSaved={(v) => { setCreating(false); setNotice(`${voucherLabel(v.type)} voucher ${v.number} posted.${v.invoiceMarkedPaid ? ' The invoice is now marked paid.' : ''}`); reload(); }} />}
      {viewing !== null && <VoucherDialog id={viewing} currency={currency} onClose={() => setViewing(null)} />}
    </Box>
  );
}

function VoucherDialog({ id, currency, onClose }: { id: number; currency: string; onClose: () => void }) {
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/vouchers/${id}`);
  const lines: Row[] = data?.lines ?? [];
  const cur = data?.currency || currency;
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{data ? `${voucherLabel(data.type)} voucher ${data.number}` : 'Voucher'}</DialogTitle>
      <DialogContent dividers>
        <Status busy={busy && !data} error={error} onRetry={reload} />
        {data && (
          <>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={6} sm={3}><Typography variant="caption" color="text.secondary">Date</Typography><Typography>{dateText(data.date)}</Typography></Grid>
              <Grid item xs={6} sm={3}><Typography variant="caption" color="text.secondary">Party</Typography><Typography>{data.party || '—'}</Typography></Grid>
              <Grid item xs={6} sm={3}><Typography variant="caption" color="text.secondary">Reference</Typography><Typography>{data.referenceId || '—'}</Typography></Grid>
              <Grid item xs={6} sm={3}><Typography variant="caption" color="text.secondary">Amount</Typography><Typography fontWeight={800}>{formatMoney(Number(data.amount || 0), cur)}</Typography></Grid>
              {data.narration && <Grid item xs={12}><Typography variant="caption" color="text.secondary">Narration</Typography><Typography>{data.narration}</Typography></Grid>}
            </Grid>
            <JournalLinesTable lines={lines} currency={cur} />
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}

function JournalLinesTable({ lines, currency }: { lines: Row[]; currency: string }) {
  const debit = lines.reduce((s, l) => s + Number(l.debitAmount || 0), 0);
  const credit = lines.reduce((s, l) => s + Number(l.creditAmount || 0), 0);
  return (
    <Table size="small">
      <TableHead><TableRow>
        <TableCell sx={head}>Account</TableCell><TableCell sx={head}>Description</TableCell>
        <TableCell sx={{ ...head, ...num }}>Debit</TableCell><TableCell sx={{ ...head, ...num }}>Credit</TableCell>
      </TableRow></TableHead>
      <TableBody>
        {lines.map((l, i) => (
          <TableRow key={i}>
            <TableCell>{l.accountCode} · {l.accountName}</TableCell><TableCell>{l.description || '—'}</TableCell>
            <TableCell sx={num}>{Number(l.debitAmount) ? formatMoney(Number(l.debitAmount), currency) : ''}</TableCell>
            <TableCell sx={num}>{Number(l.creditAmount) ? formatMoney(Number(l.creditAmount), currency) : ''}</TableCell>
          </TableRow>
        ))}
        <TableRow>
          <TableCell colSpan={2} sx={head}>Total</TableCell>
          <TableCell sx={{ ...head, ...num }}>{formatMoney(debit, currency)}</TableCell>
          <TableCell sx={{ ...head, ...num }}>{formatMoney(credit, currency)}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

function NewVoucherDialog({ currency, onClose, onSaved }: { currency: string; onClose: () => void; onSaved: (voucher: Row) => void }) {
  const [form, setForm] = useState<VoucherForm>(() => emptyVoucher(today()));
  const [key] = useState(() => crypto.randomUUID()); // one key per dialog, so a double click or a retry posts once
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [touched, setTouched] = useState(false);
  const set = (patch: Partial<VoucherForm>) => setForm((f) => ({ ...f, ...patch }));
  const meta = VOUCHER_TYPES.find((t) => t.value === form.type);
  const problem = voucherProblem(form);
  const amount = Number(form.amount || 0);
  const gst = hasGst(form.type) && amount > 0 ? gstPreview(amount, Number(form.gstRate || 0), form.supplyType) : null;
  const totals = form.type === 'JOURNAL' ? lineTotals(form.lines) : null;
  const save = async () => {
    setTouched(true);
    if (problem) return;
    setSaving(true); setFailure('');
    try {
      const r = await api.post(`${FINANCE}/vouchers`, voucherRequest(form, key, currency));
      onSaved(r.data);
    } catch (e) {
      setFailure(messageOf(e));
    } finally {
      setSaving(false);
    }
  };
  const setLine = (i: number, patch: Partial<VoucherForm['lines'][number]>) =>
    set({ lines: form.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  return (
    <Dialog open onClose={saving ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>New voucher</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth size="small" label="Voucher type" value={form.type} onChange={(e) => set({ type: e.target.value as VoucherForm['type'] })}
                helperText={meta?.hint || 'What are you recording?'}>
                {VOUCHER_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}><DateField label="Voucher date" value={form.date} onChange={(v) => set({ date: v })} /></Grid>
          </Grid>
          {form.type && form.type !== 'JOURNAL' && (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={hasGst(form.type) ? 4 : 6}>
                <TextField fullWidth size="small" type="number" label={hasGst(form.type) ? `Taxable amount (${currency})` : `Amount (${currency})`} value={form.amount}
                  onChange={(e) => set({ amount: e.target.value })} inputProps={{ min: 0, step: '0.01' }} />
              </Grid>
              {hasGst(form.type) && <>
                <Grid item xs={6} sm={4}><TextField fullWidth size="small" type="number" label="GST rate (%)" value={form.gstRate} onChange={(e) => set({ gstRate: e.target.value })} helperText="Leave blank for no GST" /></Grid>
                <Grid item xs={6} sm={4}>
                  <TextField select fullWidth size="small" label="Supply" value={form.supplyType} onChange={(e) => set({ supplyType: e.target.value as 'INTRA' | 'INTER' })}>
                    <MenuItem value="INTRA">Within the state (CGST + SGST)</MenuItem>
                    <MenuItem value="INTER">Between states (IGST)</MenuItem>
                  </TextField>
                </Grid>
              </>}
              {gst && gst.tax > 0 && (
                <Grid item xs={12}>
                  <Alert severity="info" icon={false}>
                    {form.supplyType === 'INTER' ? `IGST ${formatMoney(gst.igst, currency)}` : `CGST ${formatMoney(gst.cgst, currency)} + SGST ${formatMoney(gst.sgst, currency)}`}
                    {' '}· Total {formatMoney(gst.total, currency)}
                  </Alert>
                </Grid>
              )}
              <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={meta?.account || 'Account'} value={form.accountCode} onChange={(e) => set({ accountCode: e.target.value })} helperText="Account code; leave blank for the default" /></Grid>
              <Grid item xs={12} sm={6}><TextField fullWidth size="small" label={meta?.counter || 'Counter account'} value={form.counterAccountCode} onChange={(e) => set({ counterAccountCode: e.target.value })} helperText="Account code; leave blank for the default" /></Grid>
            </Grid>
          )}
          {form.type === 'JOURNAL' && (
            <Box>
              <Table size="small">
                <TableHead><TableRow>
                  <TableCell sx={head}>Account code</TableCell><TableCell sx={head}>Debit</TableCell><TableCell sx={head}>Credit</TableCell><TableCell />
                </TableRow></TableHead>
                <TableBody>
                  {form.lines.map((l, i) => (
                    <TableRow key={i}>
                      <TableCell><TextField size="small" value={l.accountCode} onChange={(e) => setLine(i, { accountCode: e.target.value })} placeholder="e.g. 5200" /></TableCell>
                      <TableCell><TextField size="small" type="number" value={l.debitAmount} onChange={(e) => setLine(i, { debitAmount: e.target.value })} /></TableCell>
                      <TableCell><TextField size="small" type="number" value={l.creditAmount} onChange={(e) => setLine(i, { creditAmount: e.target.value })} /></TableCell>
                      <TableCell>
                        <IconButton aria-label="Remove line" disabled={form.lines.length <= 2} onClick={() => set({ lines: form.lines.filter((_, j) => j !== i) })}><DeleteOutlineRounded /></IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                <Button startIcon={<AddRounded />} onClick={() => set({ lines: [...form.lines, { accountCode: '', debitAmount: '', creditAmount: '' }] })}>Add line</Button>
                {totals && <Typography color={totals.balanced ? 'success.main' : 'text.secondary'}>Debits {formatMoney(totals.debit, currency)} · Credits {formatMoney(totals.credit, currency)}</Typography>}
              </Stack>
            </Box>
          )}
          {form.type && (
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField select fullWidth size="small" label="Party type" value={form.partyType} onChange={(e) => set({ partyType: e.target.value as VoucherForm['partyType'] })}>
                  <MenuItem value="">None</MenuItem><MenuItem value="CUSTOMER">Customer</MenuItem><MenuItem value="SUPPLIER">Supplier</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Party name" value={form.party} onChange={(e) => set({ party: e.target.value })} /></Grid>
              <Grid item xs={12} sm={4}><TextField fullWidth size="small" label="Reference" value={form.referenceId} onChange={(e) => set({ referenceId: e.target.value })}
                helperText={form.type === 'RECEIPT' ? 'An invoice number marks that invoice paid' : 'Bill or document number'} /></Grid>
              <Grid item xs={12}><TextField fullWidth size="small" label="Narration" value={form.narration} onChange={(e) => set({ narration: e.target.value })} /></Grid>
            </Grid>
          )}
          {touched && problem && <Alert severity="warning">{problem}</Alert>}
          {failure && <Alert severity="error">{failure}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={saving || !form.type}>{saving ? 'Posting…' : 'Post voucher'}</Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------- day book

export function DayBookPage() {
  const currency = useBooksCurrency();
  const [start, setStart] = useState(daysAgo(30));
  const [end, setEnd] = useState(today());
  const [voucherType, setVoucherType] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/day-book`, { startDate: start, endDate: end, voucherType: voucherType || undefined });
  const entries: Row[] = data?.entries ?? [];
  return (
    <Box>
      <Heading title="Day book" detail="Every journal posted in the period, day by day, with its debit and credit lines." />
      <Filters onRefresh={reload}>
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
        <TextField select size="small" label="Voucher type" value={voucherType} onChange={(e) => setVoucherType(e.target.value)} sx={{ minWidth: 170 }}>
          <MenuItem value="">All entries</MenuItem>
          {VOUCHER_TYPES.map((t) => <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>)}
        </TextField>
      </Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead><TableRow>
              <TableCell /><TableCell sx={head}>Date</TableCell><TableCell sx={head}>Entry</TableCell><TableCell sx={head}>Voucher</TableCell>
              <TableCell sx={head}>Description</TableCell><TableCell sx={{ ...head, ...num }}>Debit</TableCell><TableCell sx={{ ...head, ...num }}>Credit</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {entries.map((e) => {
                const id = String(e.entryId);
                return (
                  <React.Fragment key={id}>
                    <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))}>
                      <TableCell padding="checkbox">{open[id] ? <ExpandLessRounded fontSize="small" /> : <ExpandMoreRounded fontSize="small" />}</TableCell>
                      <TableCell>{dateText(e.date)}</TableCell><TableCell>{e.entryNumber}</TableCell>
                      <TableCell>{e.voucherNumber ? `${e.voucherNumber} · ${voucherLabel(e.voucherType)}` : (e.referenceType || '—')}</TableCell>
                      <TableCell>{e.description}</TableCell>
                      <TableCell sx={num}><Amount value={e.debit} currency={currency} /></TableCell>
                      <TableCell sx={num}><Amount value={e.credit} currency={currency} /></TableCell>
                    </TableRow>
                    {open[id] && ((e.lines ?? []) as Row[]).map((l, i) => (
                      <TableRow key={`${id}-${i}`} sx={{ bgcolor: 'action.hover' }}>
                        <TableCell /><TableCell colSpan={3} sx={{ pl: 4, color: 'text.secondary' }}>{l.accountCode} · {l.accountName}</TableCell>
                        <TableCell sx={{ color: 'text.secondary' }}>{l.description || ''}</TableCell>
                        <TableCell sx={num}>{Number(l.debitAmount) ? formatMoney(Number(l.debitAmount), l.currency || currency) : ''}</TableCell>
                        <TableCell sx={num}>{Number(l.creditAmount) ? formatMoney(Number(l.creditAmount), l.currency || currency) : ''}</TableCell>
                      </TableRow>
                    ))}
                  </React.Fragment>
                );
              })}
              {!entries.length && <TableRow><TableCell colSpan={7}><EmptyState compact title="Nothing was posted in this period." /></TableCell></TableRow>}
            </TableBody>
            {entries.length > 0 && (
              <TableFooter><TableRow>
                <TableCell colSpan={5} sx={head}>Total ({entries.length} entries)</TableCell>
                <TableCell sx={{ ...head, ...num }}><Amount value={data.totalDebit} currency={currency} strong /></TableCell>
                <TableCell sx={{ ...head, ...num }}><Amount value={data.totalCredit} currency={currency} strong /></TableCell>
              </TableRow></TableFooter>
            )}
          </Table>
        </TableContainer>
      )}
      {data?.truncated && <Alert severity="info" sx={{ mt: 2 }}>Showing the first entries only. Narrow the dates to see the rest.</Alert>}
    </Box>
  );
}

// ------------------------------------------------------------------------------------------------------ ageing

export function AgeingPage() {
  const currency = useBooksCurrency();
  const [side, setSide] = useState<'receivables' | 'payables'>('receivables');
  const [asOf, setAsOf] = useState(today());
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/ageing/${side}`, { asOf, currency });
  const parties: Row[] = data?.parties ?? [];
  return (
    <Box>
      <Heading title="Ageing" detail="How long money has been owed, grouped by customer or supplier." />
      <Paper variant="outlined" sx={{ mb: 2, borderRadius: 2 }}>
        <Tabs value={side} onChange={(_, v) => setSide(v)}>
          <Tab value="receivables" label="Receivables (owed to you)" />
          <Tab value="payables" label="Payables (you owe)" />
        </Tabs>
      </Paper>
      <Filters onRefresh={reload}><DateField label="As of" value={asOf} onChange={setAsOf} /></Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead><TableRow>
                <TableCell sx={head}>{side === 'receivables' ? 'Customer' : 'Supplier'}</TableCell>
                {AGEING_BUCKETS.map((b) => <TableCell key={b.key} sx={{ ...head, ...num }}>{b.label}</TableCell>)}
                <TableCell sx={{ ...head, ...num }}>Total</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {parties.map((p) => (
                  <TableRow hover key={p.party}>
                    <TableCell sx={{ fontWeight: 650 }}>{p.party}</TableCell>
                    {AGEING_BUCKETS.map((b) => <TableCell key={b.key} sx={num}>{Number(p[b.key]) ? <Amount value={p[b.key]} currency={currency} /> : '—'}</TableCell>)}
                    <TableCell sx={num}><Amount value={p.total} currency={currency} strong /></TableCell>
                  </TableRow>
                ))}
                {!parties.length && <TableRow><TableCell colSpan={7}><EmptyState compact title={side === 'receivables' ? 'Nothing is owed to you.' : 'You owe nothing.'} hint="Open invoices, bills and credit vouchers show up here." /></TableCell></TableRow>}
              </TableBody>
              {parties.length > 0 && (
                <TableFooter><TableRow>
                  <TableCell sx={head}>Total</TableCell>
                  {AGEING_BUCKETS.map((b) => <TableCell key={b.key} sx={{ ...head, ...num }}><Amount value={data.totals?.[b.key]} currency={currency} strong /></TableCell>)}
                  <TableCell sx={{ ...head, ...num }}><Amount value={data.totals?.total} currency={currency} strong /></TableCell>
                </TableRow></TableFooter>
              )}
            </Table>
          </TableContainer>
          {data.basis && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>{data.basis}</Typography>}
        </>
      )}
    </Box>
  );
}

// ------------------------------------------------------------------------------------------------- GST summary

export function GstSummaryPage() {
  const currency = useBooksCurrency();
  const now = new Date();
  const [start, setStart] = useState(dateInput(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [end, setEnd] = useState(today());
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/gst-summary`, { startDate: start, endDate: end, currency });
  const net = Number(data?.netPayable || 0);
  const card = (title: string, values: Row | undefined, tint: string) => (
    <Card variant="outlined" sx={{ borderRadius: 3, height: '100%' }}>
      <CardContent>
        <Typography fontWeight={800} sx={{ mb: 1.5, color: tint }}>{title}</Typography>
        {[['cgst', 'CGST'], ['sgst', 'SGST'], ['igst', 'IGST'], ['other', 'Other tax']].map(([k, label]) => (
          <Stack key={k} direction="row" justifyContent="space-between" sx={{ py: 0.6 }}><Typography color="text.secondary">{label}</Typography><Typography>{formatMoney(Number(values?.[k] || 0), currency)}</Typography></Stack>
        ))}
        <Stack direction="row" justifyContent="space-between" sx={{ pt: 1, mt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
          <Typography fontWeight={800}>Total</Typography><Typography fontWeight={800}>{formatMoney(Number(values?.total || 0), currency)}</Typography>
        </Stack>
      </CardContent>
    </Card>
  );
  return (
    <Box>
      <Heading title="GST summary" detail="Output tax collected against input tax credit, from the GST accounts in the books." />
      <Filters onRefresh={reload}>
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
      </Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <>
          <Grid container spacing={2}>
            <Grid item xs={12} md={4}>{card('Output tax (on sales)', data.outputTax, '#B42318')}</Grid>
            <Grid item xs={12} md={4}>{card('Input tax credit (on purchases)', data.inputTax, '#067647')}</Grid>
            <Grid item xs={12} md={4}>
              <Card sx={{ borderRadius: 3, height: '100%', bgcolor: '#1E1B4B', color: '#fff' }}>
                <CardContent>
                  <Typography fontWeight={800} sx={{ opacity: 0.8 }}>{net >= 0 ? 'Net GST payable' : 'Input credit carried forward'}</Typography>
                  <Typography variant="h3" fontWeight={900} sx={{ my: 1.5 }}>{formatMoney(Math.abs(net), currency)}</Typography>
                  <Typography variant="body2" sx={{ opacity: 0.8 }}>{dateText(data.startDate)} to {dateText(data.endDate)}</Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
          {data.note && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>{data.note}</Typography>}
        </>
      )}
    </Box>
  );
}

// --------------------------------------------------------------------------------------- profit and loss, balance sheet

function StatementSection({ title, rows, total, currency, totalLabel }: { title: string; rows: Row[]; total: unknown; currency: string; totalLabel?: string }) {
  return (
    <>
      <TableRow><TableCell colSpan={2} sx={{ ...head, bgcolor: 'action.hover' }}>{title}</TableCell></TableRow>
      {rows.map((r) => (
        <TableRow key={r.accountCode}>
          <TableCell sx={{ pl: 4 }}>{r.accountCode === 'P&L' ? r.name : `${r.accountCode} · ${r.name}`}</TableCell>
          <TableCell sx={num}><Amount value={r.amount} currency={currency} /></TableCell>
        </TableRow>
      ))}
      {!rows.length && <TableRow><TableCell colSpan={2} sx={{ pl: 4, color: 'text.secondary' }}>Nothing posted</TableCell></TableRow>}
      <TableRow>
        <TableCell sx={head}>{totalLabel || `Total ${title.toLowerCase()}`}</TableCell>
        <TableCell sx={{ ...head, ...num }}><Amount value={total} currency={currency} strong /></TableCell>
      </TableRow>
    </>
  );
}

export function ProfitLossPage() {
  const currency = useBooksCurrency();
  const [start, setStart] = useState(financialYearStart());
  const [end, setEnd] = useState(today());
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/profit-loss`, { startDate: start, endDate: end, currency });
  const netProfit = Number(data?.netProfit || 0);
  return (
    <Box>
      <Heading title="Profit & loss" detail={`Income less cost of goods and expenses, from the posted journals, in ${currency}.`}
        action={data ? <Chip color={netProfit >= 0 ? 'success' : 'error'} label={`${netProfit >= 0 ? 'Net profit' : 'Net loss'} ${formatMoney(Math.abs(netProfit), currency)}`} /> : undefined} />
      <Filters onRefresh={reload}>
        <DateField label="From" value={start} onChange={setStart} />
        <DateField label="To" value={end} onChange={setEnd} />
      </Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <TableContainer component={Paper} variant="outlined" sx={{ maxWidth: 820 }}>
          <Table size="small">
            <TableBody>
              <StatementSection title="Income" rows={data.income ?? []} total={data.totalIncome} currency={currency} />
              <StatementSection title="Cost of goods sold" rows={data.costOfGoodsSold ?? []} total={data.totalCostOfGoodsSold} currency={currency} />
              <TableRow><TableCell sx={head}>Gross profit</TableCell><TableCell sx={{ ...head, ...num }}><Amount value={data.grossProfit} currency={currency} strong /></TableCell></TableRow>
              <StatementSection title="Expenses" rows={data.expenses ?? []} total={data.totalExpenses} currency={currency} />
              <TableRow sx={{ bgcolor: netProfit >= 0 ? '#ECFDF3' : '#FEF3F2' }}>
                <TableCell sx={{ ...head, fontSize: 16 }}>{netProfit >= 0 ? 'Net profit' : 'Net loss'}</TableCell>
                <TableCell sx={{ ...head, ...num, fontSize: 16 }}><Amount value={netProfit} currency={currency} strong /></TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
}

export function BalanceSheetPage() {
  const currency = useBooksCurrency();
  const [asOf, setAsOf] = useState(today());
  const { data, busy, error, reload } = useLoad<Row>(`${FINANCE}/balance-sheet`, { asOf, currency });
  const liabilitiesAndEquity = useMemo(() => Number(data?.totalLiabilities || 0) + Number(data?.totalEquity || 0), [data]);
  return (
    <Box>
      <Heading title="Balance sheet" detail={`What the business owns and owes on a date, in ${currency}. Profit to date is shown under equity.`}
        action={data ? <Chip color={data.balanced ? 'success' : 'error'} label={data.balanced ? 'Assets = liabilities + equity' : `Out by ${formatMoney(Number(data.difference || 0), currency)}`} /> : undefined} />
      <Filters onRefresh={reload}><DateField label="As of" value={asOf} onChange={setAsOf} /></Filters>
      <Status busy={busy && !data} error={error} onRetry={reload} />
      {data && (
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small"><TableBody>
                <StatementSection title="Assets" rows={data.assets ?? []} total={data.totalAssets} currency={currency} />
              </TableBody></Table>
            </TableContainer>
          </Grid>
          <Grid item xs={12} md={6}>
            <TableContainer component={Paper} variant="outlined">
              <Table size="small"><TableBody>
                <StatementSection title="Liabilities" rows={data.liabilities ?? []} total={data.totalLiabilities} currency={currency} />
                <StatementSection title="Equity" rows={data.equity ?? []} total={data.totalEquity} currency={currency} />
                <TableRow><TableCell sx={head}>Total liabilities and equity</TableCell><TableCell sx={{ ...head, ...num }}><Amount value={liabilitiesAndEquity} currency={currency} strong /></TableCell></TableRow>
              </TableBody></Table>
            </TableContainer>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
