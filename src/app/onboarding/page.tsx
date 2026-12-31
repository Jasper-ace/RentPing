import Link from 'next/link';
import { Brand } from '@/components/brand';
import { WorkspaceForm } from '@/components/forms';
import { requireUser } from '@/lib/workspace';
import { redirect } from 'next/navigation';
import { logout } from '@/app/actions';
import { preferredPortal } from '@/lib/active-session';
import {registeredPortal} from '@/lib/account-portal';
export const metadata={title:'Create workspace',robots:{index:false,follow:false}};
export default async function Page(){const {db,user}=await requireUser('landlord');const {data,error}=await db.from('organization_members').select('organization_id,role').eq('user_id',user.id).in('role',['owner','tenant']);if(error)throw new Error('Could not load membership.');if(data?.some(m=>m.role==='owner'))redirect('/dashboard');if(data?.some(m=>m.role==='tenant'))redirect('/tenant');const portal=(await registeredPortal(db,user.id))??(await preferredPortal(user.id));if(portal==='admin')redirect('/admin');if(portal==='tenant')redirect('/tenant/connect');return <main id="main" className="onboarding-main"><div className="wrap" style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><Brand/><form action={logout}><button className="button button-outline">Sign out</button></form></div><section className="onboarding-box"><span className="eyebrow">Workspace setup</span><h1>Let’s get your rentals organized.</h1><p>Tell us about your business. Optional details can be added later.</p><WorkspaceForm name={String(user.user_metadata?.full_name??'')}/><p className="form-note" style={{marginTop:20}}>Joining as a tenant? Open the invitation link supplied by your landlord instead of creating a workspace.</p><p className="account-delete-link"><Link href="/account/delete">Delete my account</Link></p></section></main>}
