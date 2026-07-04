import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

// Lazily construct the client. Constructing SupabaseClient eagerly at module
// load time means *any* file that transitively imports this module pays the
// cost of client construction (including its realtime/WebSocket setup) even
// if it never touches Supabase — e.g. crashing unrelated unit tests on
// Node <22 where no native WebSocket global exists. Deferring construction
// until first actual use avoids that blast radius; we still only ever build
// one instance per process.
let _supabase: SupabaseClient | undefined;

function getSupabase(): SupabaseClient {
  if (!_supabase) {
    _supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return _supabase;
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    return Reflect.get(getSupabase(), prop, receiver);
  },
});
