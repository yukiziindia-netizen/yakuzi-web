import { z } from 'zod';
import { VALID_GST_PERCENTAGES } from './pricing';

/**
 * Validate an Indian phone number (10 digits, optionally prefixed with +91).
 */
export function isValidPhone(phone: string): boolean {
  return /^(\+91)?[6-9]\d{9}$/.test(phone.replace(/\s/g, ''));
}

/**
 * Validate an email address.
 */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 * Validate a 6-digit OTP.
 */
export function isValidOtp(otp: string): boolean {
  return /^\d{6}$/.test(otp);
}

/**
 * Validate a pincode (6 digits for Indian pincodes).
 */
export function isValidPincode(pincode: string): boolean {
  return /^\d{6}$/.test(pincode);
}

/**
 * Validate a GST number.
 */
export function isValidGST(gst: string): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test(gst);
}

/**
 * Validate a PAN number.
 */
export function isValidPAN(pan: string): boolean {
  return /^[A-Z]{5}\d{4}[A-Z]{1}$/.test(pan);
}

// --- Zod Schemas ------------------------------------

export const phoneSchema = z
  .string()
  .min(10, 'Phone number must be at least 10 digits')
  .refine(isValidPhone, 'Invalid phone number');

export const emailSchema = z.string().email('Invalid email address');

export const otpSchema = z
  .string()
  .length(6, 'OTP must be 6 digits')
  .refine(isValidOtp, 'OTP must contain only digits');

export const pincodeSchema = z
  .string()
  .length(6, 'Pincode must be 6 digits')
  .refine(isValidPincode, 'Invalid pincode');

export const gstSchema = z
  .string()
  .length(15, 'GST must be 15 characters')
  .refine(isValidGST, 'Invalid GST number');

export const panSchema = z
  .string()
  .length(10, 'PAN must be 10 characters')
  .refine(isValidPAN, 'Invalid PAN number');

// --- Product Validation ----------------------------

const validGstValues = VALID_GST_PERCENTAGES as readonly number[];

export const discountFormDetailsSchemaRaw = z.object({
  type: z.enum([
    'none',
    'ptr_discount',
    'same_product_bonus',
    'ptr_discount_and_same_product_bonus',
    'different_product_bonus',
    'ptr_discount_and_different_product_bonus',
    'special_price',
  ]),
  discountPercent: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().min(0).max(100).optional()),
  buy: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().int().min(1).optional()),
  get: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().int().min(1).optional()),
  bonusProductName: z.string().optional(),
  specialPrice: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().min(0).optional()),
});

export const discountFormDetailsSchema = z.preprocess((val: any) => {
  if (!val) return { type: 'none' };
  const d = { ...val };
  // Auto-downgrade type if the UI cleared the fields
  if (['ptr_discount', 'ptr_discount_and_same_product_bonus', 'ptr_discount_and_different_product_bonus'].includes(d.type)) {
    if (d.discountPercent === undefined || d.discountPercent === null || d.discountPercent === '' || isNaN(Number(d.discountPercent)) || Number(d.discountPercent) <= 0) {
      if (d.type === 'ptr_discount') d.type = 'none';
      if (d.type === 'ptr_discount_and_same_product_bonus') d.type = 'same_product_bonus';
      if (d.type === 'ptr_discount_and_different_product_bonus') d.type = 'different_product_bonus';
    }
  }
  return d;
}, discountFormDetailsSchemaRaw);

