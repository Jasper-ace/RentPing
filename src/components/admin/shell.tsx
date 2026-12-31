'use client';
import {useState} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {LayoutDashboard,Building2,ShieldCheck,ClipboardList,Menu,LogOut,LockKeyhole} from 'lucide-react';
import {Brand} from '@/components/brand';
import {SessionRefresh} from '@/components/session-refresh';
import {adminSignOut} from '@/app/admin/actions';
const links=[{href:'/admin',label:'Overview',Icon:LayoutDashboard},{href:'/admin/landlords',label:'Landlords',Icon:Building2},{href:'/admin/verifications',label:'Verifications',Icon:ShieldCheck},{href:'/admin/audit',label:'Review activity',Icon:ClipboardList}];
export function AdminShell({name,children}:{name:string;children:React.ReactNode}){
  const path=usePathname(),[mobile,setMobile]=useState(false);
  return <div className="dashboard-shell admin-shell"><SessionRefresh/>{mobile&&<button className="overlay" aria-label="Close navigation" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'mobile-open':'')}><Brand href="/admin"/><div className="workspace-switch"><span className="avatar admin-workspace-icon"><ShieldCheck size={20}/></span><div><strong>Administration</strong><small>Super admin</small></div></div><h4>Platform</h4><nav className="side-links" aria-label="Admin navigation">{links.map(({href,label,Icon})=>{const active=href==='/admin'?path===href:path.startsWith(href);return <Link key={href} href={href} prefetch={false} className={'side-link '+(active?'active':'')} aria-current={active?'page':undefined} onClick={()=>setMobile(false)}><Icon size={19}/><span>{label}</span></Link>;})}</nav><div className="sidebar-bottom"><form action={adminSignOut}><button className="side-link full"><LogOut size={18}/> Sign out</button></form></div></aside>
    <div className="shell-content"><header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={()=>setMobile(true)}><Menu size={20}/></button><span>{links.find(l=>l.href===path||l.href!=='/admin'&&path.startsWith(l.href))?.label??'Administration'}</span></div><div className="topbar-right"><span className="admin-session-badge"><LockKeyhole size={14}/> <span>MFA verified</span></span><span className="avatar" title={name}>{name.slice(0,2).toUpperCase()}</span></div></header><main id="main">{children}</main></div>
  </div>;
}
