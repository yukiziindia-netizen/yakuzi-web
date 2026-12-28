"use client";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sendOtp, verifyOtp, getCurrentUser } from "@/api/auth.api";
import {
  getAdminDashboard, getAdminUsers, getUserById, approveUser, rejectUser, blockUser, unblockUser,
  getBuyers, getSellers, setSellerSelfShip, updateUser, deleteUser, updateUserStatus, updateGstPanStatus, updateSellerProfile,
  getAdminProducts, getAdminProductsFiltered, getProductById, disableProduct, enableProduct, deleteProduct, createProduct, updateProduct, approveProduct, rejectProduct,
  getAdminOrders, getAdminOrdersFiltered, getAbandonedCheckouts, getOrderById, updateAdminOrderStatus, updateAdminShippingDocs, uploadAdminOrderDocument, cancelOrder, recordOrderRefund, getTestOrdersCount, cancelTestOrders, getOrderInvoices, getOrderTracking, classifyOrder,
  getPayments, confirmPayment, rejectPayment,
  getSettlements, getSettlementsSummary, markSettlementPaid, getSellerSettlements, createSettlement, syncSettlements,
  getTickets, getTicketById, replyToTicket, updateTicketStatus,
  getCategories, createCategory, updateCategory, deleteCategory,
  replaceCategoryBanners, replaceSubCategoryBanners,
  getSubCategories, createSubCategory, updateSubCategory, deleteSubCategory as deleteSubCategoryApi,
  getAdmins, createAdmin, updateAdmin, deleteAdmin, getAccessCatalog,
  getSuggestions, createSuggestion, updateSuggestion, deleteSuggestion, importSuggestionsCsv,
  getBanners, createBanner, updateBanner, deleteBanner,
  getHomepageSections, createHomepageSection, updateHomepageSection, deleteHomepageSection, reorderHomepageSections,
  getAdminBrands, createBrand, updateBrand, deleteBrand,
  getReferralCodes, createReferralCode, deleteReferralCode,
  broadcastNotification, getNotificationHistory, getMyBroadcastHistory, sendUserNotification,
  getPlatformSettings, updatePlatformSettings,
  getRevenueChart, getOrdersChart, getTopProducts, getTopSellers, getPresignedUrl,
  getMarketingProducts, addMarketingProduct, removeMarketingProduct, uploadSettlementProof,
  getAdminCustomOrders, updateCustomOrderStatus, deleteCustomOrder,
  getProductRequests, updateProductRequestStatus,
  getActivityLog, getActivityFilters,
} from "@/api/admin.api";
import { useAdminAuth } from "@/store";
import { writeAccessToken, writeRefreshToken } from "@yukizi/api-client";

// ─── Auth Hooks ──────────────────────────────────────

export function useSendAdminOtp() { return useMutation({ mutationFn: sendOtp }); }

export function useVerifyAdminOtp() {
  const queryClient = useQueryClient();
  const { setUser } = useAdminAuth();
  return useMutation({
    mutationFn: verifyOtp,
    onSuccess: (data) => {
      const inner = data.data ?? data;
      if (typeof window !== "undefined" && inner.accessToken && inner.user?.status !== "PENDING") {
        writeAccessToken(inner.accessToken);
        // Without this the 401 handler has nothing to refresh with, and the
        // admin is signed out as soon as the access token expires.
        if (inner.refreshToken) writeRefreshToken(inner.refreshToken);
      }
      if (inner.user && inner.user.status !== "PENDING") {
        setUser(inner.user);
        void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
      }
    },
  });
}

// ─── Data Hooks ──────────────────────────────────────

export function useAdminMe() {
  const { setUser, isAuth } = useAdminAuth();
  return useQuery({
    queryKey: ["admin", "me"],
    queryFn: async () => {
      const data = await getCurrentUser();
      const user = (data as any).data ?? data;
      if (user) setUser(user);
      return user;
    },
    enabled: isAuth,
    staleTime: 60_000,
  });
}

