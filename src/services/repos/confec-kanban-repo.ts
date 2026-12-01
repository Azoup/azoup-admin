import { ehSecaoConfec, type ConfecSecao } from '@/src/constants/confec-notas';
import { gerarESalvarNotaConfec } from '@/src/services/confec-notas-api';
import { supabase } from '@/src/lib/supabase';
import {
  garantirPendenciaDoTicketConfec,
  sincronizarPendenciaDoTicketConfec,
} from '@/src/services/repos/reunioes-repo';

export const BUCKET_CONFEC = 'confec-kanban-files';
export const LIMITE_ARQUIVO_BYTES = 5 * 1024 * 1024 * 1024;

const MIME_OK = [
  'image/',
  'video/',
  'application/pdf',
  'text/',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/x-7z-compressed',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument',
  'application/msword',
  'application/vnd.ms-powerpoint',
];

export type ConfecColuna = {
  id: string;
  title: string;
  slug: string;
  color: string;
  position: number;
};

export type ConfecEtiqueta = {
  id: string;
  name: string;
  color: string;
};

export type ConfecAnexo = {
  id: string;
  card_id: string;
  storage_path: string;
  nome: string;
  url: string;
  tamanho?: number | null;
  mime?: string | null;
  created_by_email?: string | null;
};

export type ConfecComentario = {
  id: string;
  card_id: string;
  texto: string;
  author_email: string;
  created_at: string;
};

export type ConfecChecklist = {
  id: string;
  card_id: string;
  texto: string;
  feito: boolean;
  position: number;
};

export type ConfecCardCliente = {
  id: string;
  nome: string | null;
  empresa: string | null;
  empresa_razao: string | null;
};

export type ConfecCard = {
  id: string;
  ticket_number: number;
  title: string;
  description: string;
  dev_notes: string;
  /** Cliente principal (pendência / compatibilidade). */
  cliente_id: string | null;
  cliente_nome: string | null;
  /** Nome fantasia (ou razão) da empresa do cliente, para exibir e buscar. */
  cliente_empresa: string | null;
  /** Razão social — entra na busca mesmo quando o card mostra a fantasia. */
  cliente_empresa_razao: string | null;
  /** Todos os clientes vinculados ao ticket (principal primeiro). */
  clientes: ConfecCardCliente[];
  analista_email: string | null;
  desenvolvedor_email: string | null;
  created_by_email: string | null;
  status: string;
  position: number;
  completed_at: string | null;
  secao: ConfecSecao | null;
  tela: string | null;
  tela_nova: boolean;
  nota_linha: string | null;
  nota_detalhe: string | null;
  nota_gerada_em: string | null;
  created_at: string;
  etiquetas: ConfecEtiqueta[];
  imagens: ConfecAnexo[];
  arquivos: ConfecAnexo[];
  comentarios: ConfecComentario[];
  checklist: ConfecChecklist[];
};

export type QuadroConfec = {
  colunas: ConfecColuna[];
  cards: ConfecCard[];
  etiquetas: ConfecEtiqueta[];
};

function erroTabela(message: string): Error {
  if (/more than one relationship|PGRST201/i.test(message)) {
    return new Error(
      `Relação ambígua no Kanban Confec (multi-clientes). Atualize o app ou rode migration_confec_kanban_card_clientes.sql. Detalhe: ${message}`,
    );
  }
  if (/confec_kanban_card_clientes|card_clientes/i.test(message)) {
    return new Error('Execute supabase/sql/migration_confec_kanban_card_clientes.sql no Supabase.');
  }
  if (/confec_kanban|kanban_card_checklist|schema cache|does not exist/i.test(message)) {
    return new Error(
      `Execute supabase/sql/admin_confec_kanban.sql e admin_confec_notas_atualizacao.sql no Supabase. Detalhe: ${message}`,
    );
  }
  return new Error(message);
}

/** Qualquer falha na tabela nova não pode derrubar o quadro (migration ainda não rodada). */
function vinculosClientesIgnoraveis(message: string): boolean {
  return /confec_kanban_card_clientes|card_clientes|schema cache|does not exist|PGRST205|42P01|permission denied|not find the table/i.test(
    message,
  );
}

function idsClientesUnicos(ids: Array<string | null | undefined>): string[] {
  const vistos = new Set<string>();
  const lista: string[] = [];
  for (const raw of ids) {
    const id = `${raw ?? ''}`.trim();
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    lista.push(id);
  }
  return lista;
}

export function validarPublicacaoNota(params: { secao?: string | null; tela?: string | null }): void {
  const secao = `${params.secao ?? ''}`.trim();
  const tela = `${params.tela ?? ''}`.trim();
  if (!ehSecaoConfec(secao)) throw new Error('Informe a seção do sistema antes de finalizar.');
  if (!tela) throw new Error('Informe a tela do sistema antes de finalizar.');
}

export function normalizarTitulo(valor: string): string {
  return valor.replace(/\s+/g, ' ').trim();
}

export function numeroTicket(numero: number): string {
  return `${numero}`.padStart(4, '0');
}

