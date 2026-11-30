-- Cobrança avulsa Asaas: só clientes novos (convite com modelo_cobranca = avulso).
-- Linhas atuais ficam modelo_cobranca = legado. Não altera preço de assento PDV, loja ou conciliação antiga.
-- Espelho de RNWebSupabase/frontend/database/migration_asaas_cobranca_avulsa.sql.
-- Rode no Supabase compartilhado ANTES do primeiro convite avulso do painel.

ALTER TABLE public.assinaturas_clientes
    ADD COLUMN IF NOT EXISTS modelo_cobranca text NOT NULL DEFAULT 'legado',
    ADD COLUMN IF NOT EXISTS modulo_cobranca text,
    ADD COLUMN IF NOT EXISTS usuarios_contratados integer NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS modulo_piso_anual text;

COMMENT ON COLUMN public.assinaturas_clientes.modelo_cobranca IS
    'legado = planos e add-ons atuais. avulso = cobrança nova só para cliente criado depois deste ajuste.';
COMMENT ON COLUMN public.assinaturas_clientes.modulo_cobranca IS
    'No avulso: confec, pdv ou ambos. Nulo no legado.';
COMMENT ON COLUMN public.assinaturas_clientes.usuarios_contratados IS
    'Total de usuários pagos no modelo avulso. Não é usuário adicional de plano.';
COMMENT ON COLUMN public.assinaturas_clientes.modulo_piso_anual IS
    'Módulo que veio no plano avulso. Não pode ser removido. O cliente pode acrescentar o outro módulo e cancelar só esse extra.';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'assinaturas_clientes_modelo_cobranca_check'
    ) THEN
        ALTER TABLE public.assinaturas_clientes
            ADD CONSTRAINT assinaturas_clientes_modelo_cobranca_check
            CHECK (modelo_cobranca IN ('legado', 'avulso'));
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'assinaturas_clientes_modulo_cobranca_check'
    ) THEN
        ALTER TABLE public.assinaturas_clientes
            ADD CONSTRAINT assinaturas_clientes_modulo_cobranca_check
            CHECK (modulo_cobranca IS NULL OR modulo_cobranca IN ('confec', 'pdv', 'ambos'));
    END IF;
END $$;

ALTER TABLE public.admin_billing_settings
    ADD COLUMN IF NOT EXISTS preco_usuario_avulso numeric(10,2) NOT NULL DEFAULT 99,
    ADD COLUMN IF NOT EXISTS preco_empresa_avulso numeric(10,2) NOT NULL DEFAULT 99,
    ADD COLUMN IF NOT EXISTS preco_modulo_ambos numeric(10,2) NOT NULL DEFAULT 99,
    ADD COLUMN IF NOT EXISTS preco_conciliacao_avulso numeric(10,2) NOT NULL DEFAULT 99,
    ADD COLUMN IF NOT EXISTS preco_integracao_avulso numeric(10,2) NOT NULL DEFAULT 99;

COMMENT ON COLUMN public.admin_billing_settings.preco_usuario_avulso IS
    'Mensalidade de cada usuário na cobrança avulsa. Não altera preco_usuario_adicional dos planos.';
COMMENT ON COLUMN public.admin_billing_settings.preco_empresa_avulso IS
    'Mensalidade de cada empresa além da 1 inclusa na cobrança avulsa.';
COMMENT ON COLUMN public.admin_billing_settings.preco_modulo_ambos IS
    'Acréscimo único (não por usuário) para usar Confec e PDV juntos.';
COMMENT ON COLUMN public.admin_billing_settings.preco_conciliacao_avulso IS
    'Mensalidade de cada banco na cobrança avulsa. O legado continua em preco_conciliacao_conta.';
COMMENT ON COLUMN public.admin_billing_settings.preco_integracao_avulso IS
    'Mensalidade de cada loja na cobrança avulsa. O legado continua em preco_ecommerce_loja.';

DO $$
BEGIN
    IF to_regclass('public.admin_pre_cadastros') IS NOT NULL THEN
        ALTER TABLE public.admin_pre_cadastros
            ADD COLUMN IF NOT EXISTS modelo_cobranca text,
            ADD COLUMN IF NOT EXISTS modulo_cobranca text,
            ADD COLUMN IF NOT EXISTS usuarios_contratados integer;
    END IF;
END $$;

INSERT INTO public.planos_assinatura (
    nome,
    preco_base,
    usuarios_inclusos,
    limite_nfe_mensal,
    armazenamento_gb,
    preco_usuario_adicional,
    preco_cnpj_adicional,
    credito_ia_mensal,
    tem_upgrades,
    descricao,
    ativo,
    empresas_incluidas,
    limite_empresas_enterprise,
    is_enterprise,
    exibir_para_clientes
)
SELECT
    'Avulso',
    0,
    0,
    NULL,
    5,
    99,
    99,
    0,
    false,
    'Plano interno da cobrança avulsa Asaas. Não aparece na vitrine. O valor cobrado não sai desta linha.',
    true,
    1,
    999,
    false,
    false
