-- Migrasi 0006: Pastikan role service_role memiliki hak akses penuh pada schema public.
-- Menghindari galat PostgreSQL 42501 (permission denied) saat menggunakan SUPABASE_SERVICE_ROLE_KEY / Secret API key.

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant all privileges on all routines in schema public to service_role;

alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant all on routines to service_role;