function semAcento(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function colunaDeConclusao(colunas: ConfecColuna[]): ConfecColuna | null {
  const marca = (coluna: ConfecColuna) => {
    const slug = semAcento(coluna.slug);
    const titulo = semAcento(coluna.title);
    if (slug === 'concluidos' || titulo === 'concluidos') return 2;
    if (slug === 'concluido' || titulo === 'concluido' || slug === 'finalizados' || titulo === 'finalizados') return 1;
    return 0;
  };
  return [...colunas].sort((a, b) => marca(b) - marca(a) || a.position - b.position).find((coluna) => marca(coluna) > 0) ?? null;
}

export function ehColunaConclusao(coluna: ConfecColuna, colunas: ConfecColuna[]): boolean {
  return colunaDeConclusao(colunas)?.id === coluna.id;
}

function urlPublica(path: string): string {
  const { data } = supabase.storage.from(BUCKET_CONFEC).getPublicUrl(path);
  return data.publicUrl;
}

function slugBase(titulo: string): string {
  const base = titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return base || 'lista';
}

export async function listarAdminsAtivos(): Promise<string[]> {
  const { data, error } = await supabase.rpc('painel_admins_ativos');
  if (error) throw erroTabela(error.message);
  const emails = ((data ?? []) as { email?: string | null }[])
    .map((row) => `${row.email ?? ''}`.trim())
    .filter(Boolean);
  return [...new Set(emails)].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

export async function carregarQuadroConfec(): Promise<QuadroConfec> {
  const [colunasRes, cardsRes, etiquetasRes, vinculosRes, imagensRes, arquivosRes, comentariosRes, checklistRes] =
    await Promise.all([
      supabase.from('confec_kanban_columns').select('id,title,slug,color,position').order('position'),
      supabase
        .from('confec_kanban_cards')
        .select(
          'id,ticket_number,title,description,dev_notes,cliente_id,analista_email,desenvolvedor_email,created_by_email,status,position,completed_at,secao,tela,tela_nova,nota_linha,nota_detalhe,nota_gerada_em,created_at,cliente:clientes_azoup!confec_kanban_cards_cliente_id_fkey(nome)',
        )
        .order('position'),
      supabase.from('confec_kanban_labels').select('id,name,color').order('name'),
      supabase.from('confec_kanban_card_labels').select('card_id,label_id'),
      supabase
        .from('confec_kanban_card_images')
        .select('id,card_id,storage_path,nome,created_by_email,created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('confec_kanban_card_files')
        .select('id,card_id,storage_path,nome,tamanho,mime,created_by_email,created_at')
        .order('created_at', { ascending: false }),
      supabase
        .from('confec_kanban_card_comments')
        .select('id,card_id,texto,author_email,created_at')
        .order('created_at'),
      supabase
        .from('kanban_card_checklist')
        .select('id,card_id,texto,feito,position')
        .eq('card_type', 'confec')
        .order('position'),
    ]);

  const primeiroErro = [colunasRes, cardsRes, etiquetasRes, vinculosRes, imagensRes, arquivosRes, comentariosRes, checklistRes].find(
    (res) => res.error,
  );
  if (primeiroErro?.error) throw erroTabela(primeiroErro.error.message);

  // Tabela nova: fora do Promise.all para nunca derrubar o quadro se a migration não rodou.
  let clientesCardRows: { card_id: string; cliente_id: string; position?: number | null }[] = [];
  try {
    const clientesCardRes = await supabase
      .from('confec_kanban_card_clientes')
      .select('card_id,cliente_id,position')
      .order('position');
    if (clientesCardRes.error) {
      if (!vinculosClientesIgnoraveis(clientesCardRes.error.message)) {
        throw erroTabela(clientesCardRes.error.message);
      }
    } else {
      clientesCardRows = (clientesCardRes.data ?? []) as typeof clientesCardRows;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : `${e}`;
    if (!vinculosClientesIgnoraveis(msg) && !/migration_confec_kanban_card_clientes/i.test(msg)) {
      throw e instanceof Error ? e : new Error(msg);
    }
  }

  const etiquetas = (etiquetasRes.data ?? []) as ConfecEtiqueta[];
  const etiquetaPorId = new Map(etiquetas.map((item) => [item.id, item]));
  const etiquetasPorCard = new Map<string, ConfecEtiqueta[]>();
  for (const row of (vinculosRes.data ?? []) as { card_id: string; label_id: string }[]) {
    const etiqueta = etiquetaPorId.get(row.label_id);
    if (!etiqueta) continue;
    const lista = etiquetasPorCard.get(row.card_id) ?? [];
    lista.push(etiqueta);
    etiquetasPorCard.set(row.card_id, lista);
  }

  const clientesIdsPorCard = new Map<string, string[]>();
  for (const row of clientesCardRows) {
    const cardId = `${row.card_id ?? ''}`.trim();
    const clienteId = `${row.cliente_id ?? ''}`.trim();
    if (!cardId || !clienteId) continue;
    const lista = clientesIdsPorCard.get(cardId) ?? [];
    lista.push(clienteId);
    clientesIdsPorCard.set(cardId, lista);
  }

  const imagensPorCard = new Map<string, ConfecAnexo[]>();
  for (const row of (imagensRes.data ?? []) as ConfecAnexo[]) {
    const lista = imagensPorCard.get(row.card_id) ?? [];
    lista.push({ ...row, nome: row.nome || 'imagem', url: urlPublica(row.storage_path) });
    imagensPorCard.set(row.card_id, lista);
  }
  const arquivosPorCard = new Map<string, ConfecAnexo[]>();
  for (const row of (arquivosRes.data ?? []) as ConfecAnexo[]) {
    const lista = arquivosPorCard.get(row.card_id) ?? [];
    lista.push({ ...row, nome: row.nome || 'arquivo', url: urlPublica(row.storage_path) });
    arquivosPorCard.set(row.card_id, lista);
  }
  const comentariosPorCard = new Map<string, ConfecComentario[]>();
  for (const row of (comentariosRes.data ?? []) as ConfecComentario[]) {
    const lista = comentariosPorCard.get(row.card_id) ?? [];
    lista.push(row);
    comentariosPorCard.set(row.card_id, lista);
  }
  const checklistPorCard = new Map<string, ConfecChecklist[]>();
  for (const row of (checklistRes.data ?? []) as ConfecChecklist[]) {
    const lista = checklistPorCard.get(row.card_id) ?? [];
    lista.push(row);
    checklistPorCard.set(row.card_id, lista);
  }

  const cardsBase = ((cardsRes.data ?? []) as Array<
    ConfecCard & { cliente?: { nome?: string | null } | { nome?: string | null }[] | null }
  >).map((row) => {
    const cliente = Array.isArray(row.cliente) ? row.cliente[0] : row.cliente;
    const secao = `${row.secao ?? ''}`.trim();
    const clientesIds = idsClientesUnicos([
      row.cliente_id,
      ...(clientesIdsPorCard.get(row.id) ?? []),
    ]);
    return {
      ...row,
      description: row.description ?? '',
      dev_notes: row.dev_notes ?? '',
      cliente_nome: `${cliente?.nome ?? ''}`.trim() || null,
      cliente_empresa: null as string | null,
      cliente_empresa_razao: null as string | null,
      clientes: clientesIds.map((id) => ({
        id,
        nome: id === `${row.cliente_id ?? ''}`.trim() ? `${cliente?.nome ?? ''}`.trim() || null : null,
        empresa: null as string | null,
        empresa_razao: null as string | null,
      })),
      secao: ehSecaoConfec(secao) ? secao : null,
      tela: `${row.tela ?? ''}`.trim() || null,
      tela_nova: Boolean(row.tela_nova),
      nota_linha: `${row.nota_linha ?? ''}`.trim() || null,
      nota_detalhe: `${row.nota_detalhe ?? ''}`.trim() || null,
      nota_gerada_em: row.nota_gerada_em ?? null,
      etiquetas: etiquetasPorCard.get(row.id) ?? [],
      imagens: imagensPorCard.get(row.id) ?? [],
      arquivos: arquivosPorCard.get(row.id) ?? [],
      comentarios: comentariosPorCard.get(row.id) ?? [],
      checklist: checklistPorCard.get(row.id) ?? [],
    };
  });

  const clienteIds = [
    ...new Set(
      cardsBase.flatMap((card) => [
        `${card.cliente_id ?? ''}`.trim(),
        ...card.clientes.map((c) => c.id),
      ]).filter(Boolean),
    ),
  ];
  const nomePorCliente = new Map<string, string>();
  const empresaPorCliente = new Map<string, { nome: string; razao: string; matriz: boolean }>();
  const CHUNK = 200;
  for (let i = 0; i < clienteIds.length; i += CHUNK) {
    const chunk = clienteIds.slice(i, i + CHUNK);
    const [{ data: nomes, error: nomesErro }, { data: empresas, error: empresasErro }] = await Promise.all([
      supabase.from('clientes_azoup').select('id,nome').in('id', chunk),
      supabase.from('empresas').select('cliente_id,razao_social,nome_fantasia,empresa_matriz').in('cliente_id', chunk),
    ]);
    if (nomesErro && !/clientes_azoup|schema cache|does not exist/i.test(nomesErro.message)) {
      throw erroTabela(nomesErro.message);
    }
    for (const row of (nomes ?? []) as { id?: string; nome?: string | null }[]) {
      const id = `${row.id ?? ''}`.trim();
      const nome = `${row.nome ?? ''}`.trim();
      if (id && nome) nomePorCliente.set(id, nome);
    }
    if (empresasErro) {
      if (!/empresas|schema cache|does not exist/i.test(empresasErro.message)) throw erroTabela(empresasErro.message);
    } else {
      for (const row of (empresas ?? []) as {
        cliente_id?: string;
        razao_social?: string | null;
        nome_fantasia?: string | null;
        empresa_matriz?: boolean | null;
      }[]) {
        const clienteId = `${row.cliente_id ?? ''}`.trim();
        const fantasia = `${row.nome_fantasia ?? ''}`.trim();
        const razao = `${row.razao_social ?? ''}`.trim();
        const nome = fantasia || razao;
        if (!clienteId || !nome) continue;
        const atual = empresaPorCliente.get(clienteId);
        const matriz = Boolean(row.empresa_matriz);
        if (!atual || (matriz && !atual.matriz)) {
          empresaPorCliente.set(clienteId, { nome, razao, matriz });
        }
      }
    }
  }

  const cards = cardsBase.map((card) => {
    const empresa = card.cliente_id ? empresaPorCliente.get(card.cliente_id) : undefined;
    const clientes: ConfecCardCliente[] = card.clientes.map((item) => {
      const emp = empresaPorCliente.get(item.id);
      return {
        id: item.id,
        nome: nomePorCliente.get(item.id) ?? item.nome,
        empresa: emp?.nome ?? null,
        empresa_razao: emp?.razao || null,
      };
    });
    if (!clientes.length && card.cliente_id) {
      clientes.push({
        id: card.cliente_id,
        nome: card.cliente_nome,
        empresa: empresa?.nome ?? null,
        empresa_razao: empresa?.razao || null,
      });
    }
    return {
      ...card,
      cliente_nome: card.cliente_nome || (card.cliente_id ? nomePorCliente.get(card.cliente_id) ?? null : null),
      cliente_empresa: empresa?.nome ?? null,
      cliente_empresa_razao: empresa?.razao || null,
      clientes,
    };
  });

  return {
    colunas: (colunasRes.data ?? []) as ConfecColuna[],
    cards,
    etiquetas,
  };
}

async function garantirEtiquetaConcluido(): Promise<ConfecEtiqueta> {
  const { data, error } = await supabase.from('confec_kanban_labels').select('id,name,color').ilike('name', 'Concluído').limit(1);
  if (error) throw erroTabela(error.message);
  const existente = (data ?? [])[0] as ConfecEtiqueta | undefined;
  if (existente) return existente;
  const { data: criada, error: criarErro } = await supabase
    .from('confec_kanban_labels')
    .insert({ name: 'Concluído', color: '#10b981' } as never)
    .select('id,name,color')
    .single();
  if (criarErro) throw erroTabela(criarErro.message);
  return criada as ConfecEtiqueta;
}

async function substituirEtiquetas(cardId: string, labelIds: string[]): Promise<void> {
  const { error: apagar } = await supabase.from('confec_kanban_card_labels').delete().eq('card_id', cardId);
  if (apagar) throw erroTabela(apagar.message);
  if (!labelIds.length) return;
  const { error } = await supabase
    .from('confec_kanban_card_labels')
    .insert(labelIds.map((labelId) => ({ card_id: cardId, label_id: labelId })) as never);
  if (error) throw erroTabela(error.message);
}

async function substituirClientesCard(cardId: string, clienteIds: string[]): Promise<void> {
  const ids = idsClientesUnicos(clienteIds);
  const { error: apagar } = await supabase.from('confec_kanban_card_clientes').delete().eq('card_id', cardId);
  if (apagar) throw erroTabela(apagar.message);
  if (!ids.length) return;
  const { error } = await supabase.from('confec_kanban_card_clientes').insert(
    ids.map((clienteId, position) => ({
      card_id: cardId,
      cliente_id: clienteId,
      position,
    })) as never,
  );
  if (error) throw erroTabela(error.message);
}

/** Atualiza só as etiquetas do card (sem abrir edição completa). */
export async function definirEtiquetasCardConfec(cardId: string, labelIds: string[]): Promise<void> {
  const ids = [...new Set(labelIds.map((id) => `${id}`.trim()).filter(Boolean))];
  await substituirEtiquetas(cardId, ids);
}

async function nomeClienteConfec(clienteId: string): Promise<string | null> {
  const { data, error } = await supabase.from('clientes_azoup').select('nome').eq('id', clienteId).maybeSingle();
  if (error) return null;
  return `${(data as { nome?: string | null } | null)?.nome ?? ''}`.trim() || null;
}

async function garantirPendenciaDoCardConfec(card: {
  id: string;
  ticket_number?: number | null;
  title?: string | null;
  cliente_id?: string | null;
  created_by_email?: string | null;
}): Promise<void> {
  const cardId = `${card.id ?? ''}`.trim();
  const clienteId = `${card.cliente_id ?? ''}`.trim();
  if (!cardId) return;
  if (!clienteId) {
    throw new Error('Selecione o cliente do ticket para gerar a pendência.');
  }
  let numero = Number(card.ticket_number);
  if (!Number.isFinite(numero) || numero <= 0) {
    const { data } = await supabase
      .from('confec_kanban_cards')
      .select('ticket_number')
      .eq('id', cardId)
      .maybeSingle();
    numero = Number((data as { ticket_number?: number } | null)?.ticket_number);
  }
  const codigo = Number.isFinite(numero) && numero > 0 ? `#${numeroTicket(numero)}` : '';
  const titulo = normalizarTitulo(`${card.title ?? ''}`) || 'Ticket';
  await garantirPendenciaDoTicketConfec({
    cardId,
    clienteId,
    empresaNome: await nomeClienteConfec(clienteId),
    pendencia: codigo ? `Ticket Confec ${codigo} — ${titulo}` : `Ticket Confec — ${titulo}`,
    adminEmail: `${card.created_by_email ?? ''}`.trim() || null,
  });
}

export async function criarCardConfec(params: {
  title: string;
  status: string;
  description?: string;
  devNotes?: string;
  clienteId?: string | null;
  /** Todos os clientes do ticket; o primeiro vira o principal se clienteId não vier. */
  clienteIds?: string[] | null;
  analistaEmail?: string | null;
  desenvolvedorEmail?: string | null;
  createdByEmail: string;
  secao?: string | null;
  tela?: string | null;
  telaNova?: boolean;
  labelIds?: string[];
}): Promise<string> {
  const title = normalizarTitulo(params.title);
  if (!title) throw new Error('Informe o título do ticket.');
  const clienteIds = idsClientesUnicos([params.clienteId, ...(params.clienteIds ?? [])]);
  const clienteId = clienteIds[0] ?? '';
  if (!clienteId) throw new Error('Selecione ao menos um cliente do ticket.');
  const secao = `${params.secao ?? ''}`.trim();
  const tela = `${params.tela ?? ''}`.trim();
  const { data: posicao, error: posErro } = await supabase
    .from('confec_kanban_cards')
    .select('position')
    .eq('status', params.status)
    .order('position', { ascending: false })
    .limit(1);
  if (posErro) throw erroTabela(posErro.message);
  const position = ((posicao ?? [])[0] as { position?: number } | undefined)?.position;
  const { data, error } = await supabase
    .from('confec_kanban_cards')
    .insert({
      title,
      description: params.description?.trim() || null,
      dev_notes: params.devNotes?.trim() || null,
      cliente_id: clienteId,
      analista_email: params.analistaEmail?.trim() || null,
      desenvolvedor_email: params.desenvolvedorEmail?.trim() || null,
      created_by_email: params.createdByEmail,
      status: params.status,
      secao: ehSecaoConfec(secao) ? secao : null,
      tela: tela || null,
      tela_nova: Boolean(params.telaNova) && Boolean(tela),
      position: Number.isFinite(position) ? Number(position) + 1 : 0,
    } as never)
    .select('id,ticket_number,title,cliente_id,created_by_email')
    .single();
  if (error) throw erroTabela(error.message);
  const criado = data as {
    id: string;
    ticket_number?: number | null;
    title?: string | null;
    cliente_id?: string | null;
    created_by_email?: string | null;
  };
  await substituirClientesCard(criado.id, clienteIds);
  if (params.labelIds?.length) await substituirEtiquetas(criado.id, params.labelIds);
  await garantirPendenciaDoCardConfec({ ...criado, cliente_id: criado.cliente_id || clienteId });
  return criado.id;
}

async function aposEntrarEmFinalizados(params: {
  id: string;
  secao?: string | null;
  tela?: string | null;
  telaNova?: boolean;
}): Promise<void> {
  validarPublicacaoNota(params);
  await gerarESalvarNotaConfec({
    cardId: params.id,
    secao: `${params.secao ?? ''}`.trim(),
    tela: `${params.tela ?? ''}`.trim(),
    telaNova: Boolean(params.telaNova),
  });
}

export async function atualizarCardConfec(params: {
  id: string;
  title: string;
  description?: string;
  devNotes?: string;
  clienteId?: string | null;
  clienteIds?: string[] | null;
  analistaEmail?: string | null;
  desenvolvedorEmail?: string | null;
  secao?: string | null;
  tela?: string | null;
  telaNova?: boolean;
  status: string;
  statusAnterior: string;
  colunas: ConfecColuna[];
  labelIds: string[];
}): Promise<void> {
  const title = normalizarTitulo(params.title);
  if (!title) throw new Error('Informe o título do ticket.');
  const clienteIds = idsClientesUnicos([params.clienteId, ...(params.clienteIds ?? [])]);
  const clienteId = clienteIds[0] ?? '';
  if (!clienteId) throw new Error('Selecione ao menos um cliente do ticket.');
  const secao = `${params.secao ?? ''}`.trim();
  const tela = `${params.tela ?? ''}`.trim();
  const destino = params.colunas.find((coluna) => coluna.slug === params.status);
  const origem = params.colunas.find((coluna) => coluna.slug === params.statusAnterior);
  const destinoFinal = Boolean(destino && ehColunaConclusao(destino, params.colunas));
  const origemFinal = Boolean(origem && ehColunaConclusao(origem, params.colunas));
  const entrou = destinoFinal && !origemFinal;
  const saiu = origemFinal && !destinoFinal;
  if (destinoFinal) {
    validarPublicacaoNota({ secao, tela });
  }

  let labelIds = params.labelIds;
  const patch: Record<string, unknown> = {
    title,
    description: params.description?.trim() || null,
    dev_notes: params.devNotes?.trim() || null,
    cliente_id: clienteId,
    analista_email: params.analistaEmail?.trim() || null,
    desenvolvedor_email: params.desenvolvedorEmail?.trim() || null,
    secao: ehSecaoConfec(secao) ? secao : null,
    tela: tela || null,
    tela_nova: Boolean(params.telaNova) && Boolean(tela),
    status: params.status,
    updated_at: new Date().toISOString(),
  };
  if (destinoFinal) {
    const etiqueta = await garantirEtiquetaConcluido();
    labelIds = [etiqueta.id];
    patch.completed_at = new Date().toISOString();
  } else if (saiu) {
    const etiqueta = await garantirEtiquetaConcluido();
    labelIds = params.labelIds.filter((id) => id !== etiqueta.id);
    patch.completed_at = null;
    patch.nota_linha = null;
    patch.nota_detalhe = null;
    patch.nota_gerada_em = null;
  }

  const { error } = await supabase.from('confec_kanban_cards').update(patch as never).eq('id', params.id);
  if (error) throw erroTabela(error.message);
  await substituirClientesCard(params.id, clienteIds);
  await substituirEtiquetas(params.id, labelIds);
  if (entrou) {
    await aposEntrarEmFinalizados({
      id: params.id,
      secao,
      tela,
      telaNova: Boolean(params.telaNova),
    });
  }
  const { data: card } = await supabase
    .from('confec_kanban_cards')
    .select('id,ticket_number,title,cliente_id,created_by_email')
    .eq('id', params.id)
    .maybeSingle();
  if (card) {
    await garantirPendenciaDoCardConfec({
      ...(card as {
        id: string;
        ticket_number?: number | null;
        title?: string | null;
        cliente_id?: string | null;
        created_by_email?: string | null;
      }),
      cliente_id: clienteId,
    });
  }
  if (destinoFinal || saiu) {
    await sincronizarPendenciaDoTicketConfec({
      cardId: params.id,
      concluida: destinoFinal,
    }).catch(() => undefined);
  }
}

export async function moverCardConfec(params: {
  id: string;
  status: string;
  position: number;
  statusAnterior: string;
  colunas: ConfecColuna[];
  labelIds: string[];
  gravarPosicao: boolean;
  secao?: string | null;
  tela?: string | null;
  telaNova?: boolean;
}): Promise<void> {
  const destino = params.colunas.find((coluna) => coluna.slug === params.status);
  const origem = params.colunas.find((coluna) => coluna.slug === params.statusAnterior);
  if (!destino) throw new Error('Coluna inválida.');
  const destinoFinal = ehColunaConclusao(destino, params.colunas);
  const origemFinal = Boolean(origem && ehColunaConclusao(origem, params.colunas));
  const entrou = destinoFinal && !origemFinal;
  const saiu = origemFinal && !destinoFinal;
  if (destinoFinal) {
    validarPublicacaoNota({ secao: params.secao, tela: params.tela });
  }
  const patch: Record<string, unknown> = {
    status: params.status,
    updated_at: new Date().toISOString(),
  };
  if (params.gravarPosicao) patch.position = params.position;
  let labelIds = params.labelIds;
  if (destinoFinal) {
    const etiqueta = await garantirEtiquetaConcluido();
    labelIds = [etiqueta.id];
    patch.completed_at = new Date().toISOString();
  } else if (saiu) {
    const etiqueta = await garantirEtiquetaConcluido();
    labelIds = params.labelIds.filter((id) => id !== etiqueta.id);
    patch.completed_at = null;
    patch.nota_linha = null;
    patch.nota_detalhe = null;
    patch.nota_gerada_em = null;
  }
  const { error } = await supabase.from('confec_kanban_cards').update(patch as never).eq('id', params.id);
  if (error) throw erroTabela(error.message);
  if (destinoFinal || saiu) await substituirEtiquetas(params.id, labelIds);
  if (entrou) {
    await aposEntrarEmFinalizados({
      id: params.id,
      secao: params.secao,
      tela: params.tela,
      telaNova: params.telaNova,
    });
  }
  if (destinoFinal || saiu) {
    await sincronizarPendenciaDoTicketConfec({
      cardId: params.id,
      concluida: destinoFinal,
    }).catch(() => undefined);
  }
}

export async function atualizarNotaPublicadaConfec(params: {
  id: string;
  notaLinha: string;
  notaDetalhe: string;
}): Promise<void> {
  const linha = params.notaLinha.trim();
  const detalhe = params.notaDetalhe.trim();
  if (!linha) throw new Error('Informe a linha da nota.');
  if (!detalhe) throw new Error('Informe o detalhe da nota.');
  const { error } = await supabase
    .from('confec_kanban_cards')
    .update({
      nota_linha: linha,
      nota_detalhe: detalhe,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', params.id);
  if (error) throw erroTabela(error.message);
}

export async function listarNotasPublicadasConfec(): Promise<ConfecCard[]> {
  const quadro = await carregarQuadroConfec();
  return quadro.cards
    .filter((card) => {
      if (!card.completed_at) return false;
      const coluna = quadro.colunas.find((item) => item.slug === card.status);
      return Boolean(coluna && ehColunaConclusao(coluna, quadro.colunas));
    })
    .sort((a, b) => `${b.completed_at ?? ''}`.localeCompare(`${a.completed_at ?? ''}`));
}

export type TicketConfecAberto = {
  id: string;
  ticket_number: number;
  titulo: string;
  secao: string | null;
  status: string;
};

/** Tickets Confec em aberto do cliente (fora da coluna de conclusão / sem completed_at). */
export async function listarTicketsAbertosPorCliente(clienteId: string): Promise<TicketConfecAberto[]> {
  if (!clienteId) return [];
  const { data: colunasData, error: colunasErr } = await supabase
    .from('confec_kanban_columns')
    .select('id,title,slug,color,position')
    .order('position');
  if (colunasErr) throw erroTabela(colunasErr.message);
  const colunas = (colunasData ?? []) as ConfecColuna[];
  const conclusao = colunaDeConclusao(colunas);
  const conclusaoSlug = conclusao?.slug ?? 'finalizados';
  const slugsFinais = new Set(
    colunas.filter((c) => ehColunaConclusao(c, colunas)).map((c) => c.slug).concat(conclusaoSlug),
  );

  const { data: vinculosExtra, error: vinculosErro } = await supabase
    .from('confec_kanban_card_clientes')
    .select('card_id')
    .eq('cliente_id', clienteId)
    .limit(500);
  const cardIdsExtra =
    vinculosErro && /confec_kanban_card_clientes|schema cache|does not exist/i.test(vinculosErro.message)
      ? []
      : vinculosErro
        ? (() => {
            throw erroTabela(vinculosErro.message);
          })()
        : [...new Set(((vinculosExtra ?? []) as { card_id?: string }[]).map((r) => `${r.card_id ?? ''}`.trim()).filter(Boolean))];

  const { data, error } = await supabase
    .from('confec_kanban_cards')
    .select('id,ticket_number,title,secao,status,completed_at,cliente_id')
    .or(
      cardIdsExtra.length
        ? `cliente_id.eq.${clienteId},id.in.(${cardIdsExtra.join(',')})`
        : `cliente_id.eq.${clienteId}`,
    )
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw erroTabela(error.message);

  const vistos = new Set<string>();
  return ((data ?? []) as Array<Record<string, unknown>>)
    .filter((row) => {
      const id = `${row.id ?? ''}`.trim();
      if (!id || vistos.has(id)) return false;
      vistos.add(id);
      if (`${row.completed_at ?? ''}`.trim()) return false;
      const status = `${row.status ?? ''}`.trim();
      if (slugsFinais.has(status)) return false;
      const coluna = colunas.find((c) => c.slug === status);
      return !(coluna && ehColunaConclusao(coluna, colunas));
    })
    .map((row) => ({
      id: `${row.id}`,
      ticket_number: Number(row.ticket_number) || 0,
      titulo: `${row.title ?? ''}`.trim(),
      secao: `${row.secao ?? ''}`.trim() || null,
      status: `${row.status ?? ''}`,
    }));
}

export async function reordenarCardsConfec(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id, position) => supabase.from('confec_kanban_cards').update({ position } as never).eq('id', id)),
  );
}

export async function excluirCardConfec(id: string): Promise<void> {
  const { error } = await supabase.from('confec_kanban_cards').delete().eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function criarColunaConfec(title: string, color: string): Promise<void> {
  const nome = title.trim();
  if (!nome) throw new Error('Informe o nome da lista.');
  const { data, error } = await supabase.from('confec_kanban_columns').select('slug,position').order('position');
  if (error) throw erroTabela(error.message);
  const usados = new Set(((data ?? []) as { slug: string }[]).map((row) => row.slug));
  let slug = slugBase(nome);
  let n = 2;
  while (usados.has(slug)) {
    slug = `${slugBase(nome)}-${n}`;
    n += 1;
  }
  const position = ((data ?? []) as { position: number }[]).reduce((max, row) => Math.max(max, row.position), -1) + 1;
  const { error: criar } = await supabase.from('confec_kanban_columns').insert({ title: nome, slug, color, position } as never);
  if (criar) throw erroTabela(criar.message);
}

export async function atualizarColunaConfec(id: string, title: string, color: string): Promise<void> {
  const nome = title.trim();
  if (!nome) throw new Error('Informe o nome da lista.');
  const { error } = await supabase.from('confec_kanban_columns').update({ title: nome, color } as never).eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function excluirColunaConfec(id: string, colunas: ConfecColuna[]): Promise<void> {
  if (colunas.length <= 1) throw new Error('A última lista não pode ser excluída.');
  const ordenadas = [...colunas].sort((a, b) => a.position - b.position);
  const destino = ordenadas.find((coluna) => coluna.id !== id);
  if (!destino) throw new Error('A última lista não pode ser excluída.');
  const atual = ordenadas.find((coluna) => coluna.id === id);
  if (!atual) return;
  const restantes = ordenadas.filter((coluna) => coluna.id !== id);
  const saiu = ehColunaConclusao(atual, ordenadas) && !ehColunaConclusao(destino, restantes);
  const entrou = !ehColunaConclusao(atual, ordenadas) && ehColunaConclusao(destino, restantes);
  const { data, error: buscar } = await supabase.from('confec_kanban_cards').select('id').eq('status', atual.slug);
  if (buscar) throw erroTabela(buscar.message);
  const ids = ((data ?? []) as { id: string }[]).map((row) => row.id);
  if (ids.length) {
    const patch: Record<string, unknown> = { status: destino.slug, updated_at: new Date().toISOString() };
    if (saiu) patch.completed_at = null;
    if (entrou) patch.completed_at = new Date().toISOString();
    const { error: mover } = await supabase.from('confec_kanban_cards').update(patch as never).in('id', ids);
    if (mover) throw erroTabela(mover.message);
    if (saiu || entrou) {
      const etiqueta = await garantirEtiquetaConcluido();
      for (const cardId of ids) {
        if (entrou) {
          await substituirEtiquetas(cardId, [etiqueta.id]);
          await sincronizarPendenciaDoTicketConfec({ cardId, concluida: true }).catch(() => undefined);
          continue;
        }
        const { data: vinculos, error } = await supabase.from('confec_kanban_card_labels').select('label_id').eq('card_id', cardId);
        if (error) throw erroTabela(error.message);
        const labelIds = ((vinculos ?? []) as { label_id: string }[])
          .map((row) => row.label_id)
          .filter((labelId) => labelId !== etiqueta.id);
        await substituirEtiquetas(cardId, labelIds);
        await sincronizarPendenciaDoTicketConfec({ cardId, concluida: false }).catch(() => undefined);
      }
    }
  }
  const { error } = await supabase.from('confec_kanban_columns').delete().eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function reordenarColunasConfec(ids: string[]): Promise<void> {
  await Promise.all(
    ids.map((id, position) => supabase.from('confec_kanban_columns').update({ position } as never).eq('id', id)),
  );
}

export async function salvarEtiquetaConfec(params: { id?: string; name: string; color: string }): Promise<void> {
  const name = params.name.trim();
  if (!name) throw new Error('Informe o nome da etiqueta.');
  const query = params.id
    ? supabase.from('confec_kanban_labels').update({ name, color: params.color } as never).eq('id', params.id)
    : supabase.from('confec_kanban_labels').insert({ name, color: params.color } as never);
  const { error } = await query;
  if (error) throw erroTabela(error.message);
}

export async function excluirEtiquetaConfec(id: string): Promise<void> {
  const { error } = await supabase.from('confec_kanban_labels').delete().eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function adicionarComentarioConfec(cardId: string, texto: string, authorEmail: string): Promise<void> {
  const limpo = texto.trim();
  if (!limpo) throw new Error('Escreva o comentário.');
  const { error } = await supabase
    .from('confec_kanban_card_comments')
    .insert({ card_id: cardId, texto: limpo, author_email: authorEmail } as never);
  if (error) throw erroTabela(error.message);
}

export async function editarComentarioConfec(id: string, texto: string): Promise<void> {
  const limpo = texto.trim();
  if (!limpo) throw new Error('Escreva o comentário.');
  const { error } = await supabase
    .from('confec_kanban_card_comments')
    .update({ texto: limpo, updated_at: new Date().toISOString() } as never)
    .eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function excluirComentarioConfec(id: string): Promise<void> {
  const { error } = await supabase.from('confec_kanban_card_comments').delete().eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function adicionarChecklistConfec(cardId: string, texto: string): Promise<void> {
  const limpo = texto.trim();
  if (!limpo) throw new Error('Escreva o item.');
  const { error } = await supabase.from('kanban_card_checklist').insert({
    card_id: cardId,
    card_type: 'confec',
    texto: limpo,
    feito: false,
    position: Date.now(),
  } as never);
  if (error) throw erroTabela(error.message);
}

export async function alternarChecklistConfec(id: string, feito: boolean): Promise<void> {
  const { error } = await supabase.from('kanban_card_checklist').update({ feito } as never).eq('id', id);
  if (error) throw erroTabela(error.message);
}

export async function excluirChecklistConfec(id: string): Promise<void> {
  const { error } = await supabase.from('kanban_card_checklist').delete().eq('id', id);
  if (error) throw erroTabela(error.message);
}

function aceitaArquivo(mime: string, nome: string): boolean {
  const tipo = mime.toLowerCase();
  if (MIME_OK.some((prefixo) => (prefixo.endsWith('/') ? tipo.startsWith(prefixo) : tipo === prefixo))) return true;
  if (tipo === 'application/octet-stream') {
    return /\.(png|jpe?g|gif|webp|heic|heif|mp4|mov|pdf|txt|csv|xlsx?|docx?|pptx?|zip|rar|7z)$/i.test(nome);
  }
  return /\.(png|jpe?g|gif|webp|heic|heif|mp4|mov|pdf|txt|csv|xlsx?|docx?|pptx?|zip|rar|7z)$/i.test(nome);
}

function mimeDoArquivo(mime: string, nome: string): string {
  const bruto = `${mime ?? ''}`.trim().toLowerCase();
  if (bruto && bruto !== 'application/octet-stream') return bruto;
  const n = nome.toLowerCase();
  if (n.endsWith('.png')) return 'image/png';
  if (n.endsWith('.jpg') || n.endsWith('.jpeg')) return 'image/jpeg';
  if (n.endsWith('.gif')) return 'image/gif';
  if (n.endsWith('.webp')) return 'image/webp';
  if (n.endsWith('.heic')) return 'image/heic';
  if (n.endsWith('.heif')) return 'image/heif';
  if (n.endsWith('.pdf')) return 'application/pdf';
  if (n.endsWith('.txt')) return 'text/plain';
  if (n.endsWith('.csv')) return 'text/csv';
  if (n.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (n.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (n.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (n.endsWith('.doc')) return 'application/msword';
  if (n.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (n.endsWith('.ppt')) return 'application/vnd.ms-powerpoint';
  if (n.endsWith('.zip')) return 'application/zip';
  if (n.endsWith('.rar')) return 'application/vnd.rar';
  if (n.endsWith('.7z')) return 'application/x-7z-compressed';
  if (n.endsWith('.mp4')) return 'video/mp4';
  if (n.endsWith('.mov')) return 'video/quicktime';
  return bruto || 'application/octet-stream';
}

export function ehImagemAnexo(mime: string, nome: string): boolean {
  const tipo = mimeDoArquivo(mime, nome);
  return tipo.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(nome);
}

export async function enviarAnexoConfec(params: {
  cardId: string;
  arquivo: Blob;
  nome: string;
  mime: string;
  imagem: boolean;
  authorEmail: string;
}): Promise<ConfecAnexo> {
  if (!params.cardId) throw new Error('Salve o ticket antes de anexar.');
  if (!params.arquivo || params.arquivo.size <= 0) throw new Error('Arquivo vazio.');
  if (params.arquivo.size > LIMITE_ARQUIVO_BYTES) throw new Error('O arquivo passa de 5 GB.');
  const mime = mimeDoArquivo(params.mime, params.nome);
  if (!aceitaArquivo(mime, params.nome)) throw new Error('Tipo de arquivo não aceito.');
  const imagem = params.imagem || ehImagemAnexo(mime, params.nome);
  const seguro = params.nome.replace(/[^\w.\-]+/g, '_').slice(0, 80) || 'arquivo';
  const path = `${params.cardId}/${Date.now()}-${seguro}`;
  // ArrayBuffer evita falha intermitente de upload com File/Blob em alguns browsers.
  const bytes = await params.arquivo.arrayBuffer();
  if (!bytes.byteLength) throw new Error('Arquivo vazio.');
  const { error: up } = await supabase.storage.from(BUCKET_CONFEC).upload(path, bytes, {
    contentType: mime,
    upsert: false,
    cacheControl: '3600',
  });
  if (up) {
    const msg = up.message || 'Falha ao enviar o arquivo para o storage.';
    if (/row-level security|policy|not allowed|unauthorized|403/i.test(msg)) {
      throw new Error('Sem permissão para enviar anexo. Confirme se sua sessão de admin está ativa.');
    }
    throw new Error(msg);
  }
  const tabela = imagem ? 'confec_kanban_card_images' : 'confec_kanban_card_files';
  const linha = imagem
    ? { card_id: params.cardId, storage_path: path, nome: params.nome, created_by_email: params.authorEmail }
    : {
        card_id: params.cardId,
        storage_path: path,
        nome: params.nome,
        tamanho: bytes.byteLength,
        mime,
        created_by_email: params.authorEmail,
      };
  const { data, error } = await supabase
    .from(tabela)
    .insert(linha as never)
    .select('id,card_id,storage_path,nome,created_by_email')
    .single();
  if (error || !data) {
    await supabase.storage.from(BUCKET_CONFEC).remove([path]);
    throw erroTabela(error?.message || 'Não foi possível salvar o anexo no ticket.');
  }
  const row = data as ConfecAnexo;
  return {
    ...row,
    nome: row.nome || params.nome,
    url: urlPublica(path),
  };
}

export async function excluirAnexoConfec(anexo: ConfecAnexo, imagem: boolean): Promise<void> {
  await supabase.storage.from(BUCKET_CONFEC).remove([anexo.storage_path]);
  const tabela = imagem ? 'confec_kanban_card_images' : 'confec_kanban_card_files';
  const { error } = await supabase.from(tabela).delete().eq('id', anexo.id);
  if (error) throw erroTabela(error.message);
}

export function assinarQuadroConfec(aoMudar: () => void): () => void {
  const tabelas = [
    'confec_kanban_columns',
    'confec_kanban_cards',
    'confec_kanban_labels',
    'confec_kanban_card_labels',
    'confec_kanban_card_images',
    'confec_kanban_card_files',
    'confec_kanban_card_comments',
    'kanban_card_checklist',
  ];
  // Canal com nome fixo reutilizado pelo client ainda inscrito → erro ao reentrar na tela.
  for (const antigo of supabase.getChannels()) {
    if (antigo.topic.includes('confec-kanban')) void supabase.removeChannel(antigo);
  }
  const topic = `confec-kanban:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let canal = supabase.channel(topic);
  for (const table of tabelas) {
    canal = canal.on('postgres_changes', { event: '*', schema: 'public', table }, () => aoMudar());
  }
  canal.subscribe();
  return () => {
    void supabase.removeChannel(canal);
  };
}
