"use client";

import { useState } from "react";
import api from "../../services/api";

type Requirement = { item: string; quantity: number | null; unit: string; category: string; products?: unknown[] };
type ImportRow = {
  _id: string; title: string; organization: string; reference: string; sourceUrl: string;
  deadline: string | null; ocrStatus: string; reviewStatus: string; tenderId?: string;
  requirements: Requirement[];
};

export function PakistanTenderImports() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [health, setHealth] = useState<{ credentialsConfigured: boolean; enabled: boolean; autoPublish: boolean; latest?: { state: string; message?: string; stats?: { seen: number; published: number } } | null } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState("");
  const [draft, setDraft] = useState("");
  const [deadline, setDeadline] = useState("");
  const [verified, setVerified] = useState(false);

  async function load() {
    const [response, status] = await Promise.all([api.get("/tenders/imports/pakistantender"), api.get("/tenders/imports/pakistantender/health")]);
    setHealth(status.data.data);
    setRows(response.data.data.items);
    setAuthorized(response.data.data.publicationAuthorized);
  }
  async function show() {
    if (open) { setOpen(false); return; }
    setBusy(true); setMessage("");
    try { await load(); setOpen(true); }
    catch { setMessage("Import review is available to tender managers."); }
    finally { setBusy(false); }
  }
  async function run() {
    setBusy(true); setMessage("Import started. This may take several minutes.");
    try {
      await api.post("/tenders/imports/pakistantender/run", {}, { timeout: 3600000 });
      await load(); setMessage("Import completed. Review the staged notices.");
    } catch { setMessage("Import did not complete. Check backend configuration and worker logs."); }
    finally { setBusy(false); }
  }
  async function save(id: string) {
    setBusy(true); setMessage("");
    try {
      const requirements = JSON.parse(draft);
      await api.put("/tenders/imports/pakistantender/" + encodeURIComponent(id) + "/review", { requirements });
      await load(); setEditing(""); setMessage("BOQ review saved.");
    } catch { setMessage("Could not save. Check the BOQ JSON and reload if the notice changed."); }
    finally { setBusy(false); }
  }
  async function publish(id: string) {
    if (!verified || !deadline) return;
    setBusy(true); setMessage("");
    try {
      await api.post("/tenders/imports/pakistantender/" + encodeURIComponent(id) + "/publish", {
        verified: true, deadline: new Date(deadline + "+05:00").toISOString(),
      });
      await load(); setEditing(""); setVerified(false); setMessage("Tender published.");
    } catch { setMessage("Publication failed. Check rights, deadline and BOQ review."); }
    finally { setBusy(false); }
  }
  return <section className="rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/5" aria-label="PakistanTender imports">
    <button type="button" className="rounded-lg bg-orange-600 px-4 py-2 text-white" disabled={busy} onClick={show}>
      PakistanTender import review
    </button>
    {message && <p role="status">{message}</p>}
    {open && <div>
      <h2>PakistanTender import review</h2>
      <p>Review source notices, closing times and extracted requirements before publication.</p>
      {health && <div role="status">
        <p>Imports {health.enabled ? "enabled" : "disabled"} · Credentials {health.credentialsConfigured ? "configured" : "missing"} · Auto publication {health.autoPublish ? "enabled" : "disabled"}</p>
        <p>{health.latest?.message || "No recorded import run yet."}</p>
        {health.latest?.stats && <p>Seen {health.latest.stats.seen} · Published {health.latest.stats.published}</p>}
      </div>}
      <button type="button" disabled={busy} onClick={() => { void show(); }}>Close</button>
      <button type="button" disabled={busy} onClick={run}>Run import</button>
      {rows.map(row => <article key={row._id}>
        <h3>{row.title}</h3>
        <p>{row.organization} · {row.reference} · OCR {row.ocrStatus} · {row.reviewStatus}</p>
        {row.sourceUrl.startsWith("https://") && <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer">Source portal</a>}
        {row.tenderId && <p>Published tender {row.tenderId}</p>}
        {row.reviewStatus === "pending" && <button type="button" onClick={() => {
          setEditing(row._id); setDraft(JSON.stringify(row.requirements || [], null, 2));
          setDeadline("");
          setVerified(false);
        }}>Review BOQ</button>}
        {editing === row._id && <div>
          <label>BOQ requirements (JSON)
            <textarea rows={12} value={draft} onChange={e => setDraft(e.target.value)} />
          </label>
          <button type="button" disabled={busy} onClick={() => save(row._id)}>Save reviewed BOQ</button>
          <p><label>Closing time in Pakistan
            <input type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)} />
          </label></p>
          <label><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />
            I verified the source, deadline, BOQ and publication rights.
          </label>
          <button type="button" disabled={busy || !authorized || !verified || !deadline || row.ocrStatus !== "ready"}
            onClick={() => publish(row._id)}>Publish tender</button>
          {!authorized && <p>Publication is disabled until the server is authorized.</p>}
        </div>}
      </article>)}
    </div>}
  </section>;
}
