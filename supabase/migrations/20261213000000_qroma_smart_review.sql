-- Smart review + private feedback + owner alert contacts
alter table public.stores add column if not exists smart_review boolean not null default false;
alter table public.stores add column if not exists alert_phone text;
alter table public.stores add column if not exists alert_email text;

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  store_id uuid references public.stores(id) on delete cascade,
  code text not null,
  rating int not null check (rating between 1 and 5),
  message text,
  contact text,
  ip text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists feedback_store_created on public.feedback (store_id, created_at desc);
alter table public.feedback enable row level security;
