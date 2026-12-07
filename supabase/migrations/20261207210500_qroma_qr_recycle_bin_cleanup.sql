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
