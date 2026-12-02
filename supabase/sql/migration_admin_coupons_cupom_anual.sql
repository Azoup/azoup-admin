-- Cupom anual: desconto único sobre o total dos 12 meses (Confec calcula; não cria desconto no Asaas).
-- Idempotente.

ALTER TABLE public.admin_coupons
  ADD COLUMN IF NOT EXISTS cupom_anual boolean NOT NULL DEFAULT false;

ALTER TABLE public.assinatura_cupons
  ADD COLUMN IF NOT EXISTS cupom_anual boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.admin_coupons.cupom_anual IS
  'true = só plano anual (sistema antigo, novo e promoção). Desconto uma vez no total de 12 meses; mensalidade do cartão = (ano − desconto) / 12. false = só mensalidade, não vale no anual.';

COMMENT ON COLUMN public.assinatura_cupons.cupom_anual IS
  'Cópia do admin_coupons.cupom_anual no checkout. O Confec aplica o desconto no total anual, sem cupom no painel Asaas.';
