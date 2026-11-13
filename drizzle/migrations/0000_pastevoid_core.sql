CREATE TABLE public.pastes (
  id text PRIMARY KEY,
  content text NOT NULL,
  title text,
  language text,
  content_hash text NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.pastes ALTER COLUMN content SET COMPRESSION lz4;
CREATE UNIQUE INDEX pastes_content_hash_idx ON public.pastes (content_hash);
GRANT ALL ON public.pastes TO service_role;
ALTER TABLE public.pastes ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.images (
  id text PRIMARY KEY,
  ext text NOT NULL,
  mime_type text NOT NULL,
  storage_path text NOT NULL,
  content_hash text NOT NULL,
  size_bytes integer NOT NULL,
  width integer,
  height integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX images_content_hash_idx ON public.images (content_hash);
GRANT ALL ON public.images TO service_role;
ALTER TABLE public.images ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.rate_limits (
  ip text NOT NULL,
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (ip, bucket, window_start)
);
GRANT ALL ON public.rate_limits TO service_role;
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.hit_rate_limit(_ip text, _bucket text, _max integer, _window_seconds integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _start timestamptz := to_timestamp(floor(extract(epoch FROM now()) / _window_seconds) * _window_seconds);
  _hits integer;
BEGIN
  INSERT INTO public.rate_limits (ip, bucket, window_start, hits)
  VALUES (_ip, _bucket, _start, 1)
  ON CONFLICT (ip, bucket, window_start) DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits INTO _hits;

  IF random() < 0.02 THEN
    DELETE FROM public.rate_limits WHERE window_start < now() - interval '1 hour';
  END IF;

  RETURN _hits <= _max;
END;
$$;
REVOKE ALL ON FUNCTION public.hit_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hit_rate_limit(text, text, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.void_stats()
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT json_build_object(
    'pastes', (SELECT count(*) FROM public.pastes),
    'images', (SELECT count(*) FROM public.images)
  );
$$;
REVOKE ALL ON FUNCTION public.void_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.void_stats() TO service_role;