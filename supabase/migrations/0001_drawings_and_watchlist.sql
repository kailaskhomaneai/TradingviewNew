-- Applied to the project via MCP. Tables: drawings, watchlist_items (RLS: auth.uid() = user_id).
create table public.drawings (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, exchange text not null, ticker text not null, type text not null, points jsonb not null, style jsonb not null default '{}', locked boolean not null default false, hidden boolean not null default false, created_at timestamptz not null default now());
create index drawings_user_symbol on public.drawings (user_id, exchange, ticker);
create table public.watchlist_items (id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references auth.users(id) on delete cascade, exchange text not null, ticker text not null, created_at timestamptz not null default now(), unique (user_id, exchange, ticker));
alter table public.drawings enable row level security;
alter table public.watchlist_items enable row level security;
create policy "own drawings" on public.drawings for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own watchlist" on public.watchlist_items for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
