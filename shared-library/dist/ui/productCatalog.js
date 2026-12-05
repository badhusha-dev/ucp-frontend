// ---- Categories -----------------------------------------------------------------------------------------------------
/** The web address name the server makes from a category name: "Tea & Coffee" -> "tea-coffee". */
export function categorySlug(text) {
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
/** Why a category name / address cannot be saved, or '' when it can (same rules as the server). */
export function categoryProblem(name, slug, all, editingId) {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean)
        return 'Enter a category name.';
    if (clean.length > 100)
        return 'Keep the name under 100 characters.';
    const address = slug.trim() ? categorySlug(slug) : editingId ? '' : categorySlug(clean);
    if (slug.trim() && !address)
        return 'The web address needs at least one letter or digit.';
    for (const other of all) {
        if (other.id === editingId)
            continue;
        if (other.name.toLowerCase() === clean.toLowerCase())
            return `${other.shared ? 'A shared category' : 'A category'} named ${other.name} already exists.`;
        if (address && other.slug && other.slug.toLowerCase() === address)
            return `The web address ${address} is already used by ${other.name}.`;
    }
    return '';
}
/** Categories offered in the product editor: not hidden, plus the product's current one even if hidden. */
export function selectableCategories(all, currentId) {
    return all.filter((c) => c.active !== false || c.id === currentId);
}
/** Where a deleted category's products can go: any other category that is not hidden. */
export function moveTargets(all, deletingId) {
    return all.filter((c) => c.id !== deletingId && c.active !== false);
}
/** Moves one of the client's own categories up or down; shared categories keep their place. Returns own ids in order. */
export function moveCategory(all, id, direction) {
    const own = all.filter((c) => !c.shared).map((c) => c.id);
    const index = own.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= own.length)
        return own;
    [own[index], own[target]] = [own[target], own[index]];
    return own;
}
let rowCounter = 0;
const rowKey = () => `v${Date.now().toString(36)}${(rowCounter++).toString(36)}`;
export function variantRowsFrom(variants) {
    return variants.map((v) => ({
        key: `id-${v.id}`, id: v.id, sku: v.sku ?? '', color: v.color ?? '', size: v.size ?? '',
        // A stored name that is just "colour / size" is shown as empty so it follows option changes.
        name: v.name && v.name !== variantLabel(v.color ?? '', v.size ?? '') ? v.name : '',
        price: String(v.price ?? ''), stock: String(v.stockQuantity ?? 0), imageUrl: v.imageUrl ?? '', loadedStock: String(v.stockQuantity ?? 0),
    }));
}
export function emptyVariantRow(price = '') {
    return { key: rowKey(), sku: '', color: '', size: '', name: '', price, stock: '', imageUrl: '' };
}
export function variantLabel(color, size) {
    const c = color.trim();
    const z = size.trim();
    return c && z ? `${c} / ${z}` : c || z;
}
function skuPart(text) {
    return text.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 10);
}
/** Splits "Red, Blue; Green" into ["Red", "Blue", "Green"] without duplicates. */
export function optionList(text) {
    const seen = new Set();
    const out = [];
    for (const part of text.split(/[,;\n]/)) {
        const value = part.trim().replace(/\s+/g, ' ');
        if (value && !seen.has(value.toLowerCase())) {
            seen.add(value.toLowerCase());
            out.push(value);
        }
    }
    return out;
}
/**
 * Adds a row for every colour × size combination not already present, with a suggested SKU
 * (PRODUCTSKU-COLOUR-SIZE) and the product price. Existing rows are kept as they are.
 */
