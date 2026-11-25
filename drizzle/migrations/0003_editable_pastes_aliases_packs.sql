ALTER TABLE public.pastes ADD COLUMN edit_key_hash text;
ALTER TABLE public.pastes ADD COLUMN version integer NOT NULL DEFAULT 1;
ALTER TABLE public.pastes ADD CONSTRAINT pastes_version_positive CHECK (version >= 1);

-- Separate paste identities protect edit ownership: uploading known public content must not grant its edit key.
DROP INDEX public.pastes_content_hash_idx;

CREATE TABLE public.paste_versions (
  paste_id text NOT NULL REFERENCES public.pastes(id) ON DELETE CASCADE,
  version integer NOT NULL,
  content text NOT NULL,
  content_hash text NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (paste_id, version),
  CONSTRAINT paste_versions_version_positive CHECK (version >= 1)
);
ALTER TABLE public.paste_versions ALTER COLUMN content SET COMPRESSION lz4;
INSERT INTO public.paste_versions (paste_id, version, content, content_hash, size_bytes, created_at)
SELECT id, 1, content, content_hash, size_bytes, created_at FROM public.pastes;
GRANT ALL ON public.paste_versions TO service_role;
ALTER TABLE public.paste_versions ENABLE ROW LEVEL SECURITY;
CREATE INDEX paste_versions_created_at_idx ON public.paste_versions (paste_id, created_at DESC);

CREATE TABLE public.aliases (
  name text PRIMARY KEY,
  target text NOT NULL REFERENCES public.pastes(id) ON DELETE RESTRICT,
  edit_key_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT aliases_name_valid CHECK (name ~ '^[a-z0-9-]{3,40}$')
);
GRANT ALL ON public.aliases TO service_role;
ALTER TABLE public.aliases ENABLE ROW LEVEL SECURITY;
CREATE INDEX aliases_target_idx ON public.aliases (target);

CREATE TABLE public.packs (
  id text PRIMARY KEY,
  name text NOT NULL,
  edit_key_hash text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT packs_version_positive CHECK (version >= 1)
);
GRANT ALL ON public.packs TO service_role;
ALTER TABLE public.packs ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.pack_items (
  pack_id text NOT NULL REFERENCES public.packs(id) ON DELETE CASCADE,
  file text NOT NULL,
  image_id text NOT NULL REFERENCES public.images(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pack_id, file),
  CONSTRAINT pack_items_file_valid CHECK (file ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$')
);
GRANT ALL ON public.pack_items TO service_role;
ALTER TABLE public.pack_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX pack_items_image_id_idx ON public.pack_items (image_id);

CREATE OR REPLACE FUNCTION public.update_paste(
  _id text,
  _content text,
  _content_hash text,
  _edit_key_hash text,
  _size_bytes integer,
  _preview text,
  _line_count integer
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
  SELECT edit_key_hash INTO _stored_hash FROM public.pastes WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RETURN -1; END IF;
  IF _stored_hash IS NULL OR _stored_hash <> _edit_key_hash THEN RETURN 0; END IF;

  UPDATE public.pastes
  SET content = _content,
      content_hash = _content_hash,
      size_bytes = _size_bytes,
      preview = _preview,
      line_count = _line_count,
      version = version + 1
  WHERE id = _id
  RETURNING version INTO _next_version;

  INSERT INTO public.paste_versions (paste_id, version, content, content_hash, size_bytes)
  VALUES (_id, _next_version, _content, _content_hash, _size_bytes);
  RETURN _next_version;
END;
$$;
REVOKE ALL ON FUNCTION public.update_paste(text, text, text, text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_paste(text, text, text, text, integer, text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.create_pack(
  _id text,
  _name text,
  _edit_key_hash text,
  _items jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.packs (id, name, edit_key_hash) VALUES (_id, _name, _edit_key_hash);
  INSERT INTO public.pack_items (pack_id, file, image_id)
  SELECT _id, item.file, item.image_id
  FROM jsonb_to_recordset(_items) AS item(file text, image_id text);
END;
$$;
REVOKE ALL ON FUNCTION public.create_pack(text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_pack(text, text, text, jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.update_pack(
  _id text,
  _edit_key_hash text,
  _items jsonb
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
  SELECT edit_key_hash INTO _stored_hash FROM public.packs WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RETURN -1; END IF;
  IF _stored_hash <> _edit_key_hash THEN RETURN 0; END IF;

  INSERT INTO public.pack_items (pack_id, file, image_id)
  SELECT _id, item.file, item.image_id
  FROM jsonb_to_recordset(_items) AS item(file text, image_id text)
  ON CONFLICT (pack_id, file) DO UPDATE SET image_id = EXCLUDED.image_id;

  UPDATE public.packs SET version = version + 1, updated_at = now()
  WHERE id = _id RETURNING version INTO _next_version;
  RETURN _next_version;
END;
$$;
REVOKE ALL ON FUNCTION public.update_pack(text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_pack(text, text, jsonb) TO service_role;