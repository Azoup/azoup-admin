import { supabase } from '@/src/lib/supabase';

export type Metodo360GuiaPasso = {
  titulo: string;
  texto: string;
};

export type Metodo360TrilhaRow = {
  id: number;
  titulo: string;
  texto_home: string;
  frase_conclusao: string;
};

export type Metodo360MissaoRow = {
  numero: number;
  codigo: string;
  titulo: string;
  icone: string;
  objetivo: string;
  resultado: string;
  frase_conquista: string;
  ordem: number;
  ativa: boolean;
};

export type Metodo360TopicoRow = {
  id: string;
  missao_numero: number;
  titulo: string;
  icone: string;
  ordem: number;
  ativo: boolean;
};

export type Metodo360TarefaRow = {
  id: string;
  topico_id: string;
  missao_numero: number;
  codigo: string;
  nome: string;
  tela_referencia: string | null;
  criterio_verificacao: string | null;
  youtube_url: string | null;
  opcional: boolean;
  ordem: number;
  ativa: boolean;
  guia_intro: string | null;
  guia_passos: Metodo360GuiaPasso[];
};

export type Metodo360Conteudo = {
  trilha: Metodo360TrilhaRow;
  missoes: Metodo360MissaoRow[];
  topicos: Metodo360TopicoRow[];
  tarefas: Metodo360TarefaRow[];
};

function erroSemPermissao(): Error {
  return new Error('Sem permissão para editar o Método 360. Confira se você é owner ou manager.');
}

function passosDe(valor: unknown): Metodo360GuiaPasso[] {
  if (!Array.isArray(valor)) return [];
  return valor.map((passo) => {
    const row = passo as { titulo?: string; texto?: string; title?: string; body?: string };
    return {
      titulo: String(row?.titulo ?? row?.title ?? ''),
      texto: String(row?.texto ?? row?.body ?? ''),
    };
  });
}

function tarefaDe(row: Record<string, unknown>): Metodo360TarefaRow {
  return {
    id: String(row.id),
    topico_id: String(row.topico_id),
    missao_numero: Number(row.missao_numero),
    codigo: String(row.codigo ?? ''),
    nome: String(row.nome ?? ''),
    tela_referencia: (row.tela_referencia as string | null) ?? null,
    criterio_verificacao: (row.criterio_verificacao as string | null) ?? null,
    youtube_url: (row.youtube_url as string | null) ?? null,
    opcional: !!row.opcional,
    ordem: Number(row.ordem) || 0,
    ativa: row.ativa !== false,
    guia_intro: (row.guia_intro as string | null) ?? null,
    guia_passos: passosDe(row.guia_passos),
  };
}

export async function carregarConteudoMetodo360(): Promise<Metodo360Conteudo> {
  const [trilha, missoes, topicos, tarefas] = await Promise.all([
    supabase.from('metodo360_trilha').select('id, titulo, texto_home, frase_conclusao').eq('id', 1).maybeSingle(),
    supabase
      .from('metodo360_missao')
      .select('numero, codigo, titulo, icone, objetivo, resultado, frase_conquista, ordem, ativa')
      .order('ordem')
      .order('numero'),
    supabase.from('metodo360_topico').select('id, missao_numero, titulo, icone, ordem, ativo').order('ordem'),
    supabase
      .from('metodo360_tarefa')
      .select(
        'id, topico_id, missao_numero, codigo, nome, tela_referencia, criterio_verificacao, youtube_url, opcional, ordem, ativa, guia_intro, guia_passos',
      )
      .order('ordem'),
  ]);

  if (trilha.error) throw new Error(trilha.error.message);
  if (missoes.error) throw new Error(missoes.error.message);
  if (topicos.error) throw new Error(topicos.error.message);
  if (tarefas.error) throw new Error(tarefas.error.message);
  if (!trilha.data) throw new Error('A trilha do Método 360 ainda não foi cadastrada no banco.');

  return {
    trilha: trilha.data as Metodo360TrilhaRow,
    missoes: (missoes.data ?? []) as Metodo360MissaoRow[],
    topicos: (topicos.data ?? []) as Metodo360TopicoRow[],
    tarefas: ((tarefas.data ?? []) as Record<string, unknown>[]).map(tarefaDe),
  };
}

