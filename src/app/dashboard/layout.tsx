import { Shell } from '@/components/shell';
import { requireWorkspace } from '@/lib/workspace';
export const metadata={title:'Dashboard',robots:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){const {db,organization,user}=await requireWorkspace();const tenant=await db.from('organization_members').select('organization_id').eq('user_id',user.id).eq('role','tenant').limit(1).maybeSingle();return <Shell alternateHref={tenant.data?'/tenant':undefined} userId={user.id} organization={organization.name} user={String(user.user_metadata?.full_name??user.email??'Owner')}>{children}</Shell>;}
