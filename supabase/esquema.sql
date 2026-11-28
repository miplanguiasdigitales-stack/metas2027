-- Esquema de la base de datos (ya aplicado en Supabase; se guarda aquí como respaldo)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nombre text,
  whatsapp text,
  estado text not null default 'pendiente' check (estado in ('pendiente','activa','suspendida')),
  es_admin boolean not null default false,
  creado_en timestamptz not null default now(),
  activada_en timestamptz
);
create table public.planner (
  user_id uuid primary key references auth.users(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  actualizado_en timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.planner enable row level security;
revoke all on public.profiles from anon, authenticated;
revoke all on public.planner from anon, authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update on public.planner to authenticated;

create schema if not exists privado;
grant usage on schema privado to authenticated;
create or replace function privado.es_admin() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select es_admin from public.profiles where id = auth.uid()), false); $$;
create or replace function privado.esta_activa() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select estado = 'activa' or es_admin from public.profiles where id = auth.uid()), false); $$;
revoke execute on function privado.es_admin() from public, anon;
revoke execute on function privado.esta_activa() from public, anon;

create or replace function public.nuevo_usuario() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, nombre, whatsapp)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data->>'nombre', ''), 80), left(coalesce(new.raw_user_meta_data->>'whatsapp', ''), 30));
  return new;
end; $$;
create trigger al_crear_usuario after insert on auth.users for each row execute function public.nuevo_usuario();

create policy "ver mi perfil o admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select privado.es_admin()));
create policy "ver mi planner" on public.planner for select to authenticated
  using (user_id = (select auth.uid()) and (select privado.esta_activa()));
create policy "crear mi planner" on public.planner for insert to authenticated
  with check (user_id = (select auth.uid()) and (select privado.esta_activa()));
create policy "editar mi planner" on public.planner for update to authenticated
  using (user_id = (select auth.uid()) and (select privado.esta_activa()))
  with check (user_id = (select auth.uid()) and (select privado.esta_activa()));

create or replace function public.cambiar_estado(clienta uuid, nuevo_estado text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not privado.es_admin() then raise exception 'No autorizado'; end if;
  if nuevo_estado not in ('pendiente','activa','suspendida') then raise exception 'Estado inválido'; end if;
  update public.profiles set estado = nuevo_estado,
    activada_en = case when nuevo_estado = 'activa' then now() else activada_en end where id = clienta;
end; $$;
revoke execute on function public.cambiar_estado(uuid, text) from public, anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vision', 'vision', false, 1048576, array['image/jpeg','image/png','image/webp']);
create policy "ver mis fotos" on storage.objects for select to authenticated
  using (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text and (select privado.esta_activa()));
create policy "subir mis fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text and (select privado.esta_activa()));
create policy "borrar mis fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'vision' and (storage.foldername(name))[1] = (select auth.uid())::text and (select privado.esta_activa()));

-- Para nombrar administradoras (reemplazar los correos):
-- update public.profiles set es_admin = true, estado = 'activa' where email in ('carla@...', 'chio@...');
