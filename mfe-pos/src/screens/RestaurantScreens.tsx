import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, LinearProgress, Paper, Stack,
  TextField, Tooltip, Typography,
} from '@mui/material';
import {
  AddRounded, DeleteOutlineRounded, DoneAllRounded, DoneRounded, EditNoteRounded, PointOfSaleRounded, PrintRounded, RemoveRounded, RestaurantRounded,
  SearchRounded, SendRounded, TableRestaurantRounded,
} from '@mui/icons-material';
import { ErrorState, LoadingState } from '@ecommerce/shared-library/src/ui/StateViews';
import { posApi, type DiningTable, type Kot, type Me, type TableOrder, type TableOrderLine } from '../api';
import { minutesSince, round2, type CatalogItem } from '../posModel';
import { money, time } from '../format';
import { printReceipt } from '../components/ReceiptView';
import { useOnline } from '../connection';

const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

/** A kitchen order ticket as printed for the kitchen: big quantities, notes, no prices. */
export function KotTicket({ kot, guests }: { kot: Kot; guests?: number }) {
  return (
    <Box className="pos-receipt" sx={{ fontFamily: '"Roboto Mono", ui-monospace, Menlo, Consolas, monospace', fontSize: 14, color: '#0F172A',
      maxWidth: 320, mx: 'auto', bgcolor: '#fff', p: 2, borderRadius: 2, border: '1px dashed #CBD5E1' }}>
      <Typography align="center" sx={{ fontFamily: 'inherit', fontWeight: 800, fontSize: 18 }}>KOT {kot.kotNumber}</Typography>
      <Typography align="center" sx={{ fontFamily: 'inherit', fontWeight: 800, fontSize: 22 }}>{kot.tableName}</Typography>
      <Typography align="center" sx={{ fontFamily: 'inherit', fontSize: 12, color: '#475569' }}>
        {time(kot.createdAt)}{guests ? ` · ${guests} guest${guests === 1 ? '' : 's'}` : ''}{kot.createdByEmail ? ` · ${kot.createdByEmail.split('@')[0]}` : ''}
      </Typography>
      <Divider sx={{ my: 1, borderStyle: 'dashed' }} />
      {kot.lines.map((line, i) => (
        <Box key={i} sx={{ py: 0.5, textDecoration: line.voided ? 'line-through' : 'none', color: line.voided ? '#94A3B8' : 'inherit' }}>
          <Box sx={{ display: 'flex', gap: 1.5 }}><strong style={{ minWidth: 28 }}>{line.quantity}×</strong><span style={{ fontWeight: 600 }}>{line.name}</span></Box>
          {line.note && <Box sx={{ pl: 5, fontSize: 12, fontStyle: 'italic' }}>→ {line.note}</Box>}
          {line.voided && <Box sx={{ pl: 5, fontSize: 12 }}>VOID</Box>}
        </Box>
      ))}
    </Box>
  );
}

