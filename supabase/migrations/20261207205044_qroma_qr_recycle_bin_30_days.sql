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

create or replace function public.qroma_purge_expired_qr_codes()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  deleted_count integer := 0;
begin
  if to_regclass('private.qr_scan_baselines') is not null then
    execute '
      delete from private.qr_scan_baselines b
      using public.qr_codes q
      where b.code = q.code
        and q.deleted_at is not null
        and q.expires_at <= now()
    ';
  end if;

  delete from public.qr_codes
  where deleted_at is not null
    and expires_at <= now();

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$function$;

revoke all on function public.qroma_purge_expired_qr_codes() from public, anon, authenticated;
grant execute on function public.qroma_purge_expired_qr_codes() to service_role;
