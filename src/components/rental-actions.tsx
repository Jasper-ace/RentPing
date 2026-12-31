'use client';

import {useActionState, useState} from 'react';
import {Trash2, LogOut, Check, X} from 'lucide-react';
import {deleteUnit, requestRentalLeave, resolveRentalLeave, type ActionState} from '@/app/actions';

function Result({state}:{state:ActionState}){
  return <>{state.error&&<p className="form-result error" role="alert">{state.error}</p>}{state.success&&<p className="form-result success" role="status">{state.success}</p>}</>;
}
export function DeleteUnitButton({id,name,blocked}:{id:string;name:string;blocked:boolean}){
  const [state,action,pending]=useActionState(deleteUnit,{});
  const [confirm,setConfirm]=useState(false);
  if(blocked)return <span className="form-note">Active rental</span>;
  return <form action={action} className="rental-action-form" onSubmit={e=>{if(!confirm)e.preventDefault();}}>
    <input type="hidden" name="unit_id" value={id}/>
    {!confirm?<button type="button" className="button button-danger-outline rental-small-button" aria-label={'Delete '+name} onClick={()=>setConfirm(true)}><Trash2 size={15}/> Delete</button>:<div className="rental-confirm"><p>Remove {name}? Existing rental and payment history will be kept.</p><div className="rental-action-buttons"><button type="button" className="button button-outline rental-small-button" onClick={()=>setConfirm(false)} disabled={pending}>Cancel</button><button type="submit" className="button button-danger rental-small-button" disabled={pending}>{pending?'Removing...':'Confirm delete'}</button></div></div>}
    <Result state={state}/>
  </form>;
}
export function LeaveRentalButton({id}:{id:string}){
  const [state,action,pending]=useActionState(requestRentalLeave,{});
  const [confirm,setConfirm]=useState(false);
  return <form action={action} className="rental-action-form" onSubmit={e=>{if(!confirm)e.preventDefault();}}>
    <input type="hidden" name="lease_id" value={id}/>
    {!confirm?<button type="button" className="button button-danger-outline" onClick={()=>setConfirm(true)}><LogOut size={16}/> Leave rental</button>:<div className="rental-confirm"><p>Send a request to your landlord? Your agreement stays active until they approve it. Previous bills and records remain available.</p><div className="rental-action-buttons"><button type="button" className="button button-outline" disabled={pending} onClick={()=>setConfirm(false)}>Cancel</button><button type="submit" className="button button-danger" disabled={pending}>{pending?'Sending...':'Request to leave'}</button></div></div>}
    <Result state={state}/>
  </form>;
}
export function ResolveLeaveButtons({id}:{id:string}){
  const [state,action,pending]=useActionState(resolveRentalLeave,{});
  const [decision,setDecision]=useState<'approved'|'rejected'|null>(null);
  return <form action={action} className="rental-action-form" onSubmit={e=>{if(!decision)e.preventDefault();}}>
    <input type="hidden" name="lease_id" value={id}/>
    {!decision?<div className="rental-action-buttons"><button type="button" className="button button-primary rental-small-button" onClick={()=>setDecision('approved')}><Check size={15}/> Approve</button><button type="button" className="button button-outline rental-small-button" onClick={()=>setDecision('rejected')}><X size={15}/> Decline</button></div>:<div className="rental-confirm"><input type="hidden" name="decision" value={decision}/><p>{decision==='approved'?'End this rental agreement now? The unit’s available capacity will update; existing payment records remain.':'Decline this leave request? The rental stays active.'}</p><div className="rental-action-buttons"><button type="button" className="button button-outline rental-small-button" onClick={()=>setDecision(null)} disabled={pending}>Cancel</button><button type="submit" className="button button-primary rental-small-button" disabled={pending}>{pending?'Saving...':'Confirm '+(decision==='approved'?'approval':'decline')}</button></div></div>}
    <Result state={state}/>
  </form>;
}