WHERE NOT EXISTS (
    SELECT 1
      FROM public.planos_assinatura
     WHERE nome = 'Avulso'
       AND COALESCE(exibir_para_clientes, true) = false
       AND preco_base = 0
);

CREATE OR REPLACE FUNCTION public.check_usuario_limit_fn()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_usuarios_count        int;
    v_usuarios_inclusos     int;
    v_usuarios_adicionais   int;
    v_usuarios_contratados  int;
    v_modelo                text;
    v_limite                int;
    v_override_usuarios     int;
BEGIN
    SELECT
        coalesce(a.modelo_cobranca, 'legado'),
        coalesce(p.usuarios_inclusos, 0),
        coalesce(a.usuarios_adicionais, 0),
        coalesce(a.usuarios_contratados, 0)
    INTO
        v_modelo,
        v_usuarios_inclusos,
        v_usuarios_adicionais,
        v_usuarios_contratados
    FROM public.assinaturas_clientes a
    JOIN public.planos_assinatura p ON p.id = a.plano_id
    WHERE a.cliente_id = new.cliente_id
      AND a.status IN ('Ativo', 'active', 'Trial')
    ORDER BY a.data_inicio DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN new;
    END IF;

    IF v_modelo IS DISTINCT FROM 'avulso' AND coalesce(new.somente_pdv, false) = true THEN
        RETURN new;
    END IF;

    IF coalesce(new.ativo, true) = false THEN
        RETURN new;
    END IF;

    IF v_modelo = 'avulso' THEN
        SELECT count(*)
          INTO v_usuarios_count
          FROM public.usuarios
         WHERE cliente_id = new.cliente_id
           AND coalesce(ativo, true) = true;
        v_limite := v_usuarios_contratados;
    ELSE
        SELECT count(*)
          INTO v_usuarios_count
          FROM public.usuarios
         WHERE cliente_id = new.cliente_id
           AND coalesce(ativo, true) = true
           AND coalesce(somente_pdv, false) = false;
        v_limite := v_usuarios_inclusos + v_usuarios_adicionais;
    END IF;

    SELECT usuarios_limite_override
      INTO v_override_usuarios
      FROM public.assinatura_limites_override
     WHERE cliente_id = new.cliente_id
       AND active = true
     LIMIT 1;

    IF v_override_usuarios IS NOT NULL THEN
        v_limite := v_override_usuarios;
    END IF;

    IF v_usuarios_count >= v_limite THEN
        RAISE EXCEPTION 'limit_exceeded|Limite de % usuário(s) ativo(s) atingido (% de %).', v_limite, v_usuarios_count, v_limite
            USING ERRCODE = 'P0001';
    END IF;

    RETURN new;
END;
$$;

COMMENT ON FUNCTION public.check_usuario_limit_fn() IS
    'Legado: ignora somente_pdv e usa inclusos + adicionais. Avulso: conta todo usuário ativo contra usuarios_contratados.';

CREATE OR REPLACE FUNCTION public.check_empresa_limit_fn()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_empresas_count            int;
    v_empresas_incluidas        int;
    v_empresas_adicionais       int;
    v_preco_cnpj_adicional      numeric;
    v_limite_enterprise         int;
    v_stripe_subscription_id    text;
    v_stripe_status             text;
    v_override_empresas         int;
    v_modelo                    text;
    v_limite                    int;
