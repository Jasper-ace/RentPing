'use client';

import {useActionState,useState} from 'react';
import {Check,Copy,Link2,UserPlus} from 'lucide-react';
import {acceptTenantInvitation,createTenantInvitation,revokeTenantInvitation,type ActionState} from '@/app/actions';
import {peso} from '@/lib/format';

type Unit={id:string;name:string;property:string;monthly_rent_centavos:number;capacity:number;occupied:number};
function Result({state}:{state:ActionState}) {
  return <>{state.error&&<p className="form-result error" role="alert">{state.error}</p>}{state.success&&<p className="form-result success" role="status">{state.success}</p>}</>;
}

export function InviteTenantForm({units,today}:{units:Unit[];today:string}){
  const [selected,setSelected]=useState('');
  const [copied,setCopied]=useState('');
  const [state,action,pending]=useActionState(async (previous:ActionState,form:FormData)=>{
    const result=await createTenantInvitation(previous,form);
    if(result.invitationUrl) {setSelected('');setCopied('');}
    return result;
  },{});
  const unit=units.find(u=>u.id===selected);
  return <form action={action} className="form">
    <Result state={state}/>
    {state.invitationUrl&&<div className="invitation-link-result">
      <strong><Link2 size={16}/> Share invitation</strong>
      <div className="field"><label htmlFor="invitation-url">One-time invitation link</label><input id="invitation-url" readOnly value={state.invitationUrl} onFocus={e=>e.currentTarget.select()}/></div>
      <button type="button" className="button button-outline full" onClick={async()=>{try{await navigator.clipboard.writeText(state.invitationUrl!);setCopied(state.invitationUrl!);}catch{document.getElementById('invitation-url')?.focus();}}}>{copied===state.invitationUrl?<Check size={16}/>:<Copy size={16}/>} {copied===state.invitationUrl?'Copied':'Copy invitation link'}</button>
      <p className="form-note">Copy the link now; for security it is not stored in readable form. You can revoke the invitation and create another if needed.</p>
    </div>}
    <div className="field"><label htmlFor="invite-email">Tenant email</label><input id="invite-email" name="email" required type="email" placeholder="tenant@example.com" autoComplete="email" maxLength={254}/></div>
    <div className="field"><label htmlFor="invite-unit">Rental unit</label><select name="unit" id="invite-unit" required value={selected} onChange={e=>setSelected(e.target.value)}>
      <option value="">Choose a unit</option>{units.map(u=><option key={u.id} value={u.id} disabled={u.occupied>=u.capacity}>{u.property} · {u.name} ({u.occupied}/{u.capacity} assigned)</option>)}
    </select></div>
    {unit&&<div className="invite-rent-summary"><span>Monthly rent</span><strong>{peso(unit.monthly_rent_centavos)}</strong></div>}
    <div className="form-grid">
      <div className="field"><label htmlFor="starts-on">Rental start date</label><input id="starts-on" name="startsOn" type="date" defaultValue={today} required/></div>
      <div className="field"><label htmlFor="due-day">Monthly due day</label><input id="due-day" name="dueDay" type="number" defaultValue={1} min={1} max={28} required/></div>
    </div>
    <p className="form-note">The invitation expires in seven days and can only be accepted by the verified email address above. No rent is billed on acceptance.</p>
    <button type="submit" className="button button-primary full" disabled={pending||!units.some(u=>u.occupied<u.capacity)}><UserPlus size={17}/>{pending?'Creating invitation…':'Generate invitation link'}</button>

  </form>;
}

export function RevokeInvitation({id}:{id:string}){
  const [state,action,pending]=useActionState(revokeTenantInvitation,{});
  return <form action={action} className="invitation-revoke"><input type="hidden" name="invitation" value={id}/><button className="button button-outline" type="submit" disabled={pending}>{pending?'Revoking…':'Revoke'}</button><Result state={state}/></form>;
}

export function AcceptInvitation({token}:{token:string}){
  const [state,action,pending]=useActionState(acceptTenantInvitation,{});
  return <form action={action} className="form"><Result state={state}/><input type="hidden" name="token" value={token}/><button className="button button-primary full" type="submit" disabled={pending}>{pending?'Connecting your rental…':'Accept invitation and open tenant portal'}</button></form>;
}
