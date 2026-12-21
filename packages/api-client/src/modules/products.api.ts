import { z } from 'zod';
import { api } from '../api';

// ─── Schemas ────────────────────────────────────────

export const ProductStatusEnum = z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']);

export const ProductSchema = z.object({
  id: z.string(),
  name: z.string().optional(),
  slug: z.string().optional(),
  description: z.string().optional(),
  chemicalComposition: z.string().optional(),
  price: z.number().optional(),
  mrp: z.number().optional(),
  category: z.any().optional(),
  subCategory: z.any().optional(),
  manufacturer: z.string().optional(),
  image: z.string().nullable().optional(),
  images: z.any().optional(),
  stock: z.number().optional(),
  isActive: z.boolean().optional(),
  status: z.any().optional(),
  approvalStatus: z.any().optional(),
  sellerId: z.string().optional(),
  sellerName: z.string().optional(),
  minimumOrderQuantity: z.number().optional(),
  moq: z.number().optional(),
  maximumOrderQuantity: z.number().optional(),
  bestListingId: z.string().nullable().optional(),
  hasSellers: z.boolean().optional(),
  sellerCount: z.number().optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
}).passthrough();

export const ProductListResponseSchema = z.object({
  data: z.array(ProductSchema),
  total: z.number(),
  page: z.number(),
  limit: z.number(),
  // Set only when the request failed and the empty list below is a stand-in
  // for an answer, not an answer.
  //
  // getProducts() swallows its errors so a flaky API costs a page its grid
  // rather than the whole page — right for the storefront, wrong for anything
  // that has to tell "no products" apart from "could not ask". The sitemap
  // could not, so a single failed fetch published a sitemap announcing that
  // the catalogue did not exist.
  //
  // Optional, so every existing caller keeps ignoring it and behaves exactly
  // as before.
  failed: z.boolean().optional(),
});

export const CreateProductSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().min(1),
  subCategoryId: z.string().optional(),
  manufacturer: z.string().optional(),
  chemicalComposition: z.string().optional(),
  description: z.string().optional(),
  mrp: z.number().positive(),
  gstPercent: z.number().optional(),
  minimumOrderQuantity: z.number().int().positive().optional(),
  maximumOrderQuantity: z.number().int().positive().optional(),
  stock: z.number().int().nonnegative().optional(),
  expiryDate: z.string().optional(),
  images: z.array(z.string()).optional(),
  discountType: z.string().optional(),
  discountMeta: z.record(z.unknown()).optional(),
  options: z.array(z.object({ name: z.string(), values: z.array(z.string()) })).optional(),
  variants: z.array(z.object({ name: z.string(), price: z.number(), available: z.number(), image: z.string().optional() })).optional(),
});

// ─── Types ──────────────────────────────────────────

export type Product = z.infer<typeof ProductSchema>;
export type ProductListResponse = z.infer<typeof ProductListResponseSchema>;
export type CreateProductInput = z.infer<typeof CreateProductSchema>;

// ─── Category Schema ────────────────────────────────

/** One slide of a category/sub-category banner slideshow. */
export const CategoryBannerImageSchema = z.object({
  id: z.string(),
  image: z.string(),
  /** Phone image for this slide. Absent or null means "use image". */
  mobileImage: z.string().optional().nullable(),
  order: z.number().optional(),
});

export const SubCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string().optional(),
  categoryId: z.string(),
  productCount: z.number().optional(),
  bannerImages: z.array(CategoryBannerImageSchema).optional(),
});

export const CategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  label: z.string().optional(),
  slug: z.string().optional(),
  image: z.string().optional().nullable(),
  /** Phone banner. Absent or null means "use image on every screen". */
  mobileImage: z.string().optional().nullable(),
  description: z.string().optional(),
  productCount: z.number().optional(),
  subCategories: z.array(SubCategorySchema).optional(),
  bannerImages: z.array(CategoryBannerImageSchema).optional(),
});

