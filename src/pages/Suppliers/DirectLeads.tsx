import { useEffect, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import api from "../../services/api";

type Choice = { key: string; label: string; category: string; brand: string };
type Overview = {
  canManageGrants?: boolean;
  review?: { _id: string; sourceRow: number; reviewReason: string; sourcePhone?: string; productSnapshot: { name: string } }[];
  rows: { id: string; name: string; remaining: number; nameHint?: string; source: string }[];
  grants: { _id: string; label: string; supplier?: { companyName: string; supplierId: string } }[];
};
const field = "block w-full rounded-lg border border-gray-300 bg-transparent p-3 mt-1";
const sources = ["WhatsApp", "Phone", "Facebook", "Instagram", "Email", "Website", "Walk-in", "Other"];

export default function DirectLeads() {
  const [catalogue, setCatalogue] = useState<Choice[]>([]);
  const [overview, setOverview] = useState<Overview>({ rows: [], grants: [] });
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<Choice>();
  const [grantMode, setGrant] = useState(false);
  const grant = overview.canManageGrants === true && grantMode;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function refresh() {
    const response = await api.get<{ data: Overview }>("/leads/manage");
    setOverview(response.data.data);
  }
  useEffect(() => {
    void refresh().catch(() => setMessage("Could not load active leads. Reload to retry."));
    void api.get<{ data: Choice[] }>("/leads/catalogue")
      .then(result => setCatalogue(result.data.data))
      .catch(() => setMessage("Catalogue unavailable. Reload to retry."));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!match || busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setMessage("");
    try {
      await api.post("/leads/manage", {
        key: match.key,
        ...(grant ? { action: "grant", supplierId: values.get("supplierId") } : {
          action: "publish", quantity: Number(values.get("quantity")), source: values.get("source"),
          name: values.get("name"), phone: values.get("phone"), address: values.get("address"), consent: values.has("consent"),
        }),
      });
      form.reset();
      setMatch(undefined);
      setQuery("");
      setMessage(grant ? "Access granted for the current paid subscription." : "Published to Up for Grabs.");
      await refresh().catch(() => setMessage("Saved. Reload to update the list."));
    } catch (err) {
      setMessage((isAxiosError(err) && err.response?.data?.message) || "Could not save. Check the details.");
    } finally { setBusy(false); }
  }

  const terms = query.trim().toLowerCase().split(/\s+/);
  const results = catalogue.filter(item => terms.every(term =>
    [item.label, item.category, item.brand].join(" ").toLowerCase().includes(term))).slice(0, 12);

  return <main className="mx-auto max-w-4xl space-y-6 text-gray-800 dark:text-white">
    <h1 className="text-2xl font-semibold">Direct Leads</h1>
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-gray-200 p-5">
      {overview.canManageGrants && <button type="button" disabled={busy} className="float-right text-sm underline"
        onClick={() => { setGrant(!grant); setMessage(""); setQuery(""); setMatch(undefined); }}>
        {grant ? "Enter a lead" : "Manage supplier access"}
      </button>}
      <h2 className="text-lg font-semibold">{grant ? "Grant supplier access" : "Add direct lead"}</h2>
      <label className="block">Product, brand or category
        <input className={field} required value={query} placeholder="Search name, SKU, brand or segment"
          onChange={event => { setQuery(event.target.value); setMatch(undefined); }} />
      </label>
      {!match && query.trim() && <div className="max-h-60 overflow-auto">
        {results.map(item => <button key={item.key} type="button" className="block w-full border-b p-2 text-left hover:text-orange-600"
          onClick={() => { setMatch(item); setQuery(item.label); }}>{item.label}</button>)}
        {!results.length && <p>No matches found.</p>}
      </div>}
      {grant ? <label className="block">Verified supplier ID
        <input name="supplierId" placeholder="STH-S-0001" required className={field} />
        Access ends with this paid subscription. Select a brand for all its products or a narrower match for limited access.
      </label> : <>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>Source<select name="source" className={field}>{sources.map(s => <option key={s}>{s}</option>)}</select></label>
          <label>Quantity<input name="quantity" className={field} type="number" required min={1} max={100000} defaultValue={1} /></label>
          <label>Buyer name (optional)<input name="name" className={field} maxLength={120} placeholder="Only a short preview is public" /></label>
          <label>Client phone<input name="phone" className={field} type="tel" required placeholder="03XX XXXXXXX" /></label>
          <label>Address (optional)<input name="address" className={field} maxLength={400} /></label>
        </div>
        <label className="block"><input type="checkbox" required name="consent" /> The customer agreed to share contact details with multiple eligible suppliers.</label>
      </>}
      <button type="submit" className="rounded-lg bg-violet-700 px-5 py-3 text-white disabled:opacity-50" disabled={!match || busy}>
        {busy ? "Saving…" : grant ? "Grant access" : "Publish to Up for Grabs"}
      </button>
      <p role="status">{message}</p>
    </form>
    {!grant && !!overview.review?.length && <details className="rounded-xl border p-4">
      <summary className="cursor-pointer font-semibold">Needs review ({overview.review.length})</summary>
      {overview.review.map(item => <form key={item._id} className="space-y-2 border-b py-4" onSubmit={async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setBusy(true);
        try {
          await api.post("/leads/review/" + item._id + "/publish", {
            phone: data.get("phone"), confirmed: data.has("confirmed"),
          });
          await refresh();
          setMessage("Row " + item.sourceRow + " published.");
        } catch { setMessage("Check the phone number and reload to confirm the row status."); }
        finally { setBusy(false); }
      }}>
        <p>Row {item.sourceRow} · {item.productSnapshot.name} · {item.reviewReason}</p>
        <label>Verified phone<input className={field} type="tel" name="phone" required defaultValue={item.sourcePhone} /></label>
        <label className="block"><input type="checkbox" name="confirmed" required /> I verified the contact, current interest and permission to share with multiple suppliers.</label>
        <button disabled={busy} className="rounded-lg bg-violet-700 px-4 py-2 text-white">Publish verified row</button>
      </form>)}
    </details>}
    {grant ? <section><h2 className="font-semibold">Assigned scopes</h2>
      {overview.grants.map(g => <div key={g._id} className="flex justify-between gap-3 border-b py-3">
        <span>{g.supplier?.supplierId} {g.supplier?.companyName} · {g.label}</span>
        <button className="text-red-600" onClick={async () => {
          if (!window.confirm("Revoke this supplier’s access to this scope?")) return;
          try { await api.delete("/leads/grants/" + g._id); await refresh(); setMessage("Grant removed."); }
          catch { setMessage("Check access and refresh the list."); }
        }}>Revoke</button>
      </div>)}
    </section> : <section><h2 className="font-semibold">Open requests ({overview.rows.length})</h2>
      {overview.rows.map(row => <div key={row.id} className="flex flex-wrap justify-between gap-2 border-b py-3">
        <span>{row.name} · {row.source} · {row.nameHint ? row.nameHint + "••••" : "Name not provided"}</span>
        <span>Quantity up for grabs: {row.remaining}</span>
      </div>)}
    </section>}
  </main>;
}
