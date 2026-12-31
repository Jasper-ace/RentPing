import {Shell} from '@/components/shell';
import {requireTenant} from '@/lib/tenant';
export const metadata={title:'Tenant portal',robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){
  const {user,connectedOrganizations,isOwner,canUseMarketplace}=await requireTenant();
  const organization=connectedOrganizations.length===1?connectedOrganizations[0].name:connectedOrganizations.length?'My rentals':'Rental history';
  return <Shell guideRole="tenant" canUseMarketplace={canUseMarketplace} userId={user.id} organization={organization} workspaceSubtitle={connectedOrganizations.length?undefined:'No active workspace'} user={String(user.user_metadata?.full_name??user.email??'Tenant')} alternateHref={isOwner?'/dashboard':undefined}>{children}</Shell>;
}