export function useAdminDashboard(params: { dateFrom?: string; dateTo?: string } = {}) { return useQuery({ queryKey: ["admin", "dashboard", params], queryFn: () => getAdminDashboard(params), staleTime: 60_000, retry: 1 }); }

// keepPreviousData: when the search/filter/page changes, keep showing the old rows until the new ones arrive instead of blanking the page (which also steals focus from the search box).
export function useAdminUsers(params: { page?: number; limit?: number; dateFrom?: string; dateTo?: string; search?: string; role?: string; status?: string } = {}) { return useQuery({ queryKey: ["admin", "users", params], queryFn: () => getAdminUsers(params), staleTime: 60_000, retry: 1, placeholderData: keepPreviousData }); }

export function useAdminSellers() { return useQuery({ queryKey: ["admin", "sellers"], queryFn: () => getSellers({ limit: 500 }), staleTime: 60_000, retry: 1 }); }

export function useSetSellerSelfShip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ sellerId, selfShipEnabled }: { sellerId: string; selfShipEnabled: boolean }) =>
      setSellerSelfShip(sellerId, selfShipEnabled),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "sellers"] }),
  });
}

export function useUserById(userId: string) { return useQuery({ queryKey: ["admin", "user", userId], queryFn: () => getUserById(userId), enabled: !!userId, staleTime: 60_000, retry: 1 }); }

export function useAffirmUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, action }: { userId: string; action: "approve" | "reject" | "block" | "unblock" }) => {
      let result;
      if (action === "approve") result = await approveUser(userId);
      else if (action === "reject") result = await rejectUser(userId);
      else if (action === "block") result = await blockUser(userId);
      else result = await unblockUser(userId);

      // Send verification notification to user on approve
      if (action === "approve") {
        void sendUserNotification(userId, {
          title: "Account Verified!",
          message: "Your business profile has been verified. You can now place orders on Yukizi.",
          type: "verification",
        });
      }

      return result;
    },
    onSuccess: (_data, { userId }) => {
      // Invalidate the list AND the individual user so detail page buttons update immediately
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: ["admin", "user", userId] });
    },
  });
}

export function useAdminProducts(params: { page?: number; limit?: number; search?: string; isActive?: string; approvalStatus?: string } = {}) { return useQuery({ queryKey: ["admin", "products", params], queryFn: () => getAdminProducts(params), staleTime: 60_000, retry: 1, placeholderData: keepPreviousData }); }

export function useUpdateProductStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, action }: { productId: string; action: "disable" | "enable" }) =>
      action === "enable" ? enableProduct(productId) : disableProduct(productId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }),
  });
}

export function useDeleteProduct() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (productId: string) => deleteProduct(productId), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }) });
}

export function useAdminOrders(page = 1, limit = 20) { return useQuery({ queryKey: ["admin", "orders", page, limit], queryFn: () => getAdminOrders(page, limit), staleTime: 60_000, retry: 1 }); }

export function useUpdateAdminOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: string }) => updateAdminOrderStatus(orderId, status),
    onSuccess: (_, { orderId }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "order", orderId] });
    },
  });
}

export function useUpdateAdminShippingDocs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, payload }: { 
      orderId: string; 
      payload: { 
        adminShippingLabelUrl?: string; 
        adminInvoiceUrl?: string;
        manifestUrl?: string;
        invoiceUrl?: string;
        isShippingLocked?: boolean;
        sellerId?: string;
      } 
    }) => updateAdminShippingDocs(orderId, payload),
    onSuccess: (_, { orderId }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "order", orderId] });
    },
  });
}

export function useUploadAdminOrderDocument() {
  return useMutation({
    mutationFn: uploadAdminOrderDocument,
  });
}

// ─── Payments ────────────────────────────────────────

export function usePayments(page = 1, limit = 20) { return useQuery({ queryKey: ["admin", "payments", page, limit], queryFn: () => getPayments(page, limit), staleTime: 60_000, retry: 1 }); }

export function useConfirmPayment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (paymentId: string) => confirmPayment(paymentId), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "payments"] }) });
}

