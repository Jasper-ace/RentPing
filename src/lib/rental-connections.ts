type RentalConnection = {organization_id:string; status:string; ends_on:string|null; leave_status?:string|null};
type Workspace = {id:string};

/** Agreement state, not an authorization membership, determines occupancy and connection. */
export function isActiveRental(agreement:RentalConnection,today:string){
  return agreement.status==='active' && agreement.leave_status!=='approved' &&
    (!agreement.ends_on || agreement.ends_on>=today);
}

/** Keep workspaces with historic records accessible without describing them as connected. */
export function classifyTenantWorkspaces<T extends Workspace>(workspaces:readonly T[],agreements:readonly RentalConnection[],today:string){
  const connectedIds=new Set(agreements.filter(a=>isActiveRental(a,today)).map(a=>a.organization_id));
  return {
    connectedOrganizations:workspaces.filter(o=>connectedIds.has(o.id)),
    previousOrganizations:workspaces.filter(o=>!connectedIds.has(o.id)),
  };
}
