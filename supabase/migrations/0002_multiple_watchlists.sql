-- Applied to the project via MCP.
create table public.watchlists (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, name text not null, created_at timestamptz not null default now());
alter table public.watchlists enable row level security;
create policy "own watchlists" on public.watchlists for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter table public.watchlist_items add column watchlist_id uuid references public.watchlists(id) on delete cascade;
alter table public.watchlist_items drop constraint if exists watchlist_items_user_id_exchange_ticker_key;
create unique index watchlist_items_list_symbol on public.watchlist_items (watchlist_id, exchange, ticker);
create index watchlist_items_list on public.watchlist_items (watchlist_id);
