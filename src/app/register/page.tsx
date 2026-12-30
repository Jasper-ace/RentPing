import { AuthPage } from '@/components/auth-page';
export const metadata={title:'Create account',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{next?:string}>}){return <AuthPage mode="register" next={(await searchParams).next}/>;}
