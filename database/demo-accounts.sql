-- Demo accounts for the fictional seed data (all share one demo password).
-- Do NOT run this on a database that holds real people.
--   psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/demo-accounts.sql
--
-- Demo password: HelpDeskDemo1
-- Roles: admin = full access, agent = manages tickets, requester = own tickets only.

BEGIN;

UPDATE public.employees SET role = 'admin' WHERE email = 'alex.morgan@example.test';
UPDATE public.employees SET role = 'agent' WHERE email IN ('priya.shah@example.test', 'daniel.kim@example.test');
UPDATE public.employees SET role = 'requester'
  WHERE email LIKE '%@example.test'
    AND email NOT IN ('alex.morgan@example.test', 'priya.shah@example.test', 'daniel.kim@example.test');

-- bcrypt hashes (cost 10) created by pgcrypto; the API checks them with bcryptjs
UPDATE public.employees
   SET password_hash = crypt('HelpDeskDemo1', gen_salt('bf', 10))
 WHERE email LIKE '%@example.test';

COMMIT;
