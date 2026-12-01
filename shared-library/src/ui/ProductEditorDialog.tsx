// Add / edit a product: photos (upload, reorder, choose the main one), details, price and stock, and the fields of the
// product's business type (veg / non-veg for a restaurant, fabric and fit for clothing, brand and warranty for electronics ...).
// Import by path ('@ecommerce/shared-library/src/ui/ProductCatalogManager') so it uses the screen's own MUI and theme.
import { useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, InputAdornment, MenuItem,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import {
  AddPhotoAlternateOutlined, AddRounded, ChevronLeftRounded, ChevronRightRounded, CloseRounded, DeleteOutlineRounded, StarRounded, TuneRounded,
} from '@mui/icons-material';
import {
  MAX_PRODUCT_IMAGES, addCombinations, emptyProductForm, emptyVariantRow, formFromProduct, imageFileProblem, marginPercent, moveImage, optionList,
  productRequest, selectableCategories, validateProductForm, validateVariantRows, variantLabel, variantRequests, variantRowsFrom, variantStockTotal,
  type AdminProduct, type CatalogAdminApi, type CatalogCategory, type FormErrors, type ProductForm, type SaveResult, type VariantErrors, type VariantRow,
} from './productCatalog';
import {
  FOOD_MARK_COLORS, attributeForm, fieldSpan, findType, foodMark, gstHint, usableTypes, validateAttributes, variantPresets, withDerivedFields,
  type BusinessType, type CatalogSettings, type TypeField,
} from './businessTypes';

interface Props {
  open: boolean;
  product: AdminProduct | null;
  api: CatalogAdminApi;
  categories: CatalogCategory[];
  canManageStock: boolean;
  onHand?: number;
  currency: string;
  /** The client's business types; null when the screen does not offer them (the editor then shows no type fields). */
  settings?: CatalogSettings | null;
  onClose: () => void;
  onSaved: (result: SaveResult, created: boolean) => void;
}

function message(cause: unknown, fallback: string): string {
  return cause instanceof Error && cause.message ? cause.message : fallback;
}

/** One field of the product's business type, as the right kind of input. */
function TypeFieldInput({ field, value, error, onChange }: { field: TypeField; value: string | string[] | undefined; error?: string; onChange: (value: string | string[]) => void }) {
  const helper = error ?? field.hint ?? (field.required ? 'Required' : ' ');
  const text = Array.isArray(value) ? '' : value ?? '';
  if (field.kind === 'MULTI_CHOICE') {
    const chosen = Array.isArray(value) ? value : [];
    return (
      <Box>
        <Typography variant="body2" fontWeight={700} sx={{ mb: 0.75 }}>{field.label}{field.required ? ' *' : ''}</Typography>
        <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75} role="group" aria-label={field.label}>
          {field.options.map((option) => {
            const on = chosen.includes(option);
            return <Chip key={option} label={option} size="small" color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on}
              onClick={() => onChange(on ? chosen.filter((c) => c !== option) : [...chosen, option])} />;
          })}
        </Stack>
        <Typography variant="caption" color={error ? 'error' : 'text.secondary'}>{error ?? field.hint ?? ''}</Typography>
      </Box>
    );
  }
  if (field.kind === 'CHOICE' || field.kind === 'YES_NO') {
    const options = field.kind === 'YES_NO' ? [['yes', 'Yes'], ['no', 'No']] : field.options.map((o) => [o, o]);
    return (
      <TextField select size="small" fullWidth label={field.label} required={field.required} value={text} onChange={(e) => onChange(e.target.value)}
        error={!!error} helperText={helper} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
        <MenuItem value=""><em>{field.required ? 'Choose…' : 'Not set'}</em></MenuItem>
        {options.map(([v, label]) => <MenuItem key={v} value={v}>{label}</MenuItem>)}
      </TextField>
    );
  }
  const numeric = field.kind === 'NUMBER' || field.kind === 'WHOLE';
  return (
    <TextField size="small" fullWidth label={field.label} required={field.required} value={text} onChange={(e) => onChange(e.target.value)}
      error={!!error} helperText={helper} multiline={field.kind === 'LONG_TEXT'} minRows={field.kind === 'LONG_TEXT' ? 2 : undefined}
      type={field.kind === 'DATE' ? 'date' : 'text'} inputMode={numeric ? 'decimal' : undefined} InputLabelProps={field.kind === 'DATE' ? { shrink: true } : undefined}
      InputProps={field.unit ? { endAdornment: <InputAdornment position="end">{field.unit}</InputAdornment> } : undefined} />
  );
}

