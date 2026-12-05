// E-commerce Admin adapter for the shared product manager: /api/products/admin with the E-commerce Admin session token.
import { requestToken } from '@ecommerce/shared-library';
import axios, { AxiosError } from 'axios';
import type {
  AdminProduct, AdminVariant, BulkChange, CategoryRequest, BulkOutcome, CatalogAdminApi, CatalogCategory, CatalogImage, DownloadedFile, FileFormat, ImportReport,
  ProductRequest, SaveResult,
} from '@ecommerce/shared-library/src/ui/productCatalog';
import type { BusinessType, CatalogSettings, CatalogSettingsRequest } from '@ecommerce/shared-library/src/ui/businessTypes';

const ADMIN = '/api/products/admin';
const client = axios.create();
client.interceptors.request.use((config) => {
  const token = requestToken((config.baseURL || '') + (config.url || ''));
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

function problem(cause: unknown, fallback: string): Error {
  const error = cause as AxiosError<{ message?: string; error?: string }>;
  const status = error.response?.status;
  const data = error.response?.data as unknown;
  const text = (data && typeof data === 'object' && 'message' in data ? (data as { message?: string }).message : '') || (status === 401 ? 'Your E-commerce Admin session has ended. Use "Switch workspace" to sign in again.'
    : status === 403 ? 'Your role cannot do that.' : status === 413 ? 'The image is larger than 5 MB.' : '');
  return new Error(text || error.message || fallback);
}

async function run<T>(request: () => Promise<T>, fallback: string): Promise<T> {
  try { return await request(); } catch (cause) { throw problem(cause, fallback); }
}

// A failed file download comes back as a Blob; read the server's message out of it.
async function blobProblem(cause: unknown, fallback: string): Promise<Error> {
  const error = cause as AxiosError<Blob>;
  const body = error.response?.data;
  if (body instanceof Blob) {
    try { const parsed = JSON.parse(await body.text()) as { message?: string }; if (parsed.message) return new Error(parsed.message); } catch { /* not JSON */ }
  }
  return problem(cause, fallback);
}

async function download(url: string, params: Record<string, string>, fallbackName: string): Promise<DownloadedFile> {
  try {
    const response = await client.get<Blob>(url, { params, responseType: 'blob' });
    const disposition = String(response.headers['content-disposition'] ?? '');
    const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
    return { blob: response.data, filename: match ? decodeURIComponent(match[1]) : fallbackName };
  } catch (cause) {
    throw await blobProblem(cause, 'The file could not be downloaded.');
  }
}

const saved = (response: { data: AdminProduct; headers: Record<string, unknown> }): SaveResult => ({
  product: response.data,
  warning: typeof response.headers['x-stock-warning'] === 'string' ? (response.headers['x-stock-warning'] as string) : null,
});

export const ecommerceCatalogApi: CatalogAdminApi = {
  list: ({ query, status, page, size }) => run(async () => {
    const active = status === 'all' ? undefined : status === 'active';
    const { data } = await client.get<{ content: AdminProduct[]; totalElements: number }>(ADMIN, { params: { q: query || undefined, active, page, size } });
    return { items: data.content ?? [], total: data.totalElements ?? 0 };
  }, 'Products could not be loaded.'),
  // Business types: what the client sells decides each product's fields (Business setup).
  // Business types: the editor shows each type's fields. Business setup itself is run from the Super Admin portal.
  catalogSettings: () => businessSetupApi.catalogSettings(),
  // The client's own categories and the shared ones, with product counts and hidden ones (the editor offers only shown ones).
  categories: () => run(async () => (await client.get<CatalogCategory[]>(`${ADMIN}/categories`)).data, 'Categories could not be loaded.'),
  createCategory: (body: CategoryRequest) => run(async () => (await client.post<CatalogCategory>(`${ADMIN}/categories`, body)).data, 'The category could not be added.'),
  updateCategory: (id: number, body: CategoryRequest) => run(async () => (await client.put<CatalogCategory>(`${ADMIN}/categories/${id}`, body)).data, 'The category could not be saved.'),
  reorderCategories: (ids: number[]) => run(async () => (await client.put<CatalogCategory[]>(`${ADMIN}/categories/order`, ids)).data, 'The order could not be changed.'),
  deleteCategory: (id: number, moveTo?: number | 'none') => run(async () => (await client.delete<{ productsMoved: number }>(`${ADMIN}/categories/${id}`,
    { params: moveTo === undefined ? undefined : { moveTo } })).data, 'The category could not be deleted.'),
  images: (id) => run(async () => (await client.get<CatalogImage[]>(`${ADMIN}/${id}/images`)).data, 'Photos could not be loaded.'),
  // Stock levels are public; the batch endpoint refuses client application tokens (403), so this call sends none.
  stock: (ids) => run(async () => {
    const response = await fetch('/api/stock/batch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ids) });
    if (!response.ok) throw new Error(`Stock request failed (${response.status})`);
    const data = (await response.json()) as { productId: number; stockQuantity: number }[];
    return Object.fromEntries(data.map((row) => [row.productId, row.stockQuantity ?? 0]));
  }, 'Stock could not be loaded.'),
  uploadImage: (file) => run(async () => {
    const form = new FormData();
    form.append('file', file);
    return (await client.post<CatalogImage>(`${ADMIN}/images`, form)).data;
  }, 'The photo could not be uploaded.'),
  create: (body: ProductRequest) => run(async () => saved(await client.post<AdminProduct>(ADMIN, body)), 'The product could not be created.'),
  update: (id, body) => run(async () => saved(await client.put<AdminProduct>(`${ADMIN}/${id}`, body)), 'The product could not be saved.'),
  archive: (id) => run(async () => { await client.delete(`${ADMIN}/${id}`); }, 'The product could not be archived.'),
  restore: (id) => run(async () => { await client.patch(`${ADMIN}/${id}/restore`); }, 'The product could not be restored.'),
  variants: (id) => run(async () => (await client.get<AdminVariant[]>(`${ADMIN}/${id}/variants`)).data, 'Variants could not be loaded.'),
  bulkUpdate: (change: BulkChange) => run(async () => (await client.post<BulkOutcome>(`${ADMIN}/bulk`, change)).data, 'The change was not applied.'),
  exportCatalog: (format: FileFormat, status) => download(`${ADMIN}/export`, { format, status }, `catalog.${format}`),
  importTemplate: (format: FileFormat) => download(`${ADMIN}/import/template`, { format }, `catalog-import-template.${format}`),
  importCatalog: (file: File, dryRun: boolean) => run(async () => {
    const form = new FormData();
    form.append('file', file);
    return (await client.post<ImportReport>(`${ADMIN}/import`, form, { params: { dryRun } })).data;
  }, dryRun ? 'The file could not be checked.' : 'The file could not be imported.'),
};

/** Business setup, used by the Super Admin portal's Client workspace (changing it needs a Super Admin acting for the client). */
export const businessSetupApi = {
  catalogSettings: () => run(async () => (await client.get<CatalogSettings>(`${ADMIN}/catalog-settings`)).data, 'The business setup could not be loaded.'),
  businessTypes: () => run(async () => (await client.get<BusinessType[]>(`${ADMIN}/business-types`)).data, 'Business types could not be loaded.'),
  saveCatalogSettings: (body: CatalogSettingsRequest) => run(async () => (await client.put<CatalogSettings>(`${ADMIN}/catalog-settings`, body)).data, 'The business setup could not be saved.'),
};
