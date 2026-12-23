"use client";
import { useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { AdminLayout } from "@/components/layout/admin-layout";
import { cn } from "@/lib/utils";
import { downloadTaxReport } from "@/api/admin.api";

type Report = { type: string; title: string; for: string; what: string; needsDates: boolean; excel?: boolean };

// Grouped by what the report is used for, so the right file is easy to find at filing time.
const GROUPS: { heading: string; blurb: string; reports: Report[] }[] = [
  {
    heading: "GSTR-1 / 3B workbook",
    blurb: "One Excel file in your accountant's template, for the dates chosen above.",
    reports: [
      { type: "gstr-workbook", title: "GSTR-1 & 3B workbook (Excel)", for: "GSTR-1 / GSTR-3B filing", what: "Your GSTR-1 / 3B template: Sale (customer sales, one row per invoice per GST rate, with B2B/B2C, tax split and place of supply), Seller Commission (the commission invoiced to sellers, with GST), Purchase (headers for your purchase entries) and Working (the GST liability sheet, with live formulas: B2B, B2C, commission to sellers, credit notes, ITC, net liability and GST payable). ITC, cash-ledger and interest lines are left at zero for your CA to fill in.", needsDates: true, excel: true },
    ],
  },
  {
    heading: "GST returns",
    blurb: "Sales of sellers through the marketplace, taken from the same invoices buyers receive.",
    reports: [
      { type: "sales-register", title: "Sales register", for: "GSTR-1 style / GSTR-8 support", what: "One row per invoice per GST rate: invoice no, date, seller and buyer GSTIN, place of supply, taxable value, CGST / SGST / IGST. Includes orders cancelled later (marked in the status column).", needsDates: true },
      { type: "gst-summary", title: "GST summary", for: "GSTR-3B / reconciliation", what: "Month × GST rate × intra/inter-state totals of taxable value and tax, net of cancelled orders, with a grand total.", needsDates: true },
      { type: "seller-supplies", title: "Seller-wise supplies", for: "GST TCS (GSTR-8) and TDS base", what: "Per seller per month: intra- and inter-state taxable value, cancelled/returned value, net taxable supplies and net invoice value. Apply the current TCS / TDS rate to these.", needsDates: true },
      { type: "credit-notes", title: "Credit notes", for: "GSTR-1 credit notes", what: "Paid orders that were cancelled in the period, with the original invoice, tax reversed and refund details.", needsDates: true },
    ],
  },
  {
    heading: "Your own income & payouts",
    blurb: "What Yukizi earns from sellers, and what it pays out.",
    reports: [
      { type: "platform-fees", title: "Platform fees (commission & fixed fee)", for: "Your output GST", what: "Commission and fixed fee charged to sellers per order, with GST on each and the commission invoice number where one was issued.", needsDates: true },
      { type: "seller-payouts", title: "Seller payouts", for: "Accounts / TDS", what: "Each settlement: gross, commission, fees, withholding tax, net payout, payout status, date and bank reference, with seller GSTIN and PAN.", needsDates: true },
    ],
  },
  {
    heading: "Accounts",
    blurb: "For your bookkeeping and CA.",
    reports: [
      { type: "receipts", title: "Customer receipts", for: "Bank / gateway reconciliation", what: "Every payment recorded against an order: date, method, amount, reference and verification status.", needsDates: true },
      { type: "parties", title: "Sellers & GST-registered buyers", for: "Party master", what: "All sellers and every buyer with a GSTIN: name, GSTIN, PAN, address and account status. Not date-based.", needsDates: false },
    ],
  },
];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function presets() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const fyStart = m >= 3 ? y : y - 1;
  const lastMonthEnd = new Date(y, m, 0);
  return [
    { label: "This month", from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)) },
    { label: "Last month", from: ymd(new Date(lastMonthEnd.getFullYear(), lastMonthEnd.getMonth(), 1)), to: ymd(lastMonthEnd) },
    { label: `FY ${fyStart}-${String((fyStart + 1) % 100).padStart(2, "0")}`, from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` },
    { label: `FY ${fyStart - 1}-${String(fyStart % 100).padStart(2, "0")}`, from: `${fyStart - 1}-04-01`, to: `${fyStart}-03-31` },
  ];
}

export default function TaxPage() {
  const ps = presets();
  const [from, setFrom] = useState(ps[1].from);
  const [to, setTo] = useState(ps[1].to);
  const [busy, setBusy] = useState<string | null>(null);

  const invalid = !from || !to || from > to;

  const download = async (r: Report) => {
    setBusy(r.type);
    try {
      const res = await downloadTaxReport(r.type, r.needsDates ? from : undefined, r.needsDates ? to : undefined);
      toast.success(res.rows === 0 ? `${r.title}: no rows in this period (empty file downloaded)` : `${r.title}: ${res.rows} rows downloaded`);
    } catch (e: any) {
      toast.error(e?.message || "Download failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-8">
        <div>
          <h1 className="font-semibold text-2xl text-foreground">Tax &amp; GST</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Download Excel and CSV files for GST filing, TCS/TDS and your accountant. Dates are Indian calendar days (IST).</p>
        </div>

        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs font-medium text-muted-foreground">From
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-xl border border-border bg-transparent px-3 py-2 text-sm text-foreground" />
            </label>
            <label className="text-xs font-medium text-muted-foreground">To
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-xl border border-border bg-transparent px-3 py-2 text-sm text-foreground" />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ps.map((p) => (
                <button key={p.label} type="button" onClick={() => { setFrom(p.from); setTo(p.to); }}
                  className={cn("px-3 py-2 rounded-xl text-xs font-medium border transition-all", from === p.from && to === p.to ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-accent/60")}>{p.label}</button>
              ))}
            </div>
          </div>
          {invalid && <p className="text-xs text-red-500">Choose a start date that is on or before the end date.</p>}
          <p className="text-xs text-muted-foreground">Test orders are always excluded. Ranges are limited to 20,000 orders — export one month at a time if you hit the limit.</p>
        </div>

        {GROUPS.map((g) => (
          <section key={g.heading} className="space-y-3">
            <div>
              <h2 className="font-semibold text-lg text-foreground">{g.heading}</h2>
              <p className="text-xs text-muted-foreground">{g.blurb}</p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {g.reports.map((r) => {
                const disabled = busy !== null || (r.needsDates && invalid);
                return (
                  <div key={r.type} className="glass-card rounded-2xl p-4 flex flex-col gap-3">
                    <div className="flex items-start gap-3">
                      <FileText className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <h3 className="font-semibold text-foreground">{r.title}</h3>
                        <p className="text-xs text-primary/80 font-medium">{r.for}</p>
                      </div>
                    </div>
                    <p className="text-sm text-muted-foreground flex-1">{r.what}</p>
                    <button type="button" disabled={disabled} onClick={() => void download(r)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/20 disabled:opacity-50 disabled:cursor-not-allowed">
                      {busy === r.type ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      {busy === r.type ? "Preparing…" : r.excel ? "Download Excel" : "Download CSV"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <p className="text-xs text-muted-foreground">
          These reports are working papers built from your order and settlement records. Rates for TCS, TDS and reverse-charge
          positions change — confirm them, and the filing format, with your CA before you file. HSN codes and withholding tax
          are not recorded in the system today, so the HSN column in the Excel workbook is left blank.
        </p>
      </div>
    </AdminLayout>
  );
}
