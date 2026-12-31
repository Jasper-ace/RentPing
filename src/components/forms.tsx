'use client';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { addProperty,addUnit,createWorkspace,deleteAccount,forgotPassword,googleSignIn,register,resetPassword,signIn,verifyRecoveryCode,type ActionState } from '@/app/actions';
import { propertyKinds, propertyLabel } from '@/lib/format';
import { amenitiesFor } from '@/lib/amenities';
import { AmenitySelector } from '@/components/amenities';
import { portalLoginHref, type Portal } from '@/lib/config';
type FormAction=(state:ActionState,form:FormData)=>Promise<ActionState>;
function Result({state}:{state:ActionState}){return <>{state.error&&<div role="alert" className="form-result error">{state.error}</div>}{state.success&&<div role="status" className="form-result success">{state.success}</div>}</>;}
function Submit({pending,label}:{pending:boolean;label:string}){return <button className="button button-primary full" disabled={pending} type="submit">{pending?'Please wait…':label}{!pending&&<ArrowRight size={16}/>}</button>;}
function Field({name,label,type='text',placeholder,required=true,defaultValue,autoComplete,maxLength}:{name:string;label:string;type?:string;placeholder?:string;required?:boolean;defaultValue?:string;autoComplete?:string;maxLength?:number}){return <div className="field"><label htmlFor={name}>{label}</label><input id={name} name={name} type={type} placeholder={placeholder} required={required} defaultValue={defaultValue} autoComplete={autoComplete} maxLength={maxLength}/></div>;}
function KindSelect({name='kind'}:{name?:string}){return <div className="field"><label htmlFor={name}>Property type</label><select id={name} name={name}>{propertyKinds.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></div>;}
export function AuthForm({mode,configured,googleEnabled,next,portal}:{mode:'login'|'register'|'forgot'|'recover'|'reset';configured:boolean;googleEnabled:boolean;next?:string;portal?:Portal}){
  const action:FormAction={login:signIn,register,forgot:forgotPassword,recover:verifyRecoveryCode,reset:resetPassword}[mode];
  const [state,formAction,pending]=useActionState(action,{});
  return <>{!configured&&<div className="form-result error" style={{marginBottom:16}}>Live accounts require Supabase configuration. <Link className="inline-link" href="/demo">Explore the sample dashboard</Link> instead.</div>}{googleEnabled&&(mode==='login'||mode==='register')&&<><form action={googleSignIn}>{(next||mode==='register')&&<input type="hidden" name="next" value={next??'/onboarding'}/>}<button className="button button-outline full" type="submit" disabled={!configured}><span aria-hidden="true" style={{fontWeight:800,color:'#4285f4',fontSize:18}}>G</span> Continue with Google</button></form><div className="divider">or use email</div></>}<form action={formAction} className="form">{next&&<input type="hidden" name="next" value={next}/>}<Result state={state}/>{mode==='register'&&<Field name="fullName" label="Full name" placeholder="Your full name" autoComplete="name" maxLength={100}/ >}{mode!=='reset'&&<Field name="email" label="Email address" type="email" placeholder="you@example.com" autoComplete="email" maxLength={254}/ >}{mode==='recover'&&<div className="field"><label htmlFor="code">Recovery link or code</label><input id="code" name="code" type="password" autoComplete="off" maxLength={2048} required placeholder="Paste link or enter code"/><p className="form-note">Only enter the link here. Never share it with anyone.</p></div>}{mode!=='forgot'&&mode!=='recover'&&<Field name="password" label={mode==='reset'?'New password':'Password'} type="password" placeholder="Enter your password" autoComplete={mode==='login'?'current-password':'new-password'} maxLength={128}/ >}{mode==='login'&&<Link className="inline-link" href="/forgot-password" style={{fontSize:12,textAlign:'right'}}>Forgot password?</Link>}{mode==='register'&&<p className="form-note">By registering you agree to the <Link className="inline-link" href="/terms">Terms</Link> and acknowledge the <Link className="inline-link" href="/privacy">Privacy notice</Link>.</p>}<Submit pending={pending} label={{login:'Sign in',register:'Create account',forgot:'Send reset email',recover:'Verify recovery',reset:'Update password'}[mode]}/></form>{mode==='forgot'&&<div className="auth-link"><Link href="/recover-password">I have a reset email</Link></div>}{mode==='recover'&&<div className="auth-link"><Link href="/forgot-password">Request a new reset email</Link></div>}<div className="auth-link">{mode==='login'?<>New to RentPing? <Link href={next?'/register?next='+encodeURIComponent(next):'/register'}>Create an account</Link></>:<>Already have an account? <Link href={portal?portalLoginHref(portal,next):next?'/login?next='+encodeURIComponent(next):'/login'}>Sign in</Link></>}</div></>;
}
export function WorkspaceForm({name}:{name:string}){const [state,action,pending]=useActionState(createWorkspace,{});return <form action={action} className="form"><Result state={state}/><Field label="Your name" name="ownerName" defaultValue={name} maxLength={100}/><Field label="Rental business name" name="businessName" placeholder="e.g. Sunrise Rentals" maxLength={100}/><div className="form-section"><h3>First property (optional)</h3><p>Skip this section if you want to add a property later.</p><div className="form-grid"><Field label="Property name" name="firstPropertyName" placeholder="Sunrise Apartments" required={false} maxLength={100}/><KindSelect name="firstPropertyKind"/></div><div style={{marginTop:12}}><Field label="Property address" name="firstPropertyAddress" placeholder="Street, barangay, city" required={false} maxLength={500}/></div></div><div className="form-section"><h3>Payment instructions (optional)</h3><div className="field"><label htmlFor="instructions">Instructions</label><textarea id="instructions" name="instructions" placeholder="Tell tenants how to pay rent when billing becomes available." maxLength={2000}/></div></div><Submit pending={pending} label="Create workspace"/></form>;}
export function PropertyForm(){const [state,action,pending]=useActionState(addProperty,{});return <form action={action} className="form"><Result state={state}/><Field name="name" label="Property name" placeholder="e.g. Sunrise Apartments" maxLength={100}/><KindSelect/><Field name="address" label="Address" placeholder="Street, barangay, city" maxLength={500}/><Submit pending={pending} label="Add property"/></form>;}
export function UnitForm({properties}:{properties:{id:string;name:string;kind:string}[]}){
  const [selected,setSelected]=useState('');
  const [state,action,pending]=useActionState(async(previous:ActionState,form:FormData)=>{
    const result=await addUnit(previous,form);
    if(result.success)setSelected('');
    return result;
  },{});
  const property=properties.find(p=>p.id===selected);
  return <form action={action} className="form">
    <Result state={state}/>
    <div className="field"><label htmlFor="property_id">Property</label><select name="property_id" id="property_id" required value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select property</option>{properties.map(p=><option value={p.id} key={p.id}>{p.name} · {propertyLabel(p.kind)}</option>)}</select></div>
    <Field name="name" label="Unit name or number" placeholder="Room 101" maxLength={100}/>
    <div className="field"><label htmlFor="capacity">Maximum occupancy (people)</label><input name="capacity" id="capacity" type="number" min={1} max={100} step={1} required defaultValue={1}/><p className="form-note">Maximum number of people who can live in this unit.</p></div>
    <Field name="rent" label="Monthly rent (₱)" placeholder="4500.00"/>
    {property?<AmenitySelector key={property.id} options={amenitiesFor(property.kind)}/>:<p className="form-note">Choose a property to see the available inclusion options.</p>}
    <Submit pending={pending} label="Add rental unit"/>
  </form>;
}

export function DeleteAccountForm({passwordRequired}:{passwordRequired:boolean}) {
  const [state, action, pending] = useActionState(deleteAccount, {});
  return <form action={action} className="form">
    <Result state={state}/>
    {passwordRequired ? <Field name="password" type="password" label="Current password" autoComplete="current-password" maxLength={128}/> :
      <p className="form-note">For your security, you must have signed in within the last five minutes. Sign out and sign in again if needed.</p>}
    <div className="field">
      <label htmlFor="confirmation">Type DELETE to confirm</label>
      <input id="confirmation" name="confirmation" required pattern="DELETE" maxLength={6} autoComplete="off" spellCheck={false} placeholder="DELETE"/>
    </div>
    <button className="button button-danger full" type="submit" disabled={pending}>{pending?'Deleting account…':'Permanently delete my account'}</button>
  </form>;
}
