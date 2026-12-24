import api from "../api";

export type CampaignKind = "supplier_invitation" | "newsletter";
export type CampaignAudience = "matched_suppliers_only" | "all_attested_contacts";
export type CampaignStatus = "draft" | "approved" | "sending" | "paused" | "completed";
export type RecipientStatus = "queued" | "accepted" | "excluded" |
  "suppressed" | "sending" | "needs_review";
export type CampaignMetrics = {
  total: number;
  statuses: Partial<Record<RecipientStatus,number>>;
  reasons: Array<{reason:string;count:number}>;
};
export type MarketingCampaign = {
  id:string;name:string;kind:CampaignKind;audience:CampaignAudience;
  subject:string;body:string;consentSource:string;
  status:CampaignStatus;dispatchEnabled:boolean;createdAt:string;
  approvedAt?:string|null;startedAt?:string|null;
  pausedAt?:string|null;lastActivityAt?:string|null;
  metrics?:CampaignMetrics;
};
export type MarketingReadiness = {
  ready:boolean;
  reasons:string[];
  sender:string;
  smtp:{
    host:string|null;port:number|null;username:string|null;
    fromEmail:string|null;passwordConfigured:boolean;
    encryption:string|null;
  };
  limits:{hourly:number;daily:number};
  suppressed:number;
  previouslySent:number;
};
export type UploadResult = {
  rows:number;unique:number;duplicates:number;invalid:number;
  queued:number;excluded:number;skippedExisting:number;
  invalidSamples:Array<{line:number;reason:string}>;
};
export type MarketingRecipient = {
  id:string;email:string;name?:string;company?:string;
  status:RecipientStatus;reason?:string|null;
  matchedSupplierName?:string|null;acceptedAt?:string;
  lastErrorCode?:string|null;
};
export type RecipientList = {
  rows:MarketingRecipient[];
  pagination:{page:number;limit:number;total:number};
};
export type EmailPreview = {
  subject:string;text:string;html:string;
  recipientPreview:{email:string;company:string;matchedSupplierName?:string|null}|null;
};
const result = async <T>(promise:Promise<{data:{success:boolean;data:T}}>):Promise<T> =>
  (await promise).data.data;
const prefix="/marketing";
export const getMarketingReadiness=()=>result<MarketingReadiness>(
  api.get(prefix+"/readiness")
);
export const getCampaigns=()=>result<MarketingCampaign[]>(
  api.get(prefix+"/campaigns")
);
export const getCampaign=(id:string)=>result<MarketingCampaign & {metrics:CampaignMetrics}>(
  api.get(prefix+"/campaigns/"+id)
);
export const createCampaign=(payload:{
  name:string;kind:CampaignKind;audience:CampaignAudience;
  subject:string;body:string;consentSource:string;
})=>result<MarketingCampaign>(api.post(prefix+"/campaigns",payload));
export const importCampaignContacts=(id:string,payload:{
  text:string;source:string;confirmation:"I CONFIRM PRIOR MARKETING PERMISSION";
})=>result<UploadResult>(api.post(prefix+"/campaigns/"+id+"/import",payload));
export const previewCampaign=(id:string)=>result<EmailPreview>(
  api.get(prefix+"/campaigns/"+id+"/preview")
);
export const getRecipients=(id:string,page=1,status="")=>result<RecipientList>(
  api.get(prefix+"/campaigns/"+id+"/recipients",{params:{page,status}})
);
export const approveCampaign=(id:string)=>result<{queued:number;status:string}>(
  api.post(prefix+"/campaigns/"+id+"/approve",{confirmation:"APPROVE MARKETING CAMPAIGN"})
);
export const startCampaign=(id:string)=>result<{status:string}>(
  api.post(prefix+"/campaigns/"+id+"/start",{confirmation:"START CAMPAIGN SENDING"})
);
export const pauseCampaign=(id:string)=>result<{status:string}>(
  api.post(prefix+"/campaigns/"+id+"/pause",{})
);
export const dispatchOne=(id:string)=>result<{status:string;reason?:string}>(
  api.post(prefix+"/campaigns/"+id+"/dispatch-one",{confirmation:"SEND ONE MARKETING MESSAGE"})
);
export const excludeCampaignRecipient=(id:string,email:string)=>result<{excluded:boolean}>(
  api.post(prefix+"/campaigns/"+id+"/exclude",{email})
);
export const suppressMarketingContact=(email:string)=>result<unknown>(
  api.post(prefix+"/suppressions",{email})
);
export const marketingError=(error:unknown, fallback="Unable to complete this action.")=>{
  const response=(error as {response?:{data?:{message?:string}}})?.response;
  return response?.data?.message||fallback;
};
