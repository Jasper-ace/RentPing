// Synthetic users, requests and image bytes only. No external services.
import http from 'node:http';
import {createHmac,randomUUID} from 'node:crypto';
import sharp from 'sharp';
const owner='20000000-0000-4000-8000-000000000011',tenant='20000000-0000-4000-8000-000000000012',admin='20000000-0000-4000-8000-000000000013',org='10000000-0000-4000-8000-000000000011',factor='90000000-0000-4000-8000-000000000011';
const date=new Date().toISOString(),password='Demo-Only-Secret-64!';
export const fixtureRecoveryToken='pkce_'+'a'.repeat(56);
export const demoCredentials={owner:'owner@example.test',tenant:'tenant@example.test',admin:'admin@example.test',password};
export async function adminFixture(port,{latencyMs=0}={}){
  const image=await sharp({create:{width:640,height:400,channels:3,background:'#dbeafe'}}).composite([{input:Buffer.from(`<svg width="640" height="400"><rect x="30" y="30" width="580" height="340" rx="20" fill="#fff"/><text x="50" y="100" font-size="30" fill="#142033">DEMO ID — NOT A REAL DOCUMENT</text><text x="50" y="170" font-size="24" fill="#142033">Demo Landlord</text><text x="50" y="240" font-size="20" fill="#142033">Synthetic test image</text></svg>`)}]).jpeg().toBuffer();
  const users=[{id:owner,email:demoCredentials.owner,name:'Demo Landlord',portal:'landlord'},{id:tenant,email:demoCredentials.tenant,name:'Demo Tenant',portal:'tenant'},{id:admin,email:demoCredentials.admin,name:'Demo Admin',portal:'admin'}].map(u=>({id:u.id,email:u.email,aud:'authenticated',role:'authenticated',app_metadata:{provider:'email',providers:['email']},user_metadata:{full_name:u.name},created_at:date,updated_at:date,email_confirmed_at:date,is_anonymous:false,factors:[],portal:u.portal}));
  const organization={id:org,name:'Demo Rentals',status:'active',timezone:'Asia/Manila',created_at:date};
  const members=[{organization_id:org,user_id:owner,role:'owner',created_at:date},{organization_id:org,user_id:tenant,role:'tenant',created_at:date}];
  const requests=[],events=[],calls=[],objects=new Map(),sessions=new Map(),recoveryCodes=new Map(),passwords=new Map(users.map(u=>[u.id,password]));
  let adminEnabled=true;
  const authToken=(u,aal='aal1')=>{const h=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');const p=Buffer.from(JSON.stringify({sub:u.id,aud:'authenticated',role:'authenticated',aal,session_id:randomUUID(),exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000)})).toString('base64url');const token=h+'.'+p+'.'+createHmac('sha256','fixture-admin-only').update(h+'.'+p).digest('base64url');sessions.set(token,{u,aal});return {access_token:token,refresh_token:'refresh-'+u.id,token_type:'bearer',expires_in:3600,user:u};};
  const event=(id,actor,action)=>events.push({id:events.length+1,request_id:id,actor_id:actor,action,created_at:new Date().toISOString()});
  const body=async req=>{let s='';for await(const chunk of req)s+=chunk;try{return JSON.parse(s)}catch{return {}}};
  const json=(res,status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  const deny=res=>json(res,403,{message:'Access denied',code:'42501'});
  const server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,'http://127.0.0.1:'+port),token=(req.headers.authorization||'').replace(/^Bearer /,''),session=sessions.get(token),u=session?.u,ready=adminEnabled&&u?.id===admin&&session.aal==='aal2';
    if(url.pathname.startsWith('/auth/v1/')||url.pathname.startsWith('/rest/v1/')||url.pathname.startsWith('/storage/v1/')){calls.push({path:url.pathname,method:req.method,at:Date.now()});if(latencyMs)await new Promise(r=>setTimeout(r,latencyMs));}
    if(url.pathname==='/auth/v1/token'&&req.method==='POST'){const b=await body(req);const found=users.find(x=>x.email===b.email&&b.password===passwords.get(x.id));return found?json(res,200,authToken(found)):json(res,400,{error:'invalid_grant',message:'Invalid credentials'});}
    if(url.pathname==='/auth/v1/recover'&&req.method==='POST'){const b=await body(req);if(users.some(x=>x.email===b.email))recoveryCodes.set(b.email,'654321');return json(res,200,{});}
    if(url.pathname==='/auth/v1/verify'&&req.method==='POST'){const b=await body(req),found=users.find(x=>b.token_hash===fixtureRecoveryToken?x.id===admin&&recoveryCodes.has(x.email):x.email===b.email&&recoveryCodes.get(x.email)===b.token&&recoveryCodes.has(x.email));if(!found||b.type!=='recovery')return json(res,403,{code:'otp_expired',message:'Invalid or expired code'});recoveryCodes.delete(found.email);return json(res,200,authToken(found));}
    if(url.pathname==='/auth/v1/user'&&req.method==='PUT'){const b=await body(req);if(!u||!b.password)return deny(res);passwords.set(u.id,b.password);return json(res,200,u);}
    if(url.pathname==='/auth/v1/user')return u?json(res,200,u):json(res,401,{message:'No session'});
    if(url.pathname==='/auth/v1/logout'){sessions.delete(token);res.statusCode=204;return res.end();}
    if(url.pathname==='/auth/v1/factors'&&req.method==='POST'){
      if(u?.id!==admin)return deny(res);await body(req);u.factors=[{id:factor,status:'unverified',factor_type:'totp',friendly_name:'RentPing Admin',created_at:date,updated_at:date}];return json(res,200,{id:factor,type:'totp',totp:{qr_code:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="white"/><text x="8" y="48">DEMO</text></svg>',secret:'FIXTUREONLYSECRET',uri:'otpauth://totp/demo'}});
    }
    if(url.pathname.endsWith('/challenge')&&url.pathname.includes('/factors/'))return u?.id===admin?json(res,200,{id:randomUUID(),expires_at:Math.floor(Date.now()/1000)+60}):deny(res);
    if(url.pathname.endsWith('/verify')&&url.pathname.includes('/factors/')){const b=await body(req);if(u?.id!==admin||b.code!=='123456')return deny(res);u.factors[0].status='verified';return json(res,200,authToken(u,'aal2'));}
    if(url.pathname.startsWith('/rest/v1/rpc/')){
      const rpc=url.pathname.split('/').at(-1),b=await body(req),v=requests.find(r=>r.id===b.p_id);
      if(rpc==='platform_admin_access')return json(res,200,adminEnabled&&u?.id===admin?(ready?'ready':'mfa_required'):'none');
      if(rpc==='platform_admin_overview')return ready?json(res,200,{accounts:2,landlords:1,tenants:1,workspaces:1,properties:0,units:0,listings:0,pending:requests.filter(v=>v.status==='pending').length,verified:requests.filter(v=>v.status==='approved').length}):deny(res);
      if(rpc==='platform_admin_landlords')return ready?json(res,200,[{...organization,full_name:'Demo Landlord',email:demoCredentials.owner,properties:0,units:0,verification_status:requests.at(-1)?.status??'unverified'}]):deny(res);
      if(rpc==='begin_landlord_verification'){if(u?.id!==owner||b.p_org!==org||requests.some(v=>['draft','pending','approved'].includes(v.status)))return deny(res);const id=randomUUID(),path=owner+'/'+id+'.jpg';requests.push({id,organization_id:org,applicant_id:owner,workspace_name:'Demo Rentals',legal_name:b.p_legal_name,id_type:b.p_id_type,document_path:path,status:'draft',created_at:date,submitted_at:null,reviewed_at:null,decision_note:'',evidence_deleted_at:null});return json(res,200,{id,path});}
      if(rpc==='submit_landlord_verification'){if(!v||u?.id!==owner||!objects.has(v.document_path))return deny(res);v.status='pending';v.submitted_at=new Date().toISOString();event(v.id,u.id,'submitted');return json(res,200,null);}
      if(rpc==='admin_verification_document'){if(!ready||v?.status!=='pending')return deny(res);event(v.id,u.id,'document_access');return json(res,200,v.document_path);}
      if(rpc==='review_landlord_verification'){if(!ready||!v||v.status!=='pending'&&!(v.status==='approved'&&b.p_decision==='revoked'))return deny(res);if(b.p_decision==='approved'&&!events.some(e=>e.request_id===v.id&&e.action==='document_access'))return deny(res);v.status=b.p_decision;v.reviewed_at=new Date().toISOString();v.decision_note=b.p_note;event(v.id,u.id,v.status);return json(res,200,v.document_path);}
      if(rpc==='withdraw_landlord_verification'){if(u?.id!==owner||!v||!['pending','draft'].includes(v.status))return deny(res);v.status='withdrawn';event(v.id,u.id,v.status);return json(res,200,v.document_path);}
      if(rpc==='mark_verification_evidence_deleted'){if(!v||objects.has(v.document_path)||(!ready&&u?.id!==owner))return deny(res);v.evidence_deleted_at=new Date().toISOString();event(v.id,u.id,'evidence_deleted');return json(res,200,null);}
      return json(res,200,[]);
    }
    if(url.pathname.startsWith('/storage/v1/object/')){if(!u)return deny(res);const path=decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(?:authenticated\/)?landlord-verification\/?/,''));if(req.method==='POST'){if(u.id!==owner||!requests.some(v=>v.document_path===path&&v.status==='draft'))return deny(res);for await(const _ of req){void _;}objects.set(path,image);return json(res,200,{Key:'landlord-verification/'+path,Id:randomUUID()});}if(req.method==='GET'){if(!ready||!objects.has(path))return deny(res);res.setHeader('Content-Type','image/jpeg');return res.end(objects.get(path));}if(req.method==='DELETE'){const b=await body(req);for(const p of b.prefixes??[]){objects.delete(p);}return json(res,200,[]);}}
    if(url.pathname.startsWith('/rest/v1/')){if(!u)return deny(res);const table=url.pathname.split('/').at(-1);let rows=[];if(table==='organization_members')rows=members.filter(m=>m.user_id===u.id).map(m=>({...m,organization}));if(table==='profiles')rows=[{id:u.id,account_portal:u.portal}];if(table==='organizations')rows=[organization];if(table==='landlord_verifications')rows=requests.filter(v=>ready||v.applicant_id===u.id);if(table==='platform_review_events')rows=ready?events:[];
      for(const [key,val] of url.searchParams){if(['select','order','limit','offset'].includes(key))continue;const [op,...parts]=val.split('.'),x=parts.join('.');if(op==='eq')rows=rows.filter(r=>String(r[key])===x);else if(op==='neq')rows=rows.filter(r=>String(r[key])!==x);else if(op==='in')rows=rows.filter(r=>x.slice(1,-1).split(',').includes(String(r[key])));else if(op==='is')rows=rows.filter(r=>r[key]==null);}
      if(url.searchParams.get('order')?.includes('desc'))rows=[...rows].reverse();const total=rows.length;const offset=Number(url.searchParams.get('offset')??0);rows=rows.slice(offset,url.searchParams.has('limit')?offset+Number(url.searchParams.get('limit')):undefined);res.setHeader('Content-Range',rows.length?'0-'+(rows.length-1)+'/'+total:'*/'+total);if(req.method==='HEAD'){res.statusCode=200;return res.end();}return String(req.headers.accept).includes('vnd.pgrst.object')?rows.length===1?json(res,200,rows[0]):json(res,406,{code:'PGRST116',message:'Expected one row'}):json(res,200,rows);
    }
    return json(res,404,{message:'Unknown fixture route'});
  }catch(error){console.error(error);return json(res,500,{message:'Fixture error'});}});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)});
  return {server,image,requests,events,objects,recoveryCodes,passwords,calls,revokeAdmin(){adminEnabled=false;}};
}
