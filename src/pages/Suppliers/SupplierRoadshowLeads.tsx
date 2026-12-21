import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";

type Lead = {
  _id: string;
  sourceSheet: string;
  sourceRow: number;
  companyName: string;
  contactPerson: string;
  phone: string | null;
  email: string | null;
  reviewStatus: "ready_for_match" | "needs_human_review";
  transcriptionQuality: "high" | "review";
  photoName?: string;
};
type LeadResponse = {
  success: boolean;
  data: Lead[];
  pagination: { page: number; limit: number; total: number };
};
type SummaryResponse = {
  success: boolean;
  event: string;
  total: number;
  ready: number;
  needsReview: number;
  newCandidates: number;
  matchDecisions: Record<string, number>;
};

const PHONE_FORMAT = /^03[0-9]{9}$/;
const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SupplierRoadshowLeads() {
  const [rows, setRows] = useState<Lead[]>([]);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [leads, overview] = await Promise.all([
        api.get<LeadResponse>("/supplier-invitations/roadshow-leads", {
          params: { page, limit: 25, status },
        }),
        api.get<SummaryResponse>("/supplier-invitations/roadshow-summary"),
      ]);
      setRows(leads.data.data || []);
      setTotal(leads.data.pagination.total || 0);
      setSummary(overview.data);
      setError("");
    } catch {
      setError("Unable to retrieve the secure event roster. Confirm backend deployment and Suppliers Manage permissions.");
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => { void load(); }, [load]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      let all: Lead[] = [];
      let currentPage = 1;
      let expected = 1;
      do {
        const response = await api.get<LeadResponse>("/supplier-invitations/roadshow-leads", {
          params: { page: currentPage, limit: 100, status },
        });
        all = all.concat(response.data.data || []);
        expected = response.data.pagination.total || 0;
        currentPage += 1;
      } while (all.length < expected && currentPage <= 100);

      // Neutralize spreadsheet formula injection and preserve leading-zero phones.
      const cell = (value: unknown): string => {
        let text = String(value ?? "");
        if (/^[=+@-]/.test(text.trimStart()) || /^0[0-9]{10}$/.test(text)) {
          text = "'" + text;
        }
        return '"' + text.replace(/"/g, '""') + '"';
      };
      const columns = ["Sheet", "Row", "Company", "Contact Person",
        "Phone", "Email", "Transcription", "Photo Source"];
      const csv = [
        columns.map(cell).join(","),
        ...all.map((row) => [
          row.sourceSheet, row.sourceRow, row.companyName, row.contactPerson,
          row.phone, row.email, row.reviewStatus, row.photoName,
        ].map(cell).join(",")),
      ].join("\r\n");
      const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8;",
      }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `solis-roadshow-contacts-${status}.csv`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      setError("Unable to export contacts. Ensure your administrator session is active.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <main className="space-y-5 p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Solis Storage Connect — Lahore 2026
        </h1>
        <p className="mt-1 max-w-4xl text-sm text-gray-600 dark:text-gray-300">
          Consented event-attendee contact directory from nine photographed sheets.
          These are leads, not identity-verified suppliers. Records with ambiguous
          handwriting are flagged for manual correction rather than guessed.
        </p>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["Transcribed attendees", summary.total],
            ["Clear company & phone", summary.ready],
            ["Review handwriting", summary.needsReview],
            ["New claimable listings", summary.newCandidates],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900">
              <div className="text-xs font-medium text-gray-500">{label}</div>
              <div className="mt-1 text-2xl font-bold text-gray-900 dark:text-white">{value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="roadshow-status" className="text-sm font-semibold">Review filter</label>
        <select
          id="roadshow-status"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900"
        >
          <option value="all">All attendees</option>
          <option value="ready_for_match">Clear entries</option>
          <option value="needs_human_review">Needs handwriting review</option>
        </select>
        <button type="button" onClick={() => void load()}
          className="rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white">
          Refresh
        </button>
        <button type="button" disabled={exporting}
          onClick={() => void exportCsv()}
          className="rounded-lg border border-violet-300 px-4 py-2 text-sm font-semibold text-violet-700 disabled:opacity-40">
          {exporting ? "Preparing export…" : "Export contacts CSV"}
        </button>
        <span className="text-sm text-gray-500">{total} matching entries</span>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900">
        <table className="min-w-[820px] w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-700 dark:bg-gray-800 dark:text-gray-100">
            <tr>
              <th className="p-3">Sheet / row</th>
              <th className="p-3">Company</th>
              <th className="p-3">Contact person</th>
              <th className="p-3">Telephone</th>
              <th className="p-3">Email</th>
              <th className="p-3">Transcription</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((lead) => (
              <tr key={lead._id} className="border-t border-gray-100 align-top dark:border-gray-700">
                <td className="whitespace-nowrap p-3 font-semibold">{lead.sourceSheet} · {lead.sourceRow}</td>
                <td className="p-3">{lead.companyName || "Not recorded"}</td>
                <td className="p-3">{lead.contactPerson || "Not legible"}</td>
                <td className="whitespace-nowrap p-3">
                  {lead.phone && PHONE_FORMAT.test(lead.phone)
                    ? <a href={`tel:+92${lead.phone.slice(1)}`} className="text-violet-700 underline">{lead.phone}</a>
                    : "Needs review"}
                </td>
                <td className="max-w-[210px] break-all p-3">
                  {lead.email && EMAIL_FORMAT.test(lead.email)
                    ? <a href={`mailto:${lead.email}`} className="text-violet-700 underline">{lead.email}</a>
                    : "—"}
                </td>
                <td className="p-3">
                  <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${
                    lead.reviewStatus === "ready_for_match"
                      ? "bg-green-50 text-green-800"
                      : "bg-amber-50 text-amber-900"
                  }`}>
                    {lead.reviewStatus === "ready_for_match" ? "Clear" : "Review"}
                  </span>
                </td>
              </tr>
            ))}
            {loading && <tr><td colSpan={6} className="p-6 text-center">Loading contacts…</td></tr>}
            {!loading && rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No entries in this filter.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <button type="button" disabled={page <= 1} onClick={() => setPage(p => Math.max(1,p-1))}
          className="rounded border px-3 py-2 disabled:opacity-40">Previous</button>
        <span>Page {page}</span>
        <button type="button" disabled={page * 25 >= total} onClick={() => setPage(p => p+1)}
          className="rounded border px-3 py-2 disabled:opacity-40">Next</button>
      </div>

      <p className="max-w-4xl text-xs leading-relaxed text-gray-500">
        Source references are the original nine photographed event sheets.
        Telephone and email details remain permission-protected on this dashboard;
        only high-confidence, explicitly consented business contacts appear
        on the corresponding public supplier detail pages.
      </p>
    </main>
  );
}
