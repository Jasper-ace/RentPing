import { AuthPage } from '@/components/auth-page';
export const metadata={title:'Sign in',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{notice?:string;next?:string}>}){const params=await searchParams;return <AuthPage mode="login" notice={params.notice} next={params.next}/>;}
