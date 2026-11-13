ALTER TABLE public.pastes ADD COLUMN IF NOT EXISTS preview text;
ALTER TABLE public.pastes ADD COLUMN IF NOT EXISTS line_count integer;
UPDATE public.pastes SET preview = left(content, 400), line_count = array_length(string_to_array(content, E'\n'), 1) WHERE preview IS NULL;
CREATE INDEX IF NOT EXISTS pastes_created_at_idx ON public.pastes (created_at DESC);
CREATE INDEX IF NOT EXISTS images_created_at_idx ON public.images (created_at DESC);