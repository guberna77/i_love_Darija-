-- Base de données "Dentiste de garde — Souss" (Supabase / PostgreSQL)
-- À exécuter une fois dans Supabase > SQL Editor.
-- Chaque table stocke un document JSON (colonne data) identifié par id.

do $$
declare t text;
begin
  foreach t in array array['settings','dentists','gardes','holidays','sponsors','registry','requests','reports','contacts'] loop
    execute format('create table if not exists public.%I (id text primary key, data jsonb not null default ''{}'', updated_at timestamptz not null default now())', t);
    execute format('alter table public.%I enable row level security', t);
    -- Le bureau (utilisateurs connectés) peut tout faire
    execute format('drop policy if exists bureau_all on public.%I', t);
    execute format('create policy bureau_all on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;

  -- Lecture publique de ce qui est affiché sur la page
  foreach t in array array['settings','dentists','gardes','holidays','sponsors','registry'] loop
    execute format('drop policy if exists public_read on public.%I', t);
    execute format('create policy public_read on public.%I for select to anon using (true)', t);
  end loop;

  -- Le public peut seulement ENVOYER des formulaires (pas les lire)
  foreach t in array array['requests','reports'] loop
    execute format('drop policy if exists public_insert on public.%I', t);
    execute format('create policy public_insert on public.%I for insert to anon with check (length(data::text) < 5000)', t);
  end loop;
end $$;

-- La table "contacts" (mobiles WhatsApp internes des dentistes) n'a AUCUNE
-- règle publique : seul le bureau connecté peut la lire.

-- Compteurs d'affichages / clics des sponsors
create or replace function public.track_sponsor(sid text, kind text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if kind not in ('views','clicks') then return; end if;
  update sponsors
     set data = jsonb_set(data, array[kind], to_jsonb(coalesce((data->>kind)::int, 0) + 1))
   where id = sid;
end $$;
grant execute on function public.track_sponsor(text, text) to anon, authenticated;

-- Réglages par défaut
insert into settings (id, data) values ('main', '{
  "emergencyPhone": "0608111211",
  "hoursFr": "Samedi, dimanche et jours fériés de 10h à 17h",
  "hoursAr": "السبت، الأحد والعطل من 10h إلى 17h",
  "startHour": 10, "endHour": 17,
  "zoneFr": "Agadir, Inezgane et Ben Sergao",
  "zoneAr": "أكادير، إنزكان وبنسركاو",
  "perGarde": 1,
  "facebook": "www.facebook.com/smdsagadir",
  "instagram": "@smdsagadir",
  "siteUrl": "garde-dentaire-souss.ma"
}') on conflict (id) do nothing;