export function useRejectPayment() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (paymentId: string) => rejectPayment(paymentId), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "payments"] }) });
}

// ─── Settlements ─────────────────────────────────────

export function useSettlements(params: { page?: number; limit?: number; dateFrom?: string; dateTo?: string } = {}) { return useQuery({ queryKey: ["admin", "settlements", params], queryFn: () => getSettlements(params), staleTime: 60_000, retry: 1 }); }
// True gross/pending/settled totals across every matching settlement, not just the current page - drives the Settlements stat cards.
export function useSettlementsSummary(params: { dateFrom?: string; dateTo?: string } = {}) { return useQuery({ queryKey: ["admin", "settlements-summary", params], queryFn: () => getSettlementsSummary(params), staleTime: 60_000, retry: 1 }); }

export function useMarkSettlementPaid() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ settlementId, payoutReference, paymentProofUrl }: { settlementId: string; payoutReference: string; paymentProofUrl?: string }) => 
      markSettlementPaid(settlementId, payoutReference, paymentProofUrl),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "settlements"] }),
  });
}

// ─── Tickets ─────────────────────────────────────────

export function useTickets() { return useQuery({ queryKey: ["admin", "tickets"], queryFn: () => getTickets(1, 50), staleTime: 60_000, retry: 1 }); }

export function useTicketById(ticketId: string) { return useQuery({ queryKey: ["admin", "tickets", ticketId], queryFn: () => getTicketById(ticketId), enabled: !!ticketId }); }

export function useReplyToTicket() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, message }: { ticketId: string; message: string }) => replyToTicket(ticketId, message),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ["admin", "tickets", variables.ticketId] });
      void qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
    },
  });
}

export function useUpdateTicketStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ ticketId, status }: { ticketId: string; status: string }) => updateTicketStatus(ticketId, status),
    onSuccess: (_, variables) => {
      void qc.invalidateQueries({ queryKey: ["admin", "tickets", variables.ticketId] });
      void qc.invalidateQueries({ queryKey: ["admin", "tickets"] });
    },
  });
}

// ─── Categories ──────────────────────────────────────

export function useCategories() { return useQuery({ queryKey: ["admin", "categories"], queryFn: getCategories, staleTime: 60_000, retry: 1 }); }

export function useCreateCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createCategory, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "categories"] }) });
}

export function useReplaceCategoryBanners() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, banners }: { id: string; banners: { image: string; mobileImage?: string }[] }) => replaceCategoryBanners(id, banners),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "categories"] }),
  });
}

export function useReplaceSubCategoryBanners() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, banners }: { id: string; banners: { image: string; mobileImage?: string }[] }) => replaceSubCategoryBanners(id, banners),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "subcategories"] }),
  });
}

export function useUpdateCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ id, payload }: { id: string; payload: any }) => updateCategory(id, payload), onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "categories"] }) });
}

export function useDeleteCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteCategory, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "categories"] }) });
}

export function useSubCategories(categoryId?: string) { return useQuery({ queryKey: ["admin", "subcategories", categoryId], queryFn: () => getSubCategories(categoryId), staleTime: 60_000, retry: 1 }); }

export function useCreateSubCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createSubCategory, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "subcategories"] }); void qc.invalidateQueries({ queryKey: ["admin", "categories"] }); } });
}

export function useUpdateSubCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: ({ id, payload }: { id: string; payload: any }) => updateSubCategory(id, payload), onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "subcategories"] }); void qc.invalidateQueries({ queryKey: ["admin", "categories"] }); } });
}

export function useDeleteSubCategory() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteSubCategoryApi, onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "subcategories"] }); void qc.invalidateQueries({ queryKey: ["admin", "categories"] }); } });
}

// ─── Users Extended ──────────────────────────────────

export function useBuyers(params: { page?: number; limit?: number; status?: string; search?: string } = {}) {
  return useQuery({ queryKey: ["admin", "buyers", params], queryFn: () => getBuyers(params), staleTime: 60_000, retry: 1 });
}

