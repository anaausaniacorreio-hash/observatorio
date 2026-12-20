-- Observatório: tabela da versão publicada do atlas, para um projeto Supabase próprio.
-- Rode uma vez no SQL Editor do Supabase (ou com `supabase db push` / `psql`).
-- Pode rodar de novo sem erro: cada passo confere se já existe.
--
-- Guarda uma única linha (id = 1) com o atlas inteiro em JSON. Qualquer pessoa pode ler;
-- só a chave secreta do servidor (service_role) grava, e a atualização semanal só substitui
-- a linha depois de receber os 195 países completos.

CREATE TABLE IF NOT EXISTS public.atlas_snapshots (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  payload JSONB NOT NULL,
  refreshed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_versions JSONB NOT NULL DEFAULT '{}'::jsonb
);

COMMENT ON TABLE public.atlas_snapshots IS
  'Última versão completa do atlas (195 países). Linha única, id = 1.';

ALTER TABLE public.atlas_snapshots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.atlas_snapshots FROM anon, authenticated;
GRANT SELECT ON public.atlas_snapshots TO anon, authenticated;
GRANT ALL ON public.atlas_snapshots TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'atlas_snapshots'
      AND policyname = 'Atlas snapshots are publicly readable'
  ) THEN
    CREATE POLICY "Atlas snapshots are publicly readable"
      ON public.atlas_snapshots FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END
$$;
