import {requireAdmin} from '@/lib/admin';
import {AdminShell} from '@/components/admin/shell';
export default async function Layout({children}:{children:React.ReactNode}){const {user}=await requireAdmin();return <AdminShell name={String(user.user_metadata?.full_name??user.email??'Admin')}>{children}</AdminShell>;}
