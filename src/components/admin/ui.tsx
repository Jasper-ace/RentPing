import {BadgeCheck,ShieldCheck,ShieldAlert,Clock3} from 'lucide-react';
import {statusLabel,statusTone} from '@/lib/verification-model';
export function IdentityVerifiedIcon({label}:{label?:string}){return <BadgeCheck size={16} className="identity-verified-icon" fill="currentColor" role={label?"img":undefined} aria-label={label} aria-hidden={!label}/>;}
export function VerificationBadge({status,showVerifiedIcon=true}:{status:string;showVerifiedIcon?:boolean}){return <span className={'badge admin-status '+statusTone(status)}>{status==='approved'?(showVerifiedIcon?<IdentityVerifiedIcon/>:null):status==='pending'?<Clock3 size={13}/>:status==='rejected'||status==='revoked'?<ShieldAlert size={13}/>:null}{statusLabel(status)}</span>;}
export function displayDate(value?:string|null){return value?new Intl.DateTimeFormat('en-PH',{dateStyle:'medium',timeZone:'Asia/Manila'}).format(new Date(value)):'—';}
export function AdminEmpty({title,description}:{title:string;description:string}){return <div className="empty-state"><span className="empty-icon"><ShieldCheck size={25}/></span><h3>{title}</h3><p>{description}</p></div>;}
