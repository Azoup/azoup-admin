-- Consultoria no convite: pagamento único de R$ 4.320, sem parcela e sem mensalidade.
-- O contratante tem direito a 24 horas por mês. Para mais consultoria, outro link.

ALTER TABLE public.admin_pre_cadastros
  ADD COLUMN IF NOT EXISTS consultoria_horas_mes integer NOT NULL DEFAULT 0;

ALTER TABLE public.admin_pre_cadastros
  DROP CONSTRAINT IF EXISTS admin_pre_cadastros_cobranca_reuniao_tipo_check;

ALTER TABLE public.admin_pre_cadastros
  ADD CONSTRAINT admin_pre_cadastros_cobranca_reuniao_tipo_check
  CHECK (
    cobranca_reuniao_tipo IS NULL
    OR cobranca_reuniao_tipo IN ('implantacao', 'avulsa', 'consultoria')
  );

COMMENT ON COLUMN public.admin_pre_cadastros.cobranca_reuniao_tipo IS
  'null = sem cobrança extra. implantacao = pacote único. avulsa = quantidade × preço da reunião. consultoria = R$ 4320 à vista, sem parcela e sem assinatura.';

COMMENT ON COLUMN public.admin_pre_cadastros.consultoria_horas_mes IS
  'Horas de consultoria por mês deste pagamento único. 24 quando cobranca_reuniao_tipo = consultoria. Não gera cobrança mensal.';
