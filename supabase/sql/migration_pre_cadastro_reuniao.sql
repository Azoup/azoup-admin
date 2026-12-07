-- Cobrança única de reuniões no convite. Não entra no mensal nem no anual.
-- cobranca_reuniao_tipo null = o convite não cobra reunião.
-- implantacao: valor fechado (padrão R$ 1.200) e reunioes_contratadas = pacote (padrão 5).
-- avulsa: reunioes_contratadas × preço da avulsa (padrão R$ 300), já gravado em valor_reuniao.

ALTER TABLE public.admin_pre_cadastros
  ADD COLUMN IF NOT EXISTS cobranca_reuniao_tipo text,
  ADD COLUMN IF NOT EXISTS reunioes_contratadas integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS valor_reuniao numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.admin_pre_cadastros
  DROP CONSTRAINT IF EXISTS admin_pre_cadastros_cobranca_reuniao_tipo_check;

ALTER TABLE public.admin_pre_cadastros
  ADD CONSTRAINT admin_pre_cadastros_cobranca_reuniao_tipo_check
  CHECK (cobranca_reuniao_tipo IS NULL OR cobranca_reuniao_tipo IN ('implantacao', 'avulsa'));

COMMENT ON COLUMN public.admin_pre_cadastros.cobranca_reuniao_tipo IS
  'null = sem cobrança de reunião. implantacao = pacote único. avulsa = quantidade × preço da reunião avulsa.';

COMMENT ON COLUMN public.admin_pre_cadastros.reunioes_contratadas IS
  'Créditos desta cobrança única. Na implantação é o pacote (padrão 5). Na avulsa é a quantidade escolhida.';

COMMENT ON COLUMN public.admin_pre_cadastros.valor_reuniao IS
  'Valor único a cobrar no Asaas, fora da mensalidade. Implantação = preço do pacote. Avulsa = quantidade × preço unitário.';
