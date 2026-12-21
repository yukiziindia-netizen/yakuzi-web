// ─── Shared Types ───────────────────────────────────────

export type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PAYMENT_RECEIVED'
  | 'READY_TO_SHIP'
  | 'DISPATCHED_FROM_SELLER'
  | 'RECEIVED_AT_WAREHOUSE'
  | 'SHIPPED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'RETURNED'
  | 'placed'
  | 'accepted'
  | 'payment_received'
  | 'ready_to_ship'
  | 'dispatched_from_seller'
  | 'received_at_warehouse'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'returned'
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'completed';

export type ApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'BLOCKED'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'blocked';

export type ProductStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface SellerProfile {
  verificationStatus?: string;
  businessName?: string;
  companyName?: string;
  gstNumber?: string;
  panNumber?: string;
  drugLicenseNumber?: string;
  drugLicenseUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  isVacation?: boolean;
}

export interface User {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: 'BUYER' | 'SELLER' | 'ADMIN' | 'buyer' | 'seller' | 'admin';
  permissions?: string;
  status: ApprovalStatus;
  sellerProfile?: SellerProfile;
  avatar?: string;
  businessName?: string;
  storeName?: string;
  isActive?: boolean;
  isVerified?: boolean;
  isVacation?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Product {
  id: string;
  name: string;
  description?: string;
  price: number;
  mrp?: number;
  categoryId?: string;
  subCategoryId?: string;
  manufacturer?: string;
  chemicalComposition?: string;
  images?: string[];
  stock?: number;
  minimumOrderQuantity?: number;
  maximumOrderQuantity?: number;
  /**
   * Non-null means this is a pre-order: no stock, a promised delivery date.
   * Read it through the helpers in ./availability, never inline — and see the
   * weak-type warning there before feeding a new type to them.
   */
  preOrderDeliveryDate?: string | null;
  /** Set for a "delivered N days after the order" pre-order; the date above is derived from it. */
  preOrderLeadDays?: number | null;
  gstPercent?: number;
  shippingGstPercent?: number;
  expiryDate?: string;
  sellerId?: string;
  sellerName?: string;
  discount?: number;
  isActive?: boolean;
  status?: ProductStatus;
  approvalStatus?: ProductStatus;
  rejectionReason?: string;
  category?: string;
  genericName?: string;
  gst?: number;
  rating?: number;
  reviewCount?: number;
  createdAt: string;
  updatedAt?: string;
  /** Seller form input for discount */
  discountFormDetails?: DiscountFormDetails;
  /** Computed pricing/discount output */
  discountDetails?: DiscountDetails;
  /** Structured extra fields */
  extraFields?: ExtraField[];
  /** PTR (computed from pricing engine) */
  ptr?: number;
  /** Final selling price per unit incl GST */
  sellingPrice?: number;
  /** Backend discount type enumeration */
  discountType?: string;
  /** Backend discount raw properties array */
  discountMeta?: {
    discountPercent?: number;
    buy?: number;
    get?: number;
    bonusProductName?: string;
    specialPrice?: number;
    tag?: string;
  };
  listings?: MarketplaceListing[];
  options?: any[];
  variants?: any[];
  sellerCount?: number;
  hasSellers?: boolean;
  minPrice?: number;
}

export interface MarketplaceListing {
  id: string;
  price: number;
  discountType?: string;
  discountMeta?: any;
  stock: number;
  /**
   * Non-null means this listing is a pre-order: no stock, a promised delivery
   * date. Read it through the helpers in ./availability, never inline — and
   * see the weak-type warning there before feeding a new type to them.
   */
  preOrderDeliveryDate?: string | null;
  /** Set for a "delivered N days after the order" pre-order; the date above is derived from it. */
  preOrderLeadDays?: number | null;
  expiryDate?: string;
  seller: {
    id: string;
    companyName: string;
    rating?: number;
    city?: string;
    state?: string;
  };
  images?: string[];
}

export interface OrderItem {
  id: string;
  productId: string;
  productName?: string;
  name?: string;
  price: number;
  unitPrice?: number;
  quantity: number;
  total?: number;
  totalPrice?: number;
  image?: string;
  product?: Product;
}

export interface Order {
  id: string;
  orderNumber?: string;
  buyerId?: string;
  buyerName?: string;
  buyerBusiness?: string;
  sellerId?: string;
  sellerName?: string;
  status: OrderStatus;
  orderStatus?: string;
  items?: OrderItem[];
  orderItems?: OrderItem[];
  subtotal?: number;
  tax?: number;
  deliveryCharge?: number;
  total?: number;
  amount?: number;
  totalAmount?: number;
  finalAmount?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentReference?: string;
  shippingAddress?: string | any;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  createdAt: string;
  updatedAt?: string;
  cancelReason?: string;
  buyer?: any;
  seller?: any;
  payments?: any[];
}

export interface Payout {
  id: string;
  sellerId?: string;
  sellerName?: string;
  amount: number;
  status: 'PENDING' | 'PAID' | 'REJECTED' | 'pending' | 'paid' | 'rejected' | 'completed' | 'processing' | 'failed';
  method?: string;
  reference?: string;
  bankAccount?: string;
  utr?: string;
  initiatedAt?: string;
  createdAt: string;
  paidAt?: string;
}

export type DiscountType =
  | "none"
  | "ptr_discount"
  | "same_product_bonus"
  | "ptr_discount_and_same_product_bonus"
  | "different_product_bonus"
  | "ptr_discount_and_different_product_bonus"
  | "special_price";

/** What the seller fills in the form (input) */
export type DiscountFormDetails = {
  type: DiscountType;
  discountPercent?: number;
  buy?: number;
  get?: number;
  bonusProductName?: string;
  specialPrice?: number;
};

/** Computed pricing output stored on the product (output) */
export type DiscountDetails = {
  type: DiscountType;
  discountPercent?: number;
  buy?: number;
  get?: number;
  bonusProductName?: string;
  specialPrice?: number;
  /** Computed fields from pricing engine */
  ptr?: number;
  finalPtr?: number;
  discountValue?: number;
  gstValue?: number;
  perPtrWithGst?: number;
  itemsToPayFor?: number;
  finalUserBuy?: number;
  finalOrderValue?: number;
  retailMarginPercent?: number;
};

/** Suggestion / catalog item returned from search */
export interface Suggestion {
  id: string;
  productName: string;
  companyName: string;
  sku?: string;
  serialNo?: string;
  specifications?: string;
  chemicalCombination?: string;
  category?: string;
  subCategory?: string;
  categoryId?: string;
  subCategoryId?: string;
  gstPercent?: number;
  mrp?: number;
  images?: string[] | { url: string }[];
  description?: string;
  options?: any[];
  variants?: any[];
  commissionPercent?: number | null;
  fixedFee?: number | null;
  commissionGstPercent?: number | null;
  fixedFeeGstPercent?: number | null;
  shippingGstPercent?: number | null;
}


/** Category with optional subcategories */
export interface CategoryItem {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  productCount?: number;
  subcategories?: SubCategoryItem[];
}

export interface SubCategoryItem {
  id: string;
  name: string;
  categoryId: string;
  slug?: string;
  productCount?: number;
}

/** Extra field on a product (key-value pair) */
export interface ExtraField {
  key: string;
  value: string;
}

export type ProductPayload = {
  product_name: string;
  product_price: number;
  company_name: string;
  chemical_combination?: string;
  categories: string[];
  sub_categories?: string[];
  stock: number;
  min_order_qty: number;
  max_order_qty: number;
  expire_date: string;
  gst_percent: number;
  bulk: boolean;
  image_list: string[];
  extra_fields: ExtraField[] | Record<string, string>;
  discount_form_details: DiscountFormDetails;
  discount_details?: DiscountDetails;
};

