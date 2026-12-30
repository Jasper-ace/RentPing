import { AuthPage } from '@/components/auth-page';
import { portalDestination } from '@/lib/config';
export const metadata={title:'Tenant sign in',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{notice?:string;next?:string}>}){
  const params=await searchParams;
  return <AuthPage mode="login" portal="tenant" notice={params.notice} next={portalDestination('tenant',params.next)}/>;
}
