import {redirect} from 'next/navigation';
import {ShieldCheck} from 'lucide-react';
import {Brand} from '@/components/brand';
import {AdminMfaForm} from '@/components/admin/auth';
import {requireAdminIdentity} from '@/lib/admin';
export default async function Page(){const {db,state}=await requireAdminIdentity();if(state==='ready')redirect('/admin');const {data,error}=await db.auth.mfa.listFactors();if(error)throw new Error('Could not load authenticator settings.');return <main id="main" className="admin-auth"><div className="admin-auth-brand"><Brand/></div><section className="panel admin-auth-panel"><span className="admin-auth-icon"><ShieldCheck size={30}/></span><h1>Two-step verification</h1><p>Protect administrative access with your authenticator app.</p><AdminMfaForm factorId={data.totp[0]?.id}/></section></main>;}
