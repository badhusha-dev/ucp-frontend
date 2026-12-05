import { useCallback, useEffect, useState } from 'react';
import {
  Autocomplete, Box, Button, Chip, IconButton, InputAdornment, Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip,
  Typography,
} from '@mui/material';
import { AddRounded, EditOutlined, SaveRounded, SearchRounded } from '@mui/icons-material';
import { LoadingState } from '@ecommerce/shared-library/src/ui/StateViews';
import { posApi, type DiningTable, type Me } from '../api';
import { GST_RATE_PRESETS, isHsnCode, parseAmount, taxRateOf, type CatalogItem } from '../posModel';
import { money } from '../format';

interface PanelProps { onError: (message: string) => void; onNotice: (message: string) => void }

const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

/** The store's HSN/SAC code and GST rate per product. Products without a rate use the store's tax rate. */
export function GstRatesPanel({ me, onError, onNotice }: PanelProps & { me: Me }) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [edits, setEdits] = useState<Record<number, { hsn: string; rate: string }>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = useCallback(async (text: string) => {
    setLoading(true);
    try { setItems(await posApi.catalog(text, 25)); }
    catch (cause) { onError(message(cause, 'Products could not be loaded.')); }
    finally { setLoading(false); }
  }, [onError]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(search), search ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [search, load]);

  const edit = (item: CatalogItem) => edits[item.id] ?? { hsn: item.hsnCode ?? '', rate: taxRateOf(item) === null ? '' : String(taxRateOf(item)) };

  const save = async (item: CatalogItem) => {
    const value = edit(item);
    const rate = value.rate.trim() === '' ? null : parseAmount(value.rate);
    setSavingId(item.id);
    try {
      const saved = await posApi.saveProductTax(item.id, { hsnCode: value.hsn.trim() || null, taxRatePercent: rate });
      setItems((list) => list.map((i) => (i.id === item.id ? { ...i, hsnCode: saved.hsnCode, taxRatePercent: saved.taxRatePercent } : i)));
      setEdits((current) => { const next = { ...current }; delete next[item.id]; return next; });
      onNotice(`GST details saved for ${item.name}.`);
    } catch (cause) {
      onError(message(cause, 'GST details could not be saved.'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, overflowX: 'auto' }}>
      <Typography variant="h6" fontWeight={800}>GST rates by product</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        HSN (goods) or SAC (services) code and GST rate printed on invoices. Leave the rate empty to use the store rate ({Number(me.settings.taxRatePercent)}%).
      </Typography>
      <TextField size="small" fullWidth value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a product by name or SKU"
        InputProps={{ startAdornment: <InputAdornment position="start"><SearchRounded /></InputAdornment> }} sx={{ mb: 1.5 }} />
      {loading && items.length === 0 ? <LoadingState layout="table" rows={4} /> : (
        <Table size="small">
          <TableHead><TableRow><TableCell>Product</TableCell><TableCell sx={{ width: 130 }}>HSN / SAC</TableCell><TableCell sx={{ width: 130 }}>GST rate</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {items.map((item) => {
              const value = edit(item);
              const rate = value.rate.trim() === '' ? null : parseAmount(value.rate);
              const hsnBad = !!value.hsn.trim() && !isHsnCode(value.hsn);
              const rateBad = rate !== null && !(rate >= 0 && rate <= 100);
              const changed = !!edits[item.id];
              return (
                <TableRow key={item.id} hover>
                  <TableCell sx={{ minWidth: 160 }}>
                    <Typography fontWeight={600} noWrap title={item.name}>{item.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{item.sku || `#${item.id}`} · {money(Number(item.price), me.settings.currency)}</Typography>
                  </TableCell>
                  <TableCell>
                    <TextField size="small" value={value.hsn} error={hsnBad} placeholder="e.g. 1006" inputProps={{ inputMode: 'numeric', maxLength: 8, 'aria-label': `HSN for ${item.name}` }}
                      onChange={(e) => setEdits({ ...edits, [item.id]: { ...value, hsn: e.target.value.replace(/\D/g, '').slice(0, 8) } })} />
                  </TableCell>
                  <TableCell>
                    <Autocomplete freeSolo size="small" options={GST_RATE_PRESETS.map(String)} value={value.rate} disableClearable
                      onInputChange={(_, text) => setEdits({ ...edits, [item.id]: { ...value, rate: text } })}
                      renderInput={(params) => <TextField {...params} error={rateBad} placeholder="Store" inputProps={{ ...params.inputProps, 'aria-label': `GST rate for ${item.name}` }}
                        InputProps={{ ...params.InputProps, endAdornment: <InputAdornment position="end">%</InputAdornment> }} />} />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Save"><span>
                      <IconButton size="small" color="primary" aria-label={`Save GST for ${item.name}`} disabled={!changed || hsnBad || rateBad || savingId === item.id}
                        onClick={() => void save(item)}><SaveRounded fontSize="small" /></IconButton>
                    </span></Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={4}><Typography color="text.secondary">No products found.</Typography></TableCell></TableRow>}
          </TableBody>
        </Table>
      )}
    </Paper>
  );
}

/** Restaurant tables: name, area and seats; a table with an open order cannot be turned off. */
export function TablesPanel({ onError, onNotice }: PanelProps) {
  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ name: '', area: '', seats: '4' });
  const [editing, setEditing] = useState<{ id: string; name: string; area: string; seats: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setTables(await posApi.tables()); }
    catch (cause) { onError(message(cause, 'Tables could not be loaded.')); }
    finally { setLoading(false); }
  }, [onError]);
  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    try { await action(); onNotice(done); void load(); }
    catch (cause) { onError(message(cause, 'That did not work.')); }
  };
  const seats = parseInt(draft.seats, 10);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, overflowX: 'auto' }}>
      <Typography variant="h6" fontWeight={800}>Tables</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Each table guests sit at. Group them by area (Main hall, Terrace).</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
        <TextField size="small" label="Table" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} inputProps={{ maxLength: 40 }} placeholder="T1" />
        <TextField size="small" label="Area (optional)" value={draft.area} onChange={(e) => setDraft({ ...draft, area: e.target.value })} inputProps={{ maxLength: 60 }} fullWidth />
        <TextField size="small" label="Seats" value={draft.seats} onChange={(e) => setDraft({ ...draft, seats: e.target.value.replace(/\D/g, '').slice(0, 2) })}
          sx={{ width: { sm: 90 } }} error={!(seats >= 1 && seats <= 50)} />
        <Button variant="outlined" startIcon={<AddRounded />} sx={{ flexShrink: 0 }} disabled={!draft.name.trim() || !(seats >= 1 && seats <= 50)}
          onClick={() => void run(async () => { await posApi.createTable({ name: draft.name.trim(), area: draft.area.trim() || undefined, seats }); setDraft({ name: '', area: '', seats: '4' }); }, 'Table added.')}>
          Add
        </Button>
      </Stack>
      {loading && tables.length === 0 ? <LoadingState layout="lines" rows={3} /> : (
        <Table size="small">
          <TableHead><TableRow><TableCell>Table</TableCell><TableCell>Seats</TableCell><TableCell>Status</TableCell><TableCell align="right">On</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {tables.map((t) => (
              <TableRow key={t.id}>
                <TableCell sx={{ minWidth: 140 }}>
                  {editing?.id === t.id ? (
                    <Stack spacing={1}>
                      <TextField size="small" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus inputProps={{ maxLength: 40 }} />
                      <TextField size="small" value={editing.area} placeholder="Area" onChange={(e) => setEditing({ ...editing, area: e.target.value })} inputProps={{ maxLength: 60 }} />
                      <TextField size="small" value={editing.seats} label="Seats" onChange={(e) => setEditing({ ...editing, seats: e.target.value.replace(/\D/g, '').slice(0, 2) })} />
                      <Stack direction="row" spacing={1}>
                        <Button size="small" variant="contained" disabled={!editing.name.trim()}
                          onClick={() => void run(async () => { await posApi.updateTable(t.id, { name: editing.name.trim(), area: editing.area.trim(), seats: parseInt(editing.seats, 10) || t.seats }); setEditing(null); }, 'Table updated.')}>Save</Button>
                        <Button size="small" onClick={() => setEditing(null)}>Cancel</Button>
                      </Stack>
                    </Stack>
                  ) : (
                    <><Typography fontWeight={700}>{t.name}</Typography>{t.area && <Typography variant="caption" color="text.secondary">{t.area}</Typography>}</>
                  )}
                </TableCell>
                <TableCell>{t.seats}</TableCell>
                <TableCell>{t.openOrder ? <Chip size="small" color="warning" label="Occupied" /> : <Chip size="small" label={t.active ? 'Free' : 'Off'} />}</TableCell>
                <TableCell align="right">
                  <Tooltip title={t.openOrder ? 'Settle or cancel the open order first' : t.active ? 'Turn off' : 'Turn on'}>
                    <span><Switch checked={t.active} disabled={!!t.openOrder && t.active} inputProps={{ 'aria-label': `Table ${t.name} on` }}
                      onChange={(e) => void run(() => posApi.updateTable(t.id, { active: e.target.checked }), e.target.checked ? 'Table turned on.' : 'Table turned off.')} /></span>
                  </Tooltip>
                </TableCell>
                <TableCell align="right">
                  <IconButton size="small" aria-label={`Edit ${t.name}`} onClick={() => setEditing({ id: t.id, name: t.name, area: t.area ?? '', seats: String(t.seats) })}><EditOutlined fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!loading && tables.length === 0 && <TableRow><TableCell colSpan={5}><Typography color="text.secondary">No tables yet. Add your first table above.</Typography></TableCell></TableRow>}
          </TableBody>
        </Table>
      )}
      <Box sx={{ height: 4 }} />
    </Paper>
  );
}
