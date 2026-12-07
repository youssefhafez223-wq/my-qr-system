alter table public.qr_codes
  add column if not exists deleted_at timestamptz,
  add column if not exists expires_at timestamptz;

alter table public.qr_codes
  drop constraint if exists qr_codes_recycle_bin_dates_check;

alter table public.qr_codes
  add constraint qr_codes_recycle_bin_dates_check
  check (
    (deleted_at is null and expires_at is null)
    or
    (deleted_at is not null and expires_at is not null and expires_at > deleted_at)
  );

create index if not exists qr_codes_recycle_bin_expiry_idx
  on public.qr_codes (expires_at)
  where deleted_at is not null;
