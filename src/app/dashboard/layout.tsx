import { Shell } from '@/components/shell';
import { requireWorkspace } from '@/lib/workspace';
export const metadata={title:'Dashboard',robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){const {organization,user,hasTenantMembership}=await requireWorkspace();return <Shell alternateHref={hasTenantMembership?'/tenant':undefined} userId={user.id} organization={organization.name} user={String(user.user_metadata?.full_name??user.email??'Owner')}>{children}</Shell>;}
