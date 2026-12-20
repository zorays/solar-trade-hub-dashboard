import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import api from "../../services/api";

type Claim = {
  _id: string;
  supplier: { _id: string; supplierId?: string; companyName?: string } | null;
  claimant: { _id: string; name?: string; email?: string; isVerified?: boolean } | null;
  message: string;
  claimantEmail: string;
  status: "pending" | "under_review" | "rejected" | "approved";
  createdAt: string;
};
type ClaimsResponse = {
  success: boolean;
  data: Claim[];
  pagination: { page: number; limit: number; total: number };
};

export default function SupplierClaimRequests() {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<Claim["status"]>("pending");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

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
      <div className="overflow-x-auto rounded-xl border bg-white dark:bg-gray-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-100">
            <tr>
              <th className="p-3">Supplier listing</th>
              <th className="p-3">Claimant</th>
              <th className="p-3">Ownership explanation</th>
              <th className="p-3">Requested</th>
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
              </tr>
            ))}
            {!loading && !claims.length && (
              <tr><td className="p-5 text-center text-gray-500" colSpan={4}>No claims in this status.</td></tr>
            )}
            {loading && <tr><td className="p-5" colSpan={4}>Loading claims…</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button disabled={page === 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</button>
        <span>Page {page}</span>
        <button disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
      </div>
    </main>
  );
}
