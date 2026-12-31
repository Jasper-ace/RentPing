'use client';

import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import {usePathname,useRouter} from 'next/navigation';
import Link,{useLinkStatus} from 'next/link';
import { Building2, LayoutDashboard, DoorOpen, Menu, PanelLeftClose, PanelLeftOpen, Moon, Sun, LogOut, Settings, ArrowLeft, ChevronsUpDown, CircleHelp, Users, Wallet, ArrowLeftRight, ShieldCheck } from 'lucide-react';
import { Brand } from './brand';
import { SessionRefresh } from './session-refresh';
import { logout } from '@/app/actions';
import { VirtualGuide } from './tour/virtual-guide';
import type { TourRole } from './tour/model';

const subscribeHydration = () => () => {};
const clientHydrated = () => true;
const serverHydrated = () => false;

function NavigationHint(){
  const {pending}=useLinkStatus();
  return <span className={'sidebar-navigation-hint'+(pending?' pending':'')} aria-hidden="true"/>;
}

export function Shell({ organization, user, userId, demo = false, guideRole = 'owner', alternateHref, workspaceSubtitle, canUseMarketplace = true, children }: {
  organization: string; user: string; userId?: string; demo?: boolean; guideRole?: TourRole; alternateHref?: string; workspaceSubtitle?: string; canUseMarketplace?: boolean; children: React.ReactNode;
}) {
  const path = usePathname();
  const router=useRouter();
  // Warm the likely overview/properties transition and links the user intends
  // to open; do not load all private pages or prefetch another portal.
  const prefetchIntent=(href:string)=>{
    if(!demo&&href!==path&&process.env.NODE_ENV==='production')router.prefetch(href,{kind:'full'});
  };
  const likelyNext=guideRole==='owner'&&!demo?(path==='/dashboard'?'/dashboard/properties':path==='/dashboard/properties'?'/dashboard':null):null;
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const [tourVersion, setTourVersion] = useState(0);
  const hydrated = useSyncExternalStore(subscribeHydration, clientHydrated, serverHydrated);
  const app = useRef<HTMLDivElement>(null);
  const closeGuide = useCallback(() => setMobile(false), []);
  const initials = organization.slice(0, 2).toUpperCase();
  const links = demo
    ? [{ path: '/demo', label: 'Overview', Icon: LayoutDashboard }]
    : guideRole === 'tenant' ? [{path:'/tenant',label:'My rentals',Icon:LayoutDashboard},...(canUseMarketplace?[{path:'/marketplace',label:'Find rentals',Icon:Building2},{path:'/marketplace/applications',label:'My applications',Icon:Users}]:[]),{path:'/tenant/payments',label:'Rent & payments',Icon:Wallet},{path:'/tenant/settings',label:'Settings',Icon:Settings}]
    : [{ path: '/dashboard', label: 'Overview', Icon: LayoutDashboard }, { path: '/dashboard/properties', label: 'Properties', Icon: Building2 }, { path: '/dashboard/units', label: 'Rental units', Icon: DoorOpen }, {path:'/dashboard/listings',label:'Rental listings',Icon:Building2}, {path:'/dashboard/tenants',label:'Tenants',Icon:Users}, {path:'/dashboard/verification',label:'Identity verification',Icon:ShieldCheck}, { path: '/dashboard/settings', label: 'Settings', Icon: Settings }];

  return <>
    {!demo&&<SessionRefresh/>}
    <div ref={app} className={'dashboard-shell' + (dark ? ' dark' : '')}>
      {mobile && <button className="overlay" aria-label="Close navigation" onClick={() => setMobile(false)}/>}
      <aside className={'sidebar ' + (collapsed ? 'collapsed ' : '') + (mobile ? 'mobile-open' : '')}>
        <Brand href={demo ? '/' : guideRole==='tenant'?'/tenant':'/dashboard'}/>
        <div className="workspace-switch">
          <span className="avatar">{initials}</span>
          <div style={{ minWidth: 0, overflow: 'hidden' }}>
            <span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{organization}</span>
            <small>{workspaceSubtitle??(demo ? 'Demo workspace' : guideRole==='tenant'?'Tenant workspace':'Owner workspace')}</small>
          </div>
          <ChevronsUpDown size={15}/>
        </div>
        <h4>Workspace</h4>
        <nav className="side-links" aria-label="Workspace navigation">
          {links.map(({ path: href, label, Icon }) => <Link onClick={() => setMobile(false)} href={href} prefetch={href===likelyNext?true:false}
            onPointerEnter={()=>prefetchIntent(href)} onFocus={()=>prefetchIntent(href)} onTouchStart={()=>prefetchIntent(href)}
            data-tour-nav={href}
            className={'side-link ' + ((path === href || (href !== '/dashboard' && href !== '/tenant' && path.startsWith(href + '/'))) ? 'active' : '')}
            aria-current={path === href ? 'page' : undefined} title={label} key={href}><Icon size={19}/><span>{label}</span><NavigationHint/></Link>)}
        </nav>
        <div className="sidebar-bottom">{alternateHref&&<Link href={alternateHref} prefetch={false} className="side-link"><ArrowLeftRight size={18}/><span>{guideRole==='tenant'?'Landlord portal':'Tenant portal'}</span></Link>}
          {demo ? <Link className="side-link" href="/"><ArrowLeft size={18}/><span>Back to homepage</span></Link>
            : <form action={logout}><input type="hidden" name="next" value={guideRole==='tenant'?'/tenant':'/dashboard'}/><button className="side-link full" title="Sign out"><LogOut size={18}/><span>Sign out</span></button></form>}
        </div>
      </aside>
      <div className="shell-content">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-button desktop-menu" data-tour="sidebar-toggle"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>
              {collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
            </button>
            <button type="button" className="icon-button mobile-menu" data-tour="sidebar-toggle"
              aria-label="Open navigation" onClick={() => setMobile(true)}><Menu size={19}/></button>
            <span>{links.find(l => l.path === path)?.label ?? 'Workspace'}</span>
          </div>
          <div className="topbar-right">
            <button type="button" className="icon-button" data-tour-replay title="Replay product tour"
              aria-label="Replay product tour" disabled={!hydrated} onClick={() => setTourVersion(v => v + 1)}><CircleHelp size={19}/></button>
            <button className="icon-button" type="button" data-tour="theme" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
              onClick={() => setDark(!dark)}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
            <span className="avatar" title={user}>{user.slice(0, 2).toUpperCase()}</span>
          </div>
        </header>
        {demo && <div className="demo-banner"><span><strong>Demo workspace:</strong> all figures and tenant names are illustrative.</span><Link className="button button-primary" href="/register">Create account</Link></div>}
        <main id="main">{children}</main>
      </div>
    </div>
    <VirtualGuide key={tourVersion} name={user} role={demo ? 'demo' : guideRole} userId={userId}
      manual={tourVersion > 0} app={app} onClose={closeGuide}/>
  </>;
}

