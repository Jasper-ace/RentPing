import Link from 'next/link';
import { House } from 'lucide-react';
export function Brand({href='/',prefetch}:{href?:string;prefetch?:boolean}) {return <Link className="brand" href={href} prefetch={prefetch} aria-label="RentPing home"><span className="brand-mark"><House size={21} strokeWidth={2.3}/><i/></span><span>Rent<span className="brand-blue">Ping</span></span></Link>;}
