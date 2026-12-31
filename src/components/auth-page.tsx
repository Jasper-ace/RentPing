import Link from 'next/link';
import { redirectActiveSession } from '@/lib/active-session';
import { SessionRefresh } from './session-refresh';
import { Brand } from './brand';
import { Preview } from './preview';
import { TenantPreview } from './tenant-preview';
import { AuthForm } from './forms';
import { supabaseConfigured, googleAuthConfigured, safeNext, isTenantDestination, isMarketplaceDestination, type Portal, AUTHENTICATION_FAILED_MESSAGE } from '@/lib/config';
export async function AuthPage({mode,notice,next,portal}:{mode:'login'|'register'|'forgot'|'recover'|'reset';notice?:string;next?:string;portal?:Portal}){
  const destination=next?safeNext(next):undefined;
  if(mode==='login'||mode==='register') await redirectActiveSession(destination);
  const role=portal??(isTenantDestination(destination)?'tenant':undefined);
  const tenant=role==='tenant';
  const invited=destination?.startsWith('/invite/');
  const marketplace=isMarketplaceDestination(destination);
  const content={
    login: [tenant?'Tenant sign in':role==='landlord'?'Landlord sign in':'Welcome back', tenant?'Sign in to view your rental and rent payments.':'Sign in to your RentPing workspace.'],
    register: [tenant?'Create your tenant account':'Create your account',tenant?(marketplace?'Create an account to save and apply for rentals.':'Connect to your rental with an invitation from your landlord.'):'Start organizing your rental business for free.'],
    forgot: ['Forgot your password?','Enter your email to receive a password reset email.'],
    recover: ['Verify password recovery','Copy the reset link address from your new email without opening it, or enter a six-digit code if your email contains one.'],
    reset: ['Set a new password','Choose a strong password for your account.']
  }[mode];
  return <div className={`auth-layout${tenant?' tenant-auth-layout':''}`}>
    <main className="auth-main" id="main">
      {(mode==='login'||mode==='register')&&<SessionRefresh/>}
      <Brand/>
      <div className="auth-box">
        <h1>{content[0]}</h1>
        <p>{invited?'Use the email address your landlord invited to connect to your rental.':content[1]}</p>
        {notice==='password-reset'?<div className="form-result success" role="status" style={{marginBottom:15}}>Password updated. Sign in with your new password.</div>:notice==='recovery-expired'?<div className="form-result error" role="alert" style={{marginBottom:15}}>The password recovery link could not be verified. Request a new email and copy the link address before opening it.</div>:notice==='account-deleted'?<div className="form-result success" role="status" style={{marginBottom:15}}>Your account has been deleted.</div>:notice&&notice!=='configure'&&<div className="form-result error" role="alert" style={{marginBottom:15}}>{AUTHENTICATION_FAILED_MESSAGE}</div>}
        <AuthForm mode={mode} configured={supabaseConfigured()} googleEnabled={googleAuthConfigured()} next={destination} portal={role}/>
        {(mode==='login'||mode==='register')&&<div className="auth-portal-switch">
          {role==='tenant'?<Link className="inline-link" href="/landlord/login">Are you a landlord? Landlord sign in</Link>:role==='landlord'?<Link className="inline-link" href="/tenant/login">Are you a tenant? Tenant sign in</Link>:<><Link className="inline-link" href="/tenant/login">Tenant sign in</Link><span aria-hidden="true">·</span><Link className="inline-link" href="/landlord/login">Landlord sign in</Link></>}
        </div>}
      </div>
    </main>
    <aside className="auth-aside"><div className={tenant?'tenant-auth-poster':undefined}><span className="eyebrow">RentPing</span>{tenant?<><h2>Your rental.<br/>All in one place.</h2><p>Stay up to date with your rent and rental details.</p><TenantPreview/></>:<><h2>Less chasing rent.<br/>More peace of mind.</h2><p>One workspace for every property.</p><Preview/></>}</div></aside>
  </div>;
}
