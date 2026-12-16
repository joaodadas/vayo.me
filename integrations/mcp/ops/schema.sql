-- Instalação única no projeto pessoal do Supabase. O login vayo_milo já deve existir.
-- A variante pessoal usa as mesmas entidades folder e item, com um único proprietário.
create schema vayo_joao;
revoke all on schema vayo_joao from public, anon, authenticated;
grant usage on schema vayo_joao to vayo_milo;

create table vayo_joao.folder (
    id uuid primary key default gen_random_uuid(),
    name text not null check (length(btrim(name)) between 1 and 48),
    created_at timestamptz not null default now()
);
create unique index folder_name on vayo_joao.folder (lower(name));
create table vayo_joao.item (
    id uuid primary key default gen_random_uuid(),
    folder_id uuid not null references vayo_joao.folder(id) on delete cascade,
    title text not null check(length(btrim(title)) between 1 and 180),
    url text not null check(octet_length(url)<=2048 and url ~ '^https?://'),
    description text not null default '' check(length(description)<=1000),
    price_cents integer check(price_cents between 0 and 999999999),
    state text not null default 'quero' check(state in ('quero','comprei','arquivado')),
    favorite boolean not null default false,
    source text not null check(source in ('web','milo')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);
create unique index item_url on vayo_joao.item (url);
create index item_folder on vayo_joao.item(folder_id, created_at desc);
create index item_state on vayo_joao.item(state, created_at desc);

revoke all on all tables in schema vayo_joao from public, anon, authenticated;
alter table vayo_joao.folder enable row level security;
alter table vayo_joao.item enable row level security;
create policy app_folder_read on vayo_joao.folder for select to vayo_milo using (true);
create policy app_folder_add on vayo_joao.folder for insert to vayo_milo with check (true);
create policy app_item_read on vayo_joao.item for select to vayo_milo using (true);
create policy app_item_add on vayo_joao.item for insert to vayo_milo with check (true);
create policy app_item_edit on vayo_joao.item for update to vayo_milo using (true) with check (true);
grant select,insert(name) on vayo_joao.folder to vayo_milo;
grant select,insert(folder_id,title,url,description,price_cents,state,favorite,source),
 update(folder_id,title,description,price_cents,state,favorite,updated_at) on vayo_joao.item to vayo_milo;
