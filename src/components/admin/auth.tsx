'use client';
import {useActionState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {ArrowRight,KeyRound,ShieldCheck} from 'lucide-react';
import {adminSignIn,enrollAdminMfa,verifyAdminMfa,adminSignOut} from '@/app/admin/actions';
import type {ActionState} from '@/app/actions';

function Result({state}:{state:ActionState}){return state.error?<div role="alert" className="form-result error">{state.error}</div>:null;}
export function AdminLoginForm(){const [state,action,pending]=useActionState(adminSignIn,{});return <form action={action} className="form"><Result state={state}/><div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="username" required maxLength={254} placeholder="you@example.com"/></div><div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128}/></div><Link href="/forgot-password" className="inline-link" style={{fontSize:12,textAlign:"right"}}>Forgot password?</Link><button className="button button-primary full" disabled={pending}>{pending?'Signing in…':'Sign in'}<ArrowRight size={16}/></button></form>;}
export function AdminMfaForm({factorId}:{factorId?:string}){
  const [enrollment,enroll,enrolling]=useActionState(enrollAdminMfa,{});
  const [state,verify,verifying]=useActionState(verifyAdminMfa,{});
  const factor=factorId??enrollment.factorId;
  return <div className="form">
    {!factor&&<><p>Connect an authenticator app before accessing administration.</p><form action={enroll}><button className="button button-primary full" disabled={enrolling}><KeyRound size={17}/>{enrolling?'Preparing…':'Set up authenticator'}</button></form><Result state={enrollment}/></>}
    {enrollment.secret&&<div className="admin-mfa-secret"><p>Scan the QR code in your authenticator app, or enter the setup key manually.</p>{enrollment.qr&&<Image src={enrollment.qr} alt="Authenticator enrollment QR code" width={190} height={190} unoptimized/>}<label>Setup key</label><code>{enrollment.secret}</code><small>Keep this key private. Do not share it or save it in a screenshot.</small></div>}
    {factor&&<form action={verify} className="form"><input type="hidden" name="factor_id" value={factor}/><Result state={state}/><div className="field"><label htmlFor="code">Authenticator code</label><input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="000000"/></div><button className="button button-primary full" disabled={verifying}><ShieldCheck size={17}/>{verifying?'Verifying…':'Verify and continue'}</button></form>}
    <form action={adminSignOut}><button className="button button-outline full">Sign out</button></form>
  </div>;
}
