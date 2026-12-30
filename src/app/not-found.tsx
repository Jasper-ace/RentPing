import Link from 'next/link';
import { Brand } from '@/components/brand';
export default function NotFound(){return <main id="main" className="info-page"><Brand/><h1 style={{marginTop:32}}>Page not found</h1><p>The page may have moved or you may not have access to this record.</p><Link className="button button-primary" href="/">Return home</Link></main>;}
