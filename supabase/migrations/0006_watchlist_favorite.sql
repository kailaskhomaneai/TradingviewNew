-- Applied via MCP: favourite watchlists.
alter table public.watchlists add column favorite boolean not null default false;
