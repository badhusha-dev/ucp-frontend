// Business setup: the client's main kind of business and any extra kinds (a bakery that also runs a cafe counter). Each
// product uses one of them and gets that type's fields. Optional fields the client never uses can be switched off.
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Collapse, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Radio, Stack, Typography,
} from '@mui/material';
import { CloseRounded, ExpandLessRounded, ExpandMoreRounded } from '@mui/icons-material';
import {
  GENERAL, removedTypesInUse, setupProblem, setupRequest, toggleHidden,
  type BusinessType, type CatalogSettings, type CatalogSettingsRequest,
} from './businessTypes';

interface Props {
  open: boolean;
  canManage: boolean;
  settings: CatalogSettings | null;
  /** Every business type the platform offers. */
  allTypes: BusinessType[];
  onSave: (body: CatalogSettingsRequest) => Promise<CatalogSettings>;
  onClose: (saved: CatalogSettings | null) => void;
}

export function BusinessSetupDialog({ open, canManage, settings, allTypes, onSave, onClose }: Props) {
  const [main, setMain] = useState(GENERAL);
  const [extras, setExtras] = useState<string[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  useEffect(() => {
    if (!open) return;
    setMain(settings?.mainType ?? GENERAL);
    setExtras(settings?.extraTypes ?? []);
    setHidden(settings?.hiddenFields ?? []);
    setExpanded(null);
    setFailure('');
  }, [open, settings]);

  const problem = setupProblem(main, extras);
  const removed = useMemo(() => removedTypesInUse(settings, main, extras), [settings, main, extras]);
  const name = (code: string) => allTypes.find((t) => t.code === code)?.name ?? code;
  const used = [main, ...extras.filter((c) => c !== main)];
  // Every kind the platform offers except the main one; "Sell every kind" ticks them all.
  const allExtraCodes = useMemo(() => allTypes.map((t) => t.code).filter((c) => c !== main), [allTypes, main]);
  const everyKind = allExtraCodes.length > 0 && allExtraCodes.every((c) => extras.includes(c));

  const toggleExtra = (code: string) => setExtras((current) => current.includes(code) ? current.filter((c) => c !== code) : [...current, code]);

  const save = async () => {
    if (problem) { setFailure(problem); return; }
    setBusy(true);
    setFailure('');
    try {
      onClose(await onSave(setupRequest(main, extras, hidden)));
    } catch (cause) {
      setFailure(cause instanceof Error && cause.message ? cause.message : 'The setup could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : () => onClose(null)} fullWidth maxWidth="md" aria-labelledby="business-setup-title">
      <DialogTitle id="business-setup-title" sx={{ pr: 7, fontWeight: 800 }}>
        Business setup
        <Typography variant="body2" color="text.secondary">What you sell decides the fields on each product, the variant options and the unit it is sold in.</Typography>
        <IconButton aria-label="Close" onClick={() => onClose(null)} disabled={busy} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Pick the <b>main</b> kind of business (new products use it by default), then tick every <b>extra</b> kind you
          also sell — a shop that sells groceries, clothes and electronics can tick them all.
        </Typography>
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.5 }} flexWrap="wrap" useFlexGap>
          <FormControlLabel disabled={!canManage} control={<Checkbox size="small" checked={everyKind} onChange={() => setExtras(everyKind ? [] : allExtraCodes)} />}
            label={<Typography variant="body2" fontWeight={800}>Sell every kind</Typography>} />
          <Chip size="small" label={`${used.length} of ${allTypes.length} kinds selected`} />
        </Stack>
        <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, alignItems: 'start' }} role="list" aria-label="Business types">
          {allTypes.map((type) => {
            const isMain = type.code === main;
            const isExtra = !isMain && extras.includes(type.code);
            const count = settings?.productsByType?.[type.code] ?? 0;
            const open = expanded === type.code;
            const optional = type.fields.filter((f) => !f.required);
            return (
              <Box key={type.code} role="listitem" sx={{ border: '1px solid', borderColor: isMain ? 'primary.main' : isExtra ? 'primary.light' : 'divider',
                bgcolor: isMain ? 'rgba(79,70,229,.05)' : 'transparent', borderRadius: 2, p: 1.25 }}>
                <Stack direction="row" alignItems="flex-start" spacing={1}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      <Typography fontWeight={800}>{type.name}</Typography>
                      {isMain && <Chip size="small" color="primary" label="Main" />}
                      {isExtra && <Chip size="small" variant="outlined" color="primary" label="Extra" />}
                      {count > 0 && <Chip size="small" label={`${count} product${count === 1 ? '' : 's'}`} />}
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{type.description}</Typography>
                  </Box>
                </Stack>
                <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 0.5 }}>
                  <FormControlLabel disabled={!canManage} control={<Radio size="small" checked={isMain} onChange={() => { setMain(type.code); setExtras((c) => c.filter((x) => x !== type.code)); }} />}
                    label={<Typography variant="body2">Main</Typography>} />
                  <FormControlLabel disabled={!canManage || isMain} control={<Checkbox size="small" checked={isExtra} onChange={() => toggleExtra(type.code)} />}
                    label={<Typography variant="body2">Also sell</Typography>} />
                  <Box sx={{ flex: 1 }} />
                  {type.fields.length > 0 && (
                    <Button size="small" onClick={() => setExpanded(open ? null : type.code)} endIcon={open ? <ExpandLessRounded /> : <ExpandMoreRounded />}
                      aria-expanded={open}>{type.fields.length} fields</Button>
                  )}
                </Stack>
                <Collapse in={open} unmountOnExit>
                  <Box sx={{ mt: 1, p: 1, borderRadius: 1.5, bgcolor: '#F8FAFC' }}>
                    {type.fields.map((field) => {
                      const off = hidden.includes(`${type.code}.${field.key}`);
                      return (
                        <Stack key={field.key} direction="row" alignItems="center" justifyContent="space-between" sx={{ py: 0.25 }}>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ textDecoration: off ? 'line-through' : 'none', color: off ? 'text.disabled' : 'text.primary' }}>
                              {field.label}{field.unit ? ` (${field.unit})` : ''}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {[field.required ? 'Required' : 'Optional', field.storefront ? 'shown to shoppers' : 'internal', field.pos ? 'on the till' : ''].filter(Boolean).join(' · ')}
                            </Typography>
                          </Box>
                          {!field.required && used.includes(type.code) && (
                            <FormControlLabel disabled={!canManage} labelPlacement="start" label={<Typography variant="caption">Use</Typography>}
                              control={<Checkbox size="small" checked={!off} inputProps={{ 'aria-label': `Use ${field.label}` }} onChange={() => setHidden((h) => toggleHidden(h, type.code, field.key))} />} />
                          )}
                        </Stack>
                      );
                    })}
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                      Variants: {type.colorLabel}{type.colorPresets.length ? ` (${type.colorPresets.join(', ')})` : ''} and {type.sizeLabel}{type.sizePresets.length ? ` (${type.sizePresets.join(', ')})` : ''}. Sold per {type.units.join(', ')}.
                      {optional.length > 0 && !used.includes(type.code) ? ' Choose this type to switch off fields you do not need.' : ''}
                    </Typography>
                  </Box>
                </Collapse>
              </Box>
            );
          })}
        </Box>
        {removed.length > 0 && (
          <Alert severity="info" sx={{ mt: 2 }}>
            {removed.map((r) => `${r.count} product${r.count === 1 ? '' : 's'} use ${name(r.code)}`).join('; ')}. They keep their type and stay editable; new products cannot use it.
          </Alert>
        )}
        {failure && <Alert severity="error" sx={{ mt: 2 }}>{failure}</Alert>}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
          {name(main)}{extras.filter((c) => c !== main).length ? ` + ${extras.filter((c) => c !== main).map(name).join(', ')}` : ''}
        </Typography>
        <Button onClick={() => onClose(null)} disabled={busy}>Cancel</Button>
        {canManage && <Button variant="contained" onClick={() => void save()} disabled={busy || !!problem} sx={{ fontWeight: 800, minWidth: 140 }}>{busy ? 'Saving…' : 'Save setup'}</Button>}
      </DialogActions>
    </Dialog>
  );
}