export async function salvarTrilhaMetodo360(input: {
  titulo: string;
  texto_home: string;
  frase_conclusao: string;
}): Promise<void> {
  const titulo = input.titulo.trim();
  const textoHome = input.texto_home.trim();
  const frase = input.frase_conclusao.trim();
  if (!titulo || !textoHome || !frase) throw new Error('Título, texto da home e frase de conclusão são obrigatórios.');

  const { data, error } = await supabase
    .from('metodo360_trilha')
    .update({
      titulo,
      texto_home: textoHome,
      frase_conclusao: frase,
      updated_at: new Date().toISOString(),
    } as never)
    .eq('id', 1)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw erroSemPermissao();
}

export async function salvarMissaoMetodo360(
  numero: number,
  input: Partial<Omit<Metodo360MissaoRow, 'numero'>>,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.codigo !== undefined) patch.codigo = input.codigo.trim() || String(numero);
  if (input.titulo !== undefined) {
    const titulo = input.titulo.trim();
    if (!titulo) throw new Error('Título da missão é obrigatório.');
    patch.titulo = titulo;
  }
  if (input.icone !== undefined) patch.icone = input.icone.trim() || 'flag';
  if (input.objetivo !== undefined) patch.objetivo = input.objetivo.trim();
  if (input.resultado !== undefined) patch.resultado = input.resultado.trim();
  if (input.frase_conquista !== undefined) patch.frase_conquista = input.frase_conquista.trim();
  if (input.ordem !== undefined) patch.ordem = input.ordem;
  if (input.ativa !== undefined) patch.ativa = input.ativa;

  const { data, error } = await supabase
    .from('metodo360_missao')
    .update(patch as never)
    .eq('numero', numero)
    .select('numero')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw erroSemPermissao();
}

export async function criarMissaoMetodo360(input: {
  titulo: string;
  objetivo: string;
  resultado: string;
  frase_conquista: string;
  icone?: string;
}): Promise<Metodo360MissaoRow> {
  const titulo = input.titulo.trim();
  if (!titulo) throw new Error('Título da missão é obrigatório.');

  const { data: existentes, error: erroLista } = await supabase.from('metodo360_missao').select('numero, ordem');
  if (erroLista) throw new Error(erroLista.message);

  const numero = (existentes ?? []).reduce((max, row) => Math.max(max, row.numero), 0) + 1;
  const ordem = (existentes ?? []).reduce((max, row) => Math.max(max, row.ordem), 0) + 1;
  const row = {
    numero,
    codigo: String(numero),
    titulo,
    icone: input.icone?.trim() || 'flag',
    objetivo: input.objetivo.trim(),
    resultado: input.resultado.trim(),
    frase_conquista: input.frase_conquista.trim(),
    ordem,
    ativa: true,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from('metodo360_missao').insert(row as never);
  if (error) throw new Error(error.message);
  return row;
}

export async function salvarTopicoMetodo360(
  id: string,
  input: Partial<Omit<Metodo360TopicoRow, 'id' | 'missao_numero'>>,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.titulo !== undefined) {
    const titulo = input.titulo.trim();
    if (!titulo) throw new Error('Título do tópico é obrigatório.');
    patch.titulo = titulo;
  }
  if (input.icone !== undefined) patch.icone = input.icone.trim() || 'list-outline';
  if (input.ordem !== undefined) patch.ordem = input.ordem;
  if (input.ativo !== undefined) patch.ativo = input.ativo;

  const { data, error } = await supabase
    .from('metodo360_topico')
    .update(patch as never)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw erroSemPermissao();
}

