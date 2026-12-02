-- =====================================================================
-- CRM centre d'appels (marque blanche) — schéma Supabase
-- À exécuter une seule fois : Supabase > SQL Editor > New query > Run
-- =====================================================================

-- 1. Table des leads (un lead = une ligne, l'historique des appels est dans "calls")
create table if not exists public.leads (
  id            text primary key,              -- "l" + ID Meta
  meta_id       text,
  created       timestamptz not null default now(),
  name          text not null default '',
  phone         text not null default '',
  phone_q       text not null default 'ok',     -- ok | etranger | invalide
  city          text not null default '',
  city_raw      text not null default '',
  platform      text not null default 'fb',     -- fb | ig | an
  campaign      text not null default '',
  form          text not null default '',
  adset         text not null default '',
  ad            text not null default '',
  organic       boolean not null default false,
  batch         text not null default '',
  status        text not null default 'nouveau',
  agent         text not null default '',
  notes         text not null default '',
  callback      timestamptz,
  calls         jsonb not null default '[]'::jsonb,  -- [{t,d,o,a,n,cb}]
  last_call     timestamptz,
  last_out      text not null default '',
  locked_by     text,
  locked_until  timestamptz,
  updated_at    timestamptz not null default now()
);

create index if not exists leads_phone_idx   on public.leads (phone);
create index if not exists leads_status_idx  on public.leads (status);
create index if not exists leads_created_idx on public.leads (created desc);

-- Date de dernière modification automatique
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists leads_touch on public.leads;
create trigger leads_touch before update on public.leads
for each row execute function public.touch_updated_at();

-- 2. Réglages de l'équipe (une seule ligne "main")
create table if not exists public.config (
  id   text primary key,
  data jsonb not null default '{}'::jsonb
);
insert into public.config (id, data) values
  ('main',  '{"agents":[],"max":4,"gap":2,"goal":10,"callsGoal":80}'),
  ('brand', '{}')  -- nom, logo, couleur : réglés depuis l'onglet Réglages du CRM
on conflict (id) do nothing;

-- 3. Réservation d'un lead (évite que deux agents appellent le même)
create or replace function public.claim_lead(p_id text, p_holder text, p_seconds int default 300)
returns boolean language plpgsql security invoker as $$
declare n int;
begin
  update public.leads
     set locked_by = p_holder, locked_until = now() + make_interval(secs => p_seconds)
   where id = p_id
     and (locked_until is null or locked_until < now() or locked_by = p_holder);
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- 4. Comptes de l'équipe : un compte de connexion = un agent
--    Les comptes sont créés depuis le CRM (onglet Réglages) par l'administrateur
--    ou par les superviseurs qu'il désigne, via la fonction serveur /api/users.
create table if not exists public.team (
  email text primary key,
  name  text not null default '',
  added timestamptz not null default now()
);
alter table public.team add column if not exists role       text not null default 'agent';  -- admin | manager | agent
alter table public.team add column if not exists active     boolean not null default true;
alter table public.team add column if not exists user_id    uuid;
alter table public.team add column if not exists created_by text not null default '';
alter table public.team enable row level security;

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and active);
$$;
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.team
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and active
                   and role in ('admin', 'manager'));
$$;
grant execute on function public.is_member()  to authenticated;
grant execute on function public.is_manager() to authenticated;

-- Lecture : les membres voient l'équipe. Écriture : AUCUNE depuis le navigateur
-- (uniquement la fonction serveur, avec la clé secrète).
drop policy if exists "team_read" on public.team;
create policy "team_read" on public.team for select to authenticated using (public.is_member());

-- >>> ADMINISTRATEUR : remplacez par VOTRE adresse e-mail et votre nom <<<
insert into public.team (email, name, role, active) values ('michel1michel2teka@gmail.com', 'boss', 'admin', true)
on conflict (email) do update set role = 'admin', active = true;

-- 5. Sécurité : seuls les membres de l'équipe lisent et écrivent
alter table public.leads  enable row level security;
alter table public.config enable row level security;

drop policy if exists "leads_read"   on public.leads;
drop policy if exists "leads_insert" on public.leads;
drop policy if exists "leads_update" on public.leads;
create policy "leads_read"   on public.leads  for select to authenticated using (public.is_member());
create policy "leads_insert" on public.leads  for insert to authenticated with check (public.is_member());
create policy "leads_update" on public.leads  for update to authenticated using (public.is_member()) with check (public.is_member());

drop policy if exists "config_read"   on public.config;
drop policy if exists "config_write"  on public.config;
drop policy if exists "config_update" on public.config;
create policy "config_read"   on public.config for select to authenticated using (public.is_member());
-- La marque (nom, logo, couleur) est lisible sans connexion : elle s'affiche sur la page de connexion
drop policy if exists "config_brand_public" on public.config;
create policy "config_brand_public" on public.config for select to anon, authenticated using (id = 'brand');
create policy "config_write"  on public.config for insert to authenticated with check (public.is_manager());
create policy "config_update" on public.config for update to authenticated using (public.is_manager()) with check (public.is_manager());

grant execute on function public.claim_lead(text, text, int) to authenticated;

-- 6. Temps réel : les écrans des agents se mettent à jour tout seuls
do $$ begin
  begin alter publication supabase_realtime add table public.leads;  exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.config; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.team;   exception when duplicate_object then null; end;
end $$;
