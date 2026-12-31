'use client';
import {useState} from 'react';
import Link,{useLinkStatus} from 'next/link';
import {usePathname} from 'next/navigation';
import {LayoutDashboard,Building2,ShieldCheck,ClipboardList,Menu,LogOut,LockKeyhole} from 'lucide-react';
import {Brand} from '@/components/brand';
import {SessionRefresh} from '@/components/session-refresh';
import {AdminLoading} from './loading';
import {adminSignOut} from '@/app/admin/actions';
const links=[{href:'/admin',label:'Overview',Icon:LayoutDashboard,variant:'overview'},{href:'/admin/landlords',label:'Landlords',Icon:Building2,variant:'directory'},{href:'/admin/verifications',label:'Verifications',Icon:ShieldCheck,variant:'queue'},{href:'/admin/audit',label:'Review activity',Icon:ClipboardList,variant:'audit'}] as const;
function NavigationHint({variant}:{variant:string}){const {pending}=useLinkStatus();return <span className={'sidebar-navigation-hint'+(pending?' pending':'')} data-admin-target={variant} data-admin-pending={pending?'true':undefined} aria-hidden="true"/>;}
export function AdminShell({name,children}:{name:string;children:React.ReactNode}){
  const path=usePathname(),[mobile,setMobile]=useState(false);
  return <div className="dashboard-shell admin-shell"><SessionRefresh/>{mobile&&<button className="overlay" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'mobile-open':'')}><Brand href="/admin" prefetch={false}/><div className="workspace-switch"><span className="avatar admin-workspace-icon"><ShieldCheck size={20}/></span><div><strong>Administration</strong><small>Super admin</small></div></div><h4>Platform</h4><nav className="side-links" aria-label="Admin navigation">{links.map(({href,label,Icon,variant})=>{const active=href==='/admin'?path===href:path===href||path.startsWith(href+'/');return <Link key={href} href={href} prefetch={false} className={'side-link '+(active?'active':'')} aria-current={active?'page':undefined} onClick={()=>setMobile(false)}><Icon size={19}/><span>{label}</span><NavigationHint variant={variant}/></Link>;})}</nav><div className="sidebar-bottom"><form action={adminSignOut}><button className="side-link full"><LogOut size={18}/> Sign out</button></form></div></aside>
    <div className="shell-content"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Menu size={20}/></button><span>{links.find(l=>l.href===path||l.href!=='/admin'&&path.startsWith(l.href))?.label??'Administration'}</span></div><div className="topbar-right"><span className="admin-session-badge"><LockKeyhole size={14}/> <span>MFA verified</span></span><span className="avatar" title={name}>{name.slice(0,2).toUpperCase()}</span></div></header><main id="main"><div className="admin-route-content">{children}</div>{[...links.map(l=>l.variant),'detail' as const].map(variant=><div key={variant} className="admin-route-loading" data-admin-skeleton={variant}><AdminLoading variant={variant}/></div>)}</main></div>
  </div>;
}