export async function criarTopicoMetodo360(input: {
  missao_numero: number;
  titulo: string;
  icone?: string;
}): Promise<Metodo360TopicoRow> {
  const titulo = input.titulo.trim();
  if (!titulo) throw new Error('Título do tópico é obrigatório.');

  const { data: existentes, error: erroLista } = await supabase
    .from('metodo360_topico')
    .select('ordem')
    .eq('missao_numero', input.missao_numero)
    .order('ordem', { ascending: false })
    .limit(1);
  if (erroLista) throw new Error(erroLista.message);

  const row = {
    id: `topico-${input.missao_numero}-${Date.now()}`,
    missao_numero: input.missao_numero,
    titulo,
    icone: input.icone?.trim() || 'list-outline',
    ordem: (existentes?.[0]?.ordem ?? 0) + 1,
    ativo: true,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from('metodo360_topico').insert(row as never);
  if (error) throw new Error(error.message);
  return row;
}

function proximoCodigo(missaoNumero: number, tarefas: Metodo360TarefaRow[]): string {
  let maior = 0;
  for (const tarefa of tarefas) {
    if (tarefa.missao_numero !== missaoNumero) continue;
    const match = /^M\d+-(\d+)$/.exec(tarefa.codigo);
    if (match) maior = Math.max(maior, Number(match[1]));
  }
  return `M${missaoNumero}-${String(maior + 1).padStart(2, '0')}`;
}

export async function salvarTarefaMetodo360(
  id: string,
  input: Partial<Omit<Metodo360TarefaRow, 'id'>>,
): Promise<void> {
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.topico_id !== undefined) patch.topico_id = input.topico_id;
  if (input.missao_numero !== undefined) patch.missao_numero = input.missao_numero;
  if (input.codigo !== undefined) {
    const codigo = input.codigo.trim().toUpperCase();
    if (!/^M\d+-\d{2}$/.test(codigo)) throw new Error('Código deve seguir o formato M1-01.');
    patch.codigo = codigo;
  }
  if (input.nome !== undefined) {
    const nome = input.nome.trim();
    if (!nome) throw new Error('Nome da tarefa é obrigatório.');
    patch.nome = nome;
  }
  if (input.tela_referencia !== undefined) patch.tela_referencia = input.tela_referencia?.trim() || null;
  if (input.criterio_verificacao !== undefined) patch.criterio_verificacao = input.criterio_verificacao?.trim() || null;
  if (input.youtube_url !== undefined) patch.youtube_url = input.youtube_url?.trim() || null;
  if (input.opcional !== undefined) patch.opcional = input.opcional;
  if (input.ordem !== undefined) patch.ordem = input.ordem;
  if (input.ativa !== undefined) patch.ativa = input.ativa;
  if (input.guia_intro !== undefined) patch.guia_intro = input.guia_intro?.trim() || null;
  if (input.guia_passos !== undefined) {
    patch.guia_passos = input.guia_passos.map((passo) => ({
      titulo: passo.titulo.trim(),
      texto: passo.texto.trim(),
    }));
  }

  const { data, error } = await supabase
    .from('metodo360_tarefa')
    .update(patch as never)
    .eq('id', id)
    .select('id')
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw erroSemPermissao();
}

export async function criarTarefaMetodo360(input: {
  topico_id: string;
  missao_numero: number;
  nome: string;
  tarefas: Metodo360TarefaRow[];
}): Promise<Metodo360TarefaRow> {
  const nome = input.nome.trim();
  if (!nome) throw new Error('Nome da tarefa é obrigatório.');

  const doTopico = input.tarefas.filter((tarefa) => tarefa.topico_id === input.topico_id);
  const ordem = doTopico.reduce((max, tarefa) => Math.max(max, tarefa.ordem), 0) + 1;
  const row: Metodo360TarefaRow = {
    id: `tarefa-${Date.now()}`,
    topico_id: input.topico_id,
    missao_numero: input.missao_numero,
    codigo: proximoCodigo(input.missao_numero, input.tarefas),
    nome,
    tela_referencia: null,
    criterio_verificacao: null,
    youtube_url: null,
    opcional: false,
    ordem,
    ativa: true,
    guia_intro: null,
    guia_passos: [],
  };

  const { error } = await supabase.from('metodo360_tarefa').insert({
    ...row,
    updated_at: new Date().toISOString(),
  } as never);
  if (error) throw new Error(error.message);
  return row;
}

export async function trocarOrdemMetodo360(
  tabela: 'metodo360_missao' | 'metodo360_topico' | 'metodo360_tarefa',
  atual: { chave: string | number; ordem: number },
  alvo: { chave: string | number; ordem: number },
): Promise<void> {
  const coluna = tabela === 'metodo360_missao' ? 'numero' : 'id';
  const agora = new Date().toISOString();
  const primeiro = await supabase
    .from(tabela)
    .update({ ordem: alvo.ordem, updated_at: agora } as never)
    .eq(coluna, atual.chave)
    .select(coluna)
    .maybeSingle();
  if (primeiro.error) throw new Error(primeiro.error.message);
  if (!primeiro.data) throw erroSemPermissao();

  const segundo = await supabase
    .from(tabela)
    .update({ ordem: atual.ordem, updated_at: agora } as never)
    .eq(coluna, alvo.chave)
    .select(coluna)
    .maybeSingle();
  if (segundo.error) throw new Error(segundo.error.message);
  if (!segundo.data) throw erroSemPermissao();
}
