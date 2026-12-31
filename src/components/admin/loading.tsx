import type {ReactNode} from 'react';

function Bar({width}:{width:string}){return <span className="workspace-skeleton-bar" style={{width}}/>;}
function Panel({children}:{children:ReactNode}){return <div className="panel workspace-skeleton-panel">{children}</div>;}
function Rows({count=5}:{count?:number}){return <>{Array.from({length:count},(_,i)=><div className="workspace-skeleton-table-row" key={i}><Bar width="34%"/><Bar width="24%"/><Bar width="18%"/></div>)}</>;}

/** Bundled, static loading UI; it does not request directory, review or ID data. */
export function AdminLoading({variant='overview'}:{variant?:'overview'|'directory'|'queue'|'audit'|'detail'}){
  const name={overview:'platform overview',directory:'landlords',queue:'verification queue',audit:'review activity',detail:'verification details'}[variant];
  return <div className="dashboard-content admin-content workspace-loading admin-loading" role="status" aria-live="polite" aria-busy="true">
    <span className="workspace-loading-announcement">Loading {name}.</span>
    <div aria-hidden="true">
      <div className="workspace-skeleton-heading"><Bar width="min(245px, 65%)"/><Bar width="min(420px, 90%)"/></div>
      {variant==='overview'?<><div className="metric-grid">{[0,1,2,3].map(i=><div key={i} className="metric workspace-skeleton-panel"><Bar width="68%"/><Bar width="38%"/><Bar width="82%"/></div>)}</div><div className="admin-overview-grid"><Panel><Bar width="45%"/><Rows count={4}/></Panel><Panel><Bar width="55%"/><Rows count={5}/></Panel></div></>:variant==='detail'?<div className="verification-layout"><Panel><Bar width="45%"/><Rows count={4}/><span className="workspace-skeleton-large"/></Panel><Panel><Bar width="60%"/><Bar width="90%"/><div className="workspace-skeleton-field"><Bar width="45%"/><span/></div><span className="workspace-skeleton-control"/></Panel></div>:<>
        {variant==='queue'&&<div className="admin-filter-tabs">{[0,1,2,3,4,5].map(i=><span className="workspace-skeleton-bar" key={i} style={{width:76,height:35}}/>)}</div>}
        <Panel>{variant==='directory'&&<span className="workspace-skeleton-control" style={{width:'min(100%, 420px)'}}/>}<Bar width="65%"/><Rows count={6}/></Panel>
      </>}
    </div>
  </div>;
}
