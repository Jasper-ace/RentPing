import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/config';
export default function robots():MetadataRoute.Robots{return {rules:{userAgent:'*',allow:'/',disallow:['/dashboard/','/onboarding','/auth/','/tenant/','/landlord/','/invite/','/account/','/admin/','/reset-password']},sitemap:`${siteUrl()}/sitemap.xml`};}
