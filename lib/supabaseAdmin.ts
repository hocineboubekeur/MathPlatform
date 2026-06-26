import 'server-only';
import { createClient } from '@supabase/supabase-js';

// WARNING: server-only. Never import this in client components or pages.
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);