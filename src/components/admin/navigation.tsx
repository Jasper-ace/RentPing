'use client';
import Link,{useLinkStatus,type LinkProps} from 'next/link';
import type {ReactNode} from 'react';

export type AdminLoadingVariant='overview'|'directory'|'queue'|'audit'|'detail';
function Pending({variant}:{variant:AdminLoadingVariant}){const {pending}=useLinkStatus();return <span data-admin-target={variant} data-admin-pending={pending?'true':undefined} aria-hidden="true" hidden/>;}

// Keep private routes fresh. The shell already contains their lightweight UI.
export function AdminLink({variant,children,...props}:LinkProps&{variant:AdminLoadingVariant;children:ReactNode;className?:string;'aria-current'?:'page'}){
  return <Link {...props} prefetch={false}>{children}<Pending variant={variant}/></Link>;
}
