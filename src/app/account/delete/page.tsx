import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Brand } from '@/components/brand';
import { DeleteAccountForm } from '@/components/forms';
import { requireUser } from '@/lib/workspace';

export const metadata = {title:'Delete account',robots:{index:false,follow:false}};

export default async function Page() {
  const {db,user} = await requireUser();
  const {data:memberships}=await db.from('organization_members').select('role').eq('user_id',user.id);
  const back=memberships?.some(m=>m.role==='owner')?'/dashboard/settings':memberships?.some(m=>m.role==='tenant')?'/tenant/settings':'/onboarding';
  return <main id="main" className="onboarding-main">
    <div className="wrap"><Brand/></div>
    <section className="onboarding-box account-delete-box">
      <Link href={back} className="account-back"><ArrowLeft size={16}/> Back to account settings</Link>
      <span className="account-delete-icon"><ShieldAlert size={24}/></span>
      <h1>Delete your account</h1>
      <p>You are signed in as <strong>{user.email}</strong>.</p>
      <div className="account-delete-warning">
        <strong>This action cannot be undone.</strong>
        <ul>
          <li>Your sign-in, profile and active sessions will be removed.</li>
          <li>Your personal workspace, properties and rental units will be permanently deleted if they contain no shared or tenant records.</li>
          <li>Shared rental and financial records are protected. If you are the only owner of a shared workspace, resolve its ownership or tenant records with support before continuing.</li>
        </ul>
      </div>
      <DeleteAccountForm passwordRequired={user.app_metadata.provider === 'email'}/>
    </section>
  </main>;
}