export function ProductEditorDialog({ open, product, api, categories, canManageStock, onHand, currency, settings = null, onClose, onSaved }: Props) {
  const [form, setForm] = useState<ProductForm>(emptyProductForm());
  const [loadedStock, setLoadedStock] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [uploadProblems, setUploadProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Variants (size / colour options), offered when the screen's API supports them.
  const variantsSupported = typeof api.variants === 'function';
  const [rows, setRows] = useState<VariantRow[]>([]);
  const [variantsLoaded, setVariantsLoaded] = useState(false);
  const [variantErrors, setVariantErrors] = useState<VariantErrors>({});
  const [colors, setColors] = useState('');
  const [sizes, setSizes] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [attributeErrors, setAttributeErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setFailure('');
    setUploadProblems([]);
    setRows([]);
    setVariantErrors({});
    setColors('');
    setSizes('');
    setShowOptions(false);
    setAttributeErrors({});
    setVariantsLoaded(!product);
    if (!product) {
      setForm(emptyProductForm());
      setLoadedStock('');
      return;
    }
    let active = true;
    const stockText = onHand === undefined ? '' : String(onHand);
    setForm(formFromProduct(product, [], onHand));
    setLoadedStock(stockText);
    setLoading(true);
    api.images(product.id)
      .then((images) => { if (active) setForm((current) => ({ ...current, images })); })
      .catch((cause: unknown) => { if (active) setFailure(message(cause, 'The photos could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    if (api.variants) {
      api.variants(product.id)
        .then((list) => { if (active) { setRows(variantRowsFrom(list)); setVariantsLoaded(true); } })
        .catch((cause: unknown) => { if (active) setFailure(message(cause, 'The variants could not be loaded; saving keeps them as they are.')); });
    }
    return () => { active = false; };
  }, [open, product, api, onHand]);

  // The business type: the product's own, or the client's main type for a new product (settings may arrive after opening).
  useEffect(() => {
    if (!open || !settings) return;
    setForm((current) => {
      if (current.productType) return current;
      const code = product?.productType || settings.mainType;
      const type = findType(settings, code);
      return { ...current, productType: code, saleUnit: current.saleUnit || type?.defaultUnit || '',
        attributes: product ? attributeForm(product.attributes) : current.attributes };
    });
  }, [open, settings, product]);
  const type: BusinessType | null = findType(settings, form.productType);
  const types = usableTypes(settings, product?.productType);
  const presets = variantPresets(type);
  const setAttribute = (key: string, value: string | string[]) => {
    setForm((current) => ({ ...current, attributes: withDerivedFields(type, { ...current.attributes, [key]: value }) }));
    setAttributeErrors((current) => { if (!current[key]) return current; const next = { ...current }; delete next[key]; return next; });
  };
  const changeType = (code: string) => {
    const next = findType(settings, code);
    // Keep a unit the person picked if the new type sells in it; otherwise (or if it was the old type's default) use the new default.
    setForm((current) => {
      const before = findType(settings, current.productType);
      const keep = next && current.saleUnit && next.units.includes(current.saleUnit) && current.saleUnit !== before?.defaultUnit;
      return { ...current, productType: code, saleUnit: keep ? current.saleUnit : next?.defaultUnit ?? '' };
    });
    setAttributeErrors({});
  };

  const set = (field: keyof ProductForm) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const addFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    const room = MAX_PRODUCT_IMAGES - form.images.length;
    const problems: string[] = [];
    if (list.length > room) problems.push(`A product can have ${MAX_PRODUCT_IMAGES} photos; ${list.length - Math.max(room, 0)} were not added.`);
    const accepted = list.slice(0, Math.max(room, 0)).filter((file) => {
      const problem = imageFileProblem(file);
      if (problem) problems.push(problem);
      return !problem;
    });
    setUploadProblems(problems);
    for (const file of accepted) {
      setUploading((n) => n + 1);
      try {
        const image = await api.uploadImage(file);
        setForm((current) => ({ ...current, images: [...current.images, image].slice(0, MAX_PRODUCT_IMAGES) }));
      } catch (cause) {
        setUploadProblems((current) => [...current, `${file.name}: ${message(cause, 'upload failed')}`]);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const setRow = (key: string, field: keyof VariantRow, value: string) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, [field]: value } : row)));

  const save = async () => {
    const found = validateProductForm(form, { stock: canManageStock && rows.length === 0 });
    setErrors(found);
    const foundVariants = validateVariantRows(rows, { stock: canManageStock, productSku: form.sku });
    setVariantErrors(foundVariants);
    const foundAttributes = validateAttributes(type, form.attributes);
    setAttributeErrors(foundAttributes);
    if (Object.keys(found).length > 0 || Object.keys(foundVariants).length > 0 || Object.keys(foundAttributes).length > 0) {
      if (Object.keys(foundVariants).length > 0) setFailure('Check the variants marked below.');
      else if (Object.keys(foundAttributes).length > 0) setFailure(`Check the ${type?.name ?? 'product'} details marked below.`);
      return;
    }
    setSaving(true);
    setFailure('');
    try {
      const body = productRequest(form, { stock: canManageStock, loadedStock: product ? loadedStock : undefined, type });
      if (variantsSupported && variantsLoaded) {
        body.variants = variantRequests(rows, { stock: canManageStock });
        if (rows.length > 0) delete body.stockOnHand; // with variants, the product's stock is their total
      }
      const result = product ? await api.update(product.id, body) : await api.create(body);
      onSaved(result, !product);
    } catch (cause) {
      setFailure(message(cause, 'The product could not be saved.'));
    } finally {
      setSaving(false);
    }
  };

  const margin = marginPercent(form.price, form.costPrice);
  const variantTotal = variantStockTotal(rows);
  const busy = saving || uploading > 0;

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="md" aria-labelledby="product-editor-title">
      <DialogTitle id="product-editor-title" sx={{ pr: 7, fontWeight: 800 }}>
        {product ? `Edit ${product.name}` : 'Add product'}
        <IconButton aria-label="Close" onClick={onClose} disabled={busy} sx={{ position: 'absolute', right: 12, top: 12 }}><CloseRounded /></IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '320px 1fr' } }}>
          {/* Photos */}
          <Box>
            <Typography fontWeight={800} sx={{ mb: 0.5 }}>Photos</Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
              Up to {MAX_PRODUCT_IMAGES} PNG, JPEG or GIF images, 5 MB each. The first is the main photo on the storefront and the till.
            </Typography>
            <Box
              role="button" tabIndex={0} aria-label="Add photos"
              onClick={() => fileInput.current?.click()}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.current?.click(); } }}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files); }}
              sx={{ border: '2px dashed', borderColor: dragging ? 'primary.main' : 'divider', bgcolor: dragging ? 'rgba(79,70,229,.06)' : '#F8FAFC',
                borderRadius: 3, p: 2.5, textAlign: 'center', cursor: 'pointer', transition: 'all .15s', '&:hover': { borderColor: 'primary.main' },
                opacity: form.images.length >= MAX_PRODUCT_IMAGES ? 0.5 : 1 }}>
              <AddPhotoAlternateOutlined color="primary" sx={{ fontSize: 34 }} />
              <Typography fontWeight={700}>Drop photos here or click to choose</Typography>
              <Typography variant="caption" color="text.secondary">{form.images.length} of {MAX_PRODUCT_IMAGES} added</Typography>
              <input ref={fileInput} type="file" hidden multiple accept="image/png,image/jpeg,image/gif"
                onChange={(e) => { if (e.target.files?.length) void addFiles(e.target.files); e.target.value = ''; }} />
            </Box>
            {uploadProblems.map((problem) => <Alert key={problem} severity="warning" sx={{ mt: 1, py: 0 }}>{problem}</Alert>)}
            <Box sx={{ mt: 1.5, display: 'grid', gap: 1, gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {form.images.map((image, index) => (
                <Box key={image.id} sx={{ position: 'relative', borderRadius: 2, overflow: 'hidden', border: '2px solid', aspectRatio: '1',
                  borderColor: index === 0 ? 'primary.main' : 'divider', bgcolor: '#fff' }}>
                  <Box component="img" src={image.url} alt={`Photo ${index + 1}`} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  {index === 0 && (
                    <Box sx={{ position: 'absolute', top: 4, left: 4, px: 0.75, borderRadius: 1, bgcolor: 'primary.main', color: '#fff', fontSize: 11, fontWeight: 800 }}>Main</Box>
                  )}
                  <Stack direction="row" justifyContent="space-between" sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, bgcolor: 'rgba(15,23,42,.62)' }}>
                    <Tooltip title="Move left"><span><IconButton size="small" sx={{ color: '#fff' }} disabled={index === 0} aria-label="Move photo left"
                      onClick={() => setForm((c) => ({ ...c, images: moveImage(c.images, index, index - 1) }))}><ChevronLeftRounded fontSize="small" /></IconButton></span></Tooltip>
                    {index !== 0 && (
                      <Tooltip title="Make main photo"><IconButton size="small" sx={{ color: '#FDE68A' }} aria-label="Make main photo"
                        onClick={() => setForm((c) => ({ ...c, images: moveImage(c.images, index, 0) }))}><StarRounded fontSize="small" /></IconButton></Tooltip>
                    )}
                    <Tooltip title="Remove"><IconButton size="small" sx={{ color: '#FCA5A5' }} aria-label="Remove photo"
                      onClick={() => setForm((c) => ({ ...c, images: c.images.filter((i) => i.id !== image.id) }))}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Move right"><span><IconButton size="small" sx={{ color: '#fff' }} disabled={index === form.images.length - 1} aria-label="Move photo right"
                      onClick={() => setForm((c) => ({ ...c, images: moveImage(c.images, index, index + 1) }))}><ChevronRightRounded fontSize="small" /></IconButton></span></Tooltip>
                  </Stack>
                </Box>
              ))}
              {Array.from({ length: uploading }).map((_, i) => (
                <Box key={`up-${i}`} sx={{ aspectRatio: '1', borderRadius: 2, border: '1px dashed', borderColor: 'divider', display: 'grid', placeItems: 'center' }}>
                  <CircularProgress size={22} />
                </Box>
              ))}
            </Box>
            {loading && <Typography variant="caption" color="text.secondary">Loading photos…</Typography>}
            {form.images.length === 0 && (
              <TextField fullWidth size="small" sx={{ mt: 1.5 }} label="Or an image link (optional)" value={form.imageUrl} onChange={set('imageUrl')}
                error={!!errors.imageUrl} helperText={errors.imageUrl ?? ' '} placeholder="https://…" />
            )}
          </Box>

          {/* Details */}
          <Stack spacing={2}>
            <TextField label="Product name" required autoFocus value={form.name} onChange={set('name')} error={!!errors.name} helperText={errors.name} />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField label="SKU / barcode" value={form.sku} onChange={set('sku')} error={!!errors.sku}
                helperText={errors.sku ?? 'Scanned at the till; must be unique'} inputProps={{ maxLength: 64 }} />
              <TextField select label="Category" value={form.categoryId} onChange={set('categoryId')}
                SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                <MenuItem value="">Uncategorized</MenuItem>
                {selectableCategories(categories, product?.category?.id).map((category) => (
                  <MenuItem key={category.id} value={String(category.id)}>{category.name}{category.active === false ? ' (hidden)' : ''}</MenuItem>
                ))}
              </TextField>
            </Box>
            <TextField label="Description" multiline minRows={3} value={form.description} onChange={set('description')}
              error={!!errors.description} helperText={errors.description ?? 'Shown on the product page of the storefront'} />
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField label="Selling price" required value={form.price} onChange={set('price')} inputMode="decimal" error={!!errors.price}
                helperText={errors.price ?? 'Before tax'} InputProps={{ startAdornment: <InputAdornment position="start">{currency}</InputAdornment> }} />
              <TextField label="Cost price" value={form.costPrice} onChange={set('costPrice')} inputMode="decimal" error={!!errors.costPrice}
                helperText={errors.costPrice ?? (margin === null ? 'Optional, for margin reports' : `Margin ${margin}%`)}
                InputProps={{ startAdornment: <InputAdornment position="start">{currency}</InputAdornment> }} />
            </Box>
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
              <TextField label={product ? 'Stock on hand' : 'Opening stock'} value={rows.length > 0 ? String(variantTotal) : form.stockOnHand} onChange={set('stockOnHand')} inputMode="numeric"
                disabled={!canManageStock || rows.length > 0} error={!!errors.stockOnHand}
                helperText={errors.stockOnHand ?? (rows.length > 0 ? (product && onHand !== undefined && onHand !== variantTotal && variantsLoaded
                  ? `Stock has ${onHand} on hand; the variants add up to ${variantTotal}. Saving changed variant counts sets it to their total.` : 'Total of the variants below') : !canManageStock ? 'Your role cannot change stock' : product ? 'Changing it records a stock adjustment' : 'Units you have now (optional)')} />
              <TextField label="Low-stock alert at" value={form.reorderThreshold} onChange={set('reorderThreshold')} inputMode="numeric"
                error={!!errors.reorderThreshold} helperText={errors.reorderThreshold ?? 'Flag the product when stock falls to this'} />
            </Box>
            {failure && <Alert severity="error">{failure}</Alert>}
          </Stack>
        </Box>

        {type && (
          <Box sx={{ mt: 3 }} aria-label="Business type details">
            <Divider sx={{ mb: 2 }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'flex-start' }} gap={1.5} sx={{ mb: 2 }}>
              <Box sx={{ minWidth: 0 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography fontWeight={800}>{type.name} details</Typography>
                  {foodMark(form.attributes) && (
                    <Box aria-label={`${String(form.attributes.food_type)} mark`} title={String(form.attributes.food_type)}
                      sx={{ width: 16, height: 16, border: '2px solid', borderColor: FOOD_MARK_COLORS[foodMark(form.attributes)!], borderRadius: 0.5, display: 'grid', placeItems: 'center' }}>
                      <Box sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: FOOD_MARK_COLORS[foodMark(form.attributes)!] }} />
                    </Box>
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{type.description}</Typography>
                {gstHint(type) && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>{gstHint(type)}</Typography>}
              </Box>
              <Stack direction="row" spacing={1.5} sx={{ flexShrink: 0 }}>
                {types.length > 1 && (
                  <TextField select size="small" label="Product type" value={form.productType} onChange={(e) => changeType(e.target.value)} sx={{ minWidth: 200 }}>
                    {types.map((t) => <MenuItem key={t.code} value={t.code}>{t.name}</MenuItem>)}
                  </TextField>
                )}
                <TextField select size="small" label="Sold per" value={form.saleUnit || type.defaultUnit} onChange={set('saleUnit')} sx={{ minWidth: 110 }}>
                  {type.units.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                </TextField>
              </Stack>
            </Stack>
            {type.fields.length === 0
              ? <Typography variant="body2" color="text.secondary">This type has no extra fields.</Typography>
              : (
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                  {type.fields.map((field) => (
                    <Box key={field.key} sx={{ gridColumn: { sm: fieldSpan(field) === 2 ? '1 / -1' : 'auto' } }}>
                      <TypeFieldInput field={field} value={form.attributes[field.key]} error={attributeErrors[field.key]} onChange={(v) => setAttribute(field.key, v)} />
                    </Box>
                  ))}
                </Box>
              )}
            {(type.fields.some((f) => f.pos) || type.serialTracking || type.prescriptionCheck) && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {[type.fields.some((f) => f.pos) ? `The till shows ${type.fields.filter((f) => f.pos).map((f) => f.label).join(', ')}` : '',
                  type.serialTracking ? (form.attributes.track_serial === 'yes' ? `the till asks for the ${type.code === 'MOBILES' ? 'IMEI' : 'serial number'} of each unit sold` : '') : '',
                  type.prescriptionCheck && form.attributes.prescription_required === 'yes' ? 'the till asks for the prescription before selling' : '']
                  .filter(Boolean).join('; ')}{type.fields.some((f) => !f.storefront) ? `. Not shown to shoppers: ${type.fields.filter((f) => !f.storefront).map((f) => f.label).join(', ')}.` : '.'}
              </Typography>
            )}
          </Box>
        )}

        {variantsSupported && (
          <Box sx={{ mt: 3 }}>
            <Divider sx={{ mb: 2 }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1} sx={{ mb: 1.5 }}>
              <Box>
                <Typography fontWeight={800}>Variants</Typography>
                <Typography variant="caption" color="text.secondary">
                  Sizes, colours or other options, each with its own SKU, price and stock. {rows.length > 0 ? `${rows.length} variant${rows.length === 1 ? '' : 's'}, ${variantTotal} in stock.` : 'Leave empty for a product without options.'}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                <Button size="small" startIcon={<TuneRounded />} disabled={!variantsLoaded}
                  onClick={() => { if (!showOptions && !colors && !sizes) { setColors(presets.colors); setSizes(presets.sizes); } setShowOptions((v) => !v); }}>Add options</Button>
                <Button size="small" startIcon={<AddRounded />} disabled={!variantsLoaded} onClick={() => setRows((current) => [...current, emptyVariantRow(form.price)])}>Add variant</Button>
              </Stack>
            </Stack>
            {!variantsLoaded && product && <Typography variant="caption" color="text.secondary">Loading variants…</Typography>}
            {showOptions && (
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr auto' }, alignItems: 'start', mb: 2, p: 1.5, borderRadius: 2, bgcolor: '#F8FAFC' }}>
                <TextField size="small" label={`${presets.colorLabel} options`} placeholder="Black, White, Navy" value={colors} onChange={(e) => setColors(e.target.value)} helperText="Separate with commas" />
                <TextField size="small" label={`${presets.sizeLabel} options`} placeholder="S, M, L, XL" value={sizes} onChange={(e) => setSizes(e.target.value)} helperText="Separate with commas" />
                <Button variant="outlined" sx={{ mt: 0.25 }} disabled={optionList(colors).length + optionList(sizes).length === 0}
                  onClick={() => { setRows((current) => addCombinations(current, optionList(colors), optionList(sizes), form.sku || form.name, form.price)); setShowOptions(false); }}>
                  Create {Math.max(optionList(colors).length, 1) * Math.max(optionList(sizes).length, 1)} variant{Math.max(optionList(colors).length, 1) * Math.max(optionList(sizes).length, 1) === 1 ? '' : 's'}
                </Button>
              </Box>
            )}
            {variantErrors[''] && <Alert severity="error" sx={{ mb: 1 }}>{variantErrors['']}</Alert>}
            {rows.length > 0 && (
              <TableContainer sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2 }}>
                <Table size="small" aria-label="Variants">
                  <TableHead>
                    <TableRow>
                      <TableCell>{presets.colorLabel}</TableCell><TableCell>{presets.sizeLabel}</TableCell><TableCell>SKU</TableCell>
                      <TableCell sx={{ width: 130 }}>Price</TableCell><TableCell sx={{ width: 100 }}>Stock</TableCell>
                      <TableCell sx={{ width: 120 }}>Photo</TableCell><TableCell sx={{ width: 48 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => {
                      const problem = variantErrors[row.key];
                      return (
                        <TableRow key={row.key} sx={{ verticalAlign: 'top', '& td': { borderBottomColor: problem ? 'transparent' : undefined } }}>
                          <TableCell><TextField size="small" variant="standard" value={row.color} onChange={(e) => setRow(row.key, 'color', e.target.value)} inputProps={{ 'aria-label': presets.colorLabel, maxLength: 50 }} placeholder="—" /></TableCell>
                          <TableCell><TextField size="small" variant="standard" value={row.size} onChange={(e) => setRow(row.key, 'size', e.target.value)} inputProps={{ 'aria-label': presets.sizeLabel, maxLength: 50 }} placeholder="—" /></TableCell>
                          <TableCell><TextField size="small" variant="standard" value={row.sku} onChange={(e) => setRow(row.key, 'sku', e.target.value)} inputProps={{ 'aria-label': `SKU of ${variantLabel(row.color, row.size) || 'variant'}`, maxLength: 64 }} error={!!problem} /></TableCell>
                          <TableCell><TextField size="small" variant="standard" value={row.price} onChange={(e) => setRow(row.key, 'price', e.target.value)} inputMode="decimal" placeholder={form.price || '0'}
                            inputProps={{ 'aria-label': 'Variant price' }} InputProps={{ startAdornment: <InputAdornment position="start">{currency}</InputAdornment> }} /></TableCell>
                          <TableCell><TextField size="small" variant="standard" value={row.stock} onChange={(e) => setRow(row.key, 'stock', e.target.value)} inputMode="numeric" placeholder={row.loadedStock ?? '0'}
                            disabled={!canManageStock} inputProps={{ 'aria-label': 'Variant stock' }} /></TableCell>
                          <TableCell>
                            <TextField select size="small" variant="standard" value={row.imageUrl} onChange={(e) => setRow(row.key, 'imageUrl', e.target.value)} SelectProps={{ displayEmpty: true }}
                              inputProps={{ 'aria-label': 'Variant photo' }} disabled={form.images.length === 0} sx={{ minWidth: 90 }}>
                              <MenuItem value="">Main photo</MenuItem>
                              {form.images.map((image, index) => (
                                <MenuItem key={image.id} value={image.url}>
                                  <Box component="img" src={image.url} alt="" sx={{ width: 28, height: 28, objectFit: 'cover', borderRadius: 0.5, mr: 1 }} />Photo {index + 1}
                                </MenuItem>
                              ))}
                            </TextField>
                          </TableCell>
                          <TableCell>
                            <Tooltip title="Remove variant"><IconButton size="small" aria-label={`Remove ${variantLabel(row.color, row.size) || 'variant'}`}
                              onClick={() => setRows((current) => current.filter((r) => r.key !== row.key))}><DeleteOutlineRounded fontSize="small" /></IconButton></Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {Object.entries(variantErrors).filter(([key]) => key !== '').map(([key, text]) => {
                  const row = rows.find((r) => r.key === key);
                  return <Alert key={key} severity="error" sx={{ borderRadius: 0, py: 0 }}>{(row && (variantLabel(row.color, row.size) || row.name || row.sku)) || 'Variant'}: {text}</Alert>;
                })}
              </TableContainer>
            )}
            {rows.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                An empty price uses the product price. The storefront lets shoppers pick a variant; the till and orders sell the product, so correct variant stock here after sales.
              </Typography>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={() => void save()} disabled={busy} sx={{ minWidth: 160, fontWeight: 800 }}>
          {saving ? 'Saving…' : uploading > 0 ? 'Uploading photos…' : product ? 'Save changes' : 'Create product'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
