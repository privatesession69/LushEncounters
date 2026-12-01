import { z } from 'zod';
const list = z.string().transform(s => s.split(',').map(x => x.trim()).filter(Boolean));
export const trainerSchema = z.object({
  name: z.string().trim().min(3, 'Name must be at least 3 characters'),
  bio: z.string().trim().min(10, 'Biography must be at least 10 characters'),
  expertise: list.refine(a => a.length > 0, 'Add at least one expertise'),
  gyms: list,
});
export const locationSchema = z.object({ address: z.string().trim().min(5, 'Address must be at least 5 characters') });
