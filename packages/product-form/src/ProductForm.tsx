"use client";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, ArrowLeft, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useQuery } from "@tanstack/react-query";

import { Button, Input } from "./primitives";
import { cn } from "./lib/utils";
import { CategorySelector } from "./CategorySelector";
import { VariantBuilder, VariantOption, VariantCombination } from "./VariantBuilder";
import { PayoutBreakdownModal } from "./PayoutBreakdownModal";
import { MediaUploader, type MediaItem } from "./MediaUploader";
import type { DiscountFormDetails, Suggestion } from "@yukizi/utils";
import {
  productFormSchema,
  type ProductFormValues,
  VALID_GST_PERCENTAGES,
  calculatePricing
} from "@yukizi/utils";
import type { ProductFormAdapter } from "./types";

type FormValues = ProductFormValues;

const pad2 = (n: number) => String(n).padStart(2, "0");
/** YYYY-MM-DD, the day `n` days from today in the browser's (Indian) calendar. */
function dateInDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
/** Whole days from today to a YYYY-MM-DD date; never below 1. */
function daysFromToday(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1).getTime();
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.max(1, Math.round((target - start) / 86_400_000));
}
function formatLongDate(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function ProductForm({
  adapter,
  defaultValues,
  productId,
  initialOptions = [],
  initialVariants = [],
  initialCategoryName,
  initialSubcategoryName,
  initialMasterId,
  activeVariantId,
  initialPlatformFees,
  selfShip = false,
}: {
  adapter: ProductFormAdapter;
  defaultValues?: Partial<FormValues>;
  productId?: string;
  initialOptions?: any[];
  initialVariants?: any[];
  initialCategoryName?: string;
  initialSubcategoryName?: string;
  initialMasterId?: string;
  activeVariantId?: string;
  initialPlatformFees?: any;
  /**
   * Whether this seller ships their own orders (SellerProfile.selfShipEnabled).
   *
   * It decides who owns the shipping charge. Self-ship sellers book their own
   * courier and name their own price; for everyone else Yukizi books it and the
   * catalogue product's charge is authoritative, so the field is shown read-only
   * and the API overwrites anything sent for it anyway.
   *
   * Defaults to false — a caller that cannot tell gets today's behaviour rather
   * than an editable field whose value the API will silently discard.
   */
  selfShip?: boolean;
}) {
  const router = useRouter();
  const isEditing = !!productId;

  // Suggestion autocomplete state
  const [searchQuery, setSearchQuery] = useState("");
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showPayoutModal, setShowPayoutModal] = useState(false);
  const [selectedMasterId, setSelectedMasterId] = useState<string | null>(initialMasterId || null);
  const [selectedSuggestion, setSelectedSuggestion] = useState<Suggestion | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestionRef = useRef<HTMLDivElement>(null);
  const { data: suggestions = [] } = useQuery({
    queryKey: ["product-form", "suggestions", searchQuery],
    queryFn: () => adapter.searchSuggestions(searchQuery, "master"),
    enabled: searchQuery.length >= 2,
    staleTime: 30_000,
    retry: 1,
  });

  const { register, control, handleSubmit, setValue, getValues, getFieldState, formState, watch } = useForm<FormValues>({
    mode: "onChange",
    resolver: zodResolver(productFormSchema) as any,
    defaultValues: defaultValues || {
      product_name: "",
      product_price: 0,
      compare_at_price: 0,
      gst_percent: 12,
      is_tax_included: true,
      unit: "1",
      pack_size: "1",
      company_name: "",
      categories: [],
      sub_categories: [],
      stock: 0,
      min_order_qty: 1,
      max_order_qty: 100,
      delivery_text: "",
      is_pre_order: false,
      pre_order_delivery_date: "",
      pre_order_lead_days: null,
      pre_order_original_date: "",
      shipping_charges: 0,
      image_list: [],
      custom_extra_fields: [],
      discount_form_details: { type: "none" } as DiscountFormDetails,
    },
  });

  // Read during render so react-hook-form's formState proxy still subscribes to
  // exactly the fields this component uses.
  const { errors, isSubmitting, isDirty } = formState;

  const [options, setOptions] = useState<VariantOption[]>(() => {
    if (initialOptions.length === 0 && initialVariants.length > 0) {
      return [{
        id: Math.random().toString(36).substr(2, 9),
        name: "Variant",
        values: initialVariants.map(v => v.name).filter(Boolean)
      }];
    }
    return initialOptions;
  });
  const [variants, setVariants] = useState<VariantCombination[]>(initialVariants);
  // Seeded from defaultValues.image_list (set by the edit page from the
  // product's existing images) so re-opening an existing product shows its
  // current photos instead of an empty uploader that looks like they were lost.
  const [mediaItems, setMediaItems] = useState<MediaItem[]>(() =>
    (defaultValues?.image_list || []).map((url) => ({
      id: Math.random().toString(36).substring(7),
      url,
    }))
  );

  const { data: allCategories, isLoading: categoriesLoading } = useQuery({
    queryKey: ["product-form", "categories"],
    queryFn: adapter.getCategories,
    staleTime: 300_000,
    retry: 1,
  });

  useEffect(() => {
    if (allCategories && initialCategoryName && getValues("categories").length === 0) {
      const cat = allCategories.find((c: any) => c.name === initialCategoryName || c.id === initialCategoryName);
      if (cat) {
        setValue("categories", [cat.id]);
        if (initialSubcategoryName && cat.subcategories) {
          const sub = cat.subcategories.find((s: any) => s.name === initialSubcategoryName || s.id === initialSubcategoryName);
          if (sub) setValue("sub_categories", [sub.id]);
        }
      }
    }
  }, [allCategories, initialCategoryName, initialSubcategoryName, setValue, getValues]);

  const watchMrp = watch("product_price");
  const watchCompareAt = watch("compare_at_price");
  const watchGst = watch("gst_percent") || 0;
  const watchMinMoq = watch("min_order_qty");
  const watchStock = watch("stock");
  const preOrder = watch("is_pre_order");
  const watchPreOrderDate = watch("pre_order_delivery_date");
  // Days shown in the box. Seeded from a stored date (days left, at least 1), but the
  // stored date is only rewritten when the seller types — opening and saving an
  // untouched pre-order must not move its date.
  const [leadDays, setLeadDays] = useState<string>(() => {
    // A lead-time listing already carries its days; only a legacy fixed-date one
    // has to have them worked out from the stored date.
    const days = getValues("pre_order_lead_days");
    if (days) return String(days);
    const stored = getValues("pre_order_delivery_date");
    return stored ? String(daysFromToday(stored)) : "";
  });
  // A product that loads after first render (form reset) arrives with its date already
  // set; bring the days box in line with it. Typing keeps the two equal, so this is a
  // no-op while the seller edits.
  useEffect(() => {
    if (!watchPreOrderDate) return;
    const storedDays = getValues("pre_order_lead_days");
    if (storedDays) {
      // The date of a lead-time listing is rolled forward nightly, so it can lag
      // the days by a day; the days are the truth.
      if (String(storedDays) !== leadDays) setLeadDays(String(storedDays));
      return;
    }
    const typed = Math.floor(Number(leadDays));
    if (!leadDays || dateInDays(typed) !== watchPreOrderDate) {
      setLeadDays(String(daysFromToday(watchPreOrderDate)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchPreOrderDate]);
  const onLeadDaysChange = (raw: string) => {
    setLeadDays(raw);
    const n = Math.floor(Number(raw));
    setValue("pre_order_lead_days", raw !== "" && Number.isFinite(n) && n >= 1 ? n : null, { shouldDirty: true });
    setValue("pre_order_delivery_date", raw !== "" && Number.isFinite(n) && n >= 1 ? dateInDays(n) : "", {
      shouldValidate: true,
      shouldDirty: true,
    });
  };
  const watchMaxMoq = watch("max_order_qty");
  const watchDiscount = watch("discount_form_details");
  const watchShippingCharges = watch("shipping_charges") || 0;
  const watchTaxStatus = watch("is_tax_included") || false;
  const watchCategories = watch("categories");
  const lastMrpRef = useRef<number>(0);

  const selectedCat = watchCategories?.[0] ? allCategories?.find((c: any) => c.id === watchCategories[0]) : null;
  const cat: any = selectedCat;
  
  // Platform fees logic: prioritize selected suggestion fees, then category fees.
  let platformFees: any = initialPlatformFees;
  if (selectedSuggestion?.commissionPercent !== undefined && selectedSuggestion?.commissionPercent !== null) {
    platformFees = {
      commissionPercent: selectedSuggestion.commissionPercent,
      fixedFee: selectedSuggestion.fixedFee || 0,
      commissionGstPercent: selectedSuggestion.commissionGstPercent || 18,
      fixedFeeGstPercent: selectedSuggestion.fixedFeeGstPercent || 18,
      shippingGstPercent: selectedSuggestion.shippingGstPercent || 18,
    };
  } else if (allCategories && watchCategories?.[0]) {
    const selectedCategory = allCategories.find((c: any) => c.id === watchCategories[0]);
    if (selectedCategory) {
      let feesSource: any = selectedCategory;
      const watchSubCategories = watch("sub_categories");
      if (watchSubCategories?.[0] && selectedCategory.subcategories) {
        const sub: any = selectedCategory.subcategories.find((s: any) => s.id === watchSubCategories[0]);
        if (sub && sub.commissionPercent !== null && sub.commissionPercent !== undefined) {
          feesSource = sub;
        }
      }
      
      if (feesSource.commissionPercent !== undefined && feesSource.commissionPercent !== null) {
        platformFees = {
          commissionPercent: feesSource.commissionPercent,
          fixedFee: feesSource.fixedFee || 0,
          commissionGstPercent: feesSource.commissionGstPercent || 18,
          fixedFeeGstPercent: feesSource.fixedFeeGstPercent || 18,
          shippingGstPercent: feesSource.shippingGstPercent || 18,
        };
      }
    }
  }

  // Real-time discount calculation when compare_at_price is added/updated
  useEffect(() => {
    if (watchCompareAt && watchMrp && watchMrp > watchCompareAt) {
      const discountPercent = parseFloat((((watchMrp - watchCompareAt) / watchMrp) * 100).toFixed(2));
      setValue("discount_form_details", {
        type: "ptr_discount",
        discountPercent: discountPercent,
      }, { shouldDirty: true, shouldValidate: true });
    }
  }, [watchCompareAt, watchMrp, setValue]);

  // Reset active index when suggestions change
  useEffect(() => {
    setActiveIndex(-1);
  }, [suggestions]);

  // Handle keyboard navigation for suggestions
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showSuggestions || suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : prev));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : 0));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0) {
        e.preventDefault();
        handleSuggestionSelect(suggestions[activeIndex]);
      }
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  };

  // Close suggestions on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (suggestionRef.current && !suggestionRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Confirmation before leaving unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Sync variants into form data so Zod validation knows if variants exist
  useEffect(() => {
    setValue("variants", variants, { shouldValidate: true });
  }, [variants, setValue]);

    const handleSuggestionSelect = useCallback(async (suggestion: Suggestion) => {
    setSelectedMasterId(suggestion.id);
    setSelectedSuggestion(suggestion);
    setValue("product_name", suggestion.productName, { shouldDirty: true });
    setValue("company_name", suggestion.companyName, { shouldDirty: true });
    
    if (suggestion.sku) {
      setValue("sku", suggestion.sku, { shouldDirty: true });
    }
    if ((suggestion as any).serialNo) {
      setValue("serialNo", (suggestion as any).serialNo, { shouldDirty: true });
    }
    if (suggestion.specifications) {
      setValue("specifications", suggestion.specifications, { shouldDirty: true });
    }
    
    if (suggestion.mrp !== undefined) {
      setValue("product_price", suggestion.mrp, { shouldDirty: true });
    }
    if ((suggestion as any).gstPercent !== undefined) {
      setValue("gst_percent", (suggestion as any).gstPercent, { shouldDirty: true });
    }
    const shippingGst = (suggestion as any).shippingGstPercent ?? 18;
    const baseShip = (suggestion as any).shippingCharges ?? 0;
    const isTaxIncludedForSug = (suggestion as any).isTaxIncluded ?? false;
    const computedPricing = calculatePricing(0, 0, { type: 'none', shippingCharges: baseShip, shippingGstPercent: shippingGst, isTaxIncluded: isTaxIncludedForSug });
    const computedFinalShip = computedPricing.shippingTotal;
    const finalShip = (suggestion as any).finalShippingPrice !== undefined && (suggestion as any).finalShippingPrice !== null 
      ? (suggestion as any).finalShippingPrice 
      : computedFinalShip;
    // Who the catalogue's shipping charge applies to depends on who ships.
    //
    // Yukizi ships: it is not a default, it is THE charge. Picking the master
    // fills it in and the field stays read-only, so every listing of a product
    // ships at the same platform rate. The API enforces the same thing on save,
    // so nothing sent from here can get around it.
    //
    // The seller ships: they book their own courier and name their own price,
    // so the catalogue figure must not be imposed at all. Leaving the field
    // untouched is what makes a deliberate 0 — free delivery — survive picking
    // a master, which is what it failed to do before.
    if (!selfShip && finalShip !== undefined) {
      setValue("shipping_charges", finalShip, { shouldDirty: false });
    }
    if ((suggestion as any).isTaxIncluded !== undefined) {
      setValue("is_tax_included", (suggestion as any).isTaxIncluded, { shouldDirty: true });
    }
    const compareAt = (suggestion as any).extraFields?.compare_at_price ? Number((suggestion as any).extraFields.compare_at_price) : 0;
    setValue("compare_at_price", compareAt, { shouldDirty: true });
    if (suggestion.categoryId) {
      setValue("categories", [suggestion.categoryId], { shouldDirty: true });
    }
    if (suggestion.subCategoryId) {
      setValue("sub_categories", [suggestion.subCategoryId], { shouldDirty: true });
    }
    if (suggestion.description) {
      // If we had a description field in the form, we'd set it here
    }
    if (suggestion.images && Array.isArray(suggestion.images)) {
      setValue("image_list", suggestion.images.map((img: any) => typeof img === 'string' ? img : img.url), { shouldDirty: true });
    }

    try {
      // Fetch the full product to ensure we get all variants, options, and extra fields
      const fullProduct = adapter.getSuggestionDetails ? await adapter.getSuggestionDetails(suggestion.id) : null;
      if (!fullProduct) throw new Error("Suggestion details not available");

      // Sync sku and specifications from the full product (more complete data)
      const resolvedSku = (fullProduct as any)?.sku ?? (suggestion as any).sku ?? "";
      const resolvedSpecs = (fullProduct as any)?.specifications ?? (suggestion as any).specifications ?? "";
      setValue("sku", resolvedSku, { shouldDirty: true });
      setValue("specifications", resolvedSpecs, { shouldDirty: true });

      const optionsToUse = fullProduct?.options || suggestion.options;
      const variantsToUse = fullProduct?.variants || suggestion.variants;

      let finalOptions: any[] = [];
      let finalVariants: any[] = [];

      if (optionsToUse && Array.isArray(optionsToUse)) {
        finalOptions = optionsToUse
          .filter((o: any) => o && typeof o === 'object' && !Array.isArray(o) && o.name)
          .map((o: any) => ({
            id: Math.random().toString(36).substr(2, 9),
            name: o.name,
            values: o.values || []
          }));
      }

      if (variantsToUse && Array.isArray(variantsToUse)) {
        const defaultGstP = Number(fullProduct?.shippingGstPercent || suggestion.shippingGstPercent || 0);
        finalVariants = variantsToUse.map((v: any) => {
          const shipCharges = Number(v.shippingCharges?.toString() || v.options?.shippingCharges?.toString() || "0");
          const shipGst = Number(v.shippingGstPercent?.toString() || v.options?.shippingGstPercent?.toString() || defaultGstP);
          const isTaxInc = (fullProduct as any)?.isTaxIncluded ?? (suggestion as any).isTaxIncluded ?? false;
          const computedFinal = calculatePricing(0, 0, { type: 'none', shippingCharges: shipCharges, shippingGstPercent: shipGst, isTaxIncluded: isTaxInc }).shippingTotal;
          const rawFinal = v.finalShippingPrice?.toString() || v.options?.finalShippingPrice?.toString();
          const finalShippingPriceVal = (rawFinal !== undefined && rawFinal !== null && String(rawFinal) !== "0") 
            ? rawFinal 
            : computedFinal.toString();
          
          return {
            id: Math.random().toString(36).substr(2, 9),
            name: v.name,
            price: v.price?.toString() || v.options?.price?.toString() || "0",
            compareAtPrice: v.compareAtPrice?.toString() || v.options?.compareAtPrice?.toString() || "0",
            gstPercent: v.gstPercent?.toString() || v.options?.gstPercent?.toString() || "0",
            discount: v.discount?.toString() ?? v.options?.discount?.toString() ?? "",
            available: v.available?.toString() || v.options?.available?.toString() || "0",
            image: v.image || v.options?.image,
            sku: v.sku || v.options?.sku || "",
            serialNo: v.serialNo || v.options?.serialNo || "",
            shippingCharges: shipCharges.toString(),
            shippingGstPercent: shipGst,
            finalShippingPrice: finalShippingPriceVal
          };
        });
      }
      
      // If options is empty but we have variants, reconstruct options to prevent VariantBuilder from clearing variants!
      if (finalOptions.length === 0 && finalVariants.length > 0) {
        finalOptions = [{
          id: Math.random().toString(36).substr(2, 9),
          name: "Variant",
          values: finalVariants.map(v => v.name).filter(Boolean)
        }];
      }

      setOptions(finalOptions);
      setVariants(finalVariants);
    } catch (err) {
      console.error("Failed to fetch full product details for suggestion", err);
      // Fallback to suggestion options
      let finalOptionsFallback: any[] = [];
      let finalVariantsFallback: any[] = [];

      if (suggestion.options && Array.isArray(suggestion.options)) {
        finalOptionsFallback = suggestion.options
          .filter((o: any) => o && typeof o === 'object' && !Array.isArray(o) && o.name)
          .map((o: any) => ({
            id: Math.random().toString(36).substr(2, 9),
            name: o.name,
            values: o.values || []
          }));
      }

      if (suggestion.variants && Array.isArray(suggestion.variants)) {
        const defaultGstP = Number(suggestion.shippingGstPercent || 0);
        finalVariantsFallback = suggestion.variants.map(v => {
          const shipCharges = Number(v.shippingCharges?.toString() || v.options?.shippingCharges?.toString() || "0");
          const shipGst = Number(v.shippingGstPercent?.toString() || v.options?.shippingGstPercent?.toString() || defaultGstP);
          const isTaxInc = (suggestion as any).isTaxIncluded ?? false;
          const computedFinal = calculatePricing(0, 0, { type: 'none', shippingCharges: shipCharges, shippingGstPercent: shipGst, isTaxIncluded: isTaxInc }).shippingTotal;
          const rawFinal = v.finalShippingPrice?.toString() || v.options?.finalShippingPrice?.toString();
          const finalShippingPriceVal = (rawFinal !== undefined && rawFinal !== null && String(rawFinal) !== "0") 
            ? rawFinal 
            : computedFinal.toString();
            
          return {
            id: Math.random().toString(36).substr(2, 9),
            name: v.name,
            price: v.price?.toString() || v.options?.price?.toString() || "0",
            compareAtPrice: v.compareAtPrice?.toString() || v.options?.compareAtPrice?.toString() || "0",
            gstPercent: v.gstPercent?.toString() ?? v.options?.gstPercent?.toString() ?? "",
            discount: v.discount?.toString() ?? v.options?.discount?.toString() ?? "",
            available: v.available?.toString() || v.options?.available?.toString() || "0",
            image: v.image || v.options?.image,
            sku: v.sku || v.options?.sku || "",
            serialNo: v.serialNo || v.options?.serialNo || "",
            shippingCharges: shipCharges.toString(),
            shippingGstPercent: shipGst,
            finalShippingPrice: finalShippingPriceVal
          };
        });
      }

      if (finalOptionsFallback.length === 0 && finalVariantsFallback.length > 0) {
        finalOptionsFallback = [{
          id: Math.random().toString(36).substr(2, 9),
          name: "Variant",
          values: finalVariantsFallback.map(v => v.name).filter(Boolean)
        }];
      }

      setOptions(finalOptionsFallback);
      setVariants(finalVariantsFallback);
    }
    
    setShowSuggestions(false);
    setSearchQuery("");
  }, [setValue, getFieldState, formState]);

  const onSubmit = async (data: FormValues) => {
    try {
      const extra_fields = data.custom_extra_fields.reduce<Record<string, string>>((acc, curr) => ({ ...acc, [curr.key]: curr.value }), {});

      // Filter out data URLs (base64) — only send real URLs
      const realImages = (data.image_list || []).filter((url) => url.startsWith("http"));

      const discountPercent = data.discount_form_details?.discountPercent;
      let mappedDiscountType = discountPercent && Number(discountPercent) > 0 ? "PTR_DISCOUNT" : undefined;
      let payloadDiscountMeta = discountPercent && Number(discountPercent) > 0 ? { discountPercent: Number(discountPercent) } : null;

      let payloadMrp = data.product_price;
      let payloadStock = data.stock;
      let payloadGst = data.gst_percent || 0;
      let payloadShipping = data.shipping_charges || 0;

      if (activeVariantId && variants.length > 0) {
        const activeV = variants.find(v => v.id === activeVariantId);
        if (activeV) {
          // Since the main inputs are hidden when variants exist, 
          // we must take the edited values from the variant table
          payloadMrp = Number(activeV.price) || payloadMrp;
          payloadStock = Number(activeV.available) || 0;
          payloadGst = Number(activeV.gstPercent) || 0;
          payloadShipping = Number(activeV.shippingCharges) || 0;
          
          if (activeV.discount) {
            mappedDiscountType = "PTR_DISCOUNT";
            payloadDiscountMeta = { discountPercent: Number(activeV.discount) };
          } else {
            mappedDiscountType = undefined;
            payloadDiscountMeta = null;
          }
        }
      }

      const mergedExtraFields = {
        ...extra_fields,
        ...(data.compare_at_price && { compare_at_price: String(data.compare_at_price) }),
        ...(data.unit && { unit: data.unit }),
        ...(data.pack_size && { pack_size: data.pack_size }),
      };

      const backendPayload: Record<string, any> = {
          name: data.product_name,
          mrp: payloadMrp,
          manufacturer: data.company_name,
          ...(data.sku && { sku: data.sku }),
          ...(data.serialNo && { serialNo: data.serialNo }),
          ...(data.specifications && { specifications: data.specifications }),
        // Unconditional, not a `&&` spread like the optional fields above: the
        // schema will not let the form submit without a choice, so an absent
        // value here would mean something has gone wrong rather than that the
        // seller skipped it.
        boxCondition: data.box_condition,
        categoryId: data.categories[0],
        ...(data.sub_categories?.length && { subCategoryId: data.sub_categories[0] }),
        // Zero for a pre-order, not whatever the greyed-out field still holds.
        // Not cosmetic: on CREATE the API calls createDefaultBatch(offer,
        // stock) unguarded, so ticking pre-order with 50 left in the box seeds
        // a real 50-unit batch on a listing that never had stock. The
        // purchasability rules ignore it while the date is set, so it stays
        // invisible until someone unticks pre-order — and then the seller has
        // 50 phantom units. The update path guards that write, but one rule
        // here beats two rules split across create and update.
        stock: data.is_pre_order ? 0 : payloadStock,
        // Null, not omitted. Omitting it would mean "leave whatever is stored
        // alone", which is the one thing it must not mean when a seller has
        // just UNTICKED pre-order.
        preOrderDeliveryDate:
          data.is_pre_order && data.pre_order_delivery_date
            ? new Date(data.pre_order_delivery_date).toISOString()
            : null,
        // Days after the order, when the seller gave a lead time: the API then keeps
        // the date current by itself. Null (not omitted) so a seller who switches a
        // listing back to a fixed date, or unticks pre-order, clears it.
        preOrderLeadDays: data.is_pre_order ? (data.pre_order_lead_days ?? null) : null,
        expiryDate: new Date('2099-12-31').toISOString(),
        minimumOrderQuantity: data.min_order_qty,
        maximumOrderQuantity: data.max_order_qty,
        gstPercent: payloadGst,
        isTaxIncluded: data.is_tax_included,
        shippingCharges: data.is_tax_included ? payloadShipping : (payloadShipping / (1 + (platformFees.shippingGstPercent || 0) / 100)),
        finalShippingPrice: payloadShipping,
        ...(data.delivery_text && { deliveryText: `${data.delivery_text} ${Number(data.delivery_text) === 1 ? 'day' : 'days'}` }),
        ...(adapter.uploadMedia && realImages.length > 0 && { images: realImages }),
        ...(Object.keys(mergedExtraFields).length > 0 && { extraFields: mergedExtraFields }),
        discountType: mappedDiscountType || null,
        discountMeta: payloadDiscountMeta,
        ...(selectedMasterId && { masterProductId: selectedMasterId }),
        ...(options.length > 0 && { options: options.map(o => ({ name: o.name, values: o.values })) }),
        ...((variants.filter(v => Number(v.price) > 0 && (!activeVariantId || v.id === activeVariantId))).length > 0 && { 
          variants: variants.filter(v => Number(v.price) > 0 && (!activeVariantId || v.id === activeVariantId)).map(v => ({ 
            id: v.id && v.id.includes('-') ? v.id : undefined,
            name: v.name, 
            variantName: v.name,
            price: Number(v.price),
            // Zeroed for a pre-order for the same reason as the top-level
            // stock above, and NOT covered by that one. The API's variants
            // create branch calls
            //   createDefaultBatch(product.id, v.available > 0 ? v.available : normalized.stock)
            // and `v.available > 0` wins, so a per-variant figure overrides
            // the zero we just forced and seeds a real sellable batch on a
            // listing that never had stock. The greyed-out column still holds
            // whatever was typed or prefilled — disabling an input does not
            // clear the React state behind it — so the value really does
            // arrive. Sending 0 rather than omitting the key leaves the batch
            // row to exist at zero, which is what unticking pre-order later
            // needs something to update.
            available: data.is_pre_order ? 0 : Number(v.available),
            image: v.image,
            sku: v.sku,
            serialNo: v.serialNo,
            gstPercent: Number(v.gstPercent) || 0,
            gst: Number(v.gstPercent) || 0,
            discountPercent: Number(v.discount) > 0 ? Number(v.discount) : undefined,
            discount: Number(v.discount) > 0 ? Number(v.discount) : undefined,
            shippingCharges: data.is_tax_included ? (Number(v.finalShippingPrice) || 0) : ((Number(v.finalShippingPrice) || 0) / (1 + (Number(v.shippingGstPercent) || 0) / 100)),
            shippingGstPercent: Number(v.shippingGstPercent) || 0,
            finalShippingPrice: Number(v.finalShippingPrice) || 0,
          })) 
        }),
      };

      if (isEditing) {
        if (!adapter.updateProduct) throw new Error("This form does not support editing");
        await adapter.updateProduct(productId!, backendPayload);
        toast.success("Product updated successfully");
      } else {
        await adapter.createProduct(backendPayload);
        toast.success("Product added successfully");
      }
      if (isEditing) router.back(); else adapter.onDone?.();
    } catch (err: any) {
      const errorMsg = err?.response?.data?.message || err.message || "Something went wrong saving the product";
      toast.error(Array.isArray(errorMsg) ? errorMsg.join(", ") : errorMsg);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => {
          if (isDirty && !window.confirm("You have unsaved changes. Discard?")) return;
          if (isEditing) router.back(); else adapter.onDone?.();
        }}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="font-semibold text-2xl text-foreground">{isEditing ? "Edit Product" : "Add New Product"}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Please fill in the product details carefully.</p>
        </div>
      </div>

      <form noValidate onSubmit={handleSubmit(onSubmit, (validationErrors) => {
        console.error("Form validation errors:", validationErrors);
        const firstError = Object.values(validationErrors)[0];
        const msg = (firstError as any)?.message || "Please fix the form errors";
        toast.error(String(msg));
      })} className="space-y-6">
        {/* Suggestion Search */}
        {!isEditing && (
          <div className="glass-card rounded-2xl p-6 space-y-4 relative z-50" ref={suggestionRef}>
            <h2 className="font-semibold text-lg text-foreground border-b border-border/50 pb-2">Quick Search (Autocomplete)</h2>
            <div className="relative">
              <Input
                label="Search product catalog"
                placeholder="Type product name, company, or chemical..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setShowSuggestions(true); }}
                onFocus={() => searchQuery.length >= 2 && setShowSuggestions(true)}
                onKeyDown={handleKeyDown}
                leftIcon={<Search className="h-4 w-4" />}
              />
              {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-50 top-full left-0 right-0 mt-1 bg-background border border-primary/20 rounded-xl shadow-2xl max-h-64 overflow-y-auto backdrop-blur-xl">
                  {suggestions.map((s: Suggestion, index: number) => (
                    <button
                      key={s.id}
                      type="button"
                      className={cn(
                        "w-full text-left px-4 py-3 transition-colors border-b border-border/30 last:border-0 group",
                        activeIndex === index ? "bg-primary/20" : "hover:bg-primary/10"
                      )}
                      onClick={() => handleSuggestionSelect(s)}
                    >
                      <div className="flex items-center justify-between">
                        <p className="font-semibold text-sm text-foreground group-hover:text-primary transition-colors">{s.productName}</p>
                        {s.mrp && <span className="text-[10px] font-bold text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">₹{s.mrp}</span>}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{s.companyName} {s.chemicalCombination ? `| ${s.chemicalCombination}` : ""}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">Select from suggestions to auto-fill product details, or enter manually below.</p>
          </div>
        )}

          {/* Basic Info */}
          <div className="glass-card rounded-2xl p-6 space-y-4 relative z-[45] transition-opacity duration-300">
            <h2 className="font-semibold text-lg text-foreground border-b border-border/50 pb-2">Basic Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Product Name *" error={errors.product_name?.message} {...register("product_name")} disabled={!!selectedMasterId} />
              <Input label="Company / Manufacturer *" error={errors.company_name?.message} {...register("company_name")} disabled={!!selectedMasterId} />
              {variants.length === 0 && (
                <>
                  <Input label="Product SKU" placeholder="e.g. SKU-12345" error={errors.sku?.message} {...register("sku")} disabled={!!selectedMasterId} />
                  <Input label="Serial No" placeholder="e.g. SN-12345" error={errors.serialNo?.message} {...register("serialNo")} disabled={!!selectedMasterId} />
                </>
              )}
              <Input label="Product Specification" placeholder="e.g. 500mg, Cotton, etc." error={errors.specifications?.message} {...register("specifications")} disabled={!!selectedMasterId} />

              {/* Required, and nothing is preselected — an untouched form
                  fails validation, which is what makes the choice mandatory.

                  Deliberately NOT disabled by selectedMasterId, unlike the
                  fields above. Those describe the catalogue product, which a
                  seller listing an existing item must not rewrite. Packaging
                  is a fact about THIS seller's stock: two sellers can list the
                  same figure, one boxed and one not, so it has to stay
                  answerable even when the rest of the form is locked. */}
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-foreground">Edition *</span>
                <div className="flex items-center gap-5 rounded-xl border border-input bg-background px-3 py-2.5">
                  {/* The wording buyers see on the product page, so a seller is
                      choosing the exact words that will appear on their
                      listing rather than a paraphrase. The stored values stay
                      WITH_BOX / WITHOUT_BOX — renaming those would mean a
                      migration to change nothing a buyer ever reads. */}
                  {([
                    ["WITH_BOX", "Boxed edition"],
                    ["WITHOUT_BOX", "Unboxed edition"],
                  ] as const).map(([value, text]) => (
                    <label key={value} className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="radio"
                        value={value}
                        className="h-4 w-4 accent-primary"
                        {...register("box_condition")}
                      />
                      {text}
                    </label>
                  ))}
                </div>
                {errors.box_condition && (
                  <p className="text-sm text-red-500">{errors.box_condition.message as string}</p>
                )}
              </div>
            </div>
          </div>

        {/* Categories */}
        <div className="glass-card rounded-2xl p-6 space-y-4 relative z-[44] transition-opacity duration-300">
          <h2 className="font-semibold text-lg text-foreground border-b border-border/50 pb-2">Categorization</h2>
          <div>
            <Controller
              control={control}
              name="categories"
              render={({ field: { value: cats, onChange: setCats } }: any) => (
                <Controller
                  control={control}
                  name="sub_categories"
                  render={({ field: { value: subcats, onChange: setSubcats } }: any) => (
                    <CategorySelector
                      categories={allCategories ?? []}
                      isLoadingCategories={categoriesLoading}
                      selectedCategoryIds={cats}
                      onChangeCategories={setCats}
                      selectedSubcategoryIds={subcats || []}
                      onChangeSubcategories={setSubcats}
                      error={errors.categories?.message}
                      disabled={isEditing}
                    />
                  )}
                />
              )}
            />
          </div>
        </div>

        {/* Pricing */}
        <div className="glass-card rounded-2xl p-6 space-y-4 relative z-[43] transition-opacity duration-300">
          <h2 className="font-semibold text-lg text-foreground border-b border-border/50 pb-2">Pricing</h2>

          {variants.length === 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Input 
                  label="Product Price (MRP) *" 
                  type="number" 
                  placeholder="1000"
                  error={errors.product_price?.message} 
                  {...register("product_price", { valueAsNumber: true })} 
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <Input
                  label="Discount (%)"
                  type="number"
                  placeholder="0"
                  min={0}
                  max={100}
                  {...register("discount_form_details.discountPercent", { valueAsNumber: true })}
                />
              </div>
            </>
          )}

          {/* Pre-order. Outside the variants check, like Shipping Charges
              below, and for the same kind of reason: a seller can tick this
              with no variants and then add some, at which point the Current
              Stock field here disappears and the per-variant stock column
              greys out instead. This checkbox is then the only thing on screen
              that explains why that column cannot be typed in. */}
          <div className="pt-4 border-t border-border/50 space-y-3">
            <div className="space-y-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primary"
                  {...register("is_pre_order")}
                />
                Pre-order
              </label>
              {/* Careful with this wording. A pre-order is not limited by
                  stock, but the per-order maximum still applies to it and this
                  form has no field for that, so "any quantity" would be untrue
                  for every listing carrying the default. */}
              <p className="text-xs text-muted-foreground">
                For an item you do not have yet. Buyers are not limited by your stock, and you
                give the date you expect to deliver by.
              </p>
            </div>

            {preOrder && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* The seller gives a lead time in days; the date the buyer sees is
                    worked out from it. The date is still what gets stored, because
                    "has a date" is what marks a listing as a pre-order everywhere
                    else (cart, checkout, orders). */}
                <div className="space-y-1">
                  <Input
                    label="Delivery time (days) *"
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    placeholder="e.g. 14"
                    value={leadDays}
                    onChange={(e) => onLeadDaysChange(e.target.value)}
                    error={errors.pre_order_delivery_date?.message}
                  />
                  <p className="text-xs text-muted-foreground">
                    {watchPreOrderDate
                      ? `Buyers see "expected ${formatLongDate(watchPreOrderDate)}" today, and the date moves forward each day so it is always ${leadDays || "N"} days from the day they look.`
                      : "Days from today until you can deliver. Buyers see the resulting date."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {variants.length === 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border/50">
                <div className="space-y-1">
                  {/* No asterisk while it is disabled: a required marker on a
                      field the seller cannot fill in is a small lie, and the
                      schema does not ask for a stock count on a pre-order. */}
                  <Input
                    label={preOrder ? "Current Stock" : "Current Stock *"}
                    type="number"
                    min={0}
                    placeholder="0"
                    readOnly={preOrder}
                    disabled={preOrder}
                    error={errors.stock?.message}
                    {...register("stock", { valueAsNumber: true })}
                  />
                  {preOrder && (
                    <p className="text-xs text-muted-foreground">
                      A pre-order has no stock to count, so there is nothing to enter here — buyers
                      are not limited by your stock and you deliver by the date above.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <Input 
                    label="Charge tax on this product (%)" 
                    type="number" 
                    placeholder="12"
                    error={errors.gst_percent?.message} 
                    {...register("gst_percent", { valueAsNumber: true })} 
                  />
                </div>
            </>
          )}

          {/* Shipping. There was no field here at all, so the charge was
              whatever the catalogue happened to carry — including for sellers
              shipping with their own courier, who had no way to set or clear
              it. Outside the variants check on purpose: the per-variant
              Shipping column is read-only and inherits this one figure, so a
              seller with variants needs it just as much. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1">
              <Input
                label="Shipping Charges (₹)"
                type="number"
                min={0}
                placeholder="0"
                readOnly={!selfShip}
                disabled={!selfShip}
                error={errors.shipping_charges?.message}
                {...register("shipping_charges", { valueAsNumber: true })}
              />
              <p className="text-xs text-muted-foreground">
                {selfShip
                  ? "You ship this product yourself, so this is your delivery charge and you keep it — enter 0 for free delivery."
                  : "Yukizi ships this product, so its delivery charge is set on the catalogue product and cannot be changed here."}
              </p>
            </div>
          </div>
        </div>

        {/* Product Images — only rendered when the adapter can upload media.
            Portals whose adapter omits uploadMedia (the seller portal) cannot
            author catalog images, so the section is hidden there entirely. */}
        {adapter.uploadMedia && (
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="font-semibold text-foreground">Product Images</h3>
              <p className="text-sm text-muted-foreground">
                Upload one or more photos — they show as a swipeable gallery on the product page.
              </p>
            </div>
            <MediaUploader
              items={mediaItems}
              onChange={(next) => {
                setMediaItems((current) => {
                  const resolved = typeof next === "function" ? (next as (prev: MediaItem[]) => MediaItem[])(current) : next;
                  setValue("image_list", resolved.filter((i) => !i.isLoading).map((i) => i.url), { shouldDirty: true, shouldValidate: true });
                  return resolved;
                });
              }}
              onUpload={(file) => adapter.uploadMedia!(file)}
            />
            {errors.image_list && (
              <p className="text-sm text-red-500">{errors.image_list.message as string}</p>
            )}
          </div>
        )}

        {/* Variants */}
        <div className="glass-card rounded-2xl p-6 space-y-4 relative z-[42] transition-opacity duration-300">
          <VariantBuilder 
            options={options} 
            onChangeOptions={setOptions} 
            variants={variants}
            onChangeVariants={setVariants}
            gstPercent={watchGst}
            discountDetails={watchDiscount}
            shippingCharges={watchShippingCharges}
            isTaxIncluded={watchTaxStatus}
            isSuggestedProductSelected={!!selectedMasterId}
            activeVariantId={activeVariantId}
            isEditMode={isEditing}
            preOrder={preOrder}
          />
        </div>






        {/* Submit */}
        <div className="flex justify-end gap-3 sticky bottom-6 z-[100] p-4 bg-background/80 backdrop-blur-xl border border-border rounded-2xl shadow-lg">
          <Button type="button" variant="info" onClick={() => setShowPayoutModal(true)}>Estimate Payout</Button>
          <Button type="button" variant="outline" onClick={() => isEditing ? router.back() : adapter.onDone?.()} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>{isEditing ? "Update Product" : "Add Product"}</Button>
        </div>
      </form>
      
      <PayoutBreakdownModal
        isOpen={showPayoutModal}
        onClose={() => setShowPayoutModal(false)}
        productName={getValues("product_name")}
        isTaxIncluded={watchTaxStatus}
        platformFees={platformFees}
        mrp={watchMrp}
        gstPercent={watchGst}
        shippingCharges={watchShippingCharges}
        discountDetails={watchDiscount}
        variants={variants}
        selfShip={selfShip}
      />
    </div>
  );
}