export type SubCategory = z.infer<typeof SubCategorySchema>;
export type Category = z.infer<typeof CategorySchema>;
export type CategoryBannerImage = z.infer<typeof CategoryBannerImageSchema>;

// ─── API Functions ──────────────────────────────────

export async function getProducts(params?: {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  subCategoryId?: string;
  manufacturer?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  minPrice?: number;
  maxPrice?: number;
  city?: string;
  isNew?: boolean;
  isDiscounted?: boolean;
  isBestSelling?: boolean;
  isYukiziChoice?: boolean;
  discountRange?: string;
  location?: string;
  discountType?: string;
}): Promise<ProductListResponse> {
  try {
    const { data } = await api.get('/products', { params });
    const payload = data?.data ?? data;
    const products = Array.isArray(payload?.products) ? payload.products : (Array.isArray(payload) ? payload : []);
    const meta = payload?.meta ?? (data?.meta ?? {});
    
    return {
      data: products,
      total: meta?.total ?? products.length,
      page: meta?.page ?? params?.page ?? 1,
      limit: meta?.limit ?? params?.limit ?? 24,
    };
  } catch (err) {
    console.warn('[Products] Failed to fetch products:', (err as any)?.response?.status, (err as any)?.message);
    // Return empty products on error - this is a read-only endpoint
    return {
      data: [],
      total: 0,
      page: params?.page ?? 1,
      limit: params?.limit ?? 24,
      failed: true,
    };
  }
}

export async function getProductById(id: string): Promise<Product> {
  try {
    const { data } = await api.get(`/products/${id}`);
    return data.data;
  } catch (err) {
    console.warn('[Product] Failed to fetch product:', id, (err as any)?.response?.status);
    throw err; // Re-throw for product detail pages so they can handle the error appropriately
  }
}

/**
 * Same fetch as getCategories(), but tells you whether the empty list is an
 * answer or a failure — the distinction getProducts() already exposes via its
 * `failed` flag (see ProductsResponseSchema above).
 *
 * getCategories() returns a bare array with nowhere to hang that flag, so
 * callers that must not confuse "no categories" with "could not ask" use this
 * instead. The category pages do: an empty list there means notFound(), and a
 * swallowed error therefore 404'd every category at once whenever the API
 * blipped.
 */
export async function getCategoriesResult(): Promise<{ categories: Category[]; failed: boolean }> {
  try {
    const { data } = await api.get('/products/categories');

    // Most robust way to find the array:
    const payload = data?.data ?? (Array.isArray(data) ? data : data?.categories);

    return { categories: Array.isArray(payload) ? payload : [], failed: false };
  } catch (err) {
    console.warn('[Categories] Failed to fetch categories:', (err as any)?.response?.status, (err as any)?.message);
    return { categories: [], failed: true };
  }
}

// Unchanged behaviour on purpose: admin, seller and the buyer's llms.txt /
// brand.json / blog-footer callers all treat a failure as "no categories" and
// are fine doing so. Only the routes that 404 on an empty list need the flag.
export async function getCategories(): Promise<Category[]> {
  return (await getCategoriesResult()).categories;
}

export async function createProduct(input: CreateProductInput): Promise<Product> {
  const body = CreateProductSchema.parse(input);
  const { data } = await api.post('/products', body);
  return data;
}

export async function updateProduct(id: string, input: Partial<CreateProductInput>): Promise<Product> {
  const { data } = await api.patch(`/products/${id}`, input);
  return data;
}

export async function deleteProduct(id: string): Promise<void> {
  await api.delete(`/products/${id}`);
}

// ─── Extended Product APIs ──────────────────────────

