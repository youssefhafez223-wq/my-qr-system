-- Store the scanner's IP address with each scan (shown in the admin scan history).
alter table public.qr_scans add column if not exists ip text;
