// Categories in Catalog Management: list (with product counts), add, rename, change the web address, hide, reorder and
// delete (moving the products elsewhere first). Shared starter categories are listed but read-only.
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, LinearProgress, MenuItem, Paper,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { AddRounded, ArrowDownwardRounded, ArrowUpwardRounded, CloseRounded, DeleteOutlineRounded, EditOutlined } from '@mui/icons-material';
import { categoryProblem, categorySlug, moveCategory, moveTargets, type CatalogAdminApi, type CatalogCategory } from './productCatalog';

interface Props {
  api: CatalogAdminApi;
  open: boolean;
  canManage: boolean;
  onClose: (changed: boolean) => void;
}

interface Form { id?: number; name: string; slug: string; description: string; active: boolean }
const emptyForm: Form = { name: '', slug: '', description: '', active: true };

function text(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

export function CategoryManagerDialog({ api, open, canManage, onClose }: Props) {
  const [list, setList] = useState<CatalogCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<CatalogCategory | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [changed, setChanged] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailure('');
    try { setList(await api.categories()); } catch (cause) { setFailure(text(cause, 'Categories could not be loaded.')); } finally { setLoading(false); }
  }, [api]);

  useEffect(() => {
    if (!open) return;
    setForm(null); setDeleting(null); setNotice(''); setChanged(false);
    void load();
  }, [open, load]);

  const done = (message: string) => { setNotice(message); setChanged(true); void load(); };

  const save = async () => {
    if (!form) return;
    const problem = categoryProblem(form.name, form.slug, list, form.id);
    setFormError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const body = { name: form.name.trim(), description: form.description.trim() || null, active: form.active, ...(form.slug.trim() ? { slug: form.slug.trim() } : {}) };
      if (form.id && api.updateCategory) await api.updateCategory(form.id, body);
      else if (api.createCategory) await api.createCategory(body);
      setForm(null);
      done(form.id ? `${body.name} saved.` : `${body.name} added. Choose it for products in the product editor.`);
    } catch (cause) {
      setFormError(text(cause, 'The category could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleHidden = async (category: CatalogCategory) => {
    if (!api.updateCategory) return;
    try {
      await api.updateCategory(category.id, { active: category.active === false });
      done(category.active === false ? `${category.name} is shown again.` : `${category.name} is hidden. Its products keep it; it is no longer offered or shown in the shop.`);
    } catch (cause) { setFailure(text(cause, 'That did not work.')); }
  };

  const reorder = async (category: CatalogCategory, direction: -1 | 1) => {
    if (!api.reorderCategories) return;
    try { setList(await api.reorderCategories(moveCategory(list, category.id, direction))); setChanged(true); } catch (cause) { setFailure(text(cause, 'The order could not be changed.')); }
  };

  const remove = async () => {
    if (!deleting || !api.deleteCategory) return;
    const count = deleting.productCount ?? 0;
    setSaving(true);
    try {
      const result = await api.deleteCategory(deleting.id, count > 0 ? (moveTo === 'none' ? 'none' : Number(moveTo)) : undefined);
      const target = moveTo === 'none' ? 'Uncategorized' : list.find((c) => String(c.id) === moveTo)?.name;
      setDeleting(null);
      done(result.productsMoved > 0 ? `${deleting.name} deleted; ${result.productsMoved} product${result.productsMoved === 1 ? '' : 's'} moved to ${target}.` : `${deleting.name} deleted.`);
    } catch (cause) {
      setFailure(text(cause, 'The category could not be deleted.'));
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const own = list.filter((c) => !c.shared);
  const ownIds = own.map((c) => c.id);
  return (
    <Dialog open={open} onClose={() => onClose(changed)} fullWidth maxWidth="md" aria-labelledby="category-manager-title">
      <DialogTitle id="category-manager-title" sx={{ fontWeight: 800, pr: 7 }}>
        Categories
        <IconButton aria-label="Close" onClick={() => onClose(changed)} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={1} sx={{ mb: 2 }}>
          <Typography color="text.secondary" sx={{ maxWidth: 560 }}>
            Group products for the storefront menu, filters, promotions and reports. Your categories are only visible to your business; shared starter categories can be used but not changed.
          </Typography>
          {canManage && api.createCategory && <Button variant="contained" startIcon={<AddRounded />} onClick={() => { setForm({ ...emptyForm }); setFormError(''); }} sx={{ whiteSpace: 'nowrap', alignSelf: 'flex-start' }}>Add category</Button>}
        </Stack>
        {loading && <LinearProgress sx={{ mb: 1 }} />}
        {failure && <Alert severity="error" onClose={() => setFailure('')} sx={{ mb: 1.5 }}>{failure}</Alert>}
        {notice && <Alert severity="success" onClose={() => setNotice('')} sx={{ mb: 1.5 }}>{notice}</Alert>}

        {form && (
          <Paper variant="outlined" sx={{ p: 2, mb: 2, borderRadius: 2, borderColor: 'primary.main' }}>
            <Typography fontWeight={800} sx={{ mb: 1.5 }}>{form.id ? 'Edit category' : 'New category'}</Typography>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField label="Name" required autoFocus value={form.name} inputProps={{ maxLength: 100 }}
                onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <TextField label="Web address name" value={form.slug} inputProps={{ maxLength: 100 }} placeholder={form.id ? '' : categorySlug(form.name) || 'made from the name'}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                helperText={form.slug.trim() ? `Shown as …/${categorySlug(form.slug)}` : form.id ? 'Leave empty to keep the current address' : 'Made from the name when left empty'} />
              <TextField label="Description" value={form.description} inputProps={{ maxLength: 255 }} sx={{ gridColumn: { sm: '1 / -1' } }}
                onChange={(e) => setForm({ ...form, description: e.target.value })} helperText="Optional, up to 255 characters" />
            </Box>
            <FormControlLabel sx={{ mt: 1 }} control={<Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
              label={form.active ? 'Shown in the shop and the product editor' : 'Hidden'} />
            {formError && <Alert severity="error" sx={{ mt: 1 }}>{formError}</Alert>}
            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
              <Button variant="contained" disabled={saving} onClick={() => void save()}>{saving ? 'Saving…' : form.id ? 'Save' : 'Add'}</Button>
              <Button onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            </Stack>
          </Paper>
        )}

        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 2 }}>
          <Table size="small" aria-label="Categories">
            <TableHead>
              <TableRow>
                <TableCell>Category</TableCell><TableCell>Web address</TableCell><TableCell align="right">Products</TableCell>
                <TableCell>Status</TableCell><TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((category) => {
                const index = ownIds.indexOf(category.id);
                return (
                  <TableRow key={category.id} hover sx={{ opacity: category.active === false ? 0.6 : 1 }}>
                    <TableCell>
                      <Typography fontWeight={700}>{category.name}</Typography>
                      {category.description && <Typography variant="caption" color="text.secondary">{category.description}</Typography>}
                    </TableCell>
                    <TableCell><Typography variant="body2" color="text.secondary">{category.slug}</Typography></TableCell>
                    <TableCell align="right">{category.productCount ?? 0}</TableCell>
                    <TableCell>
                      {category.shared ? <Chip size="small" label="Shared" variant="outlined" />
                        : <Chip size="small" label={category.active === false ? 'Hidden' : 'Shown'} color={category.active === false ? 'default' : 'success'} />}
                    </TableCell>
                    <TableCell align="right">
                      {canManage && !category.shared ? (
                        <Stack direction="row" justifyContent="flex-end" spacing={0.25}>
                          <Tooltip title="Move up"><span><IconButton size="small" disabled={index <= 0} aria-label={`Move ${category.name} up`} onClick={() => void reorder(category, -1)}><ArrowUpwardRounded fontSize="small" /></IconButton></span></Tooltip>
                          <Tooltip title="Move down"><span><IconButton size="small" disabled={index < 0 || index >= ownIds.length - 1} aria-label={`Move ${category.name} down`} onClick={() => void reorder(category, 1)}><ArrowDownwardRounded fontSize="small" /></IconButton></span></Tooltip>
                          <Tooltip title="Edit"><IconButton size="small" aria-label={`Edit ${category.name}`}
                            onClick={() => { setForm({ id: category.id, name: category.name, slug: '', description: category.description ?? '', active: category.active !== false }); setFormError(''); }}><EditOutlined fontSize="small" /></IconButton></Tooltip>
                          <Button size="small" onClick={() => void toggleHidden(category)}>{category.active === false ? 'Show' : 'Hide'}</Button>
                          <Tooltip title="Delete"><IconButton size="small" color="error" aria-label={`Delete ${category.name}`}
                            onClick={() => { setDeleting(category); setMoveTo(''); }}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
                        </Stack>
                      ) : <Typography variant="caption" color="text.secondary">{category.shared ? 'Read-only' : ''}</Typography>}
                    </TableCell>
                  </TableRow>
                );
              })}
              {!loading && list.length === 0 && <TableRow><TableCell colSpan={5}><Typography color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No categories yet. Add your first one.</Typography></TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
        {own.length === 0 && list.length > 0 && canManage && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>You have no categories of your own yet.</Typography>}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}><Button onClick={() => onClose(changed)}>Done</Button></DialogActions>

      <Dialog open={!!deleting} onClose={saving ? undefined : () => setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Delete {deleting?.name}?</DialogTitle>
        <DialogContent>
          {(deleting?.productCount ?? 0) > 0 ? (
            <>
              <Typography sx={{ mb: 2 }}>{deleting?.productCount} product{deleting?.productCount === 1 ? ' is' : 's are'} in this category. Move {deleting?.productCount === 1 ? 'it' : 'them'} to:</Typography>
              <TextField select fullWidth label="Move products to" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <MenuItem value="none">Uncategorized</MenuItem>
                {deleting && moveTargets(list, deleting.id).map((c) => <MenuItem key={c.id} value={String(c.id)}>{c.name}{c.shared ? ' (shared)' : ''}</MenuItem>)}
              </TextField>
            </>
          ) : <Typography>No products are in it.</Typography>}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            This cannot be undone. To keep it on its products but stop using it, hide it instead. A category used by a running promotion cannot be deleted.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleting(null)} disabled={saving}>Cancel</Button>
          <Button color="error" variant="contained" disabled={saving || ((deleting?.productCount ?? 0) > 0 && !moveTo)} onClick={() => void remove()}>{saving ? 'Deleting…' : 'Delete'}</Button>
        </DialogActions>
      </Dialog>
    </Dialog>
  );
}
