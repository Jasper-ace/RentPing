export const VERIFICATION_BUCKET='landlord-verification';
export const MAX_ID_IMAGE_BYTES=2*1024*1024;
export const idTypes=[['passport','Passport'],['drivers_license','Driver’s license'],['national_id','National ID'],['other_government_id','Other government-issued ID']] as const;
export const verificationStatuses=['draft','pending','approved','rejected','withdrawn','revoked'] as const;
export type VerificationStatus=typeof verificationStatuses[number];
export type VerificationRequest={id:string;organization_id:string;applicant_id:string;workspace_name:string;legal_name:string;id_type:string;document_path:string;status:VerificationStatus;created_at:string;submitted_at:string|null;reviewed_at:string|null;decision_note:string;evidence_deleted_at:string|null};
export const statusLabel=(status:string)=>({draft:'Draft',pending:'Pending review',approved:'Identity reviewed',rejected:'Rejected',withdrawn:'Withdrawn',revoked:'Revoked',unverified:'Not verified'}[status]??'Unknown');
export const statusTone=(status:string)=>status==='approved'?'green':status==='pending'?'amber':status==='rejected'||status==='revoked'?'red':'neutral';
export const idLabel=(type:string)=>idTypes.find(([v])=>v===type)?.[1]??'Government ID';
export function acceptedImage(bytes:Uint8Array){
  if(bytes.length<12||bytes.length>MAX_ID_IMAGE_BYTES)return false;
  return (bytes[0]===255&&bytes[1]===216&&bytes[2]===255)||[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
}
export function reviewAllowed(status:string,decision:string,own:boolean){return !own&&((status==='pending'&&['approved','rejected'].includes(decision))||(status==='approved'&&decision==='revoked'));}
