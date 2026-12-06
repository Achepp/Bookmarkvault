-- Bookmark Vault Initial Schema & Row Level Security
-- Implements PRD Section 10 & 11

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper to keep updated_at fresh
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Profiles
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  email TEXT,
  avatar_url TEXT,
  accepted_privacy_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NEW.raw_user_meta_data ->> 'name'),
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NEW.raw_user_meta_data ->> 'picture')
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    avatar_url = EXCLUDED.avatar_url,
    updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Google Drive Connections (public metadata only; never stores raw tokens)
CREATE TABLE IF NOT EXISTS public.drive_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  google_account_email TEXT,
  root_folder_id TEXT,
  images_folder_id TEXT,
  files_folder_id TEXT,
  other_folder_id TEXT,
  connection_status TEXT NOT NULL DEFAULT 'disconnected'
    CHECK (connection_status IN ('connected', 'needs_reconnect', 'disconnected')),
  token_reference TEXT,
  connected_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_drive_connections_updated_at
  BEFORE UPDATE ON public.drive_connections
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Server-Side Encrypted Drive Tokens (zero client RLS access)
CREATE TABLE IF NOT EXISTS public.drive_tokens (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  expires_at TIMESTAMPTZ,
  scope TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Folders
CREATE TABLE IF NOT EXISTS public.folders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#F59E0B',
  icon TEXT DEFAULT 'folder',
  parent_id UUID NULL REFERENCES public.folders(id) ON DELETE SET NULL,
  drive_folder_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_folders_updated_at
  BEFORE UPDATE ON public.folders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. Bookmarks
CREATE TABLE IF NOT EXISTS public.bookmarks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  folder_id UUID NULL REFERENCES public.folders(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('link', 'image', 'file')),
  title TEXT NOT NULL,
  description TEXT,
  notes TEXT,
  url TEXT NULL,
  domain TEXT NULL,
  source_url TEXT NULL,
  drive_file_id TEXT NULL,
  drive_web_view_link TEXT NULL,
  thumbnail_reference TEXT NULL,
  original_filename TEXT NULL,
  mime_type TEXT NULL,
  file_size BIGINT NULL,
  upload_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (upload_status IN ('draft', 'uploading', 'processing', 'saved', 'failed', 'needs_attention')),
  is_favorite BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ NULL
);

CREATE TRIGGER trg_bookmarks_updated_at
  BEFORE UPDATE ON public.bookmarks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 6. Tags
CREATE TABLE IF NOT EXISTS public.tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_user_lower_name
  ON public.tags (user_id, lower(name));

-- 7. Bookmark Tags (Many-to-Many)
CREATE TABLE IF NOT EXISTS public.bookmark_tags (
  bookmark_id UUID NOT NULL REFERENCES public.bookmarks(id) ON DELETE CASCADE,
  tag_id UUID NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
  PRIMARY KEY (bookmark_id, tag_id)
);

-- 8. Upload Jobs (Idempotency & Retry Tracking)
CREATE TABLE IF NOT EXISTS public.upload_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bookmark_id UUID NOT NULL REFERENCES public.bookmarks(id) ON DELETE CASCADE,
  idempotency_key TEXT,
  status TEXT NOT NULL DEFAULT 'uploading'
    CHECK (status IN ('draft', 'uploading', 'processing', 'saved', 'failed', 'needs_attention')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT NULL,
  error_message TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_upload_jobs_user_idempotency
  ON public.upload_jobs (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE TRIGGER trg_upload_jobs_updated_at
  BEFORE UPDATE ON public.upload_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. Minimum Privacy-Safe Product Analytics (PRD Section 17)
CREATE TABLE IF NOT EXISTS public.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_name TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes from PRD Section 10
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_created ON public.bookmarks (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_type_created ON public.bookmarks (user_id, type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_favorite ON public.bookmarks (user_id, is_favorite);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user_folder ON public.bookmarks (user_id, folder_id);
CREATE INDEX IF NOT EXISTS idx_tags_user_name ON public.tags (user_id, name);
CREATE INDEX IF NOT EXISTS idx_bookmark_tags_pair ON public.bookmark_tags (bookmark_id, tag_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_user_created ON public.audit_events (user_id, created_at DESC);

-- Enable Row Level Security on ALL user tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drive_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmarks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmark_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upload_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

-- Policies: profiles
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Policies: drive_connections
CREATE POLICY "drive_connections_select_own" ON public.drive_connections
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "drive_connections_insert_own" ON public.drive_connections
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "drive_connections_update_own" ON public.drive_connections
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "drive_connections_delete_own" ON public.drive_connections
  FOR DELETE USING (auth.uid() = user_id);

-- drive_tokens intentionally has NO client policies (server-side service role only)

-- Policies: folders
CREATE POLICY "folders_select_own" ON public.folders
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "folders_insert_own" ON public.folders
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "folders_update_own" ON public.folders
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "folders_delete_own" ON public.folders
  FOR DELETE USING (auth.uid() = user_id);

-- Policies: bookmarks
CREATE POLICY "bookmarks_select_own" ON public.bookmarks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "bookmarks_insert_own" ON public.bookmarks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "bookmarks_update_own" ON public.bookmarks
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "bookmarks_delete_own" ON public.bookmarks
  FOR DELETE USING (auth.uid() = user_id);

-- Policies: tags
CREATE POLICY "tags_select_own" ON public.tags
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "tags_insert_own" ON public.tags
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tags_update_own" ON public.tags
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "tags_delete_own" ON public.tags
  FOR DELETE USING (auth.uid() = user_id);

-- Policies: bookmark_tags (verify ownership of both bookmark and tag)
CREATE POLICY "bookmark_tags_select_own" ON public.bookmark_tags
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.bookmarks b
      WHERE b.id = bookmark_id AND b.user_id = auth.uid()
    )
  );
CREATE POLICY "bookmark_tags_insert_own" ON public.bookmark_tags
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.bookmarks b
      WHERE b.id = bookmark_id AND b.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.tags t
      WHERE t.id = tag_id AND t.user_id = auth.uid()
    )
  );
CREATE POLICY "bookmark_tags_delete_own" ON public.bookmark_tags
  FOR DELETE USING (
    EXISTS (
      SELECT 1 FROM public.bookmarks b
      WHERE b.id = bookmark_id AND b.user_id = auth.uid()
    )
  );

-- Policies: upload_jobs
CREATE POLICY "upload_jobs_select_own" ON public.upload_jobs
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "upload_jobs_insert_own" ON public.upload_jobs
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "upload_jobs_update_own" ON public.upload_jobs
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Policies: audit_events
CREATE POLICY "audit_events_select_own" ON public.audit_events
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "audit_events_insert_own" ON public.audit_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);
