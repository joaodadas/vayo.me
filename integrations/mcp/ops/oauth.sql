-- Dedicated production login acervo_mcp inherits only the agent's link privileges.
grant vayo_milo to acervo_mcp;
alter role acervo_mcp set search_path = vayo_joao, pg_catalog;
alter role acervo_mcp set statement_timeout = '8s';
create table vayo_joao.mcp_grant (
  digest text primary key,
  kind text not null check (kind in ('code','access','refresh')),
  client_id text not null,
  redirect_uri text not null,
  challenge text,
  resource text not null,
  scope text not null,
  expires_at timestamptz not null
);
create index mcp_grant_expiry on vayo_joao.mcp_grant(expires_at);
revoke all on vayo_joao.mcp_grant from public, anon, authenticated, vayo_site, vayo_vercel, vayo_milo;
alter table vayo_joao.mcp_grant enable row level security;
create policy mcp_issued on vayo_joao.mcp_grant for all to acervo_mcp using (true) with check (true);
grant select,insert,delete on vayo_joao.mcp_grant to acervo_mcp;
