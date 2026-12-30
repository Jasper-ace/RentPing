import { AuthPage } from '@/components/auth-page';
import { requireUser } from '@/lib/workspace';
export const metadata={title:'Reset password',robots:{index:false,follow:false}};
export default async function Page(){await requireUser();return <AuthPage mode="reset"/>;}