/** Tables: seat guests, take their order, send it to the kitchen, then bill it at the till. */
export function TablesScreen({ me, can, onBill }: { me: Me; can: (p: string) => boolean; onBill: (order: TableOrder) => void }) {
  const online = useOnline();
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<TableOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [seating, setSeating] = useState<DiningTable | null>(null);
  const [guests, setGuests] = useState('2');
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<CatalogItem[]>([]);
  const [noteFor, setNoteFor] = useState<TableOrderLine | null>(null);
  const [noteText, setNoteText] = useState('');
  const [voiding, setVoiding] = useState<TableOrderLine | null>(null);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [printKot, setPrintKot] = useState<Kot | null>(null);
  const supervisor = can('pos:discount') || can('pos:manage');
  const m = (value: number) => money(value, me.settings.currency);

  const loadTables = useCallback(async () => {
    try { setTables(await posApi.tables()); setError(''); }
    catch (cause) { setError(message(cause, 'Tables could not be loaded.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void loadTables();
    const timer = window.setInterval(() => void loadTables(), 20000);
    return () => window.clearInterval(timer);
  }, [loadTables]);

  useEffect(() => {
    if (!order) return;
    let active = true;
    const timer = window.setTimeout(() => {
      posApi.catalog(search, 24).then((items) => { if (active) setProducts(items); }).catch(() => { if (active) setProducts([]); });
    }, search ? 250 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search, order?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (action: () => Promise<TableOrder>, done?: string) => {
    setBusy(true);
    try {
      const next = await action();
      setOrder(next.status === 'OPEN' ? next : null);
      if (done) setNotice(done);
      void loadTables();
      return next;
    } catch (cause) {
      setNotice('');
      setError(message(cause, 'That did not work.'));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const openTable = async (table: DiningTable) => {
    setError('');
    if (table.openOrder) await act(() => posApi.tableOrder(table.openOrder!.id));
    else { setSeating(table); setGuests(String(Math.min(table.seats, 2))); }
  };

  const unsent = order?.lines.filter((l) => l.status === 'NEW') ?? [];
  const sent = order?.lines.filter((l) => l.status !== 'NEW') ?? [];
  const running = useMemo(() => round2((order?.lines ?? []).filter((l) => l.status !== 'VOID').reduce((s, l) => s + Number(l.unitPrice ?? 0) * l.quantity, 0)), [order]);
  const areas = useMemo(() => {
    const groups = new Map<string, DiningTable[]>();
    for (const t of tables.filter((x) => x.active)) groups.set(t.area || 'Tables', [...(groups.get(t.area || 'Tables') ?? []), t]);
    return [...groups.entries()];
  }, [tables]);

  const sendToKitchen = async () => {
    if (!order) return;
    const next = await act(() => posApi.sendToKitchen(order.id), 'Sent to the kitchen.');
    if (next && next.kots.length) setPrintKot(next.kots[next.kots.length - 1]);
  };

  if (loading && tables.length === 0) return <LoadingState layout="cards" rows={3} label="Loading tables" />;
  if (error && tables.length === 0) return <ErrorState message={error} onRetry={() => void loadTables()} />;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) 460px' }, gap: 2, alignItems: 'start' }}>
      <Paper variant="outlined" sx={{ p: { xs: 1.5, md: 2 }, borderRadius: 3 }}>
        {!online && <Alert severity="warning" sx={{ mb: 1.5 }}>Table orders need a connection to the server. Tables update when the till is back online.</Alert>}
        {error && tables.length > 0 && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 1.5 }}>{error}</Alert>}
        {tables.filter((t) => t.active).length === 0 && (
          <Stack alignItems="center" spacing={1} sx={{ py: 8, color: 'text.secondary', textAlign: 'center' }}>
            <TableRestaurantRounded sx={{ fontSize: 44 }} />
            <Typography fontWeight={700}>No tables yet</Typography>
            <Typography variant="body2">{can('pos:manage') ? 'Add tables in Store settings.' : 'Ask a store manager to add tables in Store settings.'}</Typography>
          </Stack>
        )}
        {areas.map(([area, list]) => (
          <Box key={area} sx={{ mb: 2 }}>
            <Typography variant="overline" color="text.secondary">{area}</Typography>
            <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))' }}>
              {list.map((t) => {
                const busyTable = !!t.openOrder;
                const selected = order?.tableId === t.id;
                return (
                  <Paper key={t.id} component="button" type="button" variant="outlined" onClick={() => void openTable(t)} aria-label={`${t.name}, ${busyTable ? 'occupied' : 'free'}`}
                    sx={{ p: 1.5, borderRadius: 2.5, cursor: 'pointer', font: 'inherit', textAlign: 'left', minHeight: 104, display: 'flex', flexDirection: 'column', gap: 0.5,
                      bgcolor: busyTable ? 'rgba(245,158,11,.08)' : '#fff', borderColor: selected ? 'primary.main' : busyTable ? '#F59E0B' : 'divider', borderWidth: selected ? 2 : 1,
                      '&:hover': { borderColor: 'primary.main' }, '&:focus-visible': { outline: '3px solid rgba(79,70,229,.45)', outlineOffset: 2 } }}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center">
                      <Typography fontWeight={800} fontSize={18}>{t.name}</Typography>
                      <Typography variant="caption" color="text.secondary">{t.seats} seats</Typography>
                    </Stack>
                    {t.openOrder ? (
                      <>
                        <Typography variant="body2">{t.openOrder.guests} guest{t.openOrder.guests === 1 ? '' : 's'} · {minutesSince(t.openOrder.openedAt)} min</Typography>
                        <Typography variant="caption" color="text.secondary">{t.openOrder.itemCount} item{t.openOrder.itemCount === 1 ? '' : 's'}</Typography>
                        {t.openOrder.unsentCount > 0 && <Chip size="small" color="warning" label={`${t.openOrder.unsentCount} not sent`} sx={{ alignSelf: 'flex-start' }} />}
                      </>
                    ) : <Typography variant="body2" color="success.main" fontWeight={600}>Free</Typography>}
                  </Paper>
                );
              })}
            </Box>
          </Box>
        ))}
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', position: { lg: 'sticky' }, top: { lg: 16 } }}>
        {!order ? (
          <Stack alignItems="center" spacing={1} sx={{ py: 8, px: 3, color: 'text.secondary', textAlign: 'center' }}>
            <RestaurantRounded sx={{ fontSize: 44 }} />
            <Typography fontWeight={700}>Choose a table</Typography>
            <Typography variant="body2">Tap a free table to seat guests, or an occupied one to add to its order.</Typography>
            {notice && <Alert severity="success" sx={{ mt: 1 }}>{notice}</Alert>}
          </Stack>
        ) : (
          <>
            <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2, py: 1.5, borderBottom: '1px solid', borderColor: 'divider' }}>
              <Box>
                <Typography fontWeight={800} fontSize={18}>{order.tableName}</Typography>
                <Typography variant="caption" color="text.secondary">{order.guests} guest{order.guests === 1 ? '' : 's'} · seated {time(order.openedAt)}</Typography>
              </Box>
              <Button size="small" color="inherit" onClick={() => { setOrder(null); setNotice(''); }}>Close</Button>
            </Stack>
            <Box sx={{ height: 4 }}>{busy && <LinearProgress />}</Box>
            {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ borderRadius: 0 }}>{notice}</Alert>}
            <Box sx={{ p: 1.5 }}>
              <TextField size="small" fullWidth value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Add a dish or drink"
                InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment> }} />
              <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 1, maxHeight: 112, overflowY: 'auto' }}>
                {products.map((p) => (
                  <Chip key={p.id} label={`${p.name} · ${m(Number(p.price))}`} onClick={() => void act(() => posApi.addTableLine(order.id, p.id, 1))}
                    disabled={busy} icon={<AddRounded />} variant="outlined" />
                ))}
              </Stack>
            </Box>
            <Divider />
            <Box sx={{ px: 1.5, py: 1, maxHeight: 360, overflowY: 'auto' }}>
              {unsent.length > 0 && <Typography variant="overline" color="warning.main">Not sent to the kitchen</Typography>}
              {unsent.map((line) => (
                <Stack key={line.id} direction="row" alignItems="center" spacing={0.5} sx={{ py: 0.5 }}>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} noWrap>{line.name}</Typography>
                    {line.note && <Typography variant="caption" color="text.secondary">→ {line.note}</Typography>}
                  </Box>
                  <IconButton size="small" aria-label={`One less ${line.name}`} disabled={busy}
                    onClick={() => void act(() => posApi.updateTableLine(order.id, line.id, line.quantity - 1, line.note))}><RemoveRounded fontSize="small" /></IconButton>
                  <Typography fontWeight={700} sx={{ minWidth: 22, textAlign: 'center' }}>{line.quantity}</Typography>
                  <IconButton size="small" aria-label={`One more ${line.name}`} disabled={busy}
                    onClick={() => void act(() => posApi.updateTableLine(order.id, line.id, line.quantity + 1, line.note))}><AddRounded fontSize="small" /></IconButton>
                  <Tooltip title="Note for the kitchen"><IconButton size="small" aria-label={`Note for ${line.name}`} onClick={() => { setNoteFor(line); setNoteText(line.note ?? ''); }}><EditNoteRounded fontSize="small" /></IconButton></Tooltip>
                  <IconButton size="small" aria-label={`Remove ${line.name}`} disabled={busy}
                    onClick={() => void act(() => posApi.removeTableLine(order.id, line.id))}><DeleteOutlineRounded fontSize="small" /></IconButton>
                </Stack>
              ))}
              {sent.length > 0 && <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mt: unsent.length ? 1 : 0 }}>Sent</Typography>}
              {sent.map((line) => (
                <Stack key={line.id} direction="row" alignItems="center" spacing={1} sx={{ py: 0.5, opacity: line.status === 'VOID' ? 0.55 : 1 }}>
                  <Typography fontWeight={700} sx={{ minWidth: 28 }}>{line.quantity}×</Typography>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography fontWeight={600} noWrap sx={{ textDecoration: line.status === 'VOID' ? 'line-through' : 'none' }}>{line.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{line.kotNumber}{line.note ? ` · ${line.note}` : ''}{line.voidReason ? ` · void: ${line.voidReason}` : ''}</Typography>
                  </Box>
                  {line.status === 'SENT' && supervisor && (
                    <Button size="small" color="error" onClick={() => { setVoiding(line); setReason(''); }}>Void</Button>
                  )}
                </Stack>
              ))}
              {order.lines.length === 0 && <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>Add the guests&rsquo; order above.</Typography>}
            </Box>
            <Divider />
            <Box sx={{ p: 2, bgcolor: '#FBFCFE' }}>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 1.5 }}>
                <Typography color="text.secondary">Running total (before tax)</Typography>
                <Typography fontWeight={800}>{m(running)}</Typography>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button fullWidth variant="contained" startIcon={<SendRounded />} disabled={busy || unsent.length === 0} onClick={() => void sendToKitchen()}>
                  Send to kitchen{unsent.length ? ` (${unsent.length})` : ''}
                </Button>
                <Button fullWidth variant="contained" color="success" startIcon={<PointOfSaleRounded />} disabled={busy || order.lines.every((l) => l.status === 'VOID') || !online}
                  onClick={() => onBill(order)}>
                  Bill &amp; pay
                </Button>
              </Stack>
              {unsent.length > 0 && <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>Items not sent to the kitchen are billed too.</Typography>}
              <Stack direction="row" justifyContent="space-between" sx={{ mt: 1 }}>
                {order.kots.length > 0
                  ? <Button size="small" startIcon={<PrintRounded />} onClick={() => setPrintKot(order.kots[order.kots.length - 1])}>Reprint last KOT</Button>
                  : <span />}
                <Button size="small" color="error" onClick={() => { setCancelling(true); setReason(''); }}>Cancel order</Button>
              </Stack>
            </Box>
          </>
        )}
      </Paper>

      <Dialog open={!!seating} onClose={() => setSeating(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Seat guests at {seating?.name}</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth label="Guests" value={guests} onChange={(e) => setGuests(e.target.value.replace(/\D/g, '').slice(0, 2))} sx={{ mt: 1 }}
            helperText={seating ? `${seating.seats} seats` : ''} inputMode="numeric" />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSeating(null)}>Cancel</Button>
          <Button variant="contained" disabled={busy || !(Number(guests) >= 1 && Number(guests) <= 99)}
            onClick={async () => { const table = seating!; setSeating(null); await act(() => posApi.openTableOrder(table.id, Number(guests)), `${table.name} is seated.`); }}>
            Seat
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!noteFor} onClose={() => setNoteFor(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Note for the kitchen</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth value={noteText} onChange={(e) => setNoteText(e.target.value)} inputProps={{ maxLength: 140 }} placeholder="Less spicy, no onion" sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNoteFor(null)}>Cancel</Button>
          <Button variant="contained" onClick={async () => { const line = noteFor!; setNoteFor(null); if (order) await act(() => posApi.updateTableLine(order.id, line.id, line.quantity, noteText.trim())); }}>Save note</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!voiding || cancelling} onClose={() => { setVoiding(null); setCancelling(false); }} maxWidth="xs" fullWidth>
        <DialogTitle>{voiding ? `Void ${voiding.quantity}× ${voiding.name}?` : `Cancel the order on ${order?.tableName ?? ''}?`}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {voiding ? 'It was already sent to the kitchen. The reason is shown to the kitchen and kept in the activity log.'
              : 'The table is freed and nothing is billed. Orders with food already sent need a store manager.'}
          </Typography>
          <TextField autoFocus fullWidth label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} inputProps={{ maxLength: 200 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setVoiding(null); setCancelling(false); }}>Keep</Button>
          <Button color="error" variant="contained" disabled={!reason.trim() || busy} onClick={async () => {
            if (!order) return;
            if (voiding) { const line = voiding; setVoiding(null); await act(() => posApi.removeTableLine(order.id, line.id, reason.trim()), `${line.name} voided.`); }
            else { setCancelling(false); await act(() => posApi.cancelTableOrder(order.id, reason.trim()), 'Order cancelled.'); }
          }}>{voiding ? 'Void item' : 'Cancel order'}</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!printKot} onClose={() => setPrintKot(null)} maxWidth="xs" fullWidth aria-label="Kitchen order ticket">
        <DialogContent sx={{ bgcolor: '#F8FAFC' }}>{printKot && <KotTicket kot={printKot} guests={order?.guests} />}</DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
          <Button startIcon={<PrintRounded />} onClick={printReceipt}>Print KOT</Button>
          <Button variant="contained" onClick={() => setPrintKot(null)}>Done</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