export async function getManufacturers(): Promise<{ id: string; name: string; productCount?: number }[]> {
  try {
    const { data } = await api.get('/products/manufacturers');
    const payload = data?.data ?? data;
    return Array.isArray(payload) ? payload : (Array.isArray(payload?.manufacturers) ? payload.manufacturers : []);
  } catch (err) {
    console.warn('[Manufacturers] Failed to fetch manufacturers:', (err as any)?.response?.status, (err as any)?.message);
    return [];
  }
}

// Deliberately does NOT swallow errors into an empty array the way
// getManufacturers/getCities above do — callers (the buyer cart sync) treat
// "id absent from the result" as "no longer purchasable, remove it." An empty
// array on a network failure would be indistinguishable from "everything in
// the cart was deleted," silently wiping a buyer's cart on a flaky request
// instead of leaving it untouched. Let it throw; callers decide what "the
// request itself failed" should mean for them.
//
// `preOrderDeliveryDate` is part of what the endpoint returns, and has been
// since the pre-order API shipped — the declared type was simply behind, and
// since this returns `data?.data` raw the value already arrived at runtime.
// Declaring it is what lets the cart tell a pre-order (no stock, perfectly
// buyable) apart from a line that has genuinely sold out. The endpoint omits
// offers that are neither in stock nor pre-order, so "absent from the result"
// still means "no longer purchasable".
export async function validateProductIds(
  ids: string[],
): Promise<
  {
    id: string;
    price: number;
    mrp: number;
    stock: number;
    preOrderDeliveryDate?: string | null;
    preOrderLeadDays?: number | null;
  }[]
> {
  const { data } = await api.post('/products/validate-ids', { ids });
  return data?.data ?? [];
}

export async function getProductsByManufacturer(manufacturer: string, params?: {
  page?: number;
  limit?: number;
}): Promise<ProductListResponse> {
  return getProducts({ ...params, manufacturer });
}

export async function getNearbyProducts(params: {
  latitude: number;
  longitude: number;
  radiusKm?: number;
  page?: number;
  limit?: number;
}): Promise<ProductListResponse> {
  const { data } = await api.get('/products/nearby', { params });
  return {
    data: data.data?.products ?? data.data ?? [],
    total: data.data?.meta?.total ?? 0,
    page: data.data?.meta?.page ?? params.page ?? 1,
    limit: data.data?.meta?.limit ?? params.limit ?? 10,
  };
}

export async function getCities(): Promise<string[]> {
  try {
    const { data } = await api.get('/locations/cities');
    const payload = data?.data ?? data;
    return Array.isArray(payload) ? payload : [];
  } catch (err) {
    console.warn('[Cities] Failed to fetch cities:', (err as any)?.response?.status, (err as any)?.message);
    return [];
  }
}

export async function getDiscountDetails(productId: string): Promise<{
  discountType: string;
  discountPercent: number;
  ptr?: number;
  gstPercent?: number;
  netRate?: number;
  savings?: number;
}> {
  try {
    const { data } = await api.get(`/products/${productId}/discount`);
    return data.data ?? data;
  } catch (err) {
    console.warn('[Discount] Failed to fetch discount details for product:', productId, (err as any)?.response?.status);
    // Return default discount details on error
    return {
      discountType: 'none',
      discountPercent: 0,
    };
  }
}

export async function getFeaturedProducts(slot: 'HOMEPAGE_CAROUSEL' | 'LOGIN_CAROUSEL'): Promise<Product[]> {
  try {
    const { data } = await api.get('/products/featured', { params: { slot } });
    return data?.data ?? [];
  } catch (err) {
    console.warn('[Featured] Failed to fetch featured products:', slot);
    return [];
  }
}

export async function getMyWaitlist() {
  const { data } = await api.get('/products/waitlist/me');
  return data?.data ?? [];
}

export async function addToWaitlist(productId: string, email?: string) {
  const { data } = await api.post(`/products/${productId}/notify-me`, { email });
  return data;
}

export async function removeFromWaitlist(productId: string) {
  const { data } = await api.delete(`/products/${productId}/notify-me`);
  return data;
}