BEGIN
    SELECT coalesce(a.modelo_cobranca, 'legado')
      INTO v_modelo
      FROM public.assinaturas_clientes a
     WHERE a.cliente_id = NEW.cliente_id
       AND a.status IN ('Ativo', 'active', 'Trial')
     ORDER BY a.data_inicio DESC
     LIMIT 1;

    IF coalesce(v_modelo, 'legado') IS DISTINCT FROM 'avulso'
       AND COALESCE(NEW.pdv, 'nao') = 'sim' THEN
        RETURN NEW;
    END IF;

    IF v_modelo = 'avulso' THEN
        SELECT COUNT(*)
          INTO v_empresas_count
          FROM public.empresas
         WHERE cliente_id = NEW.cliente_id;

        SELECT
            COALESCE(p.empresas_incluidas, 1),
            COALESCE(a.empresas_adicionais, 0)
        INTO
            v_empresas_incluidas,
            v_empresas_adicionais
        FROM public.assinaturas_clientes a
        JOIN public.planos_assinatura p ON p.id = a.plano_id
        WHERE a.cliente_id = NEW.cliente_id
          AND a.status IN ('Ativo', 'active', 'Trial')
        ORDER BY a.data_inicio DESC
        LIMIT 1;

        v_limite := v_empresas_incluidas + v_empresas_adicionais;

        SELECT empresas_limite_override
          INTO v_override_empresas
          FROM public.assinatura_limites_override
         WHERE cliente_id = NEW.cliente_id
           AND active = true
         LIMIT 1;

        IF v_override_empresas IS NOT NULL THEN
            v_limite := v_override_empresas;
        END IF;

        IF v_empresas_count >= v_limite THEN
            RAISE EXCEPTION 'limit_exceeded|Limite de % empresa(s) atingido. A conta inclui 1 empresa; cada empresa a mais precisa estar contratada.', v_limite
                USING ERRCODE = 'P0001';
        END IF;

        RETURN NEW;
    END IF;

    SELECT COUNT(*)
      INTO v_empresas_count
      FROM public.empresas
     WHERE cliente_id = NEW.cliente_id
       AND COALESCE(pdv, 'nao') <> 'sim';

    SELECT
        COALESCE(p.empresas_incluidas, 1),
        COALESCE(a.empresas_adicionais, 0),
        COALESCE(p.preco_cnpj_adicional, 0),
        COALESCE(p.limite_empresas_enterprise, 10),
        a.stripe_subscription_id,
        a.stripe_status
    INTO
        v_empresas_incluidas,
        v_empresas_adicionais,
        v_preco_cnpj_adicional,
        v_limite_enterprise,
        v_stripe_subscription_id,
        v_stripe_status
    FROM public.assinaturas_clientes a
    JOIN public.planos_assinatura p ON p.id = a.plano_id
    WHERE a.cliente_id = NEW.cliente_id
      AND a.status IN ('Ativo', 'active', 'Trial')
    ORDER BY a.data_inicio DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN NEW;
    END IF;

    SELECT empresas_limite_override
      INTO v_override_empresas
      FROM public.assinatura_limites_override
     WHERE cliente_id = NEW.cliente_id
       AND active = true
     LIMIT 1;

    IF v_empresas_count >= v_limite_enterprise THEN
        RAISE EXCEPTION 'enterprise_required|Você atingiu % empresas. Entre em contato via WhatsApp para o Plano Enterprise.', v_limite_enterprise
            USING ERRCODE = 'P0001';
    END IF;

    IF v_override_empresas IS NOT NULL THEN
        IF v_empresas_count >= v_override_empresas THEN
            RAISE EXCEPTION 'limit_exceeded|Limite administrativo de empresas atingido (%).', v_override_empresas
                USING ERRCODE = 'P0001';
        END IF;
        RETURN NEW;
    END IF;

    IF v_preco_cnpj_adicional = 0 AND v_empresas_count >= v_empresas_incluidas THEN
        RAISE EXCEPTION 'limit_exceeded|Seu plano inclui % empresa(s). Faça upgrade para o Plano 2 para adicionar mais empresas.', v_empresas_incluidas
            USING ERRCODE = 'P0001';
    END IF;

    IF v_empresas_count >= (v_empresas_incluidas + v_empresas_adicionais) THEN
        IF v_stripe_subscription_id IS NULL
           OR v_stripe_status NOT IN ('active', 'trialing', 'Ativo') THEN
            RAISE EXCEPTION 'payment_required|Configure o pagamento para adicionar empresas além das % inclusas no plano. Acesse o painel de cobrança.', v_empresas_incluidas
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.check_empresa_limit_fn() IS
    'Legado: empresa só-PDV (pdv=sim) não conta. Avulso: toda empresa conta, 1 inclusa + empresas_adicionais.';

-- Convite avulso: plano_id pode ficar vazio (Confec aponta para o plano interno Avulso).
DO $$
BEGIN
  IF to_regclass('public.admin_pre_cadastros') IS NOT NULL THEN
    ALTER TABLE public.admin_pre_cadastros
      ALTER COLUMN plano_id DROP NOT NULL;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'admin_pre_cadastros_modelo_cobranca_check'
    ) THEN
      ALTER TABLE public.admin_pre_cadastros
        ADD CONSTRAINT admin_pre_cadastros_modelo_cobranca_check
        CHECK (modelo_cobranca IS NULL OR modelo_cobranca IN ('legado', 'avulso'));
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint WHERE conname = 'admin_pre_cadastros_modulo_cobranca_check'
    ) THEN
      ALTER TABLE public.admin_pre_cadastros
        ADD CONSTRAINT admin_pre_cadastros_modulo_cobranca_check
        CHECK (modulo_cobranca IS NULL OR modulo_cobranca IN ('confec', 'pdv', 'ambos'));
    END IF;
  END IF;
END
$$;
