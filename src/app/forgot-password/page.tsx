import { AuthPage } from '@/components/auth-page';
export const metadata={title:'Forgot password',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{notice?:string}>}){const {notice}=await searchParams;return <AuthPage mode="forgot" notice={notice==="recovery-expired"?notice:undefined}/>;}
