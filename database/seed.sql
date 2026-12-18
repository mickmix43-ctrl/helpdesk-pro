-- HelpDesk Pro: demo seed data (fictional people, example.test addresses).
-- Run after schema.sql:  psql -d helpdesk_pro -v ON_ERROR_STOP=1 -f database/seed.sql
-- Dates are relative to "now", so the demo always looks recent.

BEGIN;

-- Departments ---------------------------------------------------------------
INSERT INTO public.departments (department_id, department_name) OVERRIDING SYSTEM VALUE VALUES
  (1, 'IT'),
  (2, 'Finance'),
  (3, 'Human Resources'),
  (4, 'Sales'),
  (5, 'Warehouse'),
  (6, 'Quality Control');

-- Employees (1-3 = IT support, 4-8 = requesters) ------------------------------
INSERT INTO public.employees
  (employee_id, employee_code, employee_name, email, department_id, phone_extension)
  OVERRIDING SYSTEM VALUE VALUES
  (1, 'EMP001', 'Alex Morgan',  'alex.morgan@example.test',  1, '201'),
  (2, 'EMP002', 'Priya Shah',   'priya.shah@example.test',   1, '202'),
  (3, 'EMP003', 'Daniel Kim',   'daniel.kim@example.test',   1, '203'),
  (4, 'EMP004', 'Sara Lopez',   'sara.lopez@example.test',   2, '301'),
  (5, 'EMP005', 'Tom Becker',   'tom.becker@example.test',   3, '302'),
  (6, 'EMP006', 'Maya Chen',    'maya.chen@example.test',    4, '303'),
  (7, 'EMP007', 'Omar Ali',     'omar.ali@example.test',     5, '304'),
  (8, 'EMP008', 'Lena Fischer', 'lena.fischer@example.test', 6, '305');

-- Tickets ---------------------------------------------------------------------
INSERT INTO public.tickets
  (ticket_id, ticket_no, date_reported, department_id, reported_by, category,
   issue_request, priority, assigned_to, status, date_closed, resolution,
   requester_name, location, requester_email)
  OVERRIDING SYSTEM VALUE VALUES
  (1, 'IT-2026-3F9A12', now() - interval '21 days', 2, 4, 'Printer',
   'Invoice printer on the 2nd floor jams on every second page.',
   'Normal', 2, 'Closed', now() - interval '18 days',
   'Replaced the worn pickup roller and cleaned the paper path. 200 test pages printed without a jam.',
   'Sara Lopez', 'Finance office, Floor 2', 'sara.lopez@example.test'),

  (2, 'IT-2026-7B2C41', now() - interval '18 days', 4, 6, 'Network',
   'Wi-Fi drops several times a day in the sales area.',
   'High', 3, 'Closed', now() - interval '14 days',
   'Replaced the faulty access point and moved it to a better location. Signal stable for a full week.',
   'Maya Chen', 'Sales area, Floor 1', 'maya.chen@example.test'),

  (3, 'IT-2026-C81D05', now() - interval '14 days', 3, 5, 'Account',
   'Cannot sign in to the HR system after a password reset.',
   'High', 2, 'Resolved', NULL,
   'Unlocked the account and re-enrolled multi-factor authentication.',
   'Tom Becker', 'HR office', 'tom.becker@example.test'),

  (4, 'IT-2026-E05A77', now() - interval '12 days', 5, 7, 'Hardware',
   'Barcode scanner at dock 3 does not power on.',
   'Urgent', 3, 'Pending', NULL, NULL,
   'Omar Ali', 'Warehouse, dock 3', 'omar.ali@example.test'),

  (5, 'IT-2026-1A6F90', now() - interval '9 days', 6, 8, 'Software',
   'Spreadsheet macro fails with a runtime error on the QC workstation.',
   'Normal', 2, 'In Progress', NULL, NULL,
   'Lena Fischer', 'QC lab', 'lena.fischer@example.test'),

  (6, 'IT-2026-92D3B8', now() - interval '7 days', 2, 4, 'Email',
   'Shared mailbox does not receive messages from external senders.',
   'High', 3, 'In Progress', NULL, NULL,
   'Sara Lopez', 'Finance office, Floor 2', 'sara.lopez@example.test'),

  (7, 'IT-2026-4C7E26', now() - interval '5 days', 4, 6, 'Hardware',
   'Laptop battery drains within one hour.',
   'Normal', NULL, 'Open', NULL, NULL,
   'Maya Chen', 'Sales area, Floor 1', 'maya.chen@example.test'),

  (8, 'IT-2026-B9A410', now() - interval '4 days', 3, 5, 'Other',
   'Request to install a video conferencing app on the meeting-room PC.',
   'Low', 2, 'Cancelled', NULL,
   'Cancelled by the requester: the app was already installed by another team.',
   'Tom Becker', 'Meeting room B', 'tom.becker@example.test'),

  (9, 'IT-2026-6D1F3E', now() - interval '3 days', 5, 7, 'Network',
   'Label printer is not reachable from the shipping PC.',
   'Urgent', NULL, 'Open', NULL, NULL,
   'Omar Ali', 'Shipping desk', 'omar.ali@example.test'),

  (10, 'IT-2026-A27C59', now() - interval '2 days', 6, 8, 'Printer',
   'Printer reports low toner but still prints fine. Please confirm whether a replacement is needed.',
   'Low', NULL, 'Open', NULL, NULL,
   'Lena Fischer', 'QC lab', 'lena.fischer@example.test'),

  (11, 'IT-2026-D4E8A1', now() - interval '1 day', 4, 6, 'Account',
   'Need access to the shared sales drive for a new team member.',
   'Normal', 2, 'Resolved', NULL,
   'Added the new member to the sales drive group and confirmed access.',
   'Maya Chen', 'Sales area, Floor 1', 'maya.chen@example.test'),

  (12, 'IT-2026-5F0B72', now() - interval '6 hours', 2, 4, 'Hardware',
   'Monitor flickers when connected to the docking station.',
   'Normal', NULL, 'Open', NULL, NULL,
   'Sara Lopez', 'Finance office, Floor 2', 'sara.lopez@example.test');

