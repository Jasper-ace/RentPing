import type {ReactNode} from 'react';

function Bar({width}:{width:string}){return <span className="workspace-skeleton-bar" style={{width}}/>;}
function SkeletonPanel({children}:{children:ReactNode}){return <div className="panel workspace-skeleton-panel">{children}</div>;}

export function WorkspaceLoading({variant='overview'}:{variant?:'overview'|'properties'|'units'|'tenant'}){
  return <div className="dashboard-content workspace-loading" role="status" aria-live="polite" aria-busy="true">
    <span className="workspace-loading-announcement">Loading {variant==='properties'?'properties':variant==='units'?'rental units':'your workspace'}…</span>
    <div aria-hidden="true">
      <div className="workspace-skeleton-heading"><Bar width="min(220px, 55%)"/><Bar width="min(380px, 85%)"/></div>
      {variant==='properties'?<div className="management-grid">
        <div className="property-grid">{[0,1].map(i=><SkeletonPanel key={i}><span className="workspace-skeleton-icon"/><Bar width="65%"/><Bar width="30%"/><Bar width="80%"/></SkeletonPanel>)}</div>
        <SkeletonPanel><Bar width="60%"/><Bar width="85%"/>{[0,1,2].map(i=><div className="workspace-skeleton-field" key={i}><Bar width="45%"/><span/></div>)}<span className="workspace-skeleton-control"/></SkeletonPanel>
      </div>:variant==='units'?<div className="management-grid unit-management-grid">
        <SkeletonPanel><Bar width="40%"/><Bar width="60%"/>{[0,1,2].map(i=><div className="workspace-skeleton-table-row" key={i}><Bar width="34%"/><Bar width="25%"/><Bar width="22%"/></div>)}</SkeletonPanel>
        <SkeletonPanel><Bar width="65%"/>{[0,1,2].map(i=><div className="workspace-skeleton-field" key={i}><Bar width="40%"/><span/></div>)}<span className="workspace-skeleton-control"/></SkeletonPanel>
      </div>:<>
        <div className="metric-grid">{Array.from({length:variant==='tenant'?3:4},(_,i)=><div className="metric workspace-skeleton-panel" key={i}><Bar width="70%"/><Bar width="55%"/><Bar width="85%"/></div>)}</div>
        <div className="chart-grid"><SkeletonPanel><Bar width="40%"/><Bar width="65%"/><div className="workspace-skeleton-large"/></SkeletonPanel><SkeletonPanel><Bar width="55%"/><Bar width="70%"/><div className="workspace-skeleton-large"/></SkeletonPanel></div>
      </>}
    </div>
  </div>;
}
