ALTER TABLE public.images ADD COLUMN edit_key_hash text;
ALTER TABLE public.images ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE public.images ADD CONSTRAINT images_version_positive CHECK (version >= 1);

-- Separate image identities protect edit ownership while still deduplicating storage bytes by content_hash.
DROP INDEX public.images_content_hash_idx;
CREATE INDEX images_content_hash_lookup_idx ON public.images (content_hash);

CREATE TABLE public.image_versions (
  image_id text NOT NULL REFERENCES public.images(id) ON DELETE CASCADE,
  version integer NOT NULL,
  ext text NOT NULL,
  mime_type text NOT NULL,
  storage_path text NOT NULL,
  content_hash text NOT NULL,
  size_bytes integer NOT NULL,
  width integer,
  height integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (image_id, version),
  CONSTRAINT image_versions_version_positive CHECK (version >= 1)
);
INSERT INTO public.image_versions (
  image_id, version, ext, mime_type, storage_path, content_hash, size_bytes, width, height, created_at
)
SELECT id, 1, ext, mime_type, storage_path, content_hash, size_bytes, width, height, created_at
FROM public.images;
GRANT ALL ON public.image_versions TO service_role;
ALTER TABLE public.image_versions ENABLE ROW LEVEL SECURITY;
CREATE INDEX image_versions_created_at_idx ON public.image_versions (image_id, created_at DESC);
CREATE INDEX image_versions_content_hash_idx ON public.image_versions (content_hash);

CREATE OR REPLACE FUNCTION public.create_image(
  _id text,
  _ext text,
  _mime_type text,
  _storage_path text,
  _content_hash text,
  _edit_key_hash text,
  _size_bytes integer,
  _width integer,
  _height integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.images (
    id, ext, mime_type, storage_path, content_hash, edit_key_hash,
    size_bytes, width, height, version
  ) VALUES (
    _id, _ext, _mime_type, _storage_path, _content_hash, _edit_key_hash,
    _size_bytes, _width, _height, 1
  );
  INSERT INTO public.image_versions (
    image_id, version, ext, mime_type, storage_path, content_hash, size_bytes, width, height
  ) VALUES (
    _id, 1, _ext, _mime_type, _storage_path, _content_hash, _size_bytes, _width, _height
  );
END;
$$;
REVOKE ALL ON FUNCTION public.create_image(text, text, text, text, text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_image(text, text, text, text, text, text, integer, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.update_image(
  _id text,
  _ext text,
  _mime_type text,
  _storage_path text,
  _content_hash text,
  _edit_key_hash text,
  _size_bytes integer,
  _width integer,
  _height integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _stored_hash text;
  _next_version integer;
BEGIN
  SELECT edit_key_hash INTO _stored_hash FROM public.images WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RETURN -1; END IF;
  IF _stored_hash IS NULL OR _stored_hash <> _edit_key_hash THEN RETURN 0; END IF;

  UPDATE public.images
  SET ext = _ext,
      mime_type = _mime_type,
      storage_path = _storage_path,
      content_hash = _content_hash,
      size_bytes = _size_bytes,
      width = _width,
      height = _height,
      version = version + 1
  WHERE id = _id
  RETURNING version INTO _next_version;

  INSERT INTO public.image_versions (
    image_id, version, ext, mime_type, storage_path, content_hash, size_bytes, width, height
  ) VALUES (
    _id, _next_version, _ext, _mime_type, _storage_path, _content_hash, _size_bytes, _width, _height
  );
  RETURN _next_version;
END;
$$;
REVOKE ALL ON FUNCTION public.update_image(text, text, text, text, text, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_image(text, text, text, text, text, text, integer, integer, integer) TO service_role;