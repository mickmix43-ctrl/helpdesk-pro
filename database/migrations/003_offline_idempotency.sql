-- Migration 003: safe retries for tickets created offline.
-- The browser gives every ticket a random id (client_request_id). If the same ticket is sent
-- twice (for example the reply was lost), the server returns the first one instead of creating a copy.
--   psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/migrations/003_offline_idempotency.sql

BEGIN;

ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS client_request_id uuid;

-- Old tickets have no id (NULL); several NULLs are allowed in a unique index
CREATE UNIQUE INDEX IF NOT EXISTS tickets_client_request_id_key
  ON public.tickets (client_request_id);

COMMIT;
