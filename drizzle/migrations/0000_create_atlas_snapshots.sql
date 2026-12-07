CREATE TABLE public.atlas_snapshots (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payload JSONB NOT NULL,
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_versions JSONB NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT ON public.atlas_snapshots TO anon, authenticated;
GRANT ALL ON public.atlas_snapshots TO service_role;
ALTER TABLE public.atlas_snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Atlas snapshots are publicly readable"
ON public.atlas_snapshots FOR SELECT
TO anon, authenticated
USING (true);