import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Building2,MailCheck,ShieldCheck} from 'lucide-react';
import {Brand} from '@/components/brand';
import {createClient} from '@/lib/supabase/server';
import {supabaseConfigured} from '@/lib/config';
import {AcceptInvitation} from '@/components/tenant/invitation-forms';
import {logout} from '@/app/actions';
import {peso} from '@/lib/format';

export const metadata={title:'Join your rental',robots:{index:false,follow:false}};
type Details={organization:string;property:string;address:string;unit:string;monthly_rent_centavos:number;starts_on:string;due_day:number;expires_at:string};
export default async function Page({params}:{params:Promise<{token:string}>}){
  const {token}=await params;
  if(!/^[a-f0-9]{64}$/.test(token)) notFound();
  const next='/invite/'+token;
  const db=supabaseConfigured()?await createClient():null;
  const user=db?(await db.auth.getUser()).data.user:null;
  const preview=user&&db?await db.rpc('preview_tenant_invitation',{p_token:token}):null;
  const details=(!preview?.error&&preview?.data?preview.data:null) as Details|null;
  return <main id="main" className="onboarding-main">
    <div className="wrap"><Brand/></div>
    <section className="onboarding-box rental-invite-box">
      <span className="rental-invite-icon"><MailCheck size={26}/></span>
      <h1>Join your rental</h1>
      {!db?<p>RentPing is not configured. Please contact your landlord.</p>:!user?<><p>You have a rental invitation. Sign in or create an account using the email address your landlord invited.</p><div className="form"><Link href={'/tenant/login?next='+encodeURIComponent(next)} className="button button-primary full">Sign in to accept</Link><Link href={'/register?next='+encodeURIComponent(next)} className="button button-outline full">Create tenant account</Link></div></>:details?<>
        <p>Review the rental details before connecting your account.</p>
        <div className="rental-invite-details">
          <div className="rental-invite-property"><Building2 size={21}/><div><strong>{details.organization}</strong><span>{details.property} · {details.unit}</span><span>{details.address}</span></div></div>
          <dl><div><dt>Monthly rent</dt><dd>{peso(Number(details.monthly_rent_centavos))}</dd></div><div><dt>Start date</dt><dd>{details.starts_on}</dd></div><div><dt>Monthly due day</dt><dd>Day {details.due_day}</dd></div></dl>
        </div>
        <p className="form-note"><ShieldCheck size={16} style={{display:'inline',verticalAlign:'middle'}}/> You are signed in as <strong>{user.email}</strong>. Accepting only connects this rental to your account; no payment is charged.</p>
        <AcceptInvitation token={token}/>
      </>:<><p className="form-result error" role="alert">This invitation may have expired, been revoked or used, or belongs to a different email address.</p><p>Signed in as <strong>{user.email}</strong>. Ask your landlord for a new invitation if needed.</p><div className="form"><form action={logout}><input type="hidden" name="next" value={next}/><button type="submit" className="button button-outline full">Sign in with another account</button></form><Link className="button button-primary full" href="/tenant">Go to my account</Link></div></>}
    </section>
  </main>;
}