export function useSellers(params: { page?: number; limit?: number; status?: string; search?: string } = {}) {
  return useQuery({ queryKey: ["admin", "sellers", params], queryFn: () => getSellers(params), staleTime: 60_000, retry: 1 });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: Record<string, any> }) => updateUser(userId, payload),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "users"] }); void qc.invalidateQueries({ queryKey: ["admin", "buyers"] }); void qc.invalidateQueries({ queryKey: ["admin", "sellers"] }); },
  });
}

export function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => deleteUser(userId),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "users"] }); void qc.invalidateQueries({ queryKey: ["admin", "buyers"] }); void qc.invalidateQueries({ queryKey: ["admin", "sellers"] }); },
  });
}

export function useUpdateUserStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, statusLevel }: { userId: string; statusLevel: number }) => updateUserStatus(userId, statusLevel),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["admin", "users"] }); void qc.invalidateQueries({ queryKey: ["admin", "buyers"] }); void qc.invalidateQueries({ queryKey: ["admin", "sellers"] }); },
  });
}

export function useUpdateGstPanStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, role, data }: { userId: string; role: 'BUYER' | 'SELLER'; data: { verified: boolean; creditTier?: 'PREPAID' | 'EMI' | 'FULLCREDIT' } }) => 
      updateGstPanStatus(userId, role, data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: ["admin", "buyers"] });
      void qc.invalidateQueries({ queryKey: ["admin", "sellers"] });
    },
  });
}

export function useUpdateSellerProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, data }: { userId: string; data: Record<string, unknown> }) =>
      updateSellerProfile(userId, data),
    onSuccess: (_result, { userId }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "user", userId] });
      void qc.invalidateQueries({ queryKey: ["admin", "users"] });
      void qc.invalidateQueries({ queryKey: ["admin", "sellers"] });
    },
  });
}

// ─── Products Extended ───────────────────────────────

export function useAdminProductsFiltered(params: { page?: number; limit?: number; status?: string; search?: string; categoryId?: string; sellerId?: string } = {}) {
  return useQuery({ queryKey: ["admin", "products", params], queryFn: () => getAdminProductsFiltered(params), staleTime: 60_000, retry: 1 });
}

export function useProductById(productId: string) {
  return useQuery({ queryKey: ["admin", "product", productId], queryFn: () => getProductById(productId), enabled: !!productId, staleTime: 60_000, retry: 1 });
}

export function useCreateProduct() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createProduct, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }) });
}

export function useUpdateProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, payload }: { productId: string; payload: Record<string, any> }) => updateProduct(productId, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }),
  });
}

export function useApproveProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (productId: string) => approveProduct(productId),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }),
  });
}

export function useRejectProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ productId, reason }: { productId: string; reason?: string }) => rejectProduct(productId, reason),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "products"] }),
  });
}

// ─── Orders Extended ─────────────────────────────────

export function useAdminOrdersFiltered(params: { page?: number; limit?: number; status?: string; paymentStatus?: string; search?: string; dateFrom?: string; dateTo?: string; includeTestOrders?: string } = {}, opts: { keepPrevious?: boolean } = {}) {
  return useQuery({ queryKey: ["admin", "orders", params], queryFn: () => getAdminOrdersFiltered(params), staleTime: 60_000, retry: 1, placeholderData: opts.keepPrevious ? keepPreviousData : undefined });
}

export function useAbandonedCheckouts(params: { state?: string; page?: number; limit?: number; search?: string; dateFrom?: string; dateTo?: string; includeTestOrders?: string } = {}) {
  // placeholderData keeps the previous page on screen while the next loads, so
  // switching tabs or pages does not blank the table and flash the empty state.
  return useQuery({ queryKey: ["admin", "abandoned-checkouts", params], queryFn: () => getAbandonedCheckouts(params), staleTime: 60_000, retry: 1, placeholderData: (prev) => prev });
}

export function useOrderById(orderId: string) {
  return useQuery({ queryKey: ["admin", "order", orderId], queryFn: () => getOrderById(orderId), enabled: !!orderId, staleTime: 60_000, refetchInterval: 10000, retry: 1 });
}

