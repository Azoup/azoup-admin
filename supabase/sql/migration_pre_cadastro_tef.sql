-- TEF no convite: quantidade de maquininhas. R$ 99 cada, na mesma fatura do Confec.
-- Não cria loja Smart TEF nem grava pdv_assentos. Idempotente.

ALTER TABLE public.admin_pre_cadastros
  ADD COLUMN IF NOT EXISTS tef_maquininhas integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'admin_pre_cadastros_tef_maquininhas_check'
  ) THEN
    ALTER TABLE public.admin_pre_cadastros
      ADD CONSTRAINT admin_pre_cadastros_tef_maquininhas_check
      CHECK (tef_maquininhas >= 0);
  END IF;
END $$;

COMMENT ON COLUMN public.admin_pre_cadastros.tef_maquininhas IS
  'Maquininhas TEF do convite. R$ 99/mês cada, somadas ao plano e aos logins do PDV. 0 = sem TEF. O Confec só cobra com a conta Ativo ou Pendente e não libera a maquininha enquanto o boleto estiver aberto.';
