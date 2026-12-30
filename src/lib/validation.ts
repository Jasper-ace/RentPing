import { z } from 'zod';
export const emailSchema = z.string().trim().email().max(254);
export const passwordSchema = z.string().min(8,'Use at least 8 characters.').max(128);
export const propertySchema = z.object({ name:z.string().trim().min(2).max(100), kind:z.enum(['apartment','boarding_house','dormitory','condominium','house','bedspace']), address:z.string().trim().min(3).max(500) });
export const workspaceSchema = z.object({ ownerName:z.string().trim().min(2).max(100), businessName:z.string().trim().min(2).max(100), firstPropertyName:z.string().trim().max(100), firstPropertyKind:propertySchema.shape.kind, firstPropertyAddress:z.string().trim().max(500), instructions:z.string().trim().max(2000) }).refine(v=>!v.firstPropertyName || (v.firstPropertyName.length>=2 && v.firstPropertyAddress.length>=3),{message:'Enter a property name and address, or skip the first property.'});
