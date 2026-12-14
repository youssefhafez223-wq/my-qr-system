alter table public.qr_codes add column if not exists smart_review boolean not null default false;
alter table public.qr_codes add column if not exists alert_phone text;
alter table public.qr_codes add column if not exists alert_email text;
alter table public.feedback add column if not exists sent_at timestamptz;
