-- Migration 001: sign-in support.
-- Adds a password hash, a role and a last-login time to employees.
-- Run after schema.sql (and seed.sql if you want demo data):
--   psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/001_auth.sql

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS role character varying(20) NOT NULL DEFAULT 'requester',
  ADD COLUMN IF NOT EXISTS last_login_at timestamp without time zone;

ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_role_check;
ALTER TABLE public.employees
  ADD CONSTRAINT employees_role_check CHECK (role IN ('requester', 'agent', 'admin'));

-- Sign-in looks the account up by lower-case email
CREATE UNIQUE INDEX IF NOT EXISTS employees_email_lower_idx
  ON public.employees (lower(email));

COMMIT;
