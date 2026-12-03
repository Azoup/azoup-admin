-- Convite pode nascer só com a opção anual (sem mensal no checkout).
-- Idempotente. false = cliente escolhe mensal ou anual.

ALTER TABLE public.admin_pre_cadastros
  ADD COLUMN IF NOT EXISTS somente_anual boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.admin_pre_cadastros.somente_anual IS
  'true = o checkout deste convite esconde a mensalidade e só oferece o plano anual. false = as duas opções.';
