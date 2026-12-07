-- Schritt 12: Mitteilungen (Web Push, App 0.12.0)
-- Geräte, die Mitteilungen bekommen wollen, und der Schlüssel, mit dem der Server sie signiert.
-- Beide Tabellen haben keine Policy: Die App kommt nur über die Funktionen unten an sie heran,
-- die Server-Funktion supabase/functions/push liest sie mit ihrem eigenen Zugang.
-- Kann mehrfach ausgeführt werden.

create table if not exists public.push_subs (
  endpoint text primary key,          -- Adresse beim Push-Dienst (Apple, Google, Mozilla), je Gerät und Browser
  user_id uuid not null references auth.users on delete cascade,
  p256dh text not null,
  auth text not null,
  lang text not null default 'de',
  created_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;

-- Genau eine Zeile. Wird beim ersten Aufruf der Server-Funktion erzeugt (der private Teil verlässt den Server nie).
create table if not exists public.push_keys (
  id int primary key default 1 check (id = 1),
  pub text not null,
  priv text not null
);
alter table public.push_keys enable row level security;
revoke all on public.push_subs, public.push_keys from public, anon, authenticated;

-- Gerät anmelden (oder einer anderen Person zuordnen, wenn sich dort jemand anderes angemeldet hat). Höchstens 10 Geräte je Person.
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'de')
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Nicht angemeldet'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Ungültige Adresse'; end if;
  insert into push_subs (endpoint, user_id, p256dh, auth, lang)
    values (p_endpoint, me, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'de' end)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, created_at = now();
  delete from push_subs where user_id = me and endpoint not in
    (select endpoint from push_subs where user_id = me order by created_at desc limit 10);
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text) from public, anon, authenticated;
grant execute on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text) to authenticated;
