"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Search, Loader2 } from "lucide-react";
import { AdminLayout } from "@/components/layout/admin-layout";
import { Button, Input, Badge, Pagination, Modal } from "@/components/ui";
import { formatCurrency, paymentBadge } from "@yukizi/utils";
import { cn } from "@/lib/utils";
import { useAdminOrdersFiltered, useUpdateAdminOrderStatus, useCancelTestOrders, useTestOrdersCount, useClassifyOrder } from "@/hooks/useAdmin";
import { getPresignedUrl } from "@yukizi/api-client";
import toast from "react-hot-toast";
import { Can } from "@/components/access/can";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

const STATUS_FILTERS = [
  { label: "All", v: "all" },
  { label: "Placed", v: "PLACED" },
  { label: "Accepted", v: "ACCEPTED" },
  { label: "Ready to Ship", v: "READY_TO_SHIP" },
  { label: "Dispatched", v: "DISPATCHED_FROM_SELLER" },
  { label: "Shipped", v: "SHIPPED" },
  { label: "Delivered", v: "DELIVERED" },
  { label: "Cancelled", v: "CANCELLED" },
  // Not an order status: it filters on the payment instead (see the query below).
  { label: "Paid", v: "PAID" },
] as const;

import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";

export default function AdminOrdersPage() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [showTestOrders, setShowTestOrders] = useState(false);
  const [showCancelTestOrdersModal, setShowCancelTestOrdersModal] = useState(false);
  const PAGE_LIMIT = 20;

  // All dates by default. A 30-day window hid genuine older orders behind a
  // filter nobody had set — a paid order from five weeks ago simply was not
  // there, and the dashboard read zero revenue because of it. An admin who
  // wants a window can pick one; the screen should not quietly pick one for
  // them.
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  const debouncedSearch = useDebouncedValue(search.trim());

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, filter, dateRange, showTestOrders]);

  const { data: ordersData, isLoading } = useAdminOrdersFiltered({
    page,
    limit: PAGE_LIMIT,
    status: filter === "all" || filter === "PAID" ? undefined : filter,
    paymentStatus: filter === "PAID" ? "SUCCESS" : undefined,
    search: debouncedSearch || undefined,
    dateFrom: dateRange?.from?.toISOString(),
    dateTo: dateRange?.to?.toISOString(),
    includeTestOrders: showTestOrders ? "true" : undefined,
  }, { keepPrevious: true });
  const updateStatus = useUpdateAdminOrderStatus();
  const cancelTestOrders = useCancelTestOrders();
  const classifyOrder = useClassifyOrder();
  const { data: testOrdersCount, isLoading: isCountLoading } = useTestOrdersCount(showCancelTestOrdersModal);

  const handleCancelTestOrders = async () => {
    try {
      const result = await cancelTestOrders.mutateAsync();
      toast.success(
        result.total === 0
          ? "No test orders to cancel"
          : `Cancelled ${result.cancelled} of ${result.total} test order(s)${result.failed > 0 ? ` — ${result.failed} could not be cancelled` : ""}`,
      );
      setShowCancelTestOrdersModal(false);
    } catch {
      toast.error("Failed to cancel test orders");
    }
  };

  // Backend returns { data: [...], total: ... }
  const allOrders: any[] = Array.isArray(ordersData) ? ordersData : (ordersData?.data ?? []);
  const totalOrders = ordersData?.total ?? allOrders.length;
  const totalPages = Math.max(1, Math.ceil(totalOrders / PAGE_LIMIT));

  const filtered = allOrders;

  // Moves ONE order across the test/real line. The phone rule cannot express
  // "these two are real, everything else from that number was testing", so an
  // admin pins the exceptions by hand. "auto" hands it back to the rule.
  const handleClassify = async (e: React.MouseEvent, orderId: string, classification: "real" | "test" | "auto") => {
    e.stopPropagation();
    try {
      await classifyOrder.mutateAsync({ orderId, classification });
      toast.success(
        classification === "auto"
          ? "Order back on the automatic rule"
          : `Order marked as ${classification === "real" ? "a real order" : "a test order"}`,
      );
    } catch {
      toast.error("Could not change that order's type. Please try again.");
    }
  };

  const handleOverride = async (e: React.MouseEvent, orderId: string, currentStatus: string, targetStatus?: string) => {
    e.stopPropagation();
    // "Paid" and "At Warehouse" were removed from the pipeline — they no
    // longer appear as targets, but stay as SOURCE keys so legacy orders
    // sitting in them can still be advanced. READY_TO_SHIP stays in the
    // sequence — it's the transition that pushes the order to Shiprocket
    // (see OrdersService.pushOrderToShiprocketIfNeeded) for any order the
    // seller-shipping-details auto-push missed.
    const nextMap: Record<string, string> = {
      PLACED: "ACCEPTED",
      ACCEPTED: "READY_TO_SHIP",
      PAYMENT_RECEIVED: "READY_TO_SHIP",
      READY_TO_SHIP: "DISPATCHED_FROM_SELLER",
      DISPATCHED_FROM_SELLER: "SHIPPED",
      RECEIVED_AT_WAREHOUSE: "SHIPPED",
      SHIPPED: "OUT_FOR_DELIVERY",
      OUT_FOR_DELIVERY: "DELIVERED",
    };
    const next = targetStatus || nextMap[currentStatus];
    if (!next) { toast.error("No next status available"); return; }
    try {
      await updateStatus.mutateAsync({ orderId, status: next });
      toast.success(`Order updated to ${next}`);
    } catch {
      toast.error("Failed to update order status");
    }
  };

  const [proofModal, setProofModal] = useState<{ open: boolean; key?: string; url?: string }>({ open: false });

  const handleOpenProof = async (e: React.MouseEvent, key?: string) => {
    e.stopPropagation();
    if (!key) return;
    
    setProofModal({ open: true, key });
    
    // If it's already a full URL, use it directly
    if (key.startsWith('http')) {
      setProofModal({ open: true, key, url: key });
      return;
    }

    try {
      const url = await getPresignedUrl(key);
      setProofModal({ open: true, key, url });
    } catch {
      toast.error("Failed to generate viewing link");
      setProofModal({ open: false });
    }
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="text-center space-y-2">
            <div className="h-8 w-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-muted-foreground">Loading orders…</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-semibold text-2xl text-foreground">Order Monitoring</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{totalOrders} total orders · {allOrders.filter((o: any) => o.orderStatus === "PLACED").length} pending (this page)</p>
        </div>
        <DateRangePicker value={dateRange} onChange={setDateRange} align="end" />
      </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input placeholder="Search by order ID or buyer phone…" value={search} onChange={e => setSearch(e.target.value)} leftIcon={<Search className="h-4 w-4" />} />
          </div>
          <div className="flex gap-1.5 flex-wrap" role="group">
            {STATUS_FILTERS.map(({ label, v }) => (
              <button key={v} onClick={() => setFilter(v)}
                className={cn("px-3 py-2 rounded-xl text-xs font-medium border transition-all", filter === v ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-accent/60")}>{label}</button>
            ))}
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <button
              onClick={() => setShowTestOrders((v) => !v)}
              className={cn(
                "px-3 py-2 rounded-xl text-xs font-medium border transition-all whitespace-nowrap",
                showTestOrders ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-accent/60"
              )}
            >
              {showTestOrders ? "Hide test orders" : "Show test orders"}
            </button>
            <button
              onClick={() => setShowCancelTestOrdersModal(true)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-destructive/40 text-destructive hover:bg-destructive/10 transition-all whitespace-nowrap"
            >
              Cancel all test orders
            </button>
          </div>
        </div>

        <div className="glass-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full" aria-label="Orders">
              <thead>
                <tr className="border-b border-border/50 bg-muted/20">
                  {["Order ID", "Buyer", "Seller ID", "Buyer ID", "Items", "Amount", "Payment", "Action", "Type", "Date"].map(h => (
                    <th key={h} scope="col" className="px-5 py-3.5 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {filtered.length === 0 ? (
                  <tr><td colSpan={10} className="py-12 text-center text-sm text-muted-foreground">No orders found</td></tr>
                ) : filtered.map((o: any, i: number) => (
                  <motion.tr 
                    key={o.id} 
                    initial={{ opacity: 0, y: 6 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    transition={{ delay: i * 0.03 }} 
                    className="hover:bg-accent/30 transition-colors cursor-pointer group"
                    onClick={() => router.push(`/orders/${o.id}`)}
                  >
                    <td className="px-5 py-4 max-w-[120px] break-words"><span className="font-mono text-xs font-medium text-foreground group-hover:text-primary transition-colors">{(o.orderId || o.id || o._id || "").slice(0, 8).toUpperCase()}</span></td>
                    <td className="px-5 py-4 max-w-[150px] break-words">
                      <p className="text-sm font-medium text-foreground truncate">
                        {o.buyer?.buyerProfile?.legalName ?? o.buyer?.name ?? o.buyer?.legalName ?? o.buyer?.businessName ?? "—"}
                      </p>

                      <p className="text-xs text-muted-foreground">{o.buyer?.phone || o.address?.phone || ""}</p>
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap"><span className="font-mono text-xs text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded">{(o.items?.[0]?.product?.seller?.id || o.items?.[0]?.seller?.id || o.sellerId || "—").slice(0, 8)}</span></td>
                    <td className="px-5 py-4 whitespace-nowrap"><span className="font-mono text-xs text-muted-foreground bg-muted/30 px-1.5 py-0.5 rounded">{(o.buyer?.id || o.buyerId || "—").slice(0, 8)}</span></td>
                    <td className="px-5 py-4 text-xs text-muted-foreground">{o.items?.length ?? o._count?.items ?? 0}</td>
                    <td className="px-5 py-4 text-sm font-semibold text-foreground">{formatCurrency(o.totalAmount ?? 0)}</td>
                    <td className="px-5 py-4">
                      <div 
                        onClick={(e) => handleOpenProof(e, o.payments?.[0]?.proofUrl)}
                        className={cn(o.payments?.[0]?.proofUrl ? "cursor-pointer hover:opacity-80 transition-opacity" : "cursor-default")}
                      >
                        {o.payments?.[0]?.proofUrl ? (
                          <Badge variant={o.paymentStatus === "SUCCESS" || o.paymentStatus === "PAID" ? "success" : "warning"}>
                            {o.paymentStatus === "SUCCESS" ? "PAID" : "PROOF UPLOADED"}
                          </Badge>
                        ) : (
                          <Badge variant={paymentBadge(o).variant}>{paymentBadge(o).label}</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      {["PLACED", "ACCEPTED", "PAYMENT_RECEIVED", "READY_TO_SHIP", "DISPATCHED_FROM_SELLER", "RECEIVED_AT_WAREHOUSE", "SHIPPED", "OUT_FOR_DELIVERY"].includes(o.orderStatus) && ( /* legacy statuses kept so old orders stay advanceable */
                        <div className="flex flex-col items-start gap-1">
                          {/* A self-ship order has no courier stages to walk through (nothing can track them), so Accepted goes straight to Delivered. */}
                          <button onClick={(e) => void handleOverride(e, o.id, o.orderStatus, o.fulfillmentMode === "self_ship" && o.orderStatus === "ACCEPTED" ? "DELIVERED" : undefined)} className="text-xs text-primary underline hover:text-primary/80">
                            → {o.orderStatus === "ACCEPTED" && o.fulfillmentMode === "self_ship" ? "Deliver" : o.orderStatus === "PLACED" ? "Accept" : o.orderStatus === "ACCEPTED" ? "Ready to Ship" : o.orderStatus === "PAYMENT_RECEIVED" ? "Ready to Ship" : o.orderStatus === "READY_TO_SHIP" ? "Dispatch" : o.orderStatus === "DISPATCHED_FROM_SELLER" ? "Ship" : o.orderStatus === "RECEIVED_AT_WAREHOUSE" ? "Ship" : o.orderStatus === "SHIPPED" ? "Out for Delivery" : "Deliver"}
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider",
                          o.isTestOrder
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700",
                        )}>
                          {o.isTestOrder ? "Test" : "Real"}
                          {o.classification && o.classification !== "auto" ? " ·  pinned" : ""}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={(e) => void handleClassify(e, o.id, o.isTestOrder ? "real" : "test")}
                            className="text-xs text-primary underline hover:text-primary/80"
                          >
                            Mark as {o.isTestOrder ? "real" : "test"}
                          </button>
                          {o.classification && o.classification !== "auto" && (
                            <button
                              onClick={(e) => void handleClassify(e, o.id, "auto")}
                              className="text-xs text-muted-foreground underline hover:text-foreground"
                            >
                              reset
                            </button>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-xs text-muted-foreground whitespace-nowrap">{o.createdAt ? new Date(o.createdAt).toLocaleDateString("en-IN") : "—"}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {totalPages > 1 && <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />}
      </div>

      <Modal open={proofModal.open} onClose={() => setProofModal({ open: false })} title="Payment Proof Verification">
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-4">
          {proofModal.url ? (
            <div className="w-full space-y-4">
              <div className="aspect-auto max-h-[60vh] overflow-auto rounded-xl border border-border/50 bg-muted/10 p-2">
                <img src={proofModal.url} alt="Payment Proof" className="max-w-full h-auto rounded-lg mx-auto" />
              </div>
              <div className="flex justify-end gap-3">
                <Button variant="outline" size="sm" onClick={() => window.open(proofModal.url, '_blank')}>Open in New Tab</Button>
                <Button variant="primary" size="sm" onClick={() => setProofModal({ open: false })}>Close</Button>
              </div>
            </div>
          ) : (
            <div className="text-center space-y-2">
              <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
              <p className="text-sm text-muted-foreground">Fetching secure image link...</p>
            </div>
          )}
        </div>
      </Modal>

      <Modal open={showCancelTestOrdersModal} onClose={() => setShowCancelTestOrdersModal(false)} title="Cancel All Test Orders">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This cancels every still-cancellable order placed by the internal test/QA buyer account(s) and restores their stock.
            Real customer orders are never touched. This action cannot be undone.
          </p>
          <p className="text-sm font-medium text-foreground">
            {isCountLoading ? "Checking how many test orders exist…" : `This will cancel ${testOrdersCount ?? 0} order(s).`}
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="ghost" onClick={() => setShowCancelTestOrdersModal(false)}>Keep Orders</Button>
            <Can tab="orders" level="full">
              <Button
                variant="danger"
                onClick={handleCancelTestOrders}
                loading={cancelTestOrders.isPending}
                disabled={isCountLoading || !testOrdersCount}
              >
                Cancel All Test Orders
              </Button>
            </Can>
          </div>
        </div>
      </Modal>
    </AdminLayout>
  );
}