export function addCombinations(rows, colors, sizes, productSku, price) {
    const base = skuPart(productSku) || 'ITEM';
    const have = new Set(rows.map((r) => `${r.color.trim().toLowerCase()}|${r.size.trim().toLowerCase()}`));
    const taken = new Set(rows.map((r) => r.sku.trim().toUpperCase()));
    const next = [...rows];
    const cs = colors.length ? colors : [''];
    const zs = sizes.length ? sizes : [''];
    for (const color of cs) {
        for (const size of zs) {
            if (!color && !size)
                continue;
            const key = `${color.toLowerCase()}|${size.toLowerCase()}`;
            if (have.has(key))
                continue;
            have.add(key);
            let sku = [base, skuPart(color), skuPart(size)].filter(Boolean).join('-').slice(0, 64);
            for (let n = 2; taken.has(sku); n++)
                sku = `${sku.slice(0, 60)}-${n}`;
            taken.add(sku);
            next.push({ ...emptyVariantRow(price), color, size, sku });
        }
    }
    return next;
}
/** Problems per row key, plus '' for a problem with the list as a whole. Mirrors the server's rules. */
export function validateVariantRows(rows, options) {
    const errors = {};
    if (rows.length > 100)
        errors[''] = 'A product can have at most 100 variants.';
    const skus = new Map();
    const combos = new Map();
    for (const row of rows) {
        const label = variantLabel(row.color, row.size) || row.name.trim();
        const sku = row.sku.trim();
        if (!label)
            errors[row.key] = 'Enter a colour, a size or a name.';
        else if (!sku)
            errors[row.key] = 'Enter a SKU.';
        else if (!SKU.test(sku))
            errors[row.key] = 'SKU: letters, digits, "." "_" and "-" only.';
        else if (options.productSku.trim() && sku.toLowerCase() === options.productSku.trim().toLowerCase())
            errors[row.key] = 'Use a SKU different from the product\'s.';
        else if (skus.has(sku.toLowerCase()))
            errors[row.key] = `SKU ${sku} is used twice.`;
        else if (row.price.trim() !== '' && !(number(row.price) >= 0))
            errors[row.key] = 'The price must be 0 or more.';
        else if (options.stock && row.stock.trim() !== '' && !(Number.isInteger(number(row.stock)) && number(row.stock) >= 0))
            errors[row.key] = 'Stock must be a whole number, 0 or more.';
        else {
            const combo = row.color.trim() || row.size.trim()
                ? `${row.color.trim().toLowerCase()}|${row.size.trim().toLowerCase()}` : `name|${row.name.trim().toLowerCase()}`;
            if (combos.has(combo))
                errors[row.key] = `${label} is listed twice.`;
            combos.set(combo, row.key);
        }
        if (sku)
            skus.set(sku.toLowerCase(), row.key);
    }
    return errors;
}
/** Request rows. Stock is sent only when the person may change it and it differs from what was loaded (or is set on a new row). */
export function variantRequests(rows, options) {
    return rows.map((row) => {
        const body = {
            ...(row.id ? { id: row.id } : {}),
            sku: row.sku.trim(),
            name: row.name.trim() || null,
            color: row.color.trim() || null,
            size: row.size.trim() || null,
            price: row.price.trim() === '' ? null : number(row.price),
            imageUrl: row.imageUrl || null,
        };
        const stock = row.stock.trim();
        if (options.stock && stock !== '' && stock !== (row.loadedStock ?? ''))
            body.stockQuantity = number(stock);
        return body;
    });
}
/** Units across the rows (blank counts as what was loaded, or 0). */
export function variantStockTotal(rows) {
    return rows.reduce((sum, row) => {
        const text = row.stock.trim() === '' ? row.loadedStock ?? '0' : row.stock;
        const n = number(text);
        return sum + (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
    }, 0);
}
export const BULK_ACTIONS = [
    { value: 'PRICE_SET', label: 'Set price', input: 'money' },
    { value: 'PRICE_PERCENT', label: 'Change price by %', input: 'percent' },
    { value: 'PRICE_AMOUNT', label: 'Change price by amount', input: 'money' },
    { value: 'COST_SET', label: 'Set cost price', input: 'money' },
    { value: 'CATEGORY_SET', label: 'Set category', input: 'category' },
    { value: 'REORDER_SET', label: 'Set low-stock alert', input: 'whole' },
    { value: 'STOCK_SET', label: 'Set stock on hand', input: 'whole', stock: true },
    { value: 'ARCHIVE', label: 'Archive', input: 'none' },
    { value: 'RESTORE', label: 'Restore', input: 'none' },
];
/** Why the bulk change cannot be applied yet, or '' when it can. */
export function bulkProblem(action, value, count) {
    if (count === 0)
        return 'Select products first.';
    if (count > 500)
        return 'Select at most 500 products at a time.';
    const spec = BULK_ACTIONS.find((a) => a.value === action);
    if (!spec)
        return 'Choose what to change.';
    const n = number(value);
    switch (spec.input) {
        case 'money':
            if (action === 'COST_SET' && value.trim() === '')
                return '';
            if (value.trim() === '' || !Number.isFinite(n))
                return 'Enter an amount.';
            if (action !== 'PRICE_AMOUNT' && n < 0)
                return 'The amount must be 0 or more.';
            return '';
        case 'percent':
            if (value.trim() === '' || !Number.isFinite(n))
                return 'Enter a percentage, such as 10 or -5.';
            return n < -90 || n > 1000 ? 'Use a percentage from -90 to 1000.' : '';
        case 'whole':
            return Number.isInteger(n) && n >= 0 ? '' : 'Enter a whole number, 0 or more.';
        default:
            return '';
    }
}
export function bulkChange(ids, action, value, categoryId) {
    const spec = BULK_ACTIONS.find((a) => a.value === action);
    const body = { productIds: ids, action };
    if (spec?.input === 'category')
        body.categoryId = categoryId ? Number(categoryId) : null;
    else if (spec && spec.input !== 'none')
        body.value = value.trim() === '' ? null : number(value);
    return body;
}
/** "Raise the price by 10% on 3 products" — the confirmation line. */
export function bulkSummary(action, value, count, categoryName, currency) {
    const products = `${count} product${count === 1 ? '' : 's'}`;
    const n = number(value);
    switch (action) {
        case 'PRICE_SET': return `Set the price to ${currency} ${value.trim()} on ${products}.`;
        case 'PRICE_PERCENT': return `${n >= 0 ? 'Raise' : 'Lower'} the price by ${Math.abs(n)}% on ${products} (variants too).`;
        case 'PRICE_AMOUNT': return `${n >= 0 ? 'Add' : 'Take'} ${currency} ${Math.abs(n)} ${n >= 0 ? 'to' : 'off'} the price of ${products}.`;
        case 'COST_SET': return value.trim() === '' ? `Clear the cost price of ${products}.` : `Set the cost price to ${currency} ${value.trim()} on ${products}.`;
        case 'CATEGORY_SET': return `Move ${products} to ${categoryName || 'Uncategorized'}.`;
        case 'REORDER_SET': return `Set the low-stock alert to ${value.trim()} on ${products}.`;
        case 'STOCK_SET': return `Set stock on hand to ${value.trim()} for ${products}. This records a stock adjustment for each.`;
        case 'ARCHIVE': return `Archive ${products}. They leave the storefront and the till.`;
        case 'RESTORE': return `Restore ${products}.`;
        default: return '';
    }
}
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
export function importFileProblem(file) {
    if (!/\.(csv|xlsx|txt)$/i.test(file.name))
        return 'Choose a .csv or .xlsx file. Older .xls files: save them as .xlsx or CSV first.';
    if (file.size === 0)
        return 'The file is empty.';
    if (file.size > MAX_IMPORT_BYTES)
        return 'The file is larger than 5 MB. Split it into smaller files.';
    return null;
}
/** Rows with problems first, then in file order. */
export function importRowsForReview(report) {
    return [...report.results].sort((a, b) => (a.action === 'ERROR' ? 0 : 1) - (b.action === 'ERROR' ? 0 : 1) || a.line - b.line);
}
export function importHeadline(report) {
    if (report.committed) {
        const cats = report.newCategories?.length ?? 0;
        return `Imported: ${report.created} new, ${report.updated} updated${report.unchanged ? `, ${report.unchanged} unchanged` : ''}${cats ? `; ${cats} new categor${cats === 1 ? 'y' : 'ies'} added` : ''}.`;
    }
    if (report.errorRows > 0)
        return `${report.errorRows} row${report.errorRows === 1 ? ' has a problem' : 's have problems'}. Fix the file and choose it again; nothing was saved.`;
    const changes = report.created + report.updated;
    if (changes === 0)
        return 'Everything in the file already matches the catalog. Nothing to import.';
    const cats = report.newCategories?.length ?? 0;
    return `Ready: ${report.created} new and ${report.updated} updated product${changes === 1 ? '' : 's'}${report.unchanged ? `, ${report.unchanged} unchanged` : ''}${cats ? `; ${cats} new categor${cats === 1 ? 'y' : 'ies'} will be added` : ''}.`;
}
export const MAX_PRODUCT_IMAGES = 8;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif'];
export const UPLOADED_IMAGE_PREFIX = '/api/products/images/';
const SKU = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
export function emptyProductForm() {
    return { name: '', sku: '', description: '', price: '', costPrice: '', reorderThreshold: '10', categoryId: '', stockOnHand: '', images: [], imageUrl: '',
        productType: '', saleUnit: '', attributes: {} };
}
export function formFromProduct(product, images, onHand) {
    const external = product.imageUrl && !product.imageUrl.startsWith(UPLOADED_IMAGE_PREFIX) ? product.imageUrl : '';
    return {
        name: product.name ?? '',
        sku: product.sku ?? '',
        description: product.description ?? '',
        price: product.price === null || product.price === undefined ? '' : String(product.price),
        costPrice: product.costPrice === null || product.costPrice === undefined ? '' : String(product.costPrice),
        reorderThreshold: String(product.reorderThreshold ?? 10),
        categoryId: product.category?.id ? String(product.category.id) : '',
        stockOnHand: onHand === null || onHand === undefined ? '' : String(onHand),
        images,
        imageUrl: external,
        productType: product.productType ?? '',
        saleUnit: product.saleUnit ?? '',
        attributes: toAttributeForm(product.attributes),
    };
}
/** Business-type values from the server as form values (same rule as attributeForm in businessTypes.ts). */
function toAttributeForm(values) {
    const form = {};
    for (const [key, value] of Object.entries(values ?? {})) {
        if (value === null || value === undefined)
            continue;
        form[key] = Array.isArray(value) ? value.map(String) : typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value);
    }
    return form;
}
function number(text) {
    const clean = text.replace(/[,\s]/g, '');
    return clean === '' || !/^-?\d*(\.\d*)?$/.test(clean) ? Number.NaN : Number(clean);
}
export function validateProductForm(form, options) {
    const errors = {};
    if (!form.name.trim())
        errors.name = 'Enter the product name.';
    else if (form.name.trim().length > 255)
        errors.name = 'Keep the name under 255 characters.';
    if (form.sku.trim() && !SKU.test(form.sku.trim()))
        errors.sku = 'Letters, digits, "." "_" and "-" only (up to 64).';
    const price = number(form.price);
    if (form.price.trim() === '')
        errors.price = 'Enter the selling price.';
    else if (!Number.isFinite(price) || price < 0)
        errors.price = 'The price must be 0 or more.';
    if (form.costPrice.trim() !== '') {
        const cost = number(form.costPrice);
        if (!Number.isFinite(cost) || cost < 0)
            errors.costPrice = 'The cost must be 0 or more.';
    }
    const threshold = number(form.reorderThreshold || '0');
    if (!Number.isInteger(threshold) || threshold < 0)
        errors.reorderThreshold = 'Use a whole number, 0 or more.';
    if (options.stock && form.stockOnHand.trim() !== '') {
        const stock = number(form.stockOnHand);
        if (!Number.isInteger(stock) || stock < 0)
            errors.stockOnHand = 'Use a whole number, 0 or more.';
    }
    if (form.imageUrl.trim() && !/^https?:\/\//i.test(form.imageUrl.trim()))
        errors.imageUrl = 'Use an http(s) link, or upload a photo instead.';
    if (form.description.length > 4000)
        errors.description = 'Keep the description under 4,000 characters.';
    return errors;
}
/**
 * The request body for saving. Stock is sent only when the person may change it and the field differs from what
 * was loaded (on a new product: when filled in), so saving other details never moves stock.
 */
export function productRequest(form, options) {
    const body = {
        name: form.name.trim(),
        sku: form.sku.trim() || null,
        description: form.description.trim() || null,
        price: number(form.price),
        costPrice: form.costPrice.trim() === '' ? null : number(form.costPrice),
        reorderThreshold: form.reorderThreshold.trim() === '' ? 10 : number(form.reorderThreshold),
        categoryId: form.categoryId ? Number(form.categoryId) : null,
        imageIds: form.images.map((image) => image.id),
        imageUrl: form.images.length === 0 && form.imageUrl.trim() ? form.imageUrl.trim() : null,
    };
    const stock = form.stockOnHand.trim();
    if (options.stock && stock !== '' && stock !== (options.loadedStock ?? '').trim())
        body.stockOnHand = number(stock);
    if (form.productType) {
        body.productType = form.productType;
        body.saleUnit = form.saleUnit || null;
        const keys = options.type ? new Set(options.type.fields.map((f) => f.key)) : null;
        body.attributes = Object.fromEntries(Object.entries(form.attributes)
            .filter(([key, v]) => (!keys || keys.has(key)) && (Array.isArray(v) ? v.length > 0 : v.trim() !== ''))
            .map(([key, v]) => [key, Array.isArray(v) ? v : v.trim()]));
    }
    return body;
}
/** Gross margin as a percentage of the price, or null when it cannot be worked out. */
export function marginPercent(price, cost) {
    const p = number(price);
    const c = number(cost);
    if (!Number.isFinite(p) || !Number.isFinite(c) || p <= 0 || cost.trim() === '')
        return null;
    return Math.round(((p - c) / p) * 1000) / 10;
}
/** Why a chosen file cannot be uploaded, or null when it can. */
export function imageFileProblem(file) {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type))
        return `${file.name ?? 'This file'} is not a PNG, JPEG or GIF image.`;
    if (file.size > MAX_IMAGE_BYTES)
        return `${file.name ?? 'This image'} is larger than 5 MB.`;
    if (file.size === 0)
        return `${file.name ?? 'This file'} is empty.`;
    return null;
}
/** Moves an image to a new position (index 0 is the main image). */
export function moveImage(images, from, to) {
    if (from === to || from < 0 || to < 0 || from >= images.length || to >= images.length)
        return images;
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}
export function stockTone(onHand, reorderThreshold) {
    if (onHand === undefined)
        return 'unknown';
    if (onHand <= 0)
        return 'out';
    if (onHand <= (reorderThreshold ?? 10))
        return 'low';
    return 'ok';
}
