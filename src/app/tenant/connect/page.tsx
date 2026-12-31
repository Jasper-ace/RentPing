import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MailCheck } from 'lucide-react';
import { Brand } from '@/components/brand';
import { logout } from '@/app/actions';
import { requireUser } from '@/lib/workspace';
import {registeredPortal} from '@/lib/account-portal';
export const metadata={title:'Connect your rental',robots:{index:false,follow:false}};
export default async function Page(){
  const {db,user}=await requireUser('tenant');
  const {data,error}=await db.from('organization_members').select('role').eq('user_id',user.id);
  if(error) throw new Error('Could not load rental membership.');
  if(data?.some(member=>member.role==='tenant')) redirect('/tenant');
  if(data?.some(member=>member.role==='owner')) redirect('/dashboard');
  const portal=await registeredPortal(db,user.id);if(portal==='admin')redirect('/admin');if(portal==='landlord')redirect('/onboarding');
  return <main id="main" className="onboarding-main">
    <div className="wrap"><Brand/></div>
    <section className="onboarding-box rental-invite-box">
      <span className="rental-invite-icon"><MailCheck size={26}/></span>
      <h1>Connect your rental</h1>
      <p>Your account is ready, but no rental is connected yet.</p>
      <div className="form">
        <p>Ask your landlord to send you a RentPing invitation link. Open that link and accept the invitation using your invited email address.</p>
        <Link href="/marketplace" className="button button-primary full">Find a rental</Link>
        <Link href="/marketplace/applications" className="button button-outline full">My applications</Link>
        <p className="form-note">Signed in as <strong>{user.email}</strong></p>
        <form action={logout}><input type="hidden" name="next" value="/tenant"/><button className="button button-outline full" type="submit">Sign out</button></form>
        <p className="account-delete-link"><Link href="/account/delete">Delete my account</Link></p>
      </div>
    </section>
  </main>;
}
