'use client';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <div className="dashboard-content"><div className="empty-state"><h3>We couldn’t load your workspace</h3><p>Check your connection and Supabase configuration, then try again.</p><button className="button button-primary" onClick={reset}>Try again</button></div></div>;}
