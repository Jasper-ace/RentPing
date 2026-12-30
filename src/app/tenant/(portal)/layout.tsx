import {Shell} from '@/components/shell';
import {requireTenant} from '@/lib/tenant';
export const metadata={title:'Tenant portal',robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){
  const {user,organizations,isOwner}=await requireTenant();
  return <Shell guideRole="tenant" userId={user.id} organization={organizations.length===1?organizations[0].name:'My rentals'} user={String(user.user_metadata?.full_name??user.email??'Tenant')} alternateHref={isOwner?'/dashboard':undefined}>{children}</Shell>;
}