export function useRecordOrderRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      ...payload
    }: { orderId: string; amount?: number; reference?: string; notes?: string }) =>
      recordOrderRefund(orderId, payload),
    onSuccess: (_, { orderId }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "order", orderId] });
    },
  });
}

export function useCancelOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      reason,
      refundHandled,
    }: {
      orderId: string;
      reason: string;
      refundHandled?: boolean;
    }) => cancelOrder(orderId, reason, refundHandled),
    onSuccess: (_, { orderId }) => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "order", orderId] });
    },
  });
}

export function useTestOrdersCount(enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "orders", "test-orders-count"],
    queryFn: () => getTestOrdersCount(),
    enabled,
  });
}

export function useCancelTestOrders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => cancelTestOrders(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });
}

/** Tax invoices on an order, one per seller. */
export function useOrderInvoices(orderId: string) {
  return useQuery({ queryKey: ["admin", "order", orderId, "invoices"], queryFn: () => getOrderInvoices(orderId), enabled: !!orderId });
}

/** Pin an order to the real or test side, or return it to the phone rule. */
export function useClassifyOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ orderId, classification }: { orderId: string; classification: "real" | "test" | "auto" }) =>
      classifyOrder(orderId, classification),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "test-orders-count"] });
    },
  });
}

export function useOrderTracking(orderId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["admin", "order", orderId, "tracking"],
    queryFn: () => getOrderTracking(orderId),
    enabled: !!orderId && enabled,
    staleTime: 60_000,
    retry: 1,
  });
}

// ─── Settlements Extended ────────────────────────────

export function useSellerSettlements(sellerId: string, params: { page?: number; limit?: number } = {}) {
  return useQuery({ queryKey: ["admin", "settlements", "seller", sellerId, params], queryFn: () => getSellerSettlements(sellerId, params), enabled: !!sellerId, staleTime: 60_000, retry: 1 });
}

export function useCreateSettlement() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createSettlement,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "settlements"] }),
  });
}

export function useSyncSettlements() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: syncSettlements,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "settlements"] });
      void qc.invalidateQueries({ queryKey: ["admin", "orders"] });
    },
  });
}

// ─── Admin Management ────────────────────────────────

export function useAdmins() { return useQuery({ queryKey: ["admin", "admins"], queryFn: getAdmins, staleTime: 60_000, retry: 1 }); }

/**
 * Tab groups, labels and levels for the grant screen. Served by the API so
 * this screen and the server's enforcement cannot drift apart.
 */
export function useAccessCatalog() {
  return useQuery({ queryKey: ["admin", "access-catalog"], queryFn: getAccessCatalog, staleTime: Infinity, retry: 1 });
}

export function useCreateAdmin() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createAdmin, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "admins"] }) });
}

export function useUpdateAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ adminId, payload }: { adminId: string; payload: Record<string, any> }) => updateAdmin(adminId, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin", "admins"] });
      // Editing your own row changes your sidebar, so refresh the session too.
      void qc.invalidateQueries({ queryKey: ["admin", "me"] });
    },
  });
}

export function useDeleteAdmin() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteAdmin, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "admins"] }) });
}

// ─── Suggestions ─────────────────────────────────────

// keepPrevious is opt-in: only a screen with a search box wants the old rows to stay up while new ones load. Other callers (e.g. Marketing, which switches slot) must not see the previous slot's data.
export function useSuggestions(params: { page?: number; limit?: number; search?: string; badgeType?: string } = {}, opts: { keepPrevious?: boolean } = {}) {
  return useQuery({ queryKey: ["admin", "suggestions", params], queryFn: () => getSuggestions(params), staleTime: 60_000, retry: 1, placeholderData: opts.keepPrevious ? keepPreviousData : undefined });
}

export function useCreateSuggestion() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createSuggestion, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "suggestions"] }) });
}

export function useUpdateSuggestion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, any> }) => updateSuggestion(id, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "suggestions"] }),
  });
}

