CREATE OR REPLACE FUNCTION public.void_uptime()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT floor(extract(epoch FROM (now() - pg_postmaster_start_time())))::integer;
$$;
REVOKE ALL ON FUNCTION public.void_uptime() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_uptime() TO service_role;