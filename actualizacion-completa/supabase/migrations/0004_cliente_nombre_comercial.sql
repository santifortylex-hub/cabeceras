-- Nombre comercial del cliente (opcional). Se carga desde el Excel de clientes (Administración > Clientes).
alter table public.clientes
  add column if not exists nombre_comercial text;

comment on column public.clientes.nombre_comercial is 'Nombre comercial del cliente (opcional, informativo). Origen: importación de Excel.';