export function useDeleteSuggestion() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteSuggestion, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "suggestions"] }) });
}

export function useImportSuggestionsCsv() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: importSuggestionsCsv, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "suggestions"] }) });
}

// ─── Banners ─────────────────────────────────────────

export function useBanners() { return useQuery({ queryKey: ["admin", "banners"], queryFn: getBanners, staleTime: 60_000, retry: 1 }); }

export function useCreateBanner() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createBanner, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "banners"] }) });
}

export function useUpdateBanner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: FormData }) => updateBanner(id, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "banners"] }),
  });
}

export function useDeleteBanner() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteBanner, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "banners"] }) });
}

// ─── Homepage Sections ────────────────────────────────

export function useHomepageSections() { return useQuery({ queryKey: ["admin", "homepage-sections"], queryFn: getHomepageSections, staleTime: 60_000, retry: 1 }); }

export function useCreateHomepageSection() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createHomepageSection, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "homepage-sections"] }) });
}

export function useUpdateHomepageSection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateHomepageSection>[1] }) => updateHomepageSection(id, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "homepage-sections"] }),
  });
}

export function useDeleteHomepageSection() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteHomepageSection, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "homepage-sections"] }) });
}

export function useReorderHomepageSections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: reorderHomepageSections,
    onMutate: async (orderedIds: string[]) => {
      await qc.cancelQueries({ queryKey: ["admin", "homepage-sections"] });
      const previous = qc.getQueryData<any[]>(["admin", "homepage-sections"]);
      if (previous) {
        const byId = new Map(previous.map((s: any) => [s.id, s]));
        // Reindex only ids the cache actually has a row for, and keep any
        // cached row orderedIds doesn't mention (e.g. one created/deleted by
        // someone else between render and drop) at the end, untouched — the
        // backend's own exact-set check is what ultimately catches the
        // mismatch; this just keeps the optimistic UI from dropping/garbling
        // rows in that narrow window.
        const known = orderedIds.filter((id) => byId.has(id));
        const reordered = known.map((id, index) => ({ ...byId.get(id), order: index }));
        const leftover = previous.filter((s: any) => !known.includes(s.id));
        qc.setQueryData(["admin", "homepage-sections"], [...reordered, ...leftover]);
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(["admin", "homepage-sections"], context.previous);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["admin", "homepage-sections"] }),
  });
}

// ─── Brands ──────────────────────────────────────────

export function useAdminBrands() { return useQuery({ queryKey: ["admin", "brands"], queryFn: getAdminBrands, staleTime: 60_000, retry: 1 }); }

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createBrand, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "brands"] }) });
}

export function useUpdateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: any }) => updateBrand(id, payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "brands"] }),
  });
}

export function useDeleteBrand() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteBrand, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "brands"] }) });
}

// ─── Referral Codes ──────────────────────────────────

export function useReferralCodes(params: { page?: number; limit?: number; dateFrom?: string; dateTo?: string } = {}) {
  return useQuery({ queryKey: ["admin", "referrals", params], queryFn: () => getReferralCodes(params), staleTime: 60_000, retry: 1 });
}

export function useCreateReferralCode() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: createReferralCode, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "referrals"] }) });
}

export function useDeleteReferralCode() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteReferralCode, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "referrals"] }) });
}

// ─── Notifications ───────────────────────────────────
export function useBroadcastNotification() {
  const qc = useQueryClient();
  return useMutation({ 
    mutationFn: (payload: { target: string; message: string }) => broadcastNotification(payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "notifications"] }),
  });
}

export function useNotificationHistory(params: { page?: number; limit?: number } = {}) {
  return useQuery({ queryKey: ["admin", "notifications", params], queryFn: () => getNotificationHistory(params), staleTime: 60_000, retry: 1 });
}

export function useMyNotificationHistory() {
  return useQuery({ queryKey: ["admin", "notifications", "me"], queryFn: getMyBroadcastHistory, staleTime: 60_000, retry: 1 });
}

