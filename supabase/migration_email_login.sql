-- CEABIEN: migración de acceso por celular a correo + contraseña.
-- Ejecutar UNA SOLA VEZ en Supabase > SQL Editor.
-- Conserva las cuentas y perfiles existentes. Los registros nuevos usarán correo.

alter table public.perfiles
  add column if not exists correo text;

create unique index if not exists perfiles_correo_unique_idx
  on public.perfiles (lower(correo))
  where correo is not null;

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

  insert into public.perfiles (id, correo, celular, nombre, rol, aprobado, orden_rotacion)
  values (
    new.id,
    new.email,
    new.phone,
    coalesce(new.raw_user_meta_data->>'nombre', new.email, new.phone),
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

-- RLS existente se conserva; los perfiles propios pendientes pueden consultar
-- su propio registro y los administradores pueden aprobarlos.