export const productFormSchema = z.object({
  product_name: z.string().min(2, 'Product name must be at least 2 characters'),
  product_price: z.preprocess((val) => Number(val) || 0, z.number().min(0)),
  compare_at_price: z.preprocess((val) => Number(val) || 0, z.number().min(0).optional()),
  gst_percent: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().min(0).optional()),
  is_tax_included: z.boolean().default(false).optional(),
  unit: z.string().optional(),
  pack_size: z.string().optional(),
  company_name: z.string().min(2, 'Company name is required'),
  sku: z.string().optional(),
  serialNo: z.string().optional(),
  specifications: z.string().optional(),
  // Required, with no default and nothing preselected in the form: an
  // untouched form must fail, and that is what makes the choice mandatory.
  //
  // This schema is currently the ONLY enforcement. The database column is
  // nullable on purpose, and the API's create DTO accepts a missing value
  // until the form is live everywhere (the two deploy separately, so
  // demanding it server-side first would 400 every product creation). Weaken
  // this and a listing can be created with no answer, with nothing anywhere
  // to object.
  box_condition: z.enum(['WITH_BOX', 'WITHOUT_BOX'], {
    required_error: 'Choose Boxed edition or Unboxed edition',
    invalid_type_error: 'Choose Boxed edition or Unboxed edition',
  }),
  chemical_combination: z.string().optional(),
  categories: z.array(z.string()).min(1, 'Select at least one category'),
  sub_categories: z.array(z.string()).min(1, 'Select at least one sub-category'),
  stock: z.preprocess((val) => Number(val) || 0, z.number().int().min(0)),
  min_order_qty: z.preprocess((val) => Number(val) || 0, z.number().int().min(1)),
  max_order_qty: z.preprocess((val) => Number(val) || 0, z.number().int().min(1)),
  delivery_text: z.string().optional(),
  is_pre_order: z.boolean().default(false),
  pre_order_delivery_date: z.string().optional(),
  /**
   * How the pre-order promise is expressed: a fixed calendar date, or a number
   * of days after the order is placed. 'days' needs no daily upkeep by the
   * seller — the server keeps the date current. Defaults to 'date' so every
   * existing listing and caller behaves as before.
   */
  pre_order_mode: z.enum(['date', 'days']).default('date'),
  pre_order_lead_days: z.preprocess(
    (val) => (val === '' || val === null || val === undefined || isNaN(Number(val)) ? undefined : Number(val)),
    z.number().optional(),
  ),
  /**
   * The date this listing was loaded with, so the future-date rule below can
   * tell a date the seller is CHANGING from one that was already stored.
   * Empty for a new listing. Never submitted.
   *
   * READ THIS BEFORE WIRING THE FORM. The rule compares the two values with
   * EXACT STRING EQUALITY, not date equality. '2020-01-15T00:00:00.000Z' and
   * '2020-01-15T00:00:00Z' are the same instant and are NOT equal here, so
   * the second reads as a fresh promise and gets rejected for being past.
   *
   * The entire no-lockout property therefore rests on this field being
   * populated from the SAME NORMALIZED STRING as pre_order_delivery_date.
   * Omit it, or hydrate it as a full ISO timestamp while the
   * `<input type="date">` emits YYYY-MM-DD, and every edit of an expired
   * pre-order fails with "must be in the future" — about a date the seller
   * never touched and cannot fix by leaving alone. That is precisely the
   * lockout this field exists to prevent, reintroduced with a message that
   * sends the seller looking at the wrong field.
   *
   * Normalize both through one helper, and cover an untouched past date with
   * a test (see 'accepts an unchanged past date' in validators.spec.ts).
   */
  pre_order_original_date: z.string().optional(),
  shipping_charges: z.preprocess((val) => (val === '' || val === null || isNaN(Number(val))) ? undefined : Number(val), z.number().min(0).optional()),
  image_list: z.array(z.string()).optional().default([]),
  custom_extra_fields: z.array(z.object({ key: z.string().min(1), value: z.string().min(1) })),
  discount_form_details: discountFormDetailsSchema,
  options: z.array(z.any()).optional(),
  variants: z.array(z.any()).optional(),
}).superRefine((data, ctx) => {
  const hasVariants = data.variants && data.variants.length > 0;
  
  if (!hasVariants && !data.is_pre_order && data.product_price > 0) {
    if (data.stock < 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Stock cannot be negative', path: ['stock'] });
    }
    if (data.min_order_qty < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Minimum 1 required', path: ['min_order_qty'] });
    }
    if (data.max_order_qty < 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Minimum 1 required', path: ['max_order_qty'] });
    }
  }

  // Check for duplicate variant names
  if (data.variants && data.variants.length > 1) {
    const names = data.variants.map((v: any) => v.name?.trim().toLowerCase()).filter(Boolean);
    const uniqueNames = new Set(names);
    if (names.length !== uniqueNames.size) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Duplicate variant names are not allowed',
        path: ['variants'],
      });
    }
  }
}).refine((data) => {
  if (data.variants && data.variants.length > 0) return true;
  if (data.product_price <= 0) return true;
  return data.min_order_qty <= data.max_order_qty;
}, {
  message: 'Max order qty must be >= min order qty',
  path: ['max_order_qty'],
}).refine((data) => {
  if (data.variants && data.variants.length > 0) return true;
  if (data.is_pre_order) return true;
  if (data.product_price <= 0) return true;
  return data.stock >= data.min_order_qty;
}, {
  message: 'Current stock must be at least equal to minimum order quantity',
  path: ['stock'],
}).refine((data) => {
  if (data.variants && data.variants.length > 0) return true;
  if (data.is_pre_order) return true;
  if (data.product_price <= 0) return true;
  return data.min_order_qty <= data.stock;
}, {
  message: 'Minimum order quantity cannot exceed current stock',
  path: ['min_order_qty'],
}).refine((data) => {
  const d = data.discount_form_details;
  // Types that require discount percent
  if (['ptr_discount', 'ptr_discount_and_same_product_bonus', 'ptr_discount_and_different_product_bonus'].includes(d.type)) {
    if (d.discountPercent === undefined || d.discountPercent < 0) return false;
  }
  return true;
}, {
  message: 'Discount percentage is required for this discount type',
  path: ['discount_form_details', 'discountPercent'],
}).refine((data) => {
  const d = data.discount_form_details;
  // Types that require buy/get
  if (['same_product_bonus', 'ptr_discount_and_same_product_bonus', 'different_product_bonus', 'ptr_discount_and_different_product_bonus'].includes(d.type)) {
    if (!d.buy || d.buy < 1 || !d.get || d.get < 1) return false;
  }
  return true;
}, {
  message: 'Buy and Get quantities are required for bonus discount types',
  path: ['discount_form_details', 'buy'],
}).refine((data) => {
  const d = data.discount_form_details;
  // Different product bonus requires product name
  if (['different_product_bonus', 'ptr_discount_and_different_product_bonus'].includes(d.type)) {
    if (!d.bonusProductName || d.bonusProductName.trim().length === 0) return false;
  }
  return true;
}, {
  message: 'Bonus product name is required for different product bonus',
  path: ['discount_form_details', 'bonusProductName'],
}).refine((data) => {
  const d = data.discount_form_details;
  // Special price requires the price value
  if (d.type === 'special_price') {
    if (d.specialPrice === undefined || d.specialPrice <= 0) return false;
  }
  return true;
}, {
  message: 'Special price is required',
  path: ['discount_form_details', 'specialPrice'],
}).refine((data) => !data.is_pre_order || data.pre_order_mode === 'days' || !!data.pre_order_delivery_date, {
  message: 'Give the date you expect to deliver this pre-order by',
  path: ['pre_order_delivery_date'],
}).refine((data) => {
  if (!data.is_pre_order || data.pre_order_mode !== 'days') return true;
  const n = data.pre_order_lead_days;
  return n !== undefined && Number.isInteger(n) && n >= 1 && n <= 365;
}, {
  message: 'Enter a whole number of days between 1 and 365',
  path: ['pre_order_lead_days'],
}).refine((data) => {
  if (!data.is_pre_order) return true;
  if (data.pre_order_mode === 'days') return true;           // no calendar date to check
  const chosen = data.pre_order_delivery_date;
  if (!chosen) return true;                                  // reported above
  if (chosen === data.pre_order_original_date) return true;  // unchanged
  return new Date(chosen).getTime() > Date.now();
}, {
  message: 'The expected delivery date must be in the future',
  path: ['pre_order_delivery_date'],
});

export type ProductFormValues = z.infer<typeof productFormSchema>;