/** The kitchen's view: open tickets, oldest first; mark each ready, then served. Refreshes on its own. */
export function KitchenScreen() {
  const [kots, setKots] = useState<Kot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try { setKots(await posApi.kitchen()); setError(''); }
    catch (cause) { setError(message(cause, 'Kitchen tickets could not be loaded.')); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    void load();
    const refresh = window.setInterval(() => void load(), 10000);
    const clock = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => { window.clearInterval(refresh); window.clearInterval(clock); };
  }, [load]);

  const advance = async (kot: Kot) => {
    setBusyId(kot.id);
    try {
      const next = await posApi.setKotStatus(kot.id, kot.status === 'NEW' ? 'READY' : 'SERVED');
      setKots((list) => (next.status === 'SERVED' ? list.filter((k) => k.id !== next.id) : list.map((k) => (k.id === next.id ? next : k))));
    } catch (cause) {
      setError(message(cause, 'The ticket could not be updated.'));
    } finally {
      setBusyId(null);
    }
  };

  if (loading && kots.length === 0) return <LoadingState layout="cards" rows={3} label="Loading kitchen tickets" />;

  return (
    <Box>
      {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
      {kots.length === 0 && (
        <Paper variant="outlined" sx={{ borderRadius: 3 }}>
          <Stack alignItems="center" spacing={1} sx={{ py: 8, color: 'text.secondary' }}>
            <DoneAllRounded sx={{ fontSize: 44 }} />
            <Typography fontWeight={700}>No open tickets</Typography>
            <Typography variant="body2">New kitchen order tickets appear here when a table&rsquo;s order is sent.</Typography>
          </Stack>
        </Paper>
      )}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', alignItems: 'start' }}>
        {kots.map((kot) => {
          const age = minutesSince(kot.createdAt);
          const late = kot.status === 'NEW' && age >= 15;
          return (
            <Paper key={kot.id} variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', borderColor: late ? 'error.main' : kot.status === 'READY' ? 'success.main' : 'divider', borderWidth: late || kot.status === 'READY' ? 2 : 1 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center"
                sx={{ px: 2, py: 1.25, bgcolor: kot.status === 'READY' ? 'rgba(22,163,74,.1)' : late ? 'rgba(220,38,38,.08)' : '#F8FAFC' }}>
                <Box>
                  <Typography fontWeight={800} fontSize={20}>{kot.tableName}</Typography>
                  <Typography variant="caption" color="text.secondary">{kot.kotNumber} · {time(kot.createdAt)}</Typography>
                </Box>
                <Chip size="small" color={kot.status === 'READY' ? 'success' : late ? 'error' : 'default'} label={kot.status === 'READY' ? 'Ready' : `${age} min`} />
              </Stack>
              <Box sx={{ px: 2, py: 1 }}>
                {kot.lines.map((line, i) => (
                  <Box key={i} sx={{ py: 0.5, textDecoration: line.voided ? 'line-through' : 'none', color: line.voided ? 'text.disabled' : 'inherit' }}>
                    <Typography fontWeight={700}><Box component="span" sx={{ display: 'inline-block', minWidth: 30 }}>{line.quantity}×</Box>{line.name}</Typography>
                    {line.note && <Typography variant="body2" sx={{ pl: 3.75, fontStyle: 'italic' }}>→ {line.note}</Typography>}
                    {line.voided && <Typography variant="caption" sx={{ pl: 3.75 }}>Void — do not make</Typography>}
                  </Box>
                ))}
              </Box>
              <Box sx={{ px: 2, pb: 2 }}>
                <Button fullWidth variant="contained" color={kot.status === 'NEW' ? 'primary' : 'success'} disabled={busyId === kot.id}
                  startIcon={kot.status === 'NEW' ? <DoneRounded /> : <DoneAllRounded />} onClick={() => void advance(kot)} sx={{ minHeight: 44, fontWeight: 800 }}>
                  {kot.status === 'NEW' ? 'Mark ready' : 'Mark served'}
                </Button>
              </Box>
            </Paper>
          );
        })}
      </Box>
    </Box>
  );
}
