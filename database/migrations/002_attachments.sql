-- Migration 002: ticket attachments.
-- The files themselves live in Dropbox; this table only stores where each one is.
--   psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/002_attachments.sql

BEGIN;

CREATE TABLE IF NOT EXISTS public.ticket_attachments (
  attachment_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ticket_id     bigint NOT NULL REFERENCES public.tickets (ticket_id),
  uploaded_by   bigint REFERENCES public.employees (employee_id),
  original_name character varying(255) NOT NULL,
  stored_path   character varying(300) NOT NULL UNIQUE,
  content_type  character varying(100) NOT NULL,
  size_bytes    integer NOT NULL CHECK (size_bytes > 0),
  created_at    timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ticket_attachments_ticket_idx
  ON public.ticket_attachments (ticket_id);

-- The website's limited database role (created by neon-setup.ps1) may read, add and update rows
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'helpdesk_app') THEN
    GRANT SELECT, INSERT, UPDATE ON public.ticket_attachments TO helpdesk_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO helpdesk_app;
  END IF;
END
$do$;

COMMIT;
