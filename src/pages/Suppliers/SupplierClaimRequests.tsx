import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";

type Claim = {
  _id: string;
  supplier: { _id: string; supplierId?: string; companyName?: string } | null;
  claimant: { _id: string; name?: string; email?: string; isVerified?: boolean } | null;
  message: string;
  claimantEmail: string;
  status: "pending" | "under_review" | "rejected" | "approved";
  createdAt: string;
};
type CompanyExpansionRequest = {
  id: string;
  ownerId: string;
  owner: {name?: string;email?: string;isVerified?: boolean} | null;
  companyName: string;
  companyType: "legal_entity" | "brand_division";
  contactPerson: string;
  website: string;
  brands: string[];
  status: "upgrade_required" | "pending_review";
  createdAt: string;
};
type ExpansionResponse = {
  success: boolean;
  data: CompanyExpansionRequest[];
  pagination: {page:number;limit:number;total:number};
};
type ClaimsResponse = {
  success: boolean;
  data: Claim[];
  pagination: { page: number; limit: number; total: number };
};

export default function SupplierClaimRequests() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === "super_admin";
  const [claims, setClaims] = useState<Claim[]>([]);
  const [selected, setSelected] = useState<Claim | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [evidenceConfirmed, setEvidenceConfirmed] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approvalError, setApprovalError] = useState("");
  const [approvalSuccess, setApprovalSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<Claim["status"]>("pending");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [expansions, setExpansions] = useState<CompanyExpansionRequest[]>([]);
  const [expansionError, setExpansionError] = useState("");
  const [expansionLoading, setExpansionLoading] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get<ClaimsResponse>("/supplier-invitations/claim-requests", {
        params: { page, limit: 25, status },
      });
      setClaims(response.data.data);
      setTotal(response.data.pagination.total);
      setError("");
    } catch {
      setError("Could not retrieve ownership claims. Verify backend deployment and suppliers.manage permissions.");
    } finally {
      setLoading(false);
    }
  }, [page, status]);
  useEffect(() => { void load(); }, [load]);
  const loadExpansions = useCallback(async () => {
    try {
      setExpansionLoading(true);
      const response = await api.get<ExpansionResponse>(
        "/supplier-invitations/company-expansion-requests",
        {params:{limit:50}}
      );
      setExpansions(response.data.data);
      setExpansionError("");
    } catch {
      setExpansionError("Unable to load additional company requests.");
    } finally {
      setExpansionLoading(false);
    }
  }, []);
  useEffect(() => { void loadExpansions(); }, [loadExpansions]);

  const approveSelected = async () => {
    if (!isSuperAdmin || !selected || approving ||
        !selected.supplier?._id ||
        selected.supplier?.supplierId?.startsWith("dir-") ||
        selected.status !== "pending" ||
        companyName.trim() !== (selected.supplier?.companyName || "").trim() ||
        reviewNote.trim().length < 20 || reviewNote.trim().length > 1500 ||
        !evidenceConfirmed) return;

    try {
      setApproving(true);
      setApprovalError("");
      setApprovalSuccess("");
      await api.post(
        `/supplier-invitations/claim-requests/${encodeURIComponent(selected._id)}/approve`,
        {
          confirmation: "APPROVE AND LINK SUPPLIER",
          companyName: companyName.trim(),
          reviewNote: reviewNote.trim(),
        }
      );
      setSelected(null);
      setCompanyName("");
      setReviewNote("");
      setEvidenceConfirmed(false);
      setApprovalSuccess("Claim approved and supplier account linked. Check the Approved filter and the supplier's owner details.");
      await load();
    } catch (error) {
      const response = (error as {
        response?: { data?: { code?: string; message?: string } }
      }).response;
      setApprovalError(
        "Approval outcome could not be confirmed. Refresh the claim queue before retrying. " +
        (response?.data?.message ||
          response?.data?.code ||
          "Review the claim and verify that the customer and supplier are still eligible.")
      );
    } finally {
      setApproving(false);
    }
  };

  return (
    <main className="space-y-5 p-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Supplier listing ownership claims</h1>
      <p className="max-w-4xl text-sm text-gray-600 dark:text-gray-300">
        These are requests to claim previously unowned supplier directory entries.
        A submitted request does not verify the business, transfer ownership,
        unlock supplier bids, or approve a seller account. Independently confirm
        the claimant's authority before any subsequent admin action.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="claim-filter" className="text-sm">Status</label>
        <select id="claim-filter" className="rounded border p-2" value={status}
          onChange={(e) => { setStatus(e.target.value as Claim["status"]); setPage(1); }}>
          <option value="pending">Pending</option>
          <option value="under_review">Under review</option>
          <option value="rejected">Rejected</option>
          <option value="approved">Approved</option>
        </select>
        <button type="button" onClick={() => void load()} className="rounded bg-violet-700 px-3 py-2 text-sm text-white">
          Refresh
        </button>
        <span className="text-sm text-gray-500">{total} matching claims</span>
      </div>
      {error && <p role="alert" className="rounded border border-red-200 p-3 text-red-700">{error}</p>}
      {approvalSuccess && <p role="status" className="rounded border border-green-200 p-3 text-green-800">{approvalSuccess}</p>}
      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-gray-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-100">
            <tr>
              <th className="p-3">Supplier listing</th>
              <th className="p-3">Claimant</th>
              <th className="p-3">Ownership explanation</th>
              <th className="p-3">Requested</th>
              {isSuperAdmin && <th className="p-3">Review</th>}
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr className="border-t" key={claim._id}>
                <td className="p-3">
                  {String(claim.supplier?.supplierId || "").startsWith("dir-") ? (
                    <a className="font-semibold text-violet-700 underline"
                      href={`https://solartradehub.co/suppliers/${encodeURIComponent(claim.supplier?.supplierId || "")}`}
                      target="_blank" rel="noopener noreferrer">
                      {claim.supplier?.companyName || "Directory candidate"}
                    </a>
                  ) : (
                    <Link className="font-semibold text-violet-700 underline"
                      to={`/suppliers/${encodeURIComponent(claim.supplier?.supplierId || claim.supplier?._id || "")}`}>
                      {claim.supplier?.companyName || "Unknown listing"}
                    </Link>
                  )}
                </td>
                <td className="p-3">
                  <p>{claim.claimant?.name || "Account holder"}</p>
                  <p className="text-gray-500">{claim.claimantEmail}</p>
                  <p className="text-xs">{claim.claimant?.isVerified ? "Verified account email" : "Check account verification"}</p>
                </td>
                <td className="max-w-lg whitespace-pre-wrap break-words p-3">{claim.message}</td>
                <td className="p-3">{new Date(claim.createdAt).toLocaleString()}</td>
                {isSuperAdmin && (
                  <td className="p-3">
                    {claim.status === "pending" &&
                     claim.supplier?._id &&
                     !claim.supplier?.supplierId?.startsWith("dir-") && (
                      <button
                        type="button"
                        className="rounded border border-violet-300 px-3 py-2 font-semibold text-violet-700 hover:bg-violet-50"
                        onClick={() => {
                          setSelected(claim);
                          setCompanyName("");
                          setReviewNote("");
                          setEvidenceConfirmed(false);
                          setApprovalError("");
                          setApprovalSuccess("");
                        }}>
                        Review ownership
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
            {!loading && !claims.length && (
              <tr><td className="p-5 text-center text-gray-500" colSpan={isSuperAdmin ? 5 : 4}>No claims in this status.</td></tr>
            )}
            {loading && <tr><td className="p-5" colSpan={isSuperAdmin ? 5 : 4}>Loading claims…</td></tr>}
          </tbody>
        </table>
      </div>
      {isSuperAdmin && selected && (
        <section className="space-y-4 rounded-xl border border-violet-200 bg-white p-5 shadow-sm dark:bg-gray-900">
          <h2 className="text-lg font-bold">Verify evidence before assigning ownership</h2>
          <p className="text-sm">
            Claim by <strong>{selected.claimantEmail}</strong> for{" "}
            <strong>{selected.supplier?.companyName}</strong>.
            This operation links the customer account to the company.
            It does not alter supplier verification or administrative status.
            Existing marketplace permissions may depend on those statuses.
          </p>
          <p className="text-sm font-semibold text-red-700">
            Only approve after independently establishing the applicant's legal authority.
            A verified email address alone is not proof of ownership.
          </p>
          <label className="block space-y-1 text-sm font-medium">
            <span>Re-enter the exact company name to confirm the record</span>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              autoComplete="off"
              className="w-full rounded border p-2 dark:bg-gray-800"
              placeholder={selected.supplier?.companyName || ""}
            />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Evidence reviewed (20–1,500 characters; no passwords or sensitive documents)</span>
            <textarea
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              minLength={20}
              maxLength={1500}
              rows={3}
              className="w-full rounded border p-2 dark:bg-gray-800"
              placeholder="Document the verification evidence and how authority was established."
            />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={evidenceConfirmed}
              onChange={(e) => setEvidenceConfirmed(e.target.checked)} />
            <span>I independently checked this person's authority to represent this exact business.</span>
          </label>
          {approvalError && <p role="alert" className="text-sm text-red-700">{approvalError}</p>}
          <div className="flex gap-3">
            <button type="button"
              disabled={approving || !evidenceConfirmed ||
                companyName.trim() !== selected.supplier?.companyName?.trim() ||
                reviewNote.trim().length < 20 ||
                reviewNote.trim().length > 1500}
              onClick={() => void approveSelected()}
              className="rounded bg-violet-700 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40">
              {approving ? "Checking and linking…" : "Approve claim and link account"}
            </button>
            <button type="button" disabled={approving}
              onClick={() => setSelected(null)}
              className="rounded border px-4 py-2">Cancel</button>
          </div>
        </section>
      )}
      <div className="flex items-center gap-3">
        <button disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
        <span>Page {page}</span>
        <button disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
      <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5 dark:bg-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Additional company &amp; brand requests</h2>
            <p className="text-sm text-gray-500">
              Authenticated customers can request new company heads under one login.
              An upgrade request is not an active supplier listing. Before creating
              another supplier, confirm an eligible paid company slot and business authority.
            </p>
          </div>
          <button type="button" onClick={()=>void loadExpansions()}
            className="rounded bg-violet-700 px-4 py-2 text-sm text-white"
            disabled={expansionLoading}>
            {expansionLoading?"Refreshing…":"Refresh"}
          </button>
        </div>
        {expansionError && <p role="alert" className="text-red-700">{expansionError}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b">
              <th className="p-3">Company / brand</th>
              <th className="p-3">Customer account</th>
              <th className="p-3">Contact</th>
              <th className="p-3">Stage</th>
              <th className="p-3">Requested</th>
            </tr></thead>
            <tbody>
              {expansions.map(item=>(
                <tr key={item.id} className="border-b">
                  <td className="p-3"><strong>{item.companyName}</strong>
                    <p className="text-xs text-gray-500">
                      {item.companyType==="brand_division"?"Brand division":"Separate legal entity"}
                    </p>
                    {item.brands.length>0 && <p className="text-xs text-gray-500">
                      {item.brands.join(", ")}
                    </p>}
                  </td>
                  <td className="p-3">{item.owner?.name || "Customer"}
                    <p className="text-xs text-gray-500">{item.owner?.email || "—"}</p>
                  </td>
                  <td className="p-3">{item.contactPerson}
                    {item.website && <p className="text-xs text-gray-500">{item.website}</p>}
                  </td>
                  <td className="p-3 font-semibold text-orange-700">
                    {item.status==="upgrade_required"?"Paid company slot required":"Pending manual business review"}
                  </td>
                  <td className="p-3">{new Date(item.createdAt).toLocaleString()}</td>
                </tr>
              ))}
              {!expansionLoading && expansions.length===0 &&
                <tr><td colSpan={5} className="p-5 text-center text-gray-500">No additional company requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500">
          Showing up to 50 latest requests. This queue is read-only: subscription and new company
          activation remain separate reviewed operations.
        </p>
      </section>
    </main>
  );
}
