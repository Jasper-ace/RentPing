import {z} from 'zod';
import {adminContext} from '@/lib/admin';
import {normalizeIdentityImage} from '@/lib/verification-image';
import {VERIFICATION_BUCKET,MAX_ID_IMAGE_BYTES} from '@/lib/verification-model';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; sandbox"};
const unavailable=()=>new Response('Document unavailable.',{status:404,headers});
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params;if(!z.uuid().safeParse(id).success)return unavailable();const context=await adminContext();if(context?.state!=='ready')return unavailable();const {db}=context;const path=await db.rpc('admin_verification_document',{p_id:id});if(path.error||typeof path.data!=='string')return unavailable();const document=await db.storage.from(VERIFICATION_BUCKET).download(path.data);if(document.error||!document.data||document.data.size>MAX_ID_IMAGE_BYTES)return unavailable();try{const output=await normalizeIdentityImage(new Uint8Array(await document.data.arrayBuffer()));return new Response(new Uint8Array(output),{headers:{...headers,'Content-Type':'image/jpeg','Content-Disposition':'inline; filename="identity-document.jpg"'}});}catch{return unavailable();}}
