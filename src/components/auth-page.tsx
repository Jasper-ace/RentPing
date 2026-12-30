import Link from 'next/link';
import { redirectActiveSession } from '@/lib/active-session';
import { SessionRefresh } from './session-refresh';
import { Brand } from './brand';
import { Preview } from './preview';
import { AuthForm } from './forms';
import { Building2, CalendarDays, Wallet } from 'lucide-react';
import { supabaseConfigured, googleAuthConfigured, safeNext, isTenantDestination, type Portal } from '@/lib/config';
export async function AuthPage({mode,notice,next,portal}:{mode:'login'|'register'|'forgot'|'reset';notice?:string;next?:string;portal?:Portal}){
  const destination=next?safeNext(next):undefined;
  if(mode==='login'||mode==='register') await redirectActiveSession(destination);
  const role=portal??(isTenantDestination(destination)?'tenant':undefined);
  const tenant=role==='tenant';
  const invited=destination?.startsWith('/invite/');
  const content={
    login: [tenant?'Tenant sign in':role==='landlord'?'Landlord sign in':'Welcome back', tenant?'Sign in to view your rental and rent payments.':'Sign in to your RentPing workspace.'],
    register: [tenant?'Create your tenant account':'Create your account',tenant?'Connect to your rental with an invitation from your landlord.':'Start organizing your rental business for free.'],
    forgot: ['Forgot your password?','Enter your email to receive a password reset link.'],
    reset: ['Set a new password','Choose a strong password for your account.']
  }[mode];
  return <div className="auth-layout">
    <main className="auth-main" id="main">
      {(mode==='login'||mode==='register')&&<SessionRefresh/>}
      <Brand/>
      <div className="auth-box">
        <h1>{content[0]}</h1>
        <p>{invited?'Use the email address your landlord invited to connect to your rental.':content[1]}</p>
        {notice==='account-deleted'?<div className="form-result success" role="status" style={{marginBottom:15}}>Your account has been deleted.</div>:notice&&notice!=='configure'&&<div className="form-result error" role="alert" style={{marginBottom:15}}>Authentication could not be completed. Please try again.</div>}
        <AuthForm mode={mode} configured={supabaseConfigured()} googleEnabled={googleAuthConfigured()} next={destination} portal={role}/>
        {(mode==='login'||mode==='register')&&<div className="auth-portal-switch">
          {role==='tenant'?<Link className="inline-link" href="/landlord/login">Are you a landlord? Landlord sign in</Link>:role==='landlord'?<Link className="inline-link" href="/tenant/login">Are you a tenant? Tenant sign in</Link>:<><Link className="inline-link" href="/tenant/login">Tenant sign in</Link><span aria-hidden="true">·</span><Link className="inline-link" href="/landlord/login">Landlord sign in</Link></>}
        </div>}
      </div>
    </main>
    <aside className="auth-aside"><div><span className="eyebrow">RentPing</span>{tenant?<><h2>Your rental.<br/>All in one place.</h2><p>Stay up to date with your rent and rental details.</p><div className="tenant-auth-preview"><div><Building2 size={22}/><span>My rentals</span></div><div><Wallet size={22}/><span>Rent & payments</span></div><div><CalendarDays size={22}/><span>Upcoming due dates</span></div></div></>:<><h2>Less chasing rent.<br/>More peace of mind.</h2><p>One workspace for every property.</p><Preview/></>}</div></aside>
  </div>;
}