-- Ticket history --------------------------------------------------------------
-- "Status Change" rows are what the status control writes; "Work Log" rows are what the
-- repair-log form writes (status unchanged, so previous_status = new_status).
INSERT INTO public.ticket_updates
  (ticket_id, update_at, updated_by, update_type, previous_status, new_status,
   update_summary, diagnosis, action_taken, solution_detail, part_used,
   downtime_minutes, next_action, internal_note)
VALUES
  -- Ticket 1: printer jams (Open -> In Progress -> Resolved -> Closed)
  (1, now() - interval '21 days' + interval '2 hours', 2, 'Status Change', 'Open', 'In Progress',
   'Picked up by IT support.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (1, now() - interval '20 days', 2, 'Work Log', 'In Progress', 'In Progress',
   'Inspected the printer and found a worn pickup roller.',
   'Worn pickup roller causing double feeds',
   'Opened the printer, inspected the rollers and cleaned the paper path',
   'Replaced the pickup roller', 'Pickup roller kit', 30, 'Run a test print batch', NULL),
  (1, now() - interval '19 days', 2, 'Status Change', 'In Progress', 'Resolved',
   'Fix verified with a 200-page test print.', NULL, 'Status changed from In Progress to Resolved', NULL, NULL, 0, NULL, NULL),
  (1, now() - interval '18 days', 2, 'Status Change', 'Resolved', 'Closed',
   'Confirmed with the requester. Closing the ticket.', NULL, 'Status changed from Resolved to Closed', NULL, NULL, 0, NULL, NULL),

  -- Ticket 2: Wi-Fi drops (Open -> In Progress -> Resolved -> Closed)
  (2, now() - interval '18 days' + interval '1 hour', 3, 'Status Change', 'Open', 'In Progress',
   'Started troubleshooting the wireless coverage.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (2, now() - interval '17 days', 3, 'Work Log', 'In Progress', 'In Progress',
   'Site survey and access point replacement.',
   'Access point firmware crashes under load',
   'Ran a signal survey and swapped the access point',
   'Installed a new access point near the centre of the sales area', 'Wireless access point', 45,
   'Monitor for one week', 'Old unit returned to stock for warranty replacement.'),
  (2, now() - interval '15 days', 3, 'Status Change', 'In Progress', 'Resolved',
   'No further drops reported.', NULL, 'Status changed from In Progress to Resolved', NULL, NULL, 0, NULL, NULL),
  (2, now() - interval '14 days', 3, 'Status Change', 'Resolved', 'Closed',
   'Stable for a week. Closing the ticket.', NULL, 'Status changed from Resolved to Closed', NULL, NULL, 0, NULL, NULL),

  -- Ticket 3: sign-in problem (Open -> In Progress -> Resolved)
  (3, now() - interval '14 days' + interval '1 hour', 2, 'Status Change', 'Open', 'In Progress',
   'Checking the account status.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (3, now() - interval '13 days', 2, 'Status Change', 'In Progress', 'Resolved',
   'Account unlocked and MFA re-enrolled.', NULL, 'Status changed from In Progress to Resolved', NULL, NULL, 0, NULL, NULL),

  -- Ticket 4: barcode scanner (Open -> In Progress -> Pending)
  (4, now() - interval '12 days' + interval '30 minutes', 3, 'Status Change', 'Open', 'In Progress',
   'Looking at the scanner.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (4, now() - interval '11 days', 3, 'Work Log', 'In Progress', 'In Progress',
   'Tested the scanner with a spare battery and charger.',
   'Battery pack no longer holds a charge',
   'Swapped in a spare battery and tested the charging cradle',
   NULL, 'Replacement battery pack (ordered)', 20,
   'Install the battery pack when it arrives', NULL),
  (4, now() - interval '10 days', 3, 'Status Change', 'In Progress', 'Pending',
   'Waiting for the replacement battery to arrive.', NULL, 'Status changed from In Progress to Pending', NULL, NULL, 0, NULL, NULL),

  -- Ticket 5: spreadsheet macro (Open -> In Progress)
  (5, now() - interval '9 days' + interval '2 hours', 2, 'Status Change', 'Open', 'In Progress',
   'Reproducing the error on the QC workstation.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (5, now() - interval '8 days', 2, 'Work Log', 'In Progress', 'In Progress',
   'Compared the workstation with a working PC.',
   'Macro references a library that is missing on this workstation',
   'Compared installed references with a working PC',
   NULL, NULL, 0, 'Install the missing library and retest', NULL),

  -- Ticket 6: shared mailbox (Open -> In Progress)
  (6, now() - interval '7 days' + interval '1 hour', 3, 'Status Change', 'Open', 'In Progress',
   'Reviewing mail flow.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (6, now() - interval '6 days', 3, 'Work Log', 'In Progress', 'In Progress',
   'Traced a test message from an external sender.',
   'External sender domain is blocked by a mail filter rule',
   'Reviewed the mail flow rules and ran a message trace',
   NULL, NULL, 0, 'Adjust the filter rule and send a test message', NULL),

  -- Ticket 8: meeting-room app (Open -> Cancelled)
  (8, now() - interval '4 days' + interval '1 hour', 2, 'Status Change', 'Open', 'Cancelled',
   'Cancelled at the requester''s request.', NULL, 'Status changed from Open to Cancelled', NULL, NULL, 0, NULL, NULL),

  -- Ticket 11: shared drive access (Open -> In Progress -> Resolved)
  (11, now() - interval '1 day' + interval '30 minutes', 2, 'Status Change', 'Open', 'In Progress',
   'Checking the group membership.', NULL, 'Status changed from Open to In Progress', NULL, NULL, 0, NULL, NULL),
  (11, now() - interval '20 hours', 2, 'Status Change', 'In Progress', 'Resolved',
   'Access added and confirmed.', NULL, 'Status changed from In Progress to Resolved', NULL, NULL, 0, NULL, NULL);

-- Move the ID counters past the seeded rows so new rows do not collide ----------
SELECT setval(pg_get_serial_sequence('public.departments',    'department_id'), (SELECT MAX(department_id) FROM public.departments));
SELECT setval(pg_get_serial_sequence('public.employees',      'employee_id'),   (SELECT MAX(employee_id)   FROM public.employees));
SELECT setval(pg_get_serial_sequence('public.tickets',        'ticket_id'),     (SELECT MAX(ticket_id)     FROM public.tickets));
SELECT setval(pg_get_serial_sequence('public.ticket_updates', 'update_id'),     (SELECT MAX(update_id)     FROM public.ticket_updates));

COMMIT;