// ─── Platform Settings ───────────────────────────────

/**
 * `enabled` so a caller can skip the request when the signed-in admin has no
 * Settings access - the dashboard used to fire it for everyone, which 403'd on
 * every login for a restricted admin.
 */
export function usePlatformSettings(enabled = true) {
  return useQuery({ queryKey: ["admin", "settings"], queryFn: getPlatformSettings, staleTime: 60_000, enabled });
}

export function useUpdatePlatformSettings() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: updatePlatformSettings, onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "settings"] }) });
}

// ─── Analytics ───────────────────────────────────────

export function useRevenueChart(period?: string) { return useQuery({ queryKey: ["admin", "analytics", "revenue", period], queryFn: () => getRevenueChart({ period }), staleTime: 120_000, retry: 1 }); }
export function useOrdersChart(period?: string) { return useQuery({ queryKey: ["admin", "analytics", "orders", period], queryFn: () => getOrdersChart({ period }), staleTime: 120_000, retry: 1 }); }
export function useTopProducts(limit?: number) { return useQuery({ queryKey: ["admin", "analytics", "top-products", limit], queryFn: () => getTopProducts({ limit }), staleTime: 120_000, retry: 1 }); }
export function useTopSellers(limit?: number) { return useQuery({ queryKey: ["admin", "analytics", "top-sellers", limit], queryFn: () => getTopSellers({ limit }), staleTime: 120_000, retry: 1 }); }

// ─── Marketing ─────────────────────────────────────────
export function useMarketingProducts(slot?: string) {
  return useQuery({ queryKey: ["admin", "marketing", slot], queryFn: () => getMarketingProducts(slot), staleTime: 60_000, retry: 1 });
}

export function useAddMarketingProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: addMarketingProduct,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "marketing"] }),
  });
}

export function useRemoveMarketingProduct() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: removeMarketingProduct,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "marketing"] }),
  });
}

// ─── Storage ──────────────────────────────────────────
export function usePresignedUrl(key: string | null | undefined) {
  return useQuery({
    queryKey: ["admin", "presigned-url", key],
    queryFn: () => getPresignedUrl(key!),
    enabled: !!key && !key.startsWith("http") && !key.startsWith("data:"),
    staleTime: 300_000, // 5 minutes
  });
}
export function useUploadSettlementProof() {
  return useMutation({
    mutationFn: uploadSettlementProof,
  });
}

// ─── Custom Orders ───────────────────────────────────
export function useCustomOrders(params: { page?: number; limit?: number } = {}) {
  return useQuery({ queryKey: ["admin", "custom-orders", params], queryFn: () => getAdminCustomOrders(params), staleTime: 60_000, retry: 1 });
}

export function useUpdateCustomOrderStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => updateCustomOrderStatus(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "custom-orders"] }),
  });
}

export function useDeleteCustomOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteCustomOrder,
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "custom-orders"] }),
  });
}

// ─── Product Requests ───────────────────────────────────
export function useProductRequests(params: { page?: number; limit?: number; status?: string; search?: string; dateFrom?: string; dateTo?: string } = {}) {


  return useQuery({ 
    queryKey: ["admin", "product-requests", params], 
    queryFn: () => getProductRequests(params), 
    staleTime: 60_000, 
    retry: 1 
  });
}

export function useUpdateProductRequestStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => updateProductRequestStatus(id, status),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["admin", "product-requests"] }),
  });
}

/**
 * Activity log. `keepPreviousData` so paging and filtering do not blank the
 * table between requests — a log that flickers empty reads as "nothing here".
 */
export function useActivityLog(params: Record<string, unknown>) {
  return useQuery({
    queryKey: ["admin", "activity", params],
    queryFn: () => getActivityLog(params),
    placeholderData: (prev) => prev,
  });
}

/** Admins and sections that actually appear in the log, for the dropdowns. */
export function useActivityFilters() {
  return useQuery({
    queryKey: ["admin", "activity", "filters"],
    queryFn: getActivityFilters,
    staleTime: 60_000,
  });
}
