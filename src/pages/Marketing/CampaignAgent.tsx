import {useCallback,useEffect,useMemo,useState} from "react";
import {Link} from "react-router";
import {
  Activity,CheckCircle2,FileText,Mail,Pause,Play,
  RefreshCcw,Send,Settings2,ShieldCheck,ShieldAlert,
  UploadCloud,UsersRound,
} from "lucide-react";
import {
  getMarketingReadiness,getCampaigns,getCampaign,getRecipients,
  createCampaign,importCampaignContacts,previewCampaign,
  approveCampaign,startCampaign,pauseCampaign,dispatchOne,
  suppressMarketingContact,excludeCampaignRecipient,marketingError,
  type MarketingReadiness,type MarketingCampaign,type MarketingRecipient,
  type CampaignMetrics,type EmailPreview,type UploadResult,
  type CampaignKind,type CampaignAudience,
} from "../../services/marketing/campaignAgent.service";

const seed={
  name:"Solar Fraternity — Supplier Directory Invitation",
  kind:"supplier_invitation" as CampaignKind,
  audience:"matched_suppliers_only" as CampaignAudience,
  consentSource:"Solar fraternity business email permission declared by importer, December 2026",
  subject:"Check or claim your business listing on Solar Trade Hub",
  body:"",
};
const statusNames:Record<string,string>={
  draft:"Draft",approved:"Approved · stopped",sending:"Sending",
  paused:"Paused",completed:"Completed",queued:"Queued",
  accepted:"SMTP accepted",excluded:"Excluded",suppressed:"Suppressed",
  needs_review:"Delivery needs review",
};
const Tile=({label,value}:{label:string;value:string|number})=>(
  <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:bg-gray-900">
    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
    <strong className="mt-2 block text-2xl font-bold text-gray-900 dark:text-white">{value}</strong>
  </div>
);
const explanation=(campaign:MarketingCampaign|null)=>{
  if(!campaign)return "Create a campaign to begin.";
  switch(campaign.status){
    case "draft":return "Import permission-attested contacts, review the screening and email preview, then approve the campaign.";
    case "approved":return "Approved, but not sending. SMTP must be configured and the sender domain verified before launch.";
    case "sending":return "The opt-in backend worker sends one queued message per minute, subject to hourly/daily limits. SMTP accepted does not mean delivered.";
    case "paused":return "The campaign is paused. Pending messages are preserved, and ambiguous SMTP failures require separate review.";
    default:return "Dispatch completed. Review accepted, excluded and suppressed recipients.";
  }
};
export default function CampaignAgent(){
  const [readiness,setReadiness]=useState<MarketingReadiness|null>(null);
  const [campaigns,setCampaigns]=useState<MarketingCampaign[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [selected,setSelected]=useState<(MarketingCampaign & {metrics:CampaignMetrics})|null>(null);
  const [recipients,setRecipients]=useState<MarketingRecipient[]>([]);
  const [preview,setPreview]=useState<EmailPreview|null>(null);
  const [creation,setCreation]=useState(seed);
  const [file,setFile]=useState<File|null>(null);
  const [attested,setAttested]=useState(false);
  const [importResult,setImportResult]=useState<UploadResult|null>(null);
  const [suppressionEmail,setSuppressionEmail]=useState("");
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [recipientStatus,setRecipientStatus]=useState("");
  const [page,setPage]=useState(1);

  const refresh=useCallback(async()=>{
    const [r,c]=await Promise.all([
      getMarketingReadiness(),getCampaigns(),
    ]);
    setReadiness(r);setCampaigns(c);
  },[]);
  const refreshSelected=useCallback(async(id:string,p=1,status="")=>{
    if(!id)return;
    const [c,rows]=await Promise.all([
      getCampaign(id),getRecipients(id,p,status),
    ]);
    setSelected(c);setRecipients(rows.rows);
    setPage(rows.pagination.page);
  },[]);
  useEffect(()=>{
    void refresh().catch(e=>setError(marketingError(e)));
  },[refresh]);
  useEffect(()=>{
    setPreview(null);
    if(selectedId)void refreshSelected(selectedId,1,"").catch(e=>setError(marketingError(e)));
    else setSelected(null);
  },[selectedId,refreshSelected]);
  const campaign=useMemo(()=>selected||campaigns.find(c=>c.id===selectedId)||null,[selected,campaigns,selectedId]);
  const metrics=selected?.metrics||campaign?.metrics||{
    total:0,statuses:{},reasons:[],
  };
  const run=async(key:string,task:()=>Promise<unknown>,message:string)=>{
    if(busy)return;
    setBusy(key);setError("");setSuccess("");
    try{
      await task();
      setSuccess(message);
      await refresh();
      if(selectedId)await refreshSelected(selectedId,page,recipientStatus);
    }catch(e){setError(marketingError(e));}
    finally{setBusy("");}
  };
  const handleCreate=async()=>{
    if(!creation.name.trim()||!creation.consentSource.trim()){
      setError("Specify a campaign name and the exact source of marketing permission.");
      return;
    }
    await run("create",async()=>{
      const c=await createCampaign(creation);
      setSelectedId(c.id);setSelected(null);
    },"New draft campaign created. Add the permitted contact list before approval.");
  };
  const handleImport=async()=>{
    if(!file||!selectedId||!attested){
      setError("Select a TXT/CSV list and confirm prior permission to send marketing messages.");
      return;
    }
    if(file.size>1024*1024){setError("Maximum file size is 1 MB.");return;}
    const text=await file.text();
    await run("import",async()=>{
      const result=await importCampaignContacts(selectedId,{
        text,source:campaign?.consentSource||creation.consentSource,
        confirmation:"I CONFIRM PRIOR MARKETING PERMISSION",
      });
      setImportResult(result);setFile(null);setAttested(false);
    },"Import screened. See the accepted queue and exclusions below.");
  };
  const handlePreview=async()=>{
    await run("preview",async()=>{setPreview(await previewCampaign(selectedId));},
      "Preview retrieved. Review the matching company and claim/register wording.");
  };
  const handleApprove=async()=>{
    if(!window.confirm("Approve this screened recipient queue? Approval does not send emails."))return;
    await run("approve",()=>approveCampaign(selectedId),"Campaign approved; dispatch still disabled.");
  };
  const handleStart=async()=>{
    if(!window.confirm(
      "Enable live sending for this campaign from sales@solartradehub.co? "+
      "Eligible contacts will be sent automatically while the backend worker is enabled."
    ))return;
    await run("start",()=>startCampaign(selectedId),
      "Live campaign enabled. The backend worker processes its approved queue.");
  };
  const handlePause=async()=>{
    await run("pause",()=>pauseCampaign(selectedId),"Campaign paused. No new recipients will be dispatched.");
  };
  const handleDispatchOne=async()=>{
    if(!window.confirm("Attempt one LIVE email now? SMTP acceptance may not equal delivery."))return;
    await run("dispatch",async()=>{
      const result=await dispatchOne(selectedId);
      if(result.status==="needs_review"||result.status==="blocked")
        throw new Error(result.reason||"SMTP error requires review.");
    },"One recipient processed; check status before continuing.");
  };
  const handleExclude=async(email:string)=>{
    if(!window.confirm("Exclude "+email+" from this campaign? This does not unsubscribe the address from other lists."))return;
    await run("exclude",()=>excludeCampaignRecipient(selectedId,email),
      "Recipient excluded from the selected campaign.");
  };
  const handleSuppress=async()=>{
    if(!suppressionEmail.trim())return;
    await run("suppress",async()=>{
      await suppressMarketingContact(suppressionEmail.trim());
      setSuppressionEmail("");
    },"Address added to the marketing suppression list.");
  };
  return (
    <main className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-bold uppercase tracking-wider text-violet-700">Solar Trade Hub Administration</p>
          <h1 className="mt-2 text-3xl font-bold text-gray-900 dark:text-white">Email Campaign Agent</h1>
          <p className="mt-2 max-w-3xl text-gray-600 dark:text-gray-400">
            Import permitted solar-industry contacts, match them to existing supplier records,
            invite listing claims or new registrations, and send future newsletters.
            Review, approval, suppression and delivery auditing remain under administrator control.
          </p>
        </div>
        <button onClick={()=>void refresh().catch(e=>setError(marketingError(e)))}
          className="flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-4 py-3 font-semibold text-violet-700"
          type="button"><RefreshCcw size={17}/> Refresh</button>
      </header>

      {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</div>}
      {success&&<div role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">{success}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Campaigns" value={campaigns.length}/>
        <Tile label="Previously sent supplier invites" value={readiness?.previouslySent??"—"}/>
        <Tile label="Marketing suppressions" value={readiness?.suppressed??"—"}/>
        <Tile label="Dispatch capacity" value={readiness?readiness.limits.hourly+" / hour":"—"}/>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex gap-3">
            <ShieldCheck className={readiness?.ready?"text-green-600":"text-orange-500"} size={25}/>
            <div>
              <h2 className="text-xl font-bold">SMTP &amp; sender readiness</h2>
              <p className="mt-1 text-sm text-gray-600">
                Sending identity must be <strong>sales@solartradehub.co</strong>.
                Campaigns use the existing encrypted SMTP Settings, not a password embedded in the campaign.
              </p>
            </div>
          </div>
          <Link className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 font-semibold text-white"
            to="/settings/email"><Settings2 size={16}/>Configure SMTP</Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <span className="rounded-lg bg-slate-100 px-3 py-2">Saved From: {readiness?.smtp.fromEmail||"Not configured"}</span>
          <span className="rounded-lg bg-slate-100 px-3 py-2">Host: {readiness?.smtp.host||"Not configured"}</span>
          <span className="rounded-lg bg-slate-100 px-3 py-2">Port: {readiness?.smtp.port||"—"}</span>
          <span className="rounded-lg bg-slate-100 px-3 py-2">Encryption: {readiness?.smtp.encryption||"—"}</span>
          <span className="rounded-lg bg-slate-100 px-3 py-2">Password stored: {readiness?.smtp.passwordConfigured?"Yes (encrypted)":"No"}</span>
        </div>
        {readiness?.ready ? (
          <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-green-700">
            <CheckCircle2 size={18}/>Backend sender gates pass. Send a test email before launching.
          </p>
        ) : (
          <div className="mt-4 rounded-lg border border-orange-200 bg-orange-50 p-4">
            <p className="flex items-center gap-2 font-semibold text-orange-800">
              <ShieldAlert size={18}/>Live sending is blocked
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-orange-900">
              {(readiness?.reasons||["Could not retrieve server readiness."]).map(x=><li key={x}>{x}</li>)}
            </ul>
          </div>
        )}
        <p className="mt-3 text-sm text-red-700">
          Security: rotate any SMTP password visible in screenshots or shared documents before sending.
          Verify the sending domain is authorized by your provider and has SPF, DKIM and DMARC.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
          <h2 className="flex items-center gap-2 text-xl font-bold"><FileText size={20}/>1. Create campaign draft</h2>
          <div className="mt-5 grid gap-4">
            <label className="text-sm font-semibold">Campaign name
              <input value={creation.name} onChange={e=>setCreation(s=>({...s,name:e.target.value}))}
                className="mt-1 w-full rounded-lg border p-3" maxLength={120}/>
            </label>
            <label className="text-sm font-semibold">Campaign type
              <select value={creation.kind}
                onChange={e=>setCreation(s=>({...s,kind:e.target.value as CampaignKind}))}
                className="mt-1 w-full rounded-lg border p-3">
                <option value="supplier_invitation">Directory claim / new supplier invitation</option>
                <option value="newsletter">Solar industry newsletter</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Audience
              <select value={creation.audience}
                onChange={e=>setCreation(s=>({...s,audience:e.target.value as CampaignAudience}))}
                className="mt-1 w-full rounded-lg border p-3">
                <option value="matched_suppliers_only">Matched supplier-directory emails only (recommended)</option>
                <option value="all_attested_contacts">All attested contacts (requires careful relevance review)</option>
              </select>
            </label>
            <label className="text-sm font-semibold">Source of prior marketing permission
              <textarea rows={2} maxLength={250} value={creation.consentSource}
                onChange={e=>setCreation(s=>({...s,consentSource:e.target.value}))}
                className="mt-1 w-full rounded-lg border p-3"/>
            </label>
            {creation.kind==="newsletter"&&(
              <>
                <label className="text-sm font-semibold">Newsletter subject
                  <input value={creation.subject} onChange={e=>setCreation(s=>({...s,subject:e.target.value}))}
                    maxLength={160} className="mt-1 w-full rounded-lg border p-3"/>
                </label>
                <label className="text-sm font-semibold">Plain-text newsletter body
                  <textarea rows={7} value={creation.body} onChange={e=>setCreation(s=>({...s,body:e.target.value}))}
                    maxLength={8000} className="mt-1 w-full rounded-lg border p-3"/>
                </label>
              </>
            )}
            <button disabled={Boolean(busy)} onClick={()=>void handleCreate()}
              className="rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-50">
              {busy==="create"?"Creating…":"Create draft"}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
          <h2 className="flex items-center gap-2 text-xl font-bold"><UsersRound size={20}/>2. Select &amp; import audience</h2>
          <label className="mt-5 block text-sm font-semibold">Current campaign
            <select value={selectedId} onChange={e=>{setSelectedId(e.target.value);setImportResult(null);}}
              className="mt-1 w-full rounded-lg border p-3">
              <option value="">Choose a campaign</option>
              {campaigns.map(c=><option key={c.id} value={c.id}>{c.name} — {statusNames[c.status]||c.status}</option>)}
            </select>
          </label>
          <div className="mt-5 rounded-xl border-2 border-dashed border-violet-200 bg-violet-50 p-5">
            <UploadCloud size={27} className="text-violet-600"/>
            <label className="mt-3 block text-sm font-semibold">Upload permitted contacts (TXT or CSV, max 1 MB)
              <input type="file" accept=".txt,.csv,text/plain,text/csv"
                onChange={e=>setFile(e.target.files?.[0]||null)}
                className="mt-2 block w-full text-sm"/>
            </label>
            <p className="mt-3 text-xs text-gray-600">
              TXT: one email per line; CSV: email,name,company.
              Duplicate addresses are removed and earlier supplier invitation recipients excluded.
              Supplier matches come from existing database records—not AI guesses.
            </p>
            <label className="mt-4 flex gap-3 text-sm">
              <input type="checkbox" checked={attested} onChange={e=>setAttested(e.target.checked)} className="mt-1"/>
              <span>I confirm that the uploaded addresses have prior permission for these relevant
                marketing messages, and that the source stated above identifies that permission.</span>
            </label>
            <button disabled={!selectedId||!file||!attested||Boolean(busy)||!["draft","paused"].includes(campaign?.status||"")}
              onClick={()=>void handleImport()} type="button"
              className="mt-4 w-full rounded-lg bg-violet-700 px-4 py-3 font-semibold text-white disabled:opacity-40">
              {busy==="import"?"Screening & importing…":"Screen and import contacts"}
            </button>
          </div>
          {importResult&&(
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <Tile label="Unique" value={importResult.unique}/>
              <Tile label="Queued" value={importResult.queued}/>
              <Tile label="Excluded" value={importResult.excluded}/>
              <Tile label="Invalid" value={importResult.invalid}/>
              <p className="col-span-full text-gray-600">
                {importResult.duplicates} duplicates inside upload;
                {importResult.skippedExisting} already imported for this campaign.
              </p>
            </div>
          )}
        </section>
      </div>

      {campaign&&(
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
            <h2 className="flex items-center gap-2 text-xl font-bold"><Activity size={20}/>3. Review campaign agent's plan</h2>
            <p className="mt-2 text-sm text-gray-600">{explanation(campaign)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
              <Tile label="Imported" value={metrics.total}/>
              <Tile label="Queued" value={metrics.statuses.queued||0}/>
              <Tile label="SMTP accepted" value={metrics.statuses.accepted||0}/>
              <Tile label="Excluded" value={metrics.statuses.excluded||0}/>
              <Tile label="Delivery review" value={metrics.statuses.needs_review||0}/>
            </div>
            {metrics.reasons?.length>0&&(
              <div className="mt-4 text-sm text-slate-700">
                <strong>Agent exclusions:</strong>
                <div className="mt-2 flex flex-wrap gap-2">
                  {metrics.reasons.map(r=>(
                    <span className="rounded-lg bg-slate-100 px-3 py-2" key={r.reason}>
                      {r.reason.replace(/_/g," ")} · {r.count}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button disabled={Boolean(busy)} type="button"
                onClick={()=>void handlePreview()}
                className="flex items-center gap-2 rounded-lg border border-violet-200 px-4 py-3 font-semibold text-violet-700">
                <Mail size={17}/> Preview message
              </button>
              {campaign.status==="draft"&&(
                <button disabled={Boolean(busy)||!(metrics.statuses.queued||0)} type="button"
                  onClick={()=>void handleApprove()}
                  className="flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-3 font-semibold text-white disabled:opacity-40">
                  <ShieldCheck size={17}/> Approve campaign (no sending yet)
                </button>
              )}
              {["approved","paused"].includes(campaign.status)&&(
                <button disabled={Boolean(busy)||!readiness?.ready} type="button"
                  onClick={()=>void handleStart()}
                  className="flex items-center gap-2 rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-40">
                  <Play size={17}/> Start automated sending
                </button>
              )}
              {campaign.status==="sending"&&(
                <>
                  <button disabled={Boolean(busy)} type="button"
                    onClick={()=>void handlePause()}
                    className="flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-3 font-semibold text-white">
                    <Pause size={17}/> Pause
                  </button>
                  <button disabled={Boolean(busy)||!readiness?.ready} type="button"
                    onClick={()=>void handleDispatchOne()}
                    className="flex items-center gap-2 rounded-lg border border-violet-200 px-4 py-3 font-semibold text-violet-700">
                    <Send size={17}/> Dispatch one now
                  </button>
                </>
              )}
            </div>
            {preview&&(
              <div className="mt-5 rounded-xl border border-violet-200 bg-violet-50 p-5">
                <h3 className="text-lg font-bold">Message preview (nothing sent)</h3>
                <p className="mt-2 text-sm"><strong>To:</strong> {preview.recipientPreview?.email||"Sample recipient"}</p>
                <p className="text-sm"><strong>Subject:</strong> {preview.subject}</p>
                <pre className="mt-4 max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-white p-4 text-sm text-gray-800">
                  {preview.text}
                </pre>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
            <div className="flex flex-wrap justify-between gap-3">
              <h2 className="text-xl font-bold">Recipient audit</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select className="rounded-lg border p-2 text-sm" value={recipientStatus}
                  onChange={e=>{setRecipientStatus(e.target.value);setPage(1);
                    void refreshSelected(selectedId,1,e.target.value).catch(err=>setError(marketingError(err)));}}>
                  <option value="">All statuses</option>
                  {["queued","accepted","excluded","suppressed","sending","needs_review"].map(x=>
                    <option key={x} value={x}>{statusNames[x]}</option>)}
                </select>
                <button type="button" onClick={()=>void refreshSelected(selectedId,page,recipientStatus)
                  .catch(e=>setError(marketingError(e)))}
                  className="rounded-lg border px-3 py-2 text-sm">Refresh recipients</button>
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-slate-50"><tr>
                  <th className="p-3">Email</th><th className="p-3">Matched business</th>
                  <th className="p-3">Status</th><th className="p-3">Reason / detail</th>
                  <th className="p-3">Review action</th>
                </tr></thead>
                <tbody>
                  {recipients.map(r=>(
                    <tr className="border-t" key={r.id}>
                      <td className="p-3">{r.email}</td>
                      <td className="p-3">{r.matchedSupplierName||"No exact directory match"}</td>
                      <td className="p-3 font-semibold">{statusNames[r.status]||r.status}</td>
                      <td className="p-3 text-gray-600">{r.reason?.replace(/_/g," ")||r.lastErrorCode||"—"}</td>
                      <td className="p-3">
                        {r.status==="queued"&&campaign?.status!=="completed"&&(
                          <button type="button" disabled={Boolean(busy)}
                            onClick={()=>void handleExclude(r.email)}
                            className="rounded-lg border border-orange-200 px-3 py-1 font-semibold text-orange-700 disabled:opacity-40">
                            Exclude
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!recipients.length&&<tr><td className="p-4 text-gray-500" colSpan={5}>No recipients for this filter.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex items-center gap-3 text-sm">
              <button disabled={page<=1} onClick={()=>void refreshSelected(selectedId,page-1,recipientStatus)}
                className="rounded border px-3 py-2 disabled:opacity-40">Previous</button>
              <span>Page {page}</span>
              <button disabled={recipients.length<50} onClick={()=>void refreshSelected(selectedId,page+1,recipientStatus)}
                className="rounded border px-3 py-2 disabled:opacity-40">Next</button>
            </div>
          </section>
        </>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:bg-gray-900">
        <h2 className="flex items-center gap-2 text-xl font-bold"><ShieldAlert size={20}/>Suppression management</h2>
        <p className="mt-1 text-sm text-gray-600">
          Exclude an email address from future marketing messages. The sender also respects
          earlier supplier-invitation suppression records and recipient unsubscribe requests.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <input type="email" placeholder="name@example.com" value={suppressionEmail}
            onChange={e=>setSuppressionEmail(e.target.value)}
            className="min-w-[260px] flex-1 rounded-lg border px-3 py-2"/>
          <button disabled={Boolean(busy)||!suppressionEmail.trim()} onClick={()=>void handleSuppress()}
            className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40">
            Suppress address
          </button>
        </div>
        <p className="mt-4 text-xs text-gray-500">
          SMTP acceptance does not guarantee inbox delivery. Never retry an ambiguous
          delivery outcome automatically. The system does not create accounts, issue passwords
          or verify business ownership on behalf of message recipients.
        </p>
      </section>
    </main>
  );
}
