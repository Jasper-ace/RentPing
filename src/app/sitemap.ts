import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/config';
export default function sitemap():MetadataRoute.Sitemap{return ['','/features','/pricing','/demo','/contact','/privacy','/terms'].map(path=>({url:`${siteUrl()}${path}`,changeFrequency:'monthly',priority:path?0.6:1}));}
