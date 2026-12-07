create or replace function public.qroma_permanently_delete_trashed_qr(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  deleted_count integer := 0;
begin
  if not exists (
    select 1 from public.qr_codes
    where code = p_code
      and deleted_at is not null
  ) then
    return false;
  end if;

  if to_regclass('private.qr_scan_baselines') is not null then
    execute 'delete from private.qr_scan_baselines where code = $1'
      using p_code;
  end if;

  delete from public.qr_codes
  where code = p_code
    and deleted_at is not null;

  get diagnostics deleted_count = row_count;
  return deleted_count = 1;
end;
$function$;

revoke all on function public.qroma_permanently_delete_trashed_qr(text) from public, anon, authenticated;
grant execute on function public.qroma_permanently_delete_trashed_qr(text) to service_role;