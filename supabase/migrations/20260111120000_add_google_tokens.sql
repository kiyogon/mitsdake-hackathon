-- Add Google OAuth tokens to users table
-- These tokens are needed because Supabase SSR doesn't persist provider_token in cookies

ALTER TABLE users
ADD COLUMN google_access_token TEXT,
ADD COLUMN google_refresh_token TEXT,
ADD COLUMN google_token_expires_at TIMESTAMPTZ;
