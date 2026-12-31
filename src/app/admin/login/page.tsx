import {redirect} from 'next/navigation';
import {ShieldCheck,LockKeyhole} from 'lucide-react';
import {Brand} from '@/components/brand';
import {AdminLoginForm} from '@/components/admin/auth';
import {adminContext} from '@/lib/admin';
export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){const {notice}=await searchParams;const context=await adminContext();if(context?.state==='ready')redirect('/admin');if(context?.state==='mfa_required')redirect('/admin/security');return <main id="main" className="admin-auth"><div className="admin-auth-brand"><Brand/></div><section className="panel admin-auth-panel"><span className="admin-auth-icon"><ShieldCheck size={30}/></span><h1>Admin sign in</h1><p>Authorized RentPing administrators only.</p>{notice==="password-reset"&&<div className="form-result success" role="status" style={{marginBottom:15}}>Password updated. Sign in with your new password.</div>}<AdminLoginForm/><div className="admin-security-caption"><LockKeyhole size={15}/> Two-step verification is required.</div></section></main>;}
