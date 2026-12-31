'use server';
import {revalidatePath} from 'next/cache';
import {z} from 'zod';
import {requireWorkspace} from '@/lib/workspace';
import {requireAdmin} from '@/lib/admin';
import {createClient} from '@/lib/supabase/server';
import {idTypes,MAX_ID_IMAGE_BYTES,VERIFICATION_BUCKET} from '@/lib/verification-model';
import {normalizeIdentityImage} from '@/lib/verification-image';
import type {ActionState} from './actions';
type Db=Awaited<ReturnType<typeof createClient>>;
const uuid=(value:unknown)=>z.uuid().safeParse(value);
function refresh(id?:string){revalidatePath('/dashboard/verification');revalidatePath('/admin');revalidatePath('/admin/verifications');revalidatePath('/admin/landlords');revalidatePath('/admin/audit');if(id)revalidatePath('/admin/verifications/'+id);revalidatePath('/marketplace','layout');}
async function removeEvidence(db:Db,id:string,path:string){
  const removed=await db.storage.from(VERIFICATION_BUCKET).remove([path]);
  if(removed.error)return false;
  const marked=await db.rpc('mark_verification_evidence_deleted',{p_id:id});
  return !marked.error;
}
export async function submitVerification(_:ActionState,form:FormData):Promise<ActionState>{
  const {db,organization}=await requireWorkspace();
  const details=z.object({name:z.string().trim().min(2).max(100),idType:z.enum(idTypes.map(([v])=>v)),consent:z.literal('on')}).safeParse({name:form.get('legal_name'),idType:form.get('id_type'),consent:form.get('consent')});
  const file=form.get('document');
  if(!details.success||!(file instanceof File)||!file.size||file.size>MAX_ID_IMAGE_BYTES||!['image/jpeg','image/png'].includes(file.type))return {error:'Enter your legal name, select an ID type, and attach one JPEG or PNG up to 2 MB. Confirm the privacy acknowledgement.'};
  let image:Buffer;
  try{image=await normalizeIdentityImage(new Uint8Array(await file.arrayBuffer()));}catch{return {error:'This image could not be processed. Choose a clear JPEG or PNG up to 2 MB.'};}
  const begin=await db.rpc('begin_landlord_verification',{p_org:organization.id,p_legal_name:details.data.name,p_id_type:details.data.idType,p_extension:'jpg'});
  if(begin.error||!begin.data?.id||!begin.data.path)return {error:'Could not start a new request. Resolve any existing draft or verification first.'};
  const {id,path}=begin.data as {id:string;path:string};
  const upload=await db.storage.from(VERIFICATION_BUCKET).upload(path,image,{contentType:'image/jpeg',upsert:false,cacheControl:'0'});
  if(upload.error){refresh(id);return {error:'The upload could not be completed. Discard the draft and try again.'};}
  const submitted=await db.rpc('submit_landlord_verification',{p_id:id});
  refresh(id);
  if(submitted.error)return {error:'Could not confirm submission. Refresh the page to check its status.'};
  return {success:'Verification request submitted. You can check its status here.'};
}
export async function withdrawVerification(_:ActionState,form:FormData):Promise<ActionState>{
  const {db}=await requireWorkspace();const id=uuid(form.get('id'));if(!id.success)return {error:'Invalid request.'};
  const result=await db.rpc('withdraw_landlord_verification',{p_id:id.data});
  if(result.error||typeof result.data!=='string')return {error:'The request cannot be withdrawn.'};
  const purged=await removeEvidence(db,id.data,result.data);refresh(id.data);
  return purged?{success:'Request withdrawn and evidence removed.'}:{success:'Request withdrawn. Use Remove evidence to finish document cleanup.'};
}
export async function reviewVerification(_:ActionState,form:FormData):Promise<ActionState>{
  const {db}=await requireAdmin();const parsed=z.object({id:z.uuid(),decision:z.enum(['approved','rejected','revoked']),note:z.string().trim().max(1000)}).safeParse({id:form.get('id'),decision:form.get('decision'),note:form.get('note')??''});
  if(!parsed.success||parsed.data.decision!=='approved'&&parsed.data.note.length<3)return {error:'Enter a valid decision. Rejection and revocation require a reason.'};
  const v=parsed.data;const result=await db.rpc('review_landlord_verification',{p_id:v.id,p_decision:v.decision,p_note:v.note});
  if(result.error||typeof result.data!=='string')return {error:'Unable to save this decision. Open the evidence first, check for a conflict of interest, and refresh the request.'};
  const purged=await removeEvidence(db,v.id,result.data);refresh(v.id);
  return purged?{success:'Decision saved. Identity evidence was removed.'}:{success:'Decision saved. Document cleanup is pending; use Remove evidence.'};
}
export async function purgeVerification(_:ActionState,form:FormData):Promise<ActionState>{
  const {db,user}=await requireWorkspace();const id=uuid(form.get('id'));if(!id.success)return {error:'Invalid request.'};
  const {data,error}=await db.from('landlord_verifications').select('document_path,status').eq('id',id.data).eq('applicant_id',user.id).single();
  if(error||!data||!['approved','rejected','withdrawn','revoked'].includes(data.status))return {error:'Document is not eligible for removal.'};
  const purged=await removeEvidence(db,id.data,data.document_path);refresh(id.data);return purged?{success:'Evidence removed.'}:{error:'Document cleanup failed. Try again.'};
}
export async function adminPurgeVerification(_:ActionState,form:FormData):Promise<ActionState>{
  const {db}=await requireAdmin();const id=uuid(form.get('id'));if(!id.success)return {error:'Invalid request.'};
  const {data,error}=await db.from('landlord_verifications').select('document_path,status').eq('id',id.data).single();
  if(error||!data||!['approved','rejected','withdrawn','revoked'].includes(data.status))return {error:'Document is not eligible for removal.'};
  const purged=await removeEvidence(db,id.data,data.document_path);refresh(id.data);return purged?{success:'Evidence removed.'}:{error:'Document cleanup failed. Try again.'};
}
