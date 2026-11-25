CREATE OR REPLACE FUNCTION public.create_paste(
  _id text,
  _content text,
  _title text,
  _language text,
  _content_hash text,
  _edit_key_hash text,
  _size_bytes integer,
  _preview text,
  _line_count integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.pastes (
    id, content, title, language, content_hash, edit_key_hash,
    size_bytes, preview, line_count, version
  ) VALUES (
    _id, _content, NULLIF(_title, ''), NULLIF(_language, ''), _content_hash, _edit_key_hash,
    _size_bytes, _preview, _line_count, 1
  );
  INSERT INTO public.paste_versions (paste_id, version, content, content_hash, size_bytes)
  VALUES (_id, 1, _content, _content_hash, _size_bytes);
END;
$$;
REVOKE ALL ON FUNCTION public.create_paste(text, text, text, text, text, text, integer, text, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_paste(text, text, text, text, text, text, integer, text, integer) TO service_role;