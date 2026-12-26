-- Applied via MCP. Watchlist sections are rows with exchange = "#" (ticker holds the section name); position orders all rows.
alter table public.watchlist_items add column position double precision;
update public.watchlist_items set position = extract(epoch from created_at);
alter table public.watchlist_items alter column position set default extract(epoch from now());
alter table public.watchlist_items alter column position set not null;
