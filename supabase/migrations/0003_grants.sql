-- Applied via MCP: signed-in users need table privileges in addition to RLS policies.
grant select, insert, update, delete on public.drawings, public.watchlists, public.watchlist_items to authenticated;
