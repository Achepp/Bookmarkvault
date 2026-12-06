-- Multi-Account Google Drive Encrypted Token Store (server-side service_role only)
-- Stores ONLY encrypted OAuth tokens per user so connected Drive accounts sync across PC & Mobile.
-- Drive files and folders are NEVER stored in Supabase; they are read/edited directly via Google Drive API.

CREATE TABLE IF NOT EXISTS public.drive_accounts (
  id TEXT NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  google_email TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  scope TEXT,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_drive_accounts_user_email
  ON public.drive_accounts (user_id, lower(google_email));

DROP TRIGGER IF EXISTS trg_drive_accounts_updated_at ON public.drive_accounts;
CREATE TRIGGER trg_drive_accounts_updated_at
  BEFORE UPDATE ON public.drive_accounts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Strict server-only access (zero client RLS exposure, matching drive_tokens)
ALTER TABLE public.drive_accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.drive_accounts FROM anon, authenticated;
GRANT ALL ON TABLE public.drive_accounts TO service_role;

NOTIFY pgrst, 'reload schema';
