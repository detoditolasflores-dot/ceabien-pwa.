-- CEABIEN · Esquema inicial para Supabase
-- Ejecutar en Supabase > SQL Editor. Revisar antes de usar en producción.
create extension if not exists pgcrypto;

create table if not exists public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  celular text unique,
  correo text unique,
  nombre text not null default '',
  rol text not null default 'miembro' check (rol in ('admin','miembro')),
  aprobado boolean not null default false,
  orden_rotacion integer not null default 0,
  created_at timestamptz not null default now()
);

-- Crea el primer perfil como administrador. advisory lock evita que dos altas
-- simultáneas se adjudiquen el primer lugar al mismo tiempo.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  total_perfiles integer;
  nuevo_rol text;
  esta_aprobado boolean;
begin
  perform pg_advisory_xact_lock(7162026);
  select count(*) into total_perfiles from public.perfiles;
  if total_perfiles = 0 then
    nuevo_rol := 'admin';
    esta_aprobado := true;
  else
    nuevo_rol := 'miembro';
    esta_aprobado := false;
  end if;

  insert into public.perfiles (id, correo, nombre, rol, aprobado, orden_rotacion)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'nombre', new.email),
    nuevo_rol,
    esta_aprobado,
    total_perfiles + 1
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create table if not exists public.tareas (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  responsable_id uuid references public.perfiles(id),
  prioridad text not null default 'media' check (prioridad in ('baja','media','alta')),
  estado text not null default 'pendiente' check (estado in ('pendiente','en_proceso','completada')),
  fecha_limite date,
  creado_por uuid not null references public.perfiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.bitacora (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfiles(id),
  actividad text not null,
  notas text,
  evidencia_url text,
  fecha date not null default current_date,
  hora time not null default current_time,
  created_at timestamptz not null default now()
);

create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  contenido text not null,
  creado_por uuid not null references public.perfiles(id),
  fecha_publicacion timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.contactos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  telefono text,
  cargo text,
  institucion text,
  correo text,
  notas text,
  creado_por uuid references public.perfiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.archivos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  archivo_url text not null,
  categoria text,
  subido_por uuid references public.perfiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.calendario (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  tipo text not null default 'reunion' check (tipo in ('tarea','reunion','visita','fecha_importante')),
  fecha_inicio timestamptz not null,
  fecha_fin timestamptz,
  responsable_id uuid references public.perfiles(id),
  creado_por uuid not null references public.perfiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.encuestas (
  id uuid primary key default gen_random_uuid(),
  pregunta text not null,
  descripcion text,
  opciones jsonb not null,
  anonima boolean not null default false,
  fecha_inicio timestamptz not null default now(),
  fecha_cierre timestamptz,
  activa boolean not null default true,
  creado_por uuid not null references public.perfiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.votos (
  id uuid primary key default gen_random_uuid(),
  encuesta_id uuid not null references public.encuestas(id) on delete cascade,
  usuario_id uuid not null references public.perfiles(id),
  opcion text not null,
  created_at timestamptz not null default now(),
  unique(encuesta_id, usuario_id)
);

create index if not exists tareas_estado_idx on public.tareas(estado);
create index if not exists tareas_responsable_idx on public.tareas(responsable_id);
create index if not exists calendario_fecha_idx on public.calendario(fecha_inicio);
create index if not exists bitacora_fecha_idx on public.bitacora(fecha desc);

-- Helper de seguridad: solo cuentas aprobadas pueden usar los módulos.
create or replace function public.es_aprobado()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.perfiles where id = auth.uid() and aprobado = true);
$$;

create or replace function public.es_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists(select 1 from public.perfiles where id = auth.uid() and aprobado = true and rol = 'admin');
$$;

alter table public.perfiles enable row level security;
alter table public.tareas enable row level security;
alter table public.bitacora enable row level security;
alter table public.avisos enable row level security;
alter table public.contactos enable row level security;
alter table public.archivos enable row level security;
alter table public.calendario enable row level security;
alter table public.encuestas enable row level security;
alter table public.votos enable row level security;

-- Perfiles: equipo visible solo a usuarios aprobados. Admin gestiona aprobación.
drop policy if exists "perfiles_select" on public.perfiles;
create policy "perfiles_select" on public.perfiles for select to authenticated
using (public.es_aprobado() or id = auth.uid());
drop policy if exists "perfiles_admin_update" on public.perfiles;
create policy "perfiles_admin_update" on public.perfiles for update to authenticated
using (public.es_admin()) with check (public.es_admin());
drop policy if exists "perfil_propietario_update" on public.perfiles;
create policy "perfil_propietario_update" on public.perfiles for update to authenticated
using (id = auth.uid()) with check (id = auth.uid() and rol = 'miembro' and aprobado = false);

-- Tareas: aprobados leen; admin crea/edita todo; miembro actualiza estado de tarea asignada.
drop policy if exists "tareas_select" on public.tareas;
create policy "tareas_select" on public.tareas for select to authenticated using (public.es_aprobado());
drop policy if exists "tareas_admin_insert" on public.tareas;
create policy "tareas_admin_insert" on public.tareas for insert to authenticated with check (public.es_admin() and creado_por = auth.uid());
drop policy if exists "tareas_admin_update" on public.tareas;
create policy "tareas_admin_update" on public.tareas for update to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists "tareas_admin_delete" on public.tareas;
create policy "tareas_admin_delete" on public.tareas for delete to authenticated using (public.es_admin());

-- Bitácora: integrantes registran sus actividades; admin consulta todo.
drop policy if exists "bitacora_select" on public.bitacora;
create policy "bitacora_select" on public.bitacora for select to authenticated using (public.es_aprobado());
drop policy if exists "bitacora_insert" on public.bitacora;
create policy "bitacora_insert" on public.bitacora for insert to authenticated with check (public.es_aprobado() and usuario_id = auth.uid());
drop policy if exists "bitacora_admin_update" on public.bitacora;
create policy "bitacora_admin_update" on public.bitacora for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- Avisos, contactos y archivos: lectura del equipo; escritura administrativa.
do $$ declare t text; begin
  foreach t in array array['avisos','contactos','archivos'] loop
    execute format('drop policy if exists "%s_select" on public.%I',t,t);
    execute format('create policy "%s_select" on public.%I for select to authenticated using (public.es_aprobado())',t,t);
    execute format('drop policy if exists "%s_admin_insert" on public.%I',t,t);
    execute format('create policy "%s_admin_insert" on public.%I for insert to authenticated with check (public.es_admin())',t,t);
    execute format('drop policy if exists "%s_admin_update" on public.%I',t,t);
    execute format('create policy "%s_admin_update" on public.%I for update to authenticated using (public.es_admin()) with check (public.es_admin())',t,t);
    execute format('drop policy if exists "%s_admin_delete" on public.%I',t,t);
    execute format('create policy "%s_admin_delete" on public.%I for delete to authenticated using (public.es_admin())',t,t);
  end loop;
end $$;

-- Calendario: equipo consulta; admin administra.
drop policy if exists "calendario_select" on public.calendario;
create policy "calendario_select" on public.calendario for select to authenticated using (public.es_aprobado());
drop policy if exists "calendario_admin_all" on public.calendario;
create policy "calendario_admin_all" on public.calendario for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Encuestas: equipo consulta; admin crea y administra.
drop policy if exists "encuestas_select" on public.encuestas;
create policy "encuestas_select" on public.encuestas for select to authenticated using (public.es_aprobado());
drop policy if exists "encuestas_admin_all" on public.encuestas;
create policy "encuestas_admin_all" on public.encuestas for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Votos: cada miembro inserta su propio voto una sola vez. Lectura limitada al admin.
drop policy if exists "votos_insert_own" on public.votos;
create policy "votos_insert_own" on public.votos for insert to authenticated
with check (public.es_aprobado() and usuario_id = auth.uid());
drop policy if exists "votos_select_admin" on public.votos;
create policy "votos_select_admin" on public.votos for select to authenticated using (public.es_admin());

-- Storage: crear bucket privado 'ceabien-archivos' desde Storage o Dashboard.
-- Políticas sugeridas: SELECT para es_aprobado(); INSERT/UPDATE/DELETE para es_admin().
