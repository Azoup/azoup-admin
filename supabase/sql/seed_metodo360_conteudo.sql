-- Carga inicial do Método 360. Não sobrescreve o que o admin já editou.

insert into public.metodo360_trilha (id, titulo, texto_home, frase_conclusao)
values (
  1,
  'Método Confecção 360',
  'Prática guiada no Azoup: avance nas etapas no seu ritmo.',
  'Você concluiu a trilha: configurar, vender, produzir, estoque e financeiro.'
)
on conflict (id) do nothing;

insert into public.metodo360_missao
    (numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa)
  values (
    1, '1', 'Configurações Gerais', 'business',
    'Deixar a confecção pronta para operar: empresa, pessoas, importações e etiqueta.', 'A base do sistema está no lugar para vender, produzir e faturar sem retrabalho.', 'Você deixou a confecção pronta para operar.',
    1, true
  )
  on conflict (numero) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-00-empresa', 1, 'Configurações da empresa', 'business-outline', 1, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-logo', 'fase-00-empresa', 1, 'M1-01', 'Incluindo logotipo da empresa para orçamentos',
        'Companies', 'empresa_logo_min_1', 'https://www.youtube.com/watch?v=ICHplcXnr9w',
        false, 1, true,
        'O logo da empresa entra no cabeçalho do orçamento e do pedido em PDF. Sem ele, o documento sai sem a marca.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Empresa\" e clique na linha. A tela abre com o título Minhas Empresas."},{"titulo":"Abrir a empresa","texto":"Na lista, clique em Editar na empresa que emite orçamento. O título da tela passa a ser Editar Empresa. Role até a seção Logo (orçamentos / PDF)."},{"titulo":"Enviar a imagem","texto":"Clique em Adicionar imagem da logo (ou em Trocar, se já houver uma). Escolha um PNG ou JPG. A miniatura aparece na hora. Empresa nova: salve o cadastro antes, senão o arquivo fica só escolhido."},{"titulo":"Gravar","texto":"Clique em Atualizar Empresa no fim do formulário. A mensagem de sucesso confirma. Remover apaga o logo."},{"titulo":"Quando a tarefa está feita","texto":"Volte ao Método 360. A verificação procura um logo gravado nessa empresa."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-certificado', 'fase-00-empresa', 1, 'M1-02', 'Configurando certificado digital da empresa para NF-e',
        'Companies', 'empresa_certificado_min_1', 'https://www.youtube.com/watch?v=B7BbZBiBhKc',
        false, 2, true,
        'A NF-e só sai se a empresa tiver o certificado A1 (.pfx) e a senha. Faça isso na mesma tela da empresa.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Empresa\" e clique na linha. Clique em Editar na empresa que vai emitir nota."},{"titulo":"Achar o certificado","texto":"Role até Certificado Digital NF-e (A1). O texto da seção fala em arquivo .pfx e senha para assinar a nota na SEFAZ."},{"titulo":"Enviar o arquivo","texto":"Clique em Selecionar arquivo .pfx (ou Trocar certificado (.pfx) se já existir um). Informe a Senha do certificado. Sem a senha o arquivo não é enviado."},{"titulo":"Gravar","texto":"Clique em Atualizar Empresa. Quando der certo, a seção mostra Certificado adicionado, com validade e emissor. Senha errada ou arquivo vencido precisa ser trocado antes de emitir NF-e."},{"titulo":"Quando a tarefa está feita","texto":"A missão conclui com um certificado A1 gravado nessa empresa."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-00-usuarios', 1, 'Configurações de usuários', 'people-outline', 2, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-login', 'fase-00-usuarios', 1, 'M1-03', 'Criando e configurando um login',
        'Users', 'usuarios_min_1', 'https://www.youtube.com/watch?v=S8N8cymLTLU',
        false, 3, true,
        'Cada pessoa entra com o próprio e-mail e senha. O primeiro usuário da confecção também conta.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Usuário\" e clique na linha. A lista mostra quem já acessa o sistema."},{"titulo":"Criar","texto":"Clique em Novo Usuário. Preencha nome, e-mail de login e senha inicial. Escolha o tipo de usuário (o que define quais telas a pessoa vê)."},{"titulo":"Gravar e testar","texto":"Salve. Saia da conta e entre com o e-mail novo para confirmar que a senha abre o sistema. Se o tipo de usuário ainda não existir, crie antes em Configurações → Tipo de Usuário e marque as telas permitidas."},{"titulo":"Quando a tarefa está feita","texto":"Basta existir ao menos um usuário ativo da confecção."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-perfil', 'fase-00-usuarios', 1, 'M1-04', 'Configurando o perfil',
        'Perfil', 'usuario_perfil_ok', 'https://www.youtube.com/watch?v=kUqYEdDL1Ik',
        false, 4, true,
        'O perfil é a sua conta: nome e foto que aparecem no rodapé do menu. O nome completo é o que a tarefa confere.', '[{"titulo":"Onde ir","texto":"No rodapé do menu lateral, clique na sua foto ou nas iniciais. Abre Configurações de perfil. Não é a tela Usuários: é a conta com a qual você está logado."},{"titulo":"Nome","texto":"No bloco de dados, preencha o nome completo e salve. Sigla ou apelido curto não fecham a tarefa."},{"titulo":"Foto, se quiser","texto":"Em Foto de perfil, clique na foto ou em Adicionar foto. A câmera no canto troca a imagem. Remover foto tira a imagem e volta a inicial."},{"titulo":"Quando a tarefa está feita","texto":"Com o nome completo gravado neste login, a verificação marca a tarefa."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-ia-whatsapp', 'fase-00-usuarios', 1, 'M1-05', 'Configurando a IA WhatsApp',
        'WhatsAppIaConfig', 'whatsapp_ia_vinculado', 'https://www.youtube.com/watch?v=r-1kb17fQxY',
        false, 5, true,
        'O assistente de WhatsApp só responde depois de vinculado à empresa. Sem o vínculo, a tarefa não fecha.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"WhatsApp\" e clique na linha. Abra WhatsApp — Assistente IA."},{"titulo":"Vincular","texto":"Selecione a empresa, conecte o número e salve o vínculo. Sem empresa escolhida o assistente não fica ativo para a confecção."},{"titulo":"Conferir","texto":"A tela precisa mostrar o número ligado àquela empresa. Se pedir QR Code, leia com o WhatsApp do celular que vai atender."},{"titulo":"Quando a tarefa está feita","texto":"A verificação procura o vínculo da IA com a empresa, não só a tela aberta."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-00-importacoes', 1, 'Importações', 'cloud-upload-outline', 3, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-imp-produtos', 'fase-00-importacoes', 1, 'M1-06', 'Importando produtos',
        'ImportExport', 'produtos_min_1', 'https://www.youtube.com/watch?v=IA5-5ZsyaLI',
        false, 6, true,
        'A planilha cria vários produtos de uma vez. Um produto digitado na mão também fecha a tarefa, se preferir cadastrar só um.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Importação\" e clique na linha. Abra Importação/Exportação."},{"titulo":"Escolher produtos","texto":"Clique em Importar. Na lista de telas, clique em Produtos. O título passa a ser Importar produtos."},{"titulo":"Arquivo","texto":"Baixe o modelo se ainda não tiver a planilha. Preencha uma linha por produto. Cores na mesma célula vão separadas por vírgula. Envie o CSV e clique em Conferir e continuar. Corrija o que a prévia apontar antes de confirmar."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um produto ativo. Se a prévia disser que nada foi importado, baixe o CSV de erros, ajuste e importe de novo."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-imp-tecidos', 'fase-00-importacoes', 1, 'M1-07', 'Importando tecidos',
        'ImportExport', 'tecidos_min_1', 'https://www.youtube.com/watch?v=d9KpylcWGEY',
        false, 7, true,
        'A mesma tela de importação traz tecidos. Largura na planilha é em centímetros (ex.: 160). Valor abaixo de 10 é tratado como metro e convertido, com aviso na prévia.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Importação\" e clique na linha. Clique em Importar e depois em Tecidos."},{"titulo":"Planilha","texto":"Uma linha por tecido. Cor, largura e custo seguem o modelo baixado na tela. Custo diferente por cor vai em outra linha."},{"titulo":"Conferir","texto":"Clique em Conferir e continuar. Leia o aviso de largura se aparecer. Confirme só quando a prévia estiver limpa."},{"titulo":"Quando a tarefa está feita","texto":"Há ao menos um tecido cadastrado. O cadastro manual em Cadastros → Tecidos também conta."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-imp-aviamentos', 'fase-00-importacoes', 1, 'M1-08', 'Importando aviamentos',
        'ImportExport', 'aviamentos_min_1', 'https://www.youtube.com/watch?v=FC1cpiT6nvA',
        false, 8, true,
        'Botão, zíper, linha e etiqueta entram como aviamento. A importação usa a mesma tela dos produtos e tecidos.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Importação\" e clique na linha. Clique em Importar e depois em Aviamentos."},{"titulo":"Planilha","texto":"Baixe o modelo, preencha código, descrição e unidade, e envie o CSV."},{"titulo":"Conferir","texto":"Clique em Conferir e continuar. Linha com erro não entra: o CSV de detalhes aponta a coluna."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um aviamento. Cadastrar um em Cadastros → Aviamentos também resolve."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-imp-clientes', 'fase-00-importacoes', 1, 'M1-09', 'Importando clientes',
        'ImportExport', 'clientes_min_1', 'https://www.youtube.com/watch?v=RLNPMBtPxBg',
        false, 9, true,
        'Use a planilha quando a carteira já está no Excel. Um cliente digitado em Cadastros também fecha a tarefa.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Importação\" e clique na linha. Clique em Importar e depois em Clientes."},{"titulo":"Planilha","texto":"Nome e documento seguem o modelo. Não mude o nome das colunas. Envie o arquivo e clique em Conferir e continuar."},{"titulo":"Duplicado","texto":"Se a prévia avisar cliente já cadastrado, decida se ignora a linha ou atualiza. Confirme a importação."},{"titulo":"Quando a tarefa está feita","texto":"A lista em Cadastros → Clientes mostra ao menos um cliente."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-imp-fornecedores', 'fase-00-importacoes', 1, 'M1-10', 'Importando fornecedores',
        'ImportExport', 'fornecedores_min_1', 'https://www.youtube.com/watch?v=CzbP63TnSgM',
        false, 10, true,
        'Fornecedor de tecido, aviamento e faccionista podem entrar pela planilha. Faccionista também se marca depois, no cadastro.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Importação\" e clique na linha. Clique em Importar e depois em Fornecedores."},{"titulo":"Planilha","texto":"Baixe o modelo, preencha e envie. Clique em Conferir e continuar."},{"titulo":"Faccionista","texto":"Quem costura para você precisa da marca É Faccionista. Se a planilha não trouxer isso, abra Cadastros → Fornecedores, edite a linha e marque Produção externa / É Faccionista antes de salvar."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um fornecedor."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-00-etiqueta-topic', 1, 'Modelo de etiqueta', 'pricetag-outline', 4, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-00-etiqueta', 'fase-00-etiqueta-topic', 1, 'M1-11', 'Configurando o modelo de etiqueta',
        'ModeloEtiquetaConfig', 'modelo_etiqueta_min_1', 'https://www.youtube.com/watch?v=JVr7twTOZQE',
        false, 11, true,
        'O modelo define o tamanho da etiqueta impressa. Sem ele, Imprimir etiquetas não tem medida para usar.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Modelo de etiqueta\" e clique na linha."},{"titulo":"Criar","texto":"Clique para novo modelo. Escolha o tipo de folha e informe largura e altura. Dê um nome que a produção reconheça (ex.: etiqueta de composição 50x30)."},{"titulo":"Gravar","texto":"Salve. O modelo aparece na lista e fica disponível em Cadastros → Imprimir etiquetas."},{"titulo":"Quando a tarefa está feita","texto":"Há ao menos um modelo de etiqueta salvo."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_missao
    (numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa)
  values (
    2, '2', 'Sua primeira venda', 'cart',
    'Cadastrar o essencial e fechar o ciclo do pedido: orçamento, romaneio, faturamento e NF-e.', 'A confecção consegue registrar a primeira venda de ponta a ponta no Azoup.', 'Você registrou a primeira venda de ponta a ponta.',
    2, true
  )
  on conflict (numero) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-01-cadastros', 2, 'Cadastros', 'cube-outline', 1, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-clientes', 'fase-01-cadastros', 2, 'M2-01', 'Cadastrando clientes',
        'Clients', 'clientes_min_1', 'https://www.youtube.com/watch?v=jFBiH2NMSY4',
        false, 1, true,
        'O pedido precisa de um cliente. Se a importação da missão 1 já criou alguém, esta tarefa já pode estar feita. O caminho abaixo é o cadastro na mão.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Clientes. A tela é a consulta de clientes."},{"titulo":"Novo","texto":"Clique em Novo Cliente (no celular o botão aparece como Novo)."},{"titulo":"Preencher","texto":"Informe nome e documento. Complete telefone e endereço se for usar no orçamento. Salve. Sem salvar, o cliente não aparece na venda."},{"titulo":"Quando a tarefa está feita","texto":"A consulta lista o cliente. A verificação aceita qualquer cliente da confecção, importado ou digitado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-produtos', 'fase-01-cadastros', 2, 'M2-02', 'Cadastrando produtos',
        'Products', 'produtos_min_1', 'https://www.youtube.com/watch?v=INxYbzmc4_g',
        false, 2, true,
        'A venda pede um produto com nome e preço. Imagens, ficha e custos ficam em outras abas e em outras tarefas.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos. O título da lista é Consulta de Produtos."},{"titulo":"Novo","texto":"Clique em Novo Produto. A aba que abre é Dados Principais. Preencha nome, referência e preço de venda. Cores e tamanhos: digite e pressione Enter em Adicionar Cor e Adicionar Tamanho."},{"titulo":"Salvar antes das outras abas","texto":"Clique em Criar Produto (ou Salvar). As abas Imagens, Ficha Técnica, Produção e Custos só funcionam depois que o produto existe."},{"titulo":"Editar depois","texto":"Na consulta, a linha não abre o formulário. Clique no lápis Editar. A seta ao lado de Editar Produto volta para a consulta."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um produto. Importar a planilha na missão 1 também conta."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-imagens', 'fase-01-cadastros', 2, 'M2-03', 'Incluindo imagens do produto',
        'Products', 'produto_imagem_min_1', 'https://www.youtube.com/watch?v=kzfE3T6ap_8',
        false, 3, true,
        'A foto entra na venda e na OP. Sem produto salvo, a aba avisa para voltar em Dados Principais.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos. Na Consulta de Produtos, clique no lápis Editar do produto."},{"titulo":"Aba Imagens","texto":"Clique na aba Imagens. Se aparecer o aviso para salvar em Dados Principais, volte nessa aba, clique em Criar Produto ou Salvar, e só então retorne."},{"titulo":"Adicionar","texto":"Clique em Adicionar Foto e escolha o arquivo. A foto grava ao ser selecionada, sem um segundo salvar. O card mostra Foto 1, Foto 2... A lixeira remove. Toque na foto para ampliar."},{"titulo":"Cor, se quiser","texto":"Em Cores (opcional), clique no chip da cor. Sem vínculo, a foto vale para qualquer cor na venda e na OP."},{"titulo":"Quando a tarefa está feita","texto":"O produto tem ao menos uma foto. A mesma foto também fecha a tarefa de imagens da missão de produção."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-01-config', 2, 'Configurações de venda', 'options-outline', 2, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-adicionais', 'fase-01-config', 2, 'M2-04', 'Configurando adicionais',
        'Adicionais', 'adicionais_min_1', 'https://www.youtube.com/watch?v=nRyt0F3ic6E',
        false, 4, true,
        'Adicional é o extra do pedido: bordado, embalagem, taxa de urgência. Sem cadastro, a venda não oferece a opção.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Adicionais\" e clique na linha."},{"titulo":"Novo","texto":"Clique em novo adicional. Informe o nome que o vendedor vê no pedido e o valor. Salve."},{"titulo":"Usar na venda","texto":"No orçamento, o adicional cadastrado aparece para incluir na peça ou no pedido. Se não aparecer, confira se salvou e se está ativo."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um adicional."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-condicao', 'fase-01-config', 2, 'M2-05', 'Configurando condições de pagamento',
        'CondicaoPagamento', 'condicao_pagamento_min_1', 'https://www.youtube.com/watch?v=Ik4citRitE8',
        false, 5, true,
        'A condição diz como o cliente paga: à vista, 30 dias, 30/60. O pedido usa essa lista.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Condição de Pagamento\" e clique na linha."},{"titulo":"Nova","texto":"Clique em nova condição. Dê o nome (ex.: 30/60) e informe os prazos. Salve."},{"titulo":"Conferir","texto":"A condição precisa aparecer na lista como ativa para o vendedor escolher no orçamento."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma condição de pagamento."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-01-kanban', 2, 'Kanban de vendas', 'grid-outline', 3, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-orcamento', 'fase-01-kanban', 2, 'M2-06', 'Digitando orçamento ou pedido',
        'Vendas', 'vendas_min_1', 'https://www.youtube.com/watch?v=SpbzZ1vZsSk',
        false, 6, true,
        'O primeiro pedido nasce no kanban, na coluna Orçamento. Cliente, produto e condição precisam existir antes.', '[{"titulo":"Onde ir","texto":"Menu lateral → Vendas → Kanban Vendas."},{"titulo":"Novo","texto":"Na coluna Orçamento, clique em Novo pedido. Escolha o cliente, inclua o produto, a quantidade e o preço. Se houver adicional ou condição de pagamento, selecione na mesma tela."},{"titulo":"Salvar","texto":"Salve o orçamento. O card aparece na coluna Orçamento. Clicar no card abre o pedido para ajustar item, desconto ou observação."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma venda. Não precisa faturar nesta tarefa."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-romaneio', 'fase-01-kanban', 2, 'M2-07', 'Gerando o romaneio',
        'Expedicao', 'romaneio_min_1', 'https://www.youtube.com/watch?v=Yyqp8b7VRRc',
        false, 7, true,
        'O romaneio separa o que vai sair para o cliente. Ele nasce de um pedido já digitado.', '[{"titulo":"Onde ir","texto":"Menu lateral → Vendas → Gerar Romaneio."},{"titulo":"Escolher o pedido","texto":"Localize o pedido na lista. Confira cliente e peças. Clique em Gerar Romaneio."},{"titulo":"Conferir","texto":"O romaneio gerado lista as peças daquele pedido. Se o pedido não aparece, volte ao Kanban Vendas e confirme que ele foi salvo."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um romaneio gerado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-faturamento', 'fase-01-kanban', 2, 'M2-08', 'Faturando o pedido',
        'Vendas', 'venda_faturada_min_1', 'https://www.youtube.com/watch?v=zNyLqG555lg',
        false, 8, true,
        'Faturar tira o pedido da etapa comercial e libera a nota e o financeiro. Faça isso no próprio kanban.', '[{"titulo":"Onde ir","texto":"Menu lateral → Vendas → Kanban Vendas. Abra o card do pedido."},{"titulo":"Faturar","texto":"Use a ação Faturar do pedido. Confira valor e cliente antes de confirmar. Depois de faturado, o card muda de etapa."},{"titulo":"Se a ação não aparecer","texto":"O pedido precisa estar salvo e numa etapa que permite faturar. Orçamento ainda em edição, sem salvar, não fatura."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma venda faturada."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-01-nfe', 'fase-01-kanban', 2, 'M2-09', 'Emitindo a nota fiscal',
        'NotasFiscais', 'nfe_min_1', null,
        false, 9, true,
        'A NF-e usa o certificado da empresa (missão 1) e um pedido faturado. Sem certificado, a lista avisa que a empresa está sem certificado ativo.', '[{"titulo":"Onde ir","texto":"Menu lateral → Vendas → Notas Fiscais."},{"titulo":"Abrir a nota do pedido","texto":"Localize a nota ligada ao pedido faturado. Abra a linha."},{"titulo":"Emitir","texto":"Clique em Emitir NF-e. Se a mensagem for empresa sem certificado, volte em Configurações → Empresa → Editar e grave o .pfx com a senha. Senha ou validade errada também voltam erro aqui."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma NF-e emitida. Autorizada na SEFAZ é o estado esperado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_missao
    (numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa)
  values (
    3, '3', 'Sua primeira Ordem de Produção', 'construct',
    'Montar a ficha, o roteiro e acompanhar a OP até o pagamento do faccionista.', 'A primeira ordem de produção circula no kanban com visibilidade de fases e custos.', 'Você acompanhou a primeira ordem de produção.',
    3, true
  )
  on conflict (numero) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-materiais', 3, 'Cadastros — Materiais', 'color-palette-outline', 1, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-tecidos', 'fase-02-materiais', 3, 'M3-01', 'Cadastrando tecidos',
        'Fabrics', 'tecidos_min_1', 'https://www.youtube.com/watch?v=LbA1UJrbi7g',
        false, 1, true,
        'A ficha técnica só lista tecido que já está em Cadastros. Importar a planilha também fecha esta tarefa.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Tecidos."},{"titulo":"Novo","texto":"Clique em novo tecido. Informe nome, composição e largura em centímetros (160, não 1,60). Salve."},{"titulo":"Cor e custo","texto":"Se o preço muda por cor, lance cada cor. A ficha pede esse tecido pelo nome que você salvou aqui."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um tecido."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-aviamento', 'fase-02-materiais', 3, 'M3-02', 'Cadastrando aviamentos',
        'Aviamentos', 'aviamentos_min_1', 'https://www.youtube.com/watch?v=n3NnGbnIWAo',
        false, 2, true,
        'A ficha só oferece aviamento cadastrado. A importação da missão 1 também conta.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Aviamentos."},{"titulo":"Novo","texto":"Clique em novo aviamento. Nome, unidade (un, mt, kg) e custo. Salve."},{"titulo":"Variação","texto":"Se o aviamento tem cor ou tamanho, informe no cadastro. A ficha deixa escolher cor e tamanho na hora de incluir."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um aviamento."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-produtos', 3, 'Cadastros — Produtos', 'shirt-outline', 2, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-produtos', 'fase-02-produtos', 3, 'M3-03', 'Cadastrando dados e imagens do produto',
        'Products', 'produto_imagem_min_1', 'https://www.youtube.com/watch?v=kzfE3T6ap_8',
        false, 3, true,
        'É a mesma foto da missão de venda. Se o produto já tem imagem, esta tarefa já fecha. O caminho serve para incluir agora, pensando na OP.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos → lápis Editar no produto → aba Imagens."},{"titulo":"Salvar o produto antes","texto":"Sem o produto gravado em Dados Principais, a aba mostra o aviso para salvar primeiro. Clique em Criar Produto ou Salvar e volte em Imagens."},{"titulo":"Foto","texto":"Clique em Adicionar Foto. A imagem grava ao selecionar. Cor no chip é opcional: sem cor, a foto vale para qualquer variação na OP."},{"titulo":"Quando a tarefa está feita","texto":"O produto tem ao menos uma imagem. A mesma foto atende a tarefa da missão 2."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-ficha', 'fase-02-produtos', 3, 'M3-04', 'Preenchendo a ficha técnica',
        'Products', 'ficha_tecnica_min_1', 'https://www.youtube.com/watch?v=fWNoLElPxCA',
        false, 4, true,
        'A ficha diz quanto tecido e aviamento a peça gasta. Sem isso a OP não sabe o consumo.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos → lápis Editar → aba Ficha Técnica. O produto precisa já estar salvo em Dados Principais."},{"titulo":"Tecido","texto":"Na área de tecidos, escolha o tecido cadastrado, informe o consumo e clique em Adicionar. Se o consumo for geral, preencha o campo Consumo. Cor do tecido aparece quando o tecido tem cores."},{"titulo":"Aviamento","texto":"Na área de aviamentos, escolha o item, quantidade e clique em Adicionar. Cor e tamanho do aviamento aparecem quando o cadastro tem variação."},{"titulo":"Gravar","texto":"Clique em Salvar Ficha Técnica. Só adicionar na lista e sair sem esse botão não grava."},{"titulo":"Quando a tarefa está feita","texto":"O produto tem ficha salva, com tecido ou aviamento."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-prod-tab', 'fase-02-produtos', 3, 'M3-05', 'Configurando produção no produto',
        'Products', 'produto_producao_ok', 'https://www.youtube.com/watch?v=BiqVodRMepM',
        false, 5, true,
        'A aba Produção liga a peça ao roteiro. Sem roteiro cadastrado, a lista vem vazia: faça a tarefa do roteiro antes, ou volte aqui depois.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos → lápis Editar → aba Produção."},{"titulo":"Roteiro","texto":"Escolha o roteiro de produção da peça. Se não houver opção, cadastre em Configurações → pesquise Roteiro de Produção, salve um roteiro e volte nesta aba."},{"titulo":"Salvar","texto":"Salve a aba. O produto precisa continuar com esse roteiro marcado."},{"titulo":"Quando a tarefa está feita","texto":"O produto tem a produção configurada com um roteiro."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-custos', 'fase-02-produtos', 3, 'M3-06', 'Configurando custos do produto',
        'Products', 'produto_custos_ok', 'https://www.youtube.com/watch?v=IWk6jyXXnPc',
        false, 6, true,
        'A aba Custos junta matéria-prima, facção e o preço. A ficha técnica alimenta o consumo; aqui você confirma o custo.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Produtos → lápis Editar → aba Custos."},{"titulo":"Preencher","texto":"Confira custo de tecido e aviamento sob a ficha. Informe custo de facção ou outros custos que a tela mostrar. O preço de venda pode ser ajustado aqui se ainda estiver zerado."},{"titulo":"Salvar","texto":"Salve a aba. Sair sem salvar descarta o que foi digitado."},{"titulo":"Quando a tarefa está feita","texto":"O produto tem custo gravado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-faccionistas-topic', 3, 'Cadastros — Faccionistas', 'hammer-outline', 3, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-faccionistas', 'fase-02-faccionistas-topic', 3, 'M3-07', 'Cadastrando faccionistas (fornecedores)',
        'Suppliers', 'fornecedores_min_1', 'https://www.youtube.com/watch?v=J9n4Fww35dE',
        false, 7, true,
        'Faccionista é um fornecedor marcado como produção externa. Fornecedor comum, sem essa marca, não recebe o pagamento de facção.', '[{"titulo":"Onde ir","texto":"Menu lateral → Cadastros → Fornecedores."},{"titulo":"Novo ou editar","texto":"Clique em Novo Fornecedor, ou no lápis de um fornecedor que já costura para você."},{"titulo":"Marcar","texto":"Preencha o nome. Marque É Faccionista / Produção externa. Salve. Sem essa marca o nome não entra no pagamento do faccionista."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um fornecedor. A marca de faccionista é o que libera o uso na produção."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-roteiro-topic', 3, 'Roteiro de produção', 'git-branch-outline', 4, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-roteiro', 'fase-02-roteiro-topic', 3, 'M3-08', 'Configurando o roteiro de produção',
        'ProductionRouting', 'roteiros_min_1', 'https://www.youtube.com/watch?v=v5O5jwFntCI',
        false, 8, true,
        'O roteiro é a sequência de fases (corte, costura, acabamento). O kanban cria uma coluna por fase.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Roteiro de Produção\" e clique na linha."},{"titulo":"Novo","texto":"Clique em novo roteiro. Dê um nome (ex.: camiseta). Inclua as fases na ordem em que a peça anda."},{"titulo":"Gravar","texto":"Clique em Salvar Roteiro. Se o sistema perguntar, Salvar e sair grava e fecha. Continuar editando deixa você na tela."},{"titulo":"Ligar no produto","texto":"Depois, no produto, aba Produção, escolha este roteiro. Sem isso a OP não sabe quais colunas usar."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um roteiro salvo."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-kanban', 3, 'Kanban de produção', 'layers-outline', 5, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-nova-op', 'fase-02-kanban', 3, 'M3-09', 'Abrindo uma nova OP',
        'ProductionKanban', 'producao_op_min_1', 'https://www.youtube.com/watch?v=Vv-78zcqxI8',
        false, 9, true,
        'A OP manual nasce sem pedido: você escolhe o produto e a quantidade. Para puxar de uma venda, use a tarefa seguinte.', '[{"titulo":"Onde ir","texto":"Menu lateral → Produção → Kanban de Produção."},{"titulo":"Abrir o formulário","texto":"Clique em Nova OP / Gerar por pedido. Na janela, clique na aba Manual. O título fica Nova OP."},{"titulo":"Preencher","texto":"Escolha o produto (com ficha e roteiro), a quantidade e o faccionista se a fase for externa. Clique em Salvar OP."},{"titulo":"Ver no kanban","texto":"A OP aparece na primeira fase do roteiro. Se não aparecer, confira se o produto tem roteiro na aba Produção."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma OP."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-op-pedido', 'fase-02-kanban', 3, 'M3-10', 'Gerando OP por pedido',
        'ProductionKanban', 'producao_op_pedido_min_1', 'https://www.youtube.com/watch?v=CBwLrMmGN9s',
        false, 10, true,
        'Esta OP nasce de um pedido já digitado, em vez de quantidade digitada na mão.', '[{"titulo":"Onde ir","texto":"Menu lateral → Produção → Kanban de Produção → Nova OP / Gerar por pedido."},{"titulo":"Aba do pedido","texto":"Saia da aba Manual e abra a aba que lista pedidos. Marque o pedido (ou as peças) que vão para produção."},{"titulo":"Gerar","texto":"Confirme a geração. A OP entra na primeira fase, ligada àquele pedido. Pedido não salvo no Kanban Vendas não aparece nesta lista."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma OP gerada a partir de pedido."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-movimentar', 'fase-02-kanban', 3, 'M3-11', 'Movimentando entre fases',
        'ProductionKanban', 'producao_movimento_min_1', 'https://www.youtube.com/watch?v=hm64T3fh1cc',
        false, 11, true,
        'Mover a OP é arrastar o card para a próxima coluna do roteiro. Cada coluna é uma fase.', '[{"titulo":"Onde ir","texto":"Menu lateral → Produção → Kanban de Produção. Se o topo estiver recolhido, expanda para ver as colunas."},{"titulo":"Achar a OP","texto":"O card está na fase em que foi salvo. Confira o número da OP e o produto."},{"titulo":"Mover","texto":"Arraste o card para a coluna da fase seguinte. Solte em cima da coluna, não entre os botões do topo. A OP passa a contar nessa fase."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma movimentação de fase gravada."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-defeito', 'fase-02-kanban', 3, 'M3-12', 'Registrando defeito',
        'ProductionKanban', 'producao_defeito_min_1', 'https://www.youtube.com/watch?v=9qstQryfrJI',
        false, 12, true,
        'Defeito fica na própria OP, para a peça não seguir como boa sem registro.', '[{"titulo":"Onde ir","texto":"Menu lateral → Produção → Kanban de Produção. Abra a OP (clique no card)."},{"titulo":"Registrar","texto":"Na OP, abra a área de defeito. Informe a quantidade e o motivo. Salve. Não feche a OP sem salvar: o defeito se perde."},{"titulo":"Conferir","texto":"O defeito aparece no histórico daquela OP. A quantidade boa e a com defeito ficam separadas."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um defeito registrado em OP."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-pag-fac', 'fase-02-kanban', 3, 'M3-13', 'Pagando o faccionista',
        'ProductionFacPaymentHistory', 'producao_pag_fac_min_1', 'https://www.youtube.com/watch?v=L9jUTvbrTzU',
        false, 13, true,
        'O pagamento usa OP movimentada e fornecedor marcado como faccionista. Sem a marca É Faccionista, o nome não entra.', '[{"titulo":"Onde ir","texto":"Menu lateral → Produção → Pagamento Faccionista."},{"titulo":"Selecionar","texto":"Escolha o faccionista e o período. Marque as OPs ou fases que vão ser pagas. Confira quantidade e valor."},{"titulo":"Pagar","texto":"Confirme o pagamento. O lançamento aparece no histórico desta mesma tela."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um pagamento de faccionista gravado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-02-celulas-topic', 3, 'Células', 'people-outline', 6, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-02-celulas', 'fase-02-celulas-topic', 3, 'M3-14', 'Configurando células de produção',
        'ProducaoCelulas', 'celulas_min_1', 'https://www.youtube.com/watch?v=FupyK5j-pE4',
        true, 14, true,
        'Célula é o grupo de pessoas numa fase. Esta tarefa é opcional: não trava a missão, a reunião nem o troféu.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Células\" e clique na linha."},{"titulo":"Nova","texto":"Clique em nova célula. Dê o nome (ex.: costura 1) e inclua os operadores. Salve."},{"titulo":"Horário","texto":"Se a tela pedir intervalos, informe a jornada. Salvar grava a célula e os operadores juntos."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma célula. Pular esta tarefa não impede concluir a missão 3."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_missao
    (numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa)
  values (
    4, '4', 'Inicie seu controle de estoque', 'cube',
    'Configurar ponto de estoque, inventário e as movimentações do dia a dia.', 'A confecção enxerga saldo, entradas, saídas e transferências sem planilha paralela.', 'Você passou a controlar o estoque no Azoup.',
    4, true
  )
  on conflict (numero) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-03-config', 4, 'Configurações de estoque', 'location-outline', 1, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-ponta', 'fase-03-config', 4, 'M4-01', 'Configurando ponto de estoque',
        'PontasEstoque', 'pontas_estoque_min_1', 'https://www.youtube.com/watch?v=rL6a2FQ4-7I',
        false, 1, true,
        'Ponto de estoque é o lugar físico do saldo: loja, almoxarifado, facção. Entrada, inventário e transferência pedem um ponto de estoque.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Ponto de Estoque\" e clique na linha."},{"titulo":"Novo ponto de estoque","texto":"Clique em nova. Nomeie o lugar (ex.: Almoxarifado). Marque como ativa. Salve."},{"titulo":"Mais de um lugar","texto":"Crie um ponto de estoque por endereço. Transferência só funciona com dois pontos de estoque ativos."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um ponto de estoque ativo."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-03-operacoes', 4, 'Operações', 'swap-horizontal-outline', 2, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-inventario', 'fase-03-operacoes', 4, 'M4-02', 'Fazendo inventário',
        'InventarioList', 'inventario_min_1', 'https://www.youtube.com/watch?v=JQSeC-zDfOU',
        false, 2, true,
        'Inventário acerta o saldo do ponto de estoque com a contagem física. Faça isso depois de ter ao menos um ponto de estoque.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Inventário."},{"titulo":"Novo","texto":"Clique em novo inventário. Escolha o ponto de estoque e a data da contagem."},{"titulo":"Contar","texto":"Informe a quantidade contada de cada item. O sistema mostra a diferença contra o saldo. Confirme para gravar o ajuste."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um inventário confirmado."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-xml', 'fase-03-operacoes', 4, 'M4-03', 'Importando XML de estoque',
        'ImportacaoXmlEstoque', 'estoque_xml_min_1', null,
        false, 3, true,
        'O XML da nota de compra entra com o saldo no ponto de estoque, sem digitar item por item.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Importar XML."},{"titulo":"Arquivo","texto":"Selecione o XML da NF-e de entrada. A tela lista os itens da nota."},{"titulo":"Ponto de estoque e vínculo","texto":"Escolha o ponto de estoque que vai receber. Vincule cada item do XML a um produto, tecido ou aviamento já cadastrado. Item sem vínculo não entra no saldo."},{"titulo":"Confirmar","texto":"Confirme a importação. O saldo do ponto de estoque aumenta. Se a lista vier vazia, o arquivo não é um XML de NF-e de entrada."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma entrada por XML."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-manual', 'fase-03-operacoes', 4, 'M4-04', 'Lançando entradas e saídas manuais',
        'EstoqueMovimentacao', 'estoque_mov_manual_min_1', 'https://www.youtube.com/watch?v=-VZa8TjC8eY',
        false, 4, true,
        'Use a movimentação manual para ajuste que não veio de nota nem de inventário: amostra, perda, acerto.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Entradas / Saídas Manuais."},{"titulo":"Lançar","texto":"Escolha entrada ou saída, o ponto de estoque e o item. Informe a quantidade. Salve."},{"titulo":"Não confundir","texto":"Transferir para outro ponto de estoque não é esta tela. Isso fica em Transferência de Estoque. Aqui o saldo só sobe ou desce no ponto de estoque escolhido."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma movimentação manual."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-transferencia', 'fase-03-operacoes', 4, 'M4-05', 'Transferindo estoque entre pontas',
        'EstoqueTransferenciaPonta', 'estoque_transferencia_min_1', 'https://www.youtube.com/watch?v=036mkfZJmpc',
        false, 5, true,
        'Transferir tira de um ponto de estoque e põe em outro. Precisa de dois pontos de estoque ativos e saldo na origem.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Transferência de Estoque."},{"titulo":"Origem e destino","texto":"Escolha o ponto de estoque de saída e o ponto de estoque de entrada. São campos diferentes. O mesmo ponto de estoque nos dois não transfere."},{"titulo":"Item","texto":"Selecione o item e a quantidade até o saldo da origem. Confirme."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma transferência entre pontos de estoque."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-03-relatorios', 4, 'Relatórios', 'bar-chart-outline', 3, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-relatorio', 'fase-03-relatorios', 4, 'M4-06', 'Consultando relatório de estoque',
        'EstoqueRelatorioPonta', 'tela_visitada', 'https://www.youtube.com/watch?v=44oqbMmRoB8',
        false, 6, true,
        'O relatório mostra o saldo atual por ponto de estoque. Abrir a tela e consultar já fecha a tarefa.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Relatório Estoque."},{"titulo":"Filtrar","texto":"Escolha o ponto de estoque. Deixe em todas se quiser o saldo geral. Aplique a consulta."},{"titulo":"Ler","texto":"A grade lista item e quantidade. Saldo zerado também é resposta: o ponto de estoque ainda não teve entrada."},{"titulo":"Quando a tarefa está feita","texto":"A tela foi consultada nesta sessão. Não exige lançar movimento."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-03-extrato', 'fase-03-relatorios', 4, 'M4-07', 'Consultando extrato de movimentações',
        'EstoqueRelatorioMovimentacao', 'tela_visitada', 'https://www.youtube.com/watch?v=8nC9UuHrHAs',
        false, 7, true,
        'O extrato é o histórico: cada entrada, saída, inventário e transferência, com data.', '[{"titulo":"Onde ir","texto":"Menu lateral → Estoque → Extrato de Movimentações."},{"titulo":"Filtrar","texto":"Informe o período e, se quiser, o ponto de estoque ou o item. Consulte."},{"titulo":"Ler a linha","texto":"Cada linha é um movimento, não o saldo. Para saldo atual, use Relatório Estoque."},{"titulo":"Quando a tarefa está feita","texto":"A tela foi consultada. Abrir e filtrar basta."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_missao
    (numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa)
  values (
    5, '5', 'Inicie seu controle financeiro', 'cash',
    'Organizar contas, caixa, DRE e previsões para o dinheiro não pegar a confecção de surpresa.', 'Entradas, saídas e o resultado do período ficam visíveis no Azoup.', 'Você organizou o financeiro no Azoup.',
    5, true
  )
  on conflict (numero) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-04-config', 5, 'Configurações financeiras', 'wallet-outline', 1, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cc', 'fase-04-config', 5, 'M5-01', 'Configurando conta corrente',
        'ContasCorrentes', 'contas_correntes_min_1', 'https://www.youtube.com/watch?v=LLhJFTuC0wk',
        false, 1, true,
        'A conta corrente é de onde sai e para onde entra o dinheiro na baixa. Sem ela, o recebimento pede uma conta que não existe.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Conta Corrente\" e clique na linha."},{"titulo":"Nova","texto":"Clique em nova conta. Informe banco, agência, número e um nome que você reconheça na baixa (ex.: Itaú movimento). Salve."},{"titulo":"Ativa","texto":"A conta precisa ficar ativa. Conta inativa não aparece no campo Conta corrente da baixa."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma conta corrente."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-dre-modelo', 'fase-04-config', 5, 'M5-02', 'Configurando modelos DRE',
        'DREModelo', 'dre_modelo_min_1', 'https://www.youtube.com/watch?v=MlpjzDLlQEA',
        false, 2, true,
        'O modelo diz quais grupos entram na DRE. Sem modelo, a tela DRE não tem estrutura para calcular.', '[{"titulo":"Onde ir","texto":"Menu lateral → Configurações. No campo Pesquisar tela..., digite \"Modelo de DRE\" e clique na linha."},{"titulo":"Novo modelo","texto":"Clique em novo. Dê um nome (ex.: DRE confecção). Inclua os grupos de receita e despesa na ordem em que quer ver o resultado."},{"titulo":"Salvar","texto":"Salve o modelo. Ele passa a ser opção na tela DRE, no menu Financeiro."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um modelo de DRE."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-04-receber', 5, 'Contas a receber', 'arrow-down-circle-outline', 2, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cr-nova', 'fase-04-receber', 5, 'M5-03', 'Lançando conta a receber',
        'ContasReceber', 'contas_receber_min_1', 'https://www.youtube.com/watch?v=_MMzA13SnuE',
        false, 3, true,
        'Conta a receber é o que o cliente ainda vai pagar. Pode nascer do faturamento ou ser digitada aqui.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Receber."},{"titulo":"Nova","texto":"Clique em Nova Conta. O título fica Nova Conta a Receber. Escolha o cliente, o valor, o vencimento e o plano de contas."},{"titulo":"Parcelas","texto":"Se houver mais de um vencimento, informe as parcelas. Salve. A conta aparece na lista em aberto."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma conta a receber. Baixar é a tarefa seguinte."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cr-baixa', 'fase-04-receber', 5, 'M5-04', 'Baixando conta a receber',
        'ContasReceber', 'contas_receber_baixada_min_1', 'https://www.youtube.com/watch?v=G_JIArBjDDk',
        false, 4, true,
        'Baixar é registrar que o dinheiro entrou. A conta precisa estar lançada e a conta corrente cadastrada.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Receber. Abra a conta. O título fica Detalhes da Conta a Receber."},{"titulo":"Parcela","texto":"Marque a parcela em aberto. Parcela já recebida fica desabilitada e não marca."},{"titulo":"Recebimento","texto":"Na seção Registrar Recebimento, informe Data do recebimento, Valor recebido, Conta corrente e Tipo de pagamento. Juros, multa e desconto ficam em branco se não houver."},{"titulo":"Confirmar","texto":"Clique em Registrar Recebimento e confirme em Confirmar recebimento. O saldo da parcela cai."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma baixa de conta a receber."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cr-estorno', 'fase-04-receber', 5, 'M5-05', 'Estornando baixa a receber',
        'ContasReceber', 'contas_receber_estorno_min_1', 'https://www.youtube.com/watch?v=EYzkQxBjKMM',
        false, 5, true,
        'Estorno desfaz um recebimento já gravado. Ele pede justificativa e fica no histórico. Só existe estorno se houver uma baixa antes.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Receber. Abra a conta que já tem recebimento."},{"titulo":"Achar o recebimento","texto":"Na lista de recebimentos da conta, clique no ícone de lixeira da linha que vai desfazer."},{"titulo":"Justificar","texto":"Abre Justificativa de Estorno. Escreva o motivo com no mínimo 15 caracteres. O botão Confirmar Estorno só habilita depois disso."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um estorno de recebimento. A parcela volta a ter saldo."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-04-pagar', 5, 'Contas a pagar', 'arrow-up-circle-outline', 3, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cp-nova', 'fase-04-pagar', 5, 'M5-06', 'Lançando conta a pagar',
        'ContasPagar', 'contas_pagar_min_1', 'https://www.youtube.com/watch?v=NIZYvSDpBp0',
        false, 6, true,
        'Conta a pagar é o que a confecção deve: aluguel, fornecedor, facção lançada à parte.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Pagar."},{"titulo":"Nova","texto":"Clique em Nova Conta. Informe fornecedor, valor, vencimento e plano de contas. Salve."},{"titulo":"Parcelas","texto":"Mais de um vencimento vira parcela, no mesmo formato do contas a receber."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma conta a pagar em aberto."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cp-baixa', 'fase-04-pagar', 5, 'M5-07', 'Baixando conta a pagar',
        'ContasPagar', 'contas_pagar_baixada_min_1', 'https://www.youtube.com/watch?v=FsdZO5oSaSA',
        false, 7, true,
        'Baixar registra que a conta foi paga, saindo da conta corrente escolhida.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Pagar. Abra a conta."},{"titulo":"Parcela","texto":"Marque a parcela em aberto."},{"titulo":"Pagamento","texto":"Informe a data, o valor pago e a Conta corrente. Clique para registrar o pagamento e confirme."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos uma baixa de conta a pagar."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-cp-estorno', 'fase-04-pagar', 5, 'M5-08', 'Estornando baixa a pagar',
        'ContasPagar', 'contas_pagar_estorno_min_1', 'https://www.youtube.com/watch?v=_M3glyr0D4Y',
        false, 8, true,
        'Igual ao estorno do receber: desfaz um pagamento já gravado e exige motivo.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Contas a Pagar. Abra a conta que já foi baixada."},{"titulo":"Desfazer","texto":"Na linha do pagamento, clique no ícone de lixeira."},{"titulo":"Justificar","texto":"No modal de estorno, escreva ao menos 15 caracteres e clique em Confirmar Estorno."},{"titulo":"Quando a tarefa está feita","texto":"Existe ao menos um estorno de pagamento. A parcela volta a ficar em aberto."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_topico
      (id, missao_numero, titulo, icone, ordem, ativo)
    values (
      'fase-04-visao', 5, 'Visão financeira', 'pie-chart-outline', 4, true
    )
    on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-fluxo', 'fase-04-visao', 5, 'M5-09', 'Consultando fluxo de caixa',
        'FluxoCaixa', 'tela_visitada', 'https://www.youtube.com/watch?v=vq_Q9J5GG9E',
        false, 9, true,
        'O fluxo mostra entradas e saídas no tempo. Abrir e consultar fecha a tarefa. Não precisa lançar conta aqui.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Fluxo de Caixa."},{"titulo":"Período","texto":"Escolha o intervalo. Inclua dias à frente se quiser ver o que ainda vai vencer."},{"titulo":"Ler","texto":"Entrada é conta a receber. Saída é conta a pagar. O saldo do período é a diferença. Conta não baixada pode aparecer como prevista, conforme o filtro da tela."},{"titulo":"Quando a tarefa está feita","texto":"A tela foi consultada."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-dre', 'fase-04-visao', 5, 'M5-10', 'Consultando DRE',
        'DRE', 'tela_visitada', 'https://www.youtube.com/watch?v=i6_tILuglu8',
        false, 10, true,
        'A DRE usa o modelo cadastrado na tarefa M5-02. Sem modelo, a tela não tem o que calcular.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → DRE."},{"titulo":"Modelo e período","texto":"Escolha o modelo de DRE e o período. Gere o demonstrativo."},{"titulo":"Ler","texto":"Receita, custo e despesa aparecem nas linhas do modelo. Resultado é o que sobra no fim. Se a tela pedir modelo e a lista estiver vazia, volte em Configurações → Modelo de DRE e salve um."},{"titulo":"Quando a tarefa está feita","texto":"A DRE foi consultada na tela."}]'::jsonb
      )
      on conflict (id) do nothing;

insert into public.metodo360_tarefa
        (id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos)
      values (
        'fase-04-previsoes', 'fase-04-visao', 5, 'M5-11', 'Consultando previsões',
        'Previsoes', 'tela_visitada', 'https://www.youtube.com/watch?v=QAU3JRldriA',
        false, 11, true,
        'Previsões mostram o que ainda vai entrar e sair, a partir das contas em aberto.', '[{"titulo":"Onde ir","texto":"Menu lateral → Financeiro → Previsões."},{"titulo":"Horizonte","texto":"Ajuste o período. A tela lista contas a receber e a pagar que ainda vencem."},{"titulo":"Ler","texto":"Use junto com o Fluxo de Caixa: previsão é o que está lançado e ainda não baixado. Conta já recebida ou paga sai daqui."},{"titulo":"Quando a tarefa está feita","texto":"A tela de previsões foi consultada."}]'::jsonb
      )
      on conflict (id) do nothing;
