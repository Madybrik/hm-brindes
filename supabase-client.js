
const SUPABASE_URL = 'https://lclzpcmtdqekvxsvabkz.supabase.co';

const SUPABASE_ANON_KEY = 'sb_publishable_6XqnMst-_jRnScDl3rpMVg_U-36kZOD';

window.hmSupabase = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);
