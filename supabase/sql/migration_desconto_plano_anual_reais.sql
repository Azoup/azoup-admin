-- Desconto do plano anual: percentual ou valor fixo em R$ sobre o ano cheio.
-- desconto_plano_anual_percent continua (modo percentual).

ALTER TABLE public.admin_billing_settings
    ADD COLUMN IF NOT EXISTS desconto_plano_anual_tipo text NOT NULL DEFAULT 'percent',
    ADD COLUMN IF NOT EXISTS desconto_plano_anual_reais numeric(12, 2) NOT NULL DEFAULT 0;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'admin_billing_settings_desconto_plano_anual_tipo_check'
    ) THEN
        ALTER TABLE public.admin_billing_settings
            ADD CONSTRAINT admin_billing_settings_desconto_plano_anual_tipo_check
            CHECK (desconto_plano_anual_tipo IN ('percent', 'amount'));
    END IF;
END $$;

COMMENT ON COLUMN public.admin_billing_settings.desconto_plano_anual_tipo IS
    'percent = usa desconto_plano_anual_percent; amount = abate desconto_plano_anual_reais do total dos 12 meses.';

COMMENT ON COLUMN public.admin_billing_settings.desconto_plano_anual_reais IS
    'Valor fixo em R$ abatido uma vez do ano cheio quando desconto_plano_anual_tipo = amount. 0 = sem desconto.';
