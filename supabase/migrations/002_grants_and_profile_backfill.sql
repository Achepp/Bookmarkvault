-- Grant schema & table privileges so RLS policies can be evaluated for authenticated users
-- while keeping public.drive_tokens restricted to service_role only.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE ON TABLE public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.drive_connections TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.folders TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bookmarks TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tags TO authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.bookmark_tags TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.upload_jobs TO authenticated;
GRANT SELECT, INSERT ON TABLE public.audit_events TO authenticated;

-- Keep encrypted Drive tokens strictly server-side
REVOKE ALL ON TABLE public.drive_tokens FROM anon, authenticated;

GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Backfill profiles for any auth.users created before 001_initial_schema.sql ran
INSERT INTO public.profiles (id, full_name, email, avatar_url)
SELECT
  u.id,
  COALESCE(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.email,
  COALESCE(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

NOTIFY pgrst, 'reload schema';
