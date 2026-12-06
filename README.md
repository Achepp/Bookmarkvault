# Bookmark Vault

Personal Link, Image, and File Manager Progressive Web App (PWA) built with Next.js App Router, Tailwind CSS v4, Supabase PostgreSQL, and Google Drive API.

## Features
- **Google Sign-In & Personal Drive Connection**: Connect your own Google Drive (`drive.file` scope) with automatic creation of `Bookmark Vault/Images`, `Bookmark Vault/Files`, and `Bookmark Vault/Other`.
- **Save Links**: URL normalization, SSRF-safe Open Graph metadata extraction, custom title/description/notes, folders, tags, and favorites.
- **Upload Images & Files**: Server-side MIME magic-byte verification, size validation, multipart and resumable Drive uploads, private authenticated file proxy (`/api/drive/file/[id]`), and upload retry without losing draft metadata.
- **PWA & Web Share Target**: Installable PWA with `/sw.js` handling incoming shared URLs, text, and files via `/share`, plus manual fallback instructions.
- **Local Preview Mode**: Try the full UI immediately with IndexedDB + localStorage persistence when Supabase environment variables are not yet configured.

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill in your Supabase and Google OAuth credentials:
   - `NEXT_PUBLIC_APP_URL`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_DRIVE_REDIRECT_URI`
   - `TOKEN_ENCRYPTION_KEY` (32-byte hex or base64 key)
3. Apply `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor.
4. Run development or production build:
   ```bash
   npm run dev
   ```
   or
   ```bash
   npm run build
   npm run start
   ```
