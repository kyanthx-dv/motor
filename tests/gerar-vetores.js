// Gera os vetores dourados (contrato de compatibilidade Scene/Entity/Serializer) a partir do núcleo JS atual.
// O JS legado é o ORÁCULO: o resultado de cada passo é gravado como "espera". O runtime Rust precisa reproduzi-lo.
//   node tests/gerar-vetores.js <pasta-de-saida>        escreve <pasta>/*.json
//   node tests/gerar-vetores.js --verificar <pasta>     regenera na memória e compara com o que está em <pasta>
// Erros são comparados por CÓDIGO (tabela abaixo), nunca pela mensagem em português.
const fs = require('fs'), vm = require('vm'), path = require('path');
for (const f of ['events', 'scene', 'variaveis', 'listas', 'serializer', 'systems/hierarquia', 'systems/animacao', 'systems/camera', 'systems/tiles', 'systems/caminho', 'systems/fisica', 'systems/controles', 'systems/tempo', 'systems/ui', 'systems/scripts', 'engine'])
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'core', f + '.js'), 'utf8'));
const C = globalThis.Core;

// Mensagem do JS -> código estável. A 1ª regra que casar vale. Mensagem sem regra = o gerador falha (nada escapa sem código).
const CODIGOS = [
  [/Animacao ".*": quadros precisa/, 'animacao_quadros_invalido'],
  [/Animacao ".*": fps precisa ser maior/, 'animacao_fps_invalido'],
  [/^passo\(dt\): dt precisa/, 'passo_dt_invalido'],
  [/^depois\(segundos, fn\): segundos/, 'tempo_segundos_invalido'],
  [/^tween: ".*" precisa ser numérico/, 'tween_campo_invalido'],
  [/^tween: valor precisa/, 'tween_valor_invalido'],
  [/^tween: duração precisa/, 'tween_duracao_invalida'],
  [/^tween: curva desconhecida/, 'tween_curva_invalida'],
  [/^tile -?[\d.]+ fora da paleta/, 'tile_fora_da_paleta'],
  [/^nome de variável inválido/, 'variavel_nome_invalido'],
  [/^variável já declarada/, 'variavel_ja_declarada'],
  [/^valor inicial de/, 'variavel_valor_invalido'],
  [/^variável não declarada/, 'variavel_inexistente'],
  [/^variável ".*" é /, 'variavel_tipo_incompativel'],
  [/^somar só funciona/, 'variavel_nao_numerica'],
  [/^nome de lista inválido/, 'lista_nome_invalido'],
  [/^limite de \d+ listas/, 'lista_limite'],
  [/^item da lista/, 'lista_item_invalido'],
  [/^lista ".*" cheia/, 'lista_cheia'],
  [/^posição .* fora da lista/, 'lista_posicao_invalida'],
  [/^save inválido: estado\.vars/, 'vars_invalido'],
  [/^save inválido: variável /, 'vars_invalido'],
  [/^save inválido: estado\.listas/, 'listas_invalido'],
  [/^save inválido: nome de lista/, 'listas_invalido'],
  [/^save inválido: lista /, 'listas_invalido'],
  [/^create precisa de um objeto/, 'create_dados_invalidos'],
  [/^id de entidade precisa ser um inteiro/, 'id_invalido'],
  [/^id de entidade duplicado/, 'id_duplicado'],
  [/Transform\./, 'transform_invalido'],
  [/Velocity\./, 'velocity_invalido'],
  [/Attr|nome de atributo inválido/, 'attr_invalido'],
  [/: Pai /, 'pai_invalido'],
  [/Pai\./, 'pai_invalido'],
  [/Etiquetas/, 'etiquetas_invalido'],
  [/Modelo precisa/, 'modelo_invalido'],
  [/^clonar: objeto de origem/, 'origem_inexistente'],
  [/^formato de save inválido/, 'formato_invalido'],
  [/^save de uma versão mais nova/, 'formato_futuro'],
  [/^sem migração/, 'sem_migracao'],
  [/^save inválido: "estado" precisa/, 'estado_invalido'],
  [/^save inválido: entidade #/, 'entidade_invalida'],
  [/tem um pai que não existe/, 'pai_inexistente'],
  [/ciclo de pais/, 'pai_ciclo'],
  [/^save inválido$/, 'save_invalido'],
];
const codigoDe = msg => { for (const [re, c] of CODIGOS) if (re.test(msg)) return c; throw new Error('erro sem código no contrato: ' + msg); };
const J = v => JSON.parse(JSON.stringify(v === undefined ? null : v));

function estadoDe(s) {
  return { proximo_id: s.nextId, ids: [...s.entities.keys()], remover: [...s._remover].sort((a, b) => a - b), jogando: s.jogando };
}
function executar(s, p, V, L, eng) {
  const ctx = () => ({ engine: eng, scene: s, events: eng.events, tela: p.tela || { largura: 800, altura: 450 } });
  const ent = id => s.get(id);
  switch (p.op) {
    case 'create': return J(s.create(p.dados));
    case 'get': return J(s.get(p.id) || null);
    case 'find': return J(s.find(p.nome));
    case 'find_all': return s.findAll(p.nome).map(e => e.id);
    case 'query': return s.query(...p.comp).map(e => e.id);
    case 'destroy': s.destroy(p.id); return null;
    case 'flush': s.flush(); return null;
    case 'clonar': return J(s.clonar(p.origem, p.ajustes || {}));
    case 'clear': s.clear(); return null;
    case 'jogar': s.jogando = !!p.valor; return null;
    case 'estado': s.estado = J(p.valor); return null;
    case 'serializar': return J(C.Serializer.paraJSON(s));
    case 'carregar': C.Serializer.deJSON(s, J(p.dados)); return null;
    case 'var_declarar': return J(V.declarar(p.nome, p.valor));
    case 'var_ler': return J(V.ler(p.nome));
    case 'var_definir': return J(V.definir(p.nome, p.valor));
    case 'var_somar': return J(p.n === undefined ? V.somar(p.nome) : V.somar(p.nome, p.n));
    case 'var_remover': V.remover(p.nome); return null;
    case 'var_todas': return J(V.todas());
    case 'var_tipo': return J(V.tipo(p.nome));
    case 'var_existe': return V.existe(p.nome);
    case 'lista_garantir': return J(L.garantir(p.nome));
    case 'lista_nomes': return J(L.nomes());
    case 'lista_tamanho': return L.tamanho(p.nome);
    case 'lista_item': return J(L.item(p.nome, p.i));
    case 'lista_todos': return J(L.todos(p.nome));
    case 'lista_contem': return L.contem(p.nome, p.valor);
    case 'lista_adicionar': return L.adicionar(p.nome, p.valor);
    case 'lista_definir': L.definir(p.nome, p.i, p.valor); return null;
    case 'lista_remover': return J(L.remover(p.nome, p.i));
    case 'lista_limpar': L.limpar(p.nome); return null;
    case 'hierarquia': C.Systems.hierarquia(s); return null;
    case 'ler_estado': return J(s.estado);
    case 'animacao': C.Systems.animacao(s, p.dt); return null;
    case 'camera': C.Systems.camera(s, p.dt, ctx()); return null;
    case 'tiles': C.Systems.tiles(s); return null;
    case 'tile_em': return C.Tiles.em(ent(p.id), p.x, p.y);
    case 'tile_definir': return C.Tiles.definir(s, ent(p.id), p.x, p.y, p.k);
    case 'tile_mascara': return C.Tiles.mascara(ent(p.id).Tiles, p.c, p.r);
    case 'caminho_achar': return J(C.Caminho.achar(s, p.de, p.para, p.opcoes));
    case 'caminho_ir': return C.Caminho.ir(s, ent(p.id), p.x, p.y, p.vel, p.opcoes);
    case 'depois': eng.ctx.depois(p.seg, () => eng.events.emit('tempo', { token: p.token })); return null;
    case 'tween': eng.ctx.tween(ent(p.id)[p.comp], p.campo, p.valor, p.dur, p.curva, p.fim === undefined ? undefined : () => eng.events.emit('tempo', { token: p.fim })); return null;
    case 'eixos': eng._eixos = { x: p.x, y: p.y }; return null;
    case 'passo': eng.passo(p.dt); return null;
    case 'passos_tempo': return { passos: eng.passos, tempo: eng.tempo };
    case 'fisica': C.Systems.fisica(s, p.dt, ctx()); return null;
    case 'pos': ent(p.id).Transform.x = p.x; ent(p.id).Transform.y = p.y; return null;
    case 'caminho_parar': C.Caminho.parar(ent(p.id)); return null;
    case 'caminho': C.Systems.caminho(s, p.dt, ctx()); return null;
    default: throw new Error('op desconhecida: ' + p.op);
  }
}
function gravar(nome, descricao, passos) {
  const log = [];
  let s, eng;
  if (nome.startsWith('passo_')) {   // cenários do loop: usam o Engine REAL (ordem de sistemas, px/py, flush)
    eng = new C.Engine({}); eng.events.emit = (n, d) => log.push([n, J(d)]); s = eng.scene;
    const semInput = new Function('return ' + /const SEM_INPUT = (.*);\n/.exec(fs.readFileSync(path.join(__dirname, '..', 'core', 'engine.js'), 'utf8'))[1])()();
    eng._eixos = { x: 0, y: 0 };
    eng.input = { poll: () => { const r = semInput; r.axes = { x: eng._eixos.x, y: eng._eixos.y }; return r; } };
  } else { s = new C.Scene(); eng = { scene: s, events: { emit: (n, d) => log.push([n, J(d)]) }, aleatorio: () => 0 }; }
  const V = new C.Variaveis(eng), L = new C.Listas(eng);
  return { nome, descricao, passos: passos.map(p => {
    const r = { ...p };
    try { r.espera = { ok: executar(s, p, V, L, eng) }; }
    catch (e) { r.espera = { erro: codigoDe(e.message) }; }
    if (log.length) r.espera.eventos = log.splice(0);
    r.espera.estado = estadoDe(s);
    return r;
  }) };
}

const cr = dados => ({ op: 'create', dados });
const attrs = n => { const o = {}; for (let i = 0; i < n; i++) o['k' + i] = i; return o; };
const mapa = (dados, extra = {}) => cr({ nome: 'mapa', Transform: { x: 0, y: 0 }, Tiles: { tamanho: 10, colunas: 5, linhas: 4, paleta: [{ cor: 'g', solido: true }, { cor: 'a' }], dados, ...extra } });
const L0 = [0,0,0,0,0, 0,1,1,0,0, 0,0,0,0,0, 1,1,0,2,1];
const corpo = (nome, x, y, Body, vel) => cr({ nome, Transform: { x, y }, ...(vel ? { Velocity: { vx: vel[0], vy: vel[1] } } : {}), Body });
const F = (n, dt = 1 / 60) => Array.from({ length: n }, () => ({ op: 'fisica', dt }));
const GRAV0 = { op: 'estado', valor: { gravidade: { x: 0, y: 0 } } };
const GRAV = { op: 'estado', valor: { gravidade: { x: 0, y: 600 } } };
const CENARIOS = [
  ['create_ids_automaticos', 'Sem id usa o próximo; nome ausente vira texto vazio.',
    [cr({ nome: 'a' }), cr({ nome: 'b', Transform: { x: 1, y: 2 } }), cr({})]],
  ['create_id_explicito_sobe_contador', 'Id explícito maior ou igual ao próximo move o contador; menor não mexe.',
    [cr({ id: 10, nome: 'x' }), cr({}), cr({ id: 3 }), cr({})]],
  ['create_id_zero_valido', 'Id 0 é válido e não mexe no contador.',
    [cr({ id: 0, nome: 'zero' }), cr({})]],
  ['create_id_duplicado', 'Id repetido é erro e não altera nada.',
    [cr({ id: 1 }), cr({ id: 1, nome: 'outra' }), cr({})]],
  ['create_id_invalido', 'Id precisa ser inteiro >= 0.',
    [cr({ id: -1 }), cr({ id: 1.5 }), cr({ id: 'a' }), cr({ id: 5 })]],
  ['create_dados_invalidos', 'create precisa de um objeto.',
    [{ op: 'create', dados: null }, { op: 'create', dados: 'texto' }, { op: 'create', dados: 7 }, cr({})]],
  ['validacao_transform', 'x e y finitos; escala entre 0 (exclusivo) e 100.',
    [cr({ Transform: { x: 'a', y: 0 } }), cr({ Transform: { x: 0 } }), cr({ Transform: { x: null, y: 0 } }),
     cr({ Transform: { x: 0, y: 0, escala: 0 } }), cr({ Transform: { x: 0, y: 0, escala: 101 } }),
     cr({ Transform: { x: 0, y: 0, escala: 100 } }), cr({ Transform: { x: -3.5, y: 1e6, escala: 0.5 } })]],
  ['validacao_velocity', 'vx e vy precisam ser números.',
    [cr({ Velocity: { vx: 1 } }), cr({ Velocity: { vx: 1, vy: '2' } }), cr({ Velocity: { vx: 1, vy: -2 } })]],
  ['validacao_attr', 'Attr: objeto, até 50 chaves, nomes simples, valores número/texto(<=200)/booleano.',
    [cr({ Attr: { vida: 10, nome: 'x', vivo: true } }), cr({ Attr: attrs(50) }), cr({ Attr: attrs(51) }),
     cr({ Attr: { '1a': 1 } }), cr({ Attr: { a: null } }), cr({ Attr: { a: 'x'.repeat(200) } }),
     cr({ Attr: { a: 'x'.repeat(201) } }), cr({ Attr: [] }), cr({ Attr: null })]],
  ['validacao_pai', 'Pai: objeto com id inteiro >= 0 e diferente da própria entidade. Pai inexistente é aceito no create.',
    [cr({ id: 5, Pai: { id: 5 } }), cr({ Pai: { id: -1 } }), cr({ Pai: { id: 1.5 } }), cr({ Pai: [] }),
     cr({ Pai: { id: 1, girar: 'sim' } }), cr({ Pai: { id: 1, dx: 'a' } }), cr({ Pai: { id: 99, dx: 1, dy: 2, rot: 0.5, girar: true } })]],
  ['validacao_etiquetas_modelo', 'Etiquetas: lista de até 20 textos de 1 a 30 letras. Modelo: objeto.',
    [cr({ Etiquetas: ['a', 'b'] }), cr({ Etiquetas: [''] }), cr({ Etiquetas: ['x'.repeat(31)] }),
     cr({ Etiquetas: Array(21).fill('t') }), cr({ Etiquetas: 'a' }), cr({ Modelo: 1 }), cr({ Modelo: null }), cr({ Modelo: {} })]],
  ['destroy_em_cascata_so_no_flush', 'destroy só marca; flush remove, e remover o pai remove os filhos.',
    [cr({ nome: 'pai' }), cr({ nome: 'filho', Pai: { id: 1 } }), { op: 'destroy', id: 1 },
     { op: 'query', comp: [] }, { op: 'flush' }, { op: 'query', comp: [] }]],
  ['destroy_cascata_varios_niveis', 'A cascata alcança netos e não toca em quem não descende.',
    [cr({ nome: 'avo' }), cr({ nome: 'pai', Pai: { id: 1 } }), cr({ nome: 'neto', Pai: { id: 2 } }), cr({ nome: 'solto' }),
     { op: 'destroy', id: 1 }, { op: 'flush' }, { op: 'query', comp: [] }]],
  ['flush_preserva_ordem', 'Depois do flush, a ordem de criação dos restantes se mantém e o contador não volta.',
    [cr({ nome: 'a' }), cr({ nome: 'b' }), cr({ nome: 'c' }), cr({ nome: 'd' }), cr({ nome: 'e' }),
     { op: 'destroy', id: 2 }, { op: 'destroy', id: 4 }, { op: 'flush' }, { op: 'query', comp: [] }, cr({ nome: 'f' })]],
  ['find_nome_repetido', 'find devolve a primeira por ordem de criação; find_all devolve todas; inexistente é nulo.',
    [cr({ nome: 'x', Transform: { x: 1, y: 1 } }), cr({ nome: 'y' }), cr({ nome: 'x', Transform: { x: 2, y: 2 } }),
     { op: 'find', nome: 'x' }, { op: 'find_all', nome: 'x' }, { op: 'find', nome: 'nada' }, { op: 'find_all', nome: 'nada' },
     { op: 'get', id: 2 }, { op: 'get', id: 99 }]],
  ['query_componentes', 'query exige todos os componentes pedidos; componente com valor nulo conta como presente.',
    [cr({ nome: 'a', Transform: { x: 0, y: 0 } }), cr({ nome: 'b', Transform: { x: 0, y: 0 }, Velocity: { vx: 0, vy: 0 } }),
     cr({ nome: 'c', Sprite: null }), cr({ nome: 'd' }),
     { op: 'query', comp: ['Transform'] }, { op: 'query', comp: ['Transform', 'Velocity'] }, { op: 'query', comp: ['Sprite'] },
     { op: 'query', comp: ['Nada'] }, { op: 'query', comp: [] }]],
  ['query_modelo_jogando', 'Durante o jogo, entidades com Modelo ficam fora da query.',
    [cr({ nome: 'molde', Modelo: {} }), cr({ nome: 'real' }), { op: 'query', comp: [] }, { op: 'jogar', valor: true },
     { op: 'query', comp: [] }, { op: 'query', comp: ['Modelo'] }, { op: 'jogar', valor: false }, { op: 'query', comp: [] }]],
  ['clonar', 'Cópia sem id e sem Modelo, com x/y ajustados; origem inexistente é erro.',
    [cr({ nome: 'm', Transform: { x: 1, y: 2 }, Modelo: {}, Sprite: { cor: 'red' }, Etiquetas: ['t'] }),
     { op: 'clonar', origem: 1, ajustes: { x: 50 } }, { op: 'clonar', origem: 1, ajustes: { x: 7, y: 8 } },
     { op: 'clonar', origem: 1 }, { op: 'clonar', origem: 99, ajustes: {} },
     cr({ nome: 'sem_transform' }), { op: 'clonar', origem: 5, ajustes: { x: 3 } },
     { op: 'clonar', origem: 2, ajustes: { y: 0 } }]],
  ['clear_zera_tudo', 'clear volta o contador, o estado e o modo de jogo; zera as marcações de remoção.',
    [cr({ nome: 'a' }), cr({ nome: 'b' }), { op: 'estado', valor: { vars: { x: 1 } } }, { op: 'destroy', id: 1 },
     { op: 'jogar', valor: true }, { op: 'clear' }, { op: 'serializar' }, cr({ nome: 'c' })]],
  ['serializer_ida_e_volta', 'paraJSON tira Transform.px/py e estado.camera.px/py; carregar o resultado e serializar de novo dá o mesmo.',
    [cr({ nome: 'a', Transform: { x: 1, y: 2, px: 0.5, py: 0.5 }, Sprite: { cor: 'blue' } }),
     cr({ id: 9, nome: 'b', Pai: { id: 1, dx: 4, dy: 4 } }),
     { op: 'estado', valor: { camera: { x: 1, y: 2, zoom: 1, px: 3, py: 4 }, vars: { pontos: 10 } } },
     { op: 'serializar' },
     { op: 'carregar', dados: { formato: 1, estado: { camera: { x: 1, y: 2, zoom: 1 }, vars: { pontos: 10 } },
        entidades: [{ id: 1, nome: 'a', Transform: { x: 1, y: 2 }, Sprite: { cor: 'blue' } }, { id: 9, nome: 'b', Pai: { id: 1, dx: 4, dy: 4 } }] } },
     { op: 'serializar' }]],
  ['serializer_formato', 'Formato ausente vale 1; maior que o conhecido, ou fora de inteiro >= 1, é erro.',
    [{ op: 'carregar', dados: { entidades: [{ nome: 'sem_formato' }] } },
     { op: 'carregar', dados: { formato: 2, entidades: [] } }, { op: 'carregar', dados: { formato: 0, entidades: [] } },
     { op: 'carregar', dados: { formato: 1.5, entidades: [] } }, { op: 'carregar', dados: { formato: '1', entidades: [] } },
     { op: 'carregar', dados: null }, { op: 'carregar', dados: { formato: 1 } }, { op: 'carregar', dados: [] },
     { op: 'carregar', dados: { formato: 1, estado: [], entidades: [] } }, { op: 'serializar' }]],
  ['serializer_transacional', 'Save inválido nunca destrói a cena atual.',
    [cr({ nome: 'original' }),
     { op: 'carregar', dados: { formato: 1, entidades: [{ id: 2, nome: 'ok' }, { id: 3, nome: 'ruim', Transform: { x: 'a', y: 0 } }] } },
     { op: 'carregar', dados: { formato: 1, entidades: [{ id: 2 }, { id: 2 }] } },
     { op: 'carregar', dados: { formato: 1, entidades: [5] } }, { op: 'query', comp: [] }]],
  ['serializer_pai', 'Pai precisa existir no save e não pode formar ciclo.',
    [{ op: 'carregar', dados: { formato: 1, entidades: [{ id: 1, nome: 'filho', Pai: { id: 7 } }] } },
     { op: 'carregar', dados: { formato: 1, entidades: [{ id: 1, Pai: { id: 2 } }, { id: 2, Pai: { id: 1 } }] } },
     { op: 'carregar', dados: { formato: 1, entidades: [{ id: 1, nome: 'pai' }, { id: 2, nome: 'filho', Pai: { id: 1 } }] } },
     { op: 'query', comp: [] }]],
  ['create_id_nulo_e_nome_falso', 'id nulo conta como ausente; nome "falso" (0, false, nulo, texto vazio) vira texto vazio.',
    [cr({ id: null, nome: 'a' }), cr({ nome: 0 }), cr({ nome: false }), cr({ nome: null }), cr({ nome: '' })]],
  ['validacao_componente_falso_ignorado', 'Transform/Velocity "falsos" são ignorados (o JS testa if (e.Transform)); verdadeiros não-objeto são recusados.',
    [cr({ Transform: 0 }), cr({ Transform: null }), cr({ Transform: false }), cr({ Transform: '' }), cr({ Velocity: 0 }),
     cr({ Transform: 'abc' }), cr({ Transform: [] }), cr({ Transform: true }), cr({ Velocity: 7 })]],
  ['destroy_id_inexistente_marca_futuro', 'COMPORTAMENTO ATUAL: destroy de id inexistente fica marcado e remove quem nascer com esse id antes do flush.',
    [{ op: 'destroy', id: 5 }, cr({ id: 5, nome: 'futuro' }), cr({ nome: 'outro' }), { op: 'flush' }, { op: 'query', comp: [] }]],
  ['destroy_filho_criado_depois_fica_orfao', 'COMPORTAMENTO ATUAL: filho criado depois do destroy não entra na cascata e sobra com Pai apontando para o vazio.',
    [cr({ nome: 'pai' }), { op: 'destroy', id: 1 }, cr({ nome: 'filho', Pai: { id: 1 } }), { op: 'flush' }, { op: 'query', comp: [] },
     { op: 'serializar' }, { op: 'carregar', dados: { formato: 1, entidades: [{ id: 2, nome: 'filho', Pai: { id: 1 } }] } }]],
  ['destroy_repetido_e_flush_vazio', 'destroy repetido é idempotente; flush sem marcas não faz nada.',
    [{ op: 'flush' }, cr({ nome: 'a' }), { op: 'destroy', id: 1 }, { op: 'destroy', id: 1 }, { op: 'flush' }, { op: 'flush' }, { op: 'query', comp: [] }]],
  ['pai_id_muito_grande', 'Pai.id é qualquer inteiro >= 0 (mesmo acima de 2^53); no create passa, e no carregar vira pai_inexistente.',
    [cr({ nome: 'a', Pai: { id: 1e20 } }), { op: 'destroy', id: 1 }, { op: 'flush' },
     { op: 'carregar', dados: { formato: 1, entidades: [{ id: 1, Pai: { id: 1e20 } }] } }, { op: 'query', comp: [] }]],
  ['query_id_e_nome_sempre_presentes', 'query(["id"]) e query(["nome"]) casam com todas as entidades.',
    [cr({ nome: 'a' }), cr({}), { op: 'query', comp: ['id'] }, { op: 'query', comp: ['nome'] }, { op: 'query', comp: ['id', 'nome', 'Transform'] }]],
  ['jogando_so_afeta_query', 'jogando esconde Modelo só na query; find/get/find_all continuam vendo; carregar não muda jogando; clear zera.',
    [cr({ nome: 'molde', Modelo: {} }), { op: 'jogar', valor: true }, { op: 'find', nome: 'molde' }, { op: 'get', id: 1 },
     { op: 'find_all', nome: 'molde' }, { op: 'query', comp: ['Modelo'] },
     { op: 'carregar', dados: { formato: 1, entidades: [{ nome: 'm2', Modelo: {} }, { nome: 'r' }] } },
     { op: 'query', comp: [] }, { op: 'clear' }, { op: 'query', comp: [] }]],
  ['clonar_ajuste_invalido_consome_id', 'Ajuste inválido no clonar é recusado pela validação do create, mas o id já foi consumido.',
    [cr({ nome: 'm', Transform: { x: 0, y: 0 } }), { op: 'clonar', origem: 1, ajustes: { x: 'a' } },
     { op: 'clonar', origem: 1, ajustes: { y: null } }, { op: 'clonar', origem: 1, ajustes: { x: 9 } }, { op: 'query', comp: [] }]],
  ['variaveis_basico', 'Declarar, ler, definir, somar; definir com o mesmo valor não emite evento; eventos saem na ordem.',
    [{ op: 'var_declarar', nome: 'pontos', valor: 0 }, { op: 'var_declarar', nome: 'vidas', valor: 3 }, { op: 'var_declarar', nome: 'texto', valor: 'oi' },
     { op: 'var_declarar', nome: 'ativo', valor: true }, { op: 'var_ler', nome: 'pontos' }, { op: 'var_definir', nome: 'pontos', valor: 10 },
     { op: 'var_definir', nome: 'pontos', valor: 10 }, { op: 'var_somar', nome: 'pontos', n: 5 }, { op: 'var_somar', nome: 'vidas' },
     { op: 'var_somar', nome: 'vidas', n: -0.5 }, { op: 'var_todas' }, { op: 'var_tipo', nome: 'texto' }, { op: 'var_tipo', nome: 'nada' },
     { op: 'var_existe', nome: 'ativo' }, { op: 'var_existe', nome: 'nada' }, { op: 'serializar' }]],
  ['variaveis_erros', 'Nome inválido, duplicada, valor inválido, tipo diferente, inexistente, soma em não numérica, overflow.',
    [{ op: 'var_declarar', nome: '1a', valor: 1 }, { op: 'var_declarar', nome: 'a-b', valor: 1 }, { op: 'var_declarar', nome: 'x', valor: 1 },
     { op: 'var_declarar', nome: 'x', valor: 2 }, { op: 'var_declarar', nome: 'y', valor: null }, { op: 'var_declarar', nome: 'z', valor: [] },
     { op: 'var_ler', nome: 'nada' }, { op: 'var_definir', nome: 'x', valor: 'texto' }, { op: 'var_definir', nome: 'x', valor: null },
     { op: 'var_definir', nome: 'nada', valor: 1 }, { op: 'var_declarar', nome: 't', valor: 'a' }, { op: 'var_somar', nome: 't', n: 1 },
     { op: 'var_somar', nome: 'nada' }, { op: 'var_declarar', nome: 'g', valor: 1e308 }, { op: 'var_somar', nome: 'g', n: 1e308 },
     { op: 'var_remover', nome: 'nada' }, { op: 'var_remover', nome: 'x' }, { op: 'var_ler', nome: 'x' }, { op: 'var_todas' }]],
  ['variaveis_ler_cria_o_mapa', 'COMPORTAMENTO ATUAL: até uma leitura que falha cria estado.vars vazio.',
    [{ op: 'serializar' }, { op: 'var_ler', nome: 'nada' }, { op: 'serializar' }, { op: 'var_existe', nome: 'a' }, { op: 'clear' }, { op: 'serializar' }]],
  ['variaveis_no_save', 'estado.vars é validado ao carregar: objeto, nomes válidos, valores número/texto/booleano.',
    [{ op: 'carregar', dados: { formato: 1, estado: { vars: { a: 1, b: 'x', c: false } }, entidades: [] } }, { op: 'var_ler', nome: 'b' },
     { op: 'carregar', dados: { formato: 1, estado: { vars: { '1a': 1 } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { vars: { a: null } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { vars: { a: [] } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { vars: [] }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { vars: 5 }, entidades: [] } }, { op: 'var_todas' }]],
  ['listas_basico', 'Garantir, adicionar, ler, trocar, remover, limpar; leituras tolerantes devolvem nulo/vazio.',
    [{ op: 'lista_garantir', nome: 'inv' }, { op: 'lista_adicionar', nome: 'inv', valor: 1 }, { op: 'lista_adicionar', nome: 'inv', valor: 'espada' },
     { op: 'lista_adicionar', nome: 'inv', valor: true }, { op: 'lista_adicionar', nome: 'novo', valor: 7 }, { op: 'lista_tamanho', nome: 'inv' },
     { op: 'lista_item', nome: 'inv', i: 0 }, { op: 'lista_item', nome: 'inv', i: 1 }, { op: 'lista_item', nome: 'inv', i: 5 },
     { op: 'lista_item', nome: 'inv', i: -1 }, { op: 'lista_item', nome: 'inv', i: 1.5 }, { op: 'lista_todos', nome: 'inv' },
     { op: 'lista_contem', nome: 'inv', valor: 'espada' }, { op: 'lista_contem', nome: 'inv', valor: 'nada' }, { op: 'lista_contem', nome: 'inv', valor: '1' },
     { op: 'lista_contem', nome: 'inv', valor: 1 }, { op: 'lista_definir', nome: 'inv', i: 1, valor: 'escudo' }, { op: 'lista_remover', nome: 'inv', i: 0 },
     { op: 'lista_todos', nome: 'inv' }, { op: 'lista_nomes' }, { op: 'lista_limpar', nome: 'inv' }, { op: 'lista_tamanho', nome: 'inv' },
     { op: 'lista_tamanho', nome: 'nada' }, { op: 'lista_item', nome: 'nada', i: 0 }, { op: 'lista_todos', nome: 'nada' }, { op: 'lista_limpar', nome: 'nada' },
     { op: 'serializar' }]],
  ['listas_erros', 'Nome inválido, item inválido, posição fora da lista; escrita falha não deixa lista nova com item ruim.',
    [{ op: 'lista_garantir', nome: '1a' }, { op: 'lista_adicionar', nome: 'a-b', valor: 1 }, { op: 'lista_adicionar', nome: 'l', valor: null },
     { op: 'lista_adicionar', nome: 'l', valor: [] }, { op: 'lista_adicionar', nome: 'l', valor: 'x'.repeat(201) }, { op: 'lista_adicionar', nome: 'l', valor: 'x'.repeat(200) },
     { op: 'lista_definir', nome: 'l', i: 3, valor: 1 }, { op: 'lista_definir', nome: 'l', i: 0, valor: null }, { op: 'lista_definir', nome: 'l', i: -1, valor: 1 },
     { op: 'lista_definir', nome: 'l', i: 0.5, valor: 1 }, { op: 'lista_remover', nome: 'l', i: 1 }, { op: 'lista_remover', nome: 'nada', i: 0 }, { op: 'lista_nomes' }]],
  ['listas_no_save', 'estado.listas é validado ao carregar: objeto, nomes válidos, arrays com itens válidos.',
    [{ op: 'carregar', dados: { formato: 1, estado: { listas: { a: [1, 'x', true], b: [] } }, entidades: [] } }, { op: 'lista_todos', nome: 'a' },
     { op: 'carregar', dados: { formato: 1, estado: { listas: { '1a': [] } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { listas: { a: 'x' } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { listas: { a: [null] } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { listas: { a: [[1]] } }, entidades: [] } },
     { op: 'carregar', dados: { formato: 1, estado: { listas: [] }, entidades: [] } }, { op: 'lista_nomes' }]],
  ['hierarquia_basica', 'Filho segue o pai (posição = pai + dx/dy); pais atualizam antes dos filhos mesmo criados depois; px/py acompanham.',
    [cr({ nome: 'avo', Transform: { x: 100, y: 100 } }), cr({ nome: 'neto', Transform: { x: 0, y: 0 }, Pai: { id: 3, dx: 1, dy: 1 } }),
     cr({ nome: 'filho', Transform: { x: 0, y: 0 }, Pai: { id: 1, dx: 10, dy: -5 } }), cr({ nome: 'solto', Transform: { x: 7, y: 7 } }),
     { op: 'hierarquia' }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'serializar' }]],
  ['hierarquia_px_py_do_pai', 'Se o pai tem px/py (interpolação), o filho usa esses valores como base de px/py.',
    [cr({ nome: 'pai', Transform: { x: 10, y: 20, px: 8, py: 18 } }), cr({ nome: 'filho', Transform: { x: 0, y: 0 }, Pai: { id: 1, dx: 2, dy: 3 } }),
     { op: 'hierarquia' }, { op: 'get', id: 2 }, { op: 'hierarquia' }, { op: 'get', id: 2 }]],
  ['hierarquia_girar', 'Pai.girar rotaciona (dx, dy) pela rotação do pai e soma Pai.rot (comparação com tolerância 1e-9).',
    [cr({ nome: 'pai', Transform: { x: 0, y: 0, rot: Math.PI / 2 } }), cr({ nome: 'filho', Transform: { x: 0, y: 0 }, Pai: { id: 1, dx: 10, dy: 0, girar: true, rot: 0.5 } }),
     cr({ nome: 'sem_rot', Transform: { x: 5, y: 5 } }), cr({ nome: 'neto', Transform: { x: 0, y: 0 }, Pai: { id: 3, dx: 0, dy: 4, girar: true } }),
     { op: 'hierarquia' }, { op: 'get', id: 2 }, { op: 'get', id: 4 }]],
  ['hierarquia_casos_limite', 'Pai sem Transform ou inexistente e ciclo são ignorados; pai marcado para remoção ainda vale; Modelo some com jogando.',
    [cr({ nome: 'sem_transform' }), cr({ nome: 'f1', Transform: { x: 1, y: 1 }, Pai: { id: 1, dx: 5, dy: 5 } }),
     cr({ nome: 'f2', Transform: { x: 2, y: 2 }, Pai: { id: 99, dx: 5, dy: 5 } }),
     cr({ nome: 'ciclo_a', Transform: { x: 3, y: 3 }, Pai: { id: 5, dx: 1, dy: 1 } }), cr({ nome: 'ciclo_b', Transform: { x: 4, y: 4 }, Pai: { id: 4, dx: 1, dy: 1 } }),
     cr({ nome: 'pai', Transform: { x: 50, y: 50 } }), cr({ nome: 'f3', Transform: { x: 0, y: 0 }, Pai: { id: 6, dx: 1, dy: 2 } }),
     cr({ nome: 'molde', Modelo: {}, Transform: { x: 0, y: 0 }, Pai: { id: 6, dx: 9, dy: 9 } }),
     { op: 'destroy', id: 6 }, { op: 'jogar', valor: true }, { op: 'hierarquia' },
     { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'get', id: 5 }, { op: 'get', id: 7 }, { op: 'get', id: 8 }]],
  ['animacao_basico', 'Avança tempo/quadro/linha; troca de animação reinicia; repetir:false trava no último quadro e marca terminou; sem definição é ignorada.',
    [cr({ nome: 'a', Animacao: { atual: 'andar', animacoes: { andar: { linha: 2, quadros: 4, fps: 10 }, pulo: { quadros: 3, repetir: false } } } }),
     cr({ nome: 'b', Animacao: { atual: 'nada', animacoes: { andar: { quadros: 2 } } } }),
     { op: 'animacao', dt: 0.05 }, { op: 'get', id: 1 }, { op: 'animacao', dt: 0.1 }, { op: 'animacao', dt: 0.1 }, { op: 'get', id: 1 }, { op: 'animacao', dt: 0.25 }, { op: 'get', id: 1 },
     { op: 'get', id: 2 },
     cr({ nome: 'c', Animacao: { atual: 'pulo', animacoes: { pulo: { quadros: 3, repetir: false } } } }),
     { op: 'animacao', dt: 0.1 }, { op: 'get', id: 3 }, { op: 'animacao', dt: 0.1 }, { op: 'animacao', dt: 0.1 }, { op: 'animacao', dt: 0.1 }, { op: 'get', id: 3 }]],
  ['animacao_padroes_e_erros', 'fps padrão 8, quadros 1; quadros/fps inválidos são recusados pela validação.',
    [cr({ nome: 'a', Animacao: { atual: 'x', animacoes: { x: { quadros: 1 } } } }), { op: 'animacao', dt: 0.5 }, { op: 'get', id: 1 },
     cr({ nome: 'b', Animacao: { atual: 'x', animacoes: { x: { quadros: 0 } } } }), cr({ nome: 'c', Animacao: { atual: 'x', animacoes: { x: { quadros: 2, fps: 0 } } } }),
     { op: 'query', comp: ['Animacao'] }]],
  ['camera_seguir_e_limites', 'Suavização exponencial até o alvo; modo restrito prende dentro dos limites; px/py guardam a posição anterior.',
    [cr({ nome: 'heroi', Transform: { x: 300, y: 200 } }),
     { op: 'estado', valor: { camera: { x: 0, y: 0, zoom: 1, seguir: 'heroi', suavizar: 8 } } },
     { op: 'camera', dt: 0.1 }, { op: 'ler_estado' }, { op: 'camera', dt: 0.1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { camera: { x: 0, y: 0, zoom: 2, seguir: 'heroi', modo: 'restrito', limites: { x0: 0, y0: 0, x1: 1000, y1: 800 } } } },
     { op: 'camera', dt: 1 }, { op: 'ler_estado' }, { op: 'serializar' }]],
  ['camera_modos_e_alvos', 'fixo/arrastar não andam; seguir ignora limites; @ator usa estado.atorPrincipal; alvo inexistente não anda; mundo menor que a tela centraliza.',
    [cr({ nome: 'heroi', Transform: { x: 100, y: 100 } }),
     { op: 'estado', valor: { camera: { x: 5, y: 6, modo: 'fixo', seguir: 'heroi' } } }, { op: 'camera', dt: 1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { camera: { x: 5, y: 6, modo: 'arrastar', seguir: 'heroi' } } }, { op: 'camera', dt: 1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { atorPrincipal: 'heroi', camera: { x: 0, y: 0, modo: 'seguir', seguir: '@ator', suavizar: 100, limites: { x0: 0, y0: 0, x1: 10, y1: 10 } } } }, { op: 'camera', dt: 1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { camera: { x: 0, y: 0, seguir: 'ninguem' } } }, { op: 'camera', dt: 1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { camera: { x: 0, y: 0, seguir: 'heroi', suavizar: 100, limites: { x0: 0, y0: 0, x1: 300, y1: 200 } } } }, { op: 'camera', dt: 1 }, { op: 'ler_estado' },
     { op: 'estado', valor: { camera: { x: 7, y: 7, seguir: 'heroi', suavizar: 100, limites: { x0: 10, y0: 10, x1: 10, y1: 50 } } } }, { op: 'camera', dt: 1, tela: { largura: 20, altura: 20 } }, { op: 'ler_estado' },
     { op: 'estado', valor: {} }, { op: 'camera', dt: 1 }, { op: 'ler_estado' }]],
  ['tiles_celulas_e_mascara', 'Tiles.em lê a célula do mundo (fora do mapa = 0); mascara conta vizinhos iguais N=1 L=2 S=4 O=8; definir valida a paleta.',
    [mapa(L0), { op: 'tile_em', id: 1, x: 15, y: 15 }, { op: 'tile_em', id: 1, x: 0, y: 0 }, { op: 'tile_em', id: 1, x: -1, y: 5 }, { op: 'tile_em', id: 1, x: 49.9, y: 39.9 }, { op: 'tile_em', id: 1, x: 50, y: 5 },
     { op: 'tile_mascara', id: 1, c: 1, r: 1 }, { op: 'tile_mascara', id: 1, c: 2, r: 1 }, { op: 'tile_mascara', id: 1, c: 0, r: 3 }, { op: 'tile_mascara', id: 1, c: 3, r: 0 },
     { op: 'tile_definir', id: 1, x: 5, y: 5, k: 2 }, { op: 'tile_em', id: 1, x: 5, y: 5 },
     { op: 'tile_definir', id: 1, x: 500, y: 5, k: 1 }, { op: 'tile_definir', id: 1, x: 5, y: 5, k: 3 }, { op: 'tile_definir', id: 1, x: 5, y: 5, k: -1 }, { op: 'tile_definir', id: 1, x: 5, y: 5, k: 0.5 },
     { op: 'get', id: 1 }]],
  ['tiles_colisores', 'O sistema gera 1 colisor por sequência horizontal de células sólidas (entidades _tile) uma única vez; pintar refaz os colisores.',
    [mapa(L0), { op: 'tiles' }, { op: 'query', comp: ['Tile'] }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 1 },
     { op: 'tiles' }, { op: 'query', comp: ['Tile'] },
     { op: 'tile_definir', id: 1, x: 35, y: 5, k: 1 }, { op: 'query', comp: ['Tile'] }, { op: 'get', id: 6 },
     { op: 'tile_definir', id: 1, x: 5, y: 15, k: 0 }, { op: 'query', comp: ['Tile'] }, { op: 'flush' }, { op: 'query', comp: ['Tile'] }, { op: 'serializar' }]],
  ['caminho_achar', 'A*: rota alisada em coordenadas do mundo; destino em parede vai à célula livre próxima; origem em parede ou sem caminho = null; raio dá folga.',
    [mapa([0,0,0,0,0, 0,1,1,1,0, 0,0,0,0,0, 0,0,0,0,0]),
     { op: 'caminho_achar', de: { x: 5, y: 5 }, para: { x: 45, y: 35 } }, { op: 'caminho_achar', de: { x: 5, y: 15 }, para: { x: 45, y: 15 } },
     { op: 'caminho_achar', de: { x: 25, y: 15 }, para: { x: 25, y: 5 } }, { op: 'caminho_achar', de: { x: 25, y: 15 }, para: { x: 25, y: 5 }, opcoes: { raio: 4 } },
     { op: 'caminho_achar', de: { x: 15, y: 15 }, para: { x: 25, y: 15 } }, { op: 'caminho_achar', de: { x: 5, y: 15 }, para: { x: 15, y: 15 } },
     { op: 'caminho_achar', de: { x: 15, y: 15 }, para: { x: 15, y: 15 } }, { op: 'caminho_achar', de: { x: 5, y: 5 }, para: { x: 999, y: 999 } },]],
  ['caminho_sem_saida', 'Parede total separa os lados: null; sem mapa também.',
    [mapa([0,1,0,0,0, 0,1,0,0,0, 0,1,0,0,0, 0,1,0,0,0]), { op: 'caminho_achar', de: { x: 5, y: 5 }, para: { x: 45, y: 5 } },
     { op: 'caminho_achar', de: { x: 25, y: 5 }, para: { x: 45, y: 35 } }, { op: 'destroy', id: 1 }, { op: 'flush' }, { op: 'caminho_achar', de: { x: 5, y: 5 }, para: { x: 45, y: 5 } }]],
  ['caminho_seguir_rota', 'ir calcula e põe Rota+Velocity; o sistema move em direção ao ponto, avança pontos, ao chegar emite "chegou" e zera a velocidade; parar cancela.',
    [mapa([0,0,0,0,0, 0,1,1,1,0, 0,0,0,0,0, 0,0,0,0,0]), cr({ nome: 'npc', Transform: { x: 5, y: 15 } }), cr({ nome: 'sem_pos' }),
     { op: 'caminho_ir', id: 2, x: 45, y: 15, vel: 20 }, { op: 'get', id: 2 }, { op: 'caminho', dt: 0.5 }, { op: 'get', id: 2 },
     { op: 'caminho_ir', id: 3, x: 45, y: 15, vel: 20 },
     { op: 'pos', id: 2, x: 5, y: 5 }, { op: 'caminho', dt: 0.5 }, { op: 'get', id: 2 }, { op: 'pos', id: 2, x: 45, y: 5 }, { op: 'caminho', dt: 0.5 }, { op: 'get', id: 2 },
     { op: 'pos', id: 2, x: 45, y: 15 }, { op: 'caminho', dt: 0.5 }, { op: 'get', id: 2 }, { op: 'caminho', dt: 0.5 },
     { op: 'caminho_ir', id: 2, x: 25, y: 5, vel: 20 }, { op: 'caminho_parar', id: 2 }, { op: 'get', id: 2 },
     { op: 'caminho_ir', id: 2, x: 5, y: 5, vel: -3 }, { op: 'get', id: 2 }, { op: 'caminho_parar', id: 3 }]],
  ['fisica_gravidade_e_chao', 'Bola cai com gravidade, quica no chão fixo (retângulo massa 0) e emite colisao nos dois sentidos, uma vez por par a cada passo.',
    [GRAV, corpo('bola', 100, 20, { raio: 5, massa: 1, elasticidade: 0.5 }, [0, 0]), corpo('chao', 100, 100, { w: 400, h: 20, massa: 0 }),
     ...F(40), { op: 'get', id: 1 }, ...F(40), { op: 'get', id: 1 }, ...F(80), { op: 'get', id: 1 }]],
  ['fisica_retangulos_empilhados', 'Duas caixas caem sobre o chão e se empilham (iterações de resolução); massa diferente muda quem é empurrado.',
    [GRAV, corpo('chao', 100, 100, { w: 400, h: 20, massa: 0 }), corpo('a', 100, 80, { w: 20, h: 20, massa: 1, elasticidade: 0 }, [0, 0]), corpo('b', 100, 55, { w: 20, h: 20, massa: 5, elasticidade: 0 }, [0, 0]),
     ...F(30), { op: 'get', id: 2 }, { op: 'get', id: 3 }, ...F(120), { op: 'get', id: 2 }, { op: 'get', id: 3 }]],
  ['fisica_circulo_retangulo', 'Círculo contra retângulo: normal da quina, e centro dentro do retângulo sai pela face mais próxima.',
    [corpo('c1', 0, 0, { raio: 10, massa: 1, elasticidade: 1 }, [50, 30]), corpo('r1', 14, 14, { w: 20, h: 20, massa: 0 }),
     corpo('c2', 100, 100, { raio: 4, massa: 1, elasticidade: 0.2 }, [0, 0]), corpo('r2', 102, 99, { w: 40, h: 40, massa: 3, elasticidade: 0.2 }, [0, 0]),
     ...F(5), { op: 'get', id: 1 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }]],
  ['fisica_circulo_circulo', 'Choque frontal entre círculos com massas diferentes e elasticidade mínima entre os dois; centros iguais usam normal (1,0).',
    [corpo('a', 0, 0, { raio: 10, massa: 1, elasticidade: 0.9 }, [100, 0]), corpo('b', 25, 0, { raio: 10, massa: 4, elasticidade: 0.4 }, [-20, 0]),
     corpo('c', 200, 200, { raio: 5, massa: 1 }, [0, 0]), corpo('d', 200, 200, { raio: 5, massa: 1 }, [0, 0]),
     ...F(10), { op: 'get', id: 1 }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }]],
  ['fisica_poligono_sat', 'Polígono convexo (triângulo) contra retângulo e círculo por eixos separadores; polígono fixo e polígono móvel.',
    [corpo('tri', 0, 0, { forma: 'poligono', pontos: [[0, -15], [15, 10], [-15, 10]], massa: 0 }),
     corpo('cx', 3, -8, { raio: 6, massa: 1, elasticidade: 0 }, [0, 0]), corpo('rx', 40, 0, { w: 14, h: 14, massa: 1, elasticidade: 0 }, [-60, 0]),
     corpo('p2', 100, 0, { forma: 'poligono', pontos: [[-10, -10], [10, -10], [10, 10], [-10, 10]], massa: 2, elasticidade: 0.5 }, [-80, 0]), corpo('p3', 80, 0, { forma: 'poligono', pontos: [[-5, -5], [5, -5], [0, 8]], massa: 1, elasticidade: 0.5 }, [0, 0]),
     ...F(6), { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'get', id: 5 }]],
  ['fisica_sensor_gatilho', 'Sensor não empurra, só emite gatilho (para o sensor); dois sensores se ignoram; corpo fixo contra fixo não gera nada.',
    [corpo('zona', 50, 50, { w: 40, h: 40, massa: 0, sensor: true }), corpo('zona2', 55, 50, { w: 40, h: 40, massa: 0, sensor: true }),
     corpo('heroi', 50, 50, { raio: 5, massa: 1 }, [0, 0]), corpo('p1', 0, 0, { w: 10, h: 10, massa: 0 }), corpo('p2', 2, 2, { w: 10, h: 10, massa: 0 }),
     ...F(2), { op: 'get', id: 3 }]],
  ['fisica_camadas', 'Body.camada e Body.colide: só colidem se cada um aceita a camada do outro (sem lista = todas).',
    [corpo('a', 0, 0, { raio: 10, massa: 1, camada: 'jogador', colide: ['chao'] }, [0, 0]), corpo('b', 5, 0, { raio: 10, massa: 1, camada: 'inimigo' }, [0, 0]),
     corpo('c', 100, 0, { raio: 10, massa: 1, camada: 'jogador', colide: ['inimigo'] }, [0, 0]), corpo('d', 105, 0, { raio: 10, massa: 1, camada: 'inimigo', colide: ['jogador'] }, [0, 0]),
     corpo('e', 200, 0, { raio: 10, massa: 1 }, [0, 0]), corpo('f', 205, 0, { raio: 10, massa: 1, colide: ['padrao'] }, [0, 0]),
     ...F(3), { op: 'get', id: 1 }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'get', id: 5 }, { op: 'get', id: 6 }]],
  ['fisica_repouso_e_amortecimento', 'Abaixo de 25 px/s a colisão não quica (REPOUSO); amortecimento reduz a velocidade; semGravidade ignora gravidade; entidade sem Body só anda.',
    [GRAV, corpo('chao', 0, 50, { w: 200, h: 20, massa: 0 }), corpo('lento', 0, 38, { raio: 5, massa: 1, elasticidade: 1 }, [0, 20]),
     corpo('rapido', 50, 38, { raio: 5, massa: 1, elasticidade: 1 }, [0, 200]), corpo('atrito', -50, -100, { raio: 5, massa: 1, amortecimento: 2 }, [100, 0]),
     corpo('leve', -80, -100, { raio: 5, massa: 1, semGravidade: true }, [10, 10]), cr({ nome: 'fantasma', Transform: { x: 0, y: -200 }, Velocity: { vx: 30, vy: -30 } }),
     ...F(12), { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'get', id: 5 }, { op: 'get', id: 6 }]],
  ['fisica_velocidade_maxima_e_tunneling', 'Velocidade é limitada a 1600; subpassos impedem atravessar parede fina mesmo em alta velocidade.',
    [corpo('parede', 100, 0, { w: 4, h: 200, massa: 0 }), corpo('bala', 0, 0, { raio: 3, massa: 1, elasticidade: 0 }, [5000, 0]),
     ...F(1), { op: 'get', id: 2 }, ...F(2), { op: 'get', id: 2 }, ...F(4), { op: 'get', id: 2 }]],
  ['fisica_modelo_oculto_no_jogo', 'Com jogando=true entidades com Modelo ficam fora da física.',
    [corpo('a', 0, 0, { raio: 10, massa: 1 }, [10, 0]), cr({ nome: 'molde', Modelo: {}, Transform: { x: 5, y: 0 }, Velocity: { vx: -10, vy: 0 }, Body: { raio: 10, massa: 1 } }),
     { op: 'jogar', valor: true }, ...F(2), { op: 'get', id: 1 }, { op: 'get', id: 2 }, { op: 'jogar', valor: false }, ...F(1), { op: 'get', id: 1 }, { op: 'get', id: 2 }]],
  ['passo_ordem_dos_sistemas', 'Engine.passo: jogando vira true, px/py guardam a posição anterior, sistemas rodam na ordem (hierarquia, física, hierarquia, animação, câmera) e o flush remove marcados no fim.',
    [GRAV, corpo('chao', 100, 100, { w: 400, h: 20, massa: 0 }), corpo('heroi', 100, 20, { raio: 5, massa: 1, elasticidade: 0.3 }, [10, 0]),
     cr({ nome: 'chapeu', Transform: { x: 0, y: 0 }, Pai: { id: 2, dx: 0, dy: -8 } }),
     cr({ nome: 'anim', Animacao: { atual: 'a', animacoes: { a: { quadros: 4, fps: 10 } } } }),
     cr({ nome: 'lixo' }), { op: 'destroy', id: 5 },
     { op: 'estado', valor: { gravidade: { x: 0, y: 600 }, camera: { x: 0, y: 0, zoom: 1, seguir: 'heroi', suavizar: 8 } } },
     { op: 'passo', dt: 1 / 60 }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'query', comp: [] },
     ...Array.from({ length: 40 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 }, { op: 'ler_estado' }, { op: 'passos_tempo' }]],
  ['passo_caminho_e_colisores', 'Passo completo: o sistema tiles cria colisores, caminho dá velocidade, a física move e respeita as paredes; ao chegar emite chegou.',
    [mapa([0,0,0,0,0, 0,1,1,1,0, 0,0,0,0,0, 0,0,0,0,0]), corpo('npc', 5, 15, { raio: 3, massa: 1, semGravidade: true, elasticidade: 0 }, [0, 0]),
     { op: 'caminho_ir', id: 2, x: 45, y: 15, vel: 60 }, ...Array.from({ length: 70 }, () => ({ op: 'passo', dt: 1 / 60 })),
     { op: 'get', id: 2 }, { op: 'query', comp: ['Tile'] }, { op: 'passos_tempo' }]],
  ['passo_dt_invalido', 'passo recusa dt que não seja número finito maior que 0 e não muda nada.',
    [corpo('a', 0, 0, { raio: 3, massa: 1 }, [10, 0]), { op: 'passo', dt: 0 }, { op: 'passo', dt: -1 }, { op: 'get', id: 1 }, { op: 'passos_tempo' }, { op: 'passo', dt: 0.5 }, { op: 'get', id: 1 }, { op: 'passos_tempo' }]],
  ['passo_modelo_e_jogando', 'O passo liga jogando: Modelo fica fora de tudo (sem px/py, sem movimento); depois do passo continua ligado.',
    [cr({ nome: 'molde', Modelo: {}, Transform: { x: 0, y: 0 }, Velocity: { vx: 10, vy: 0 }, Body: { raio: 2, massa: 1 } }), corpo('vivo', 50, 0, { raio: 2, massa: 1 }, [10, 0]),
     { op: 'passo', dt: 0.1 }, { op: 'get', id: 1 }, { op: 'get', id: 2 }, { op: 'query', comp: ['Transform'] }]],
  ['passo_controles', 'Controller+Velocity aceleram pelos eixos (aceleração padrão 1500, velMax padrão 300), a velocidade é limitada sem mudar a direção; quem não tem os dois componentes é ignorado.',
    [cr({ nome: 'p1', Transform: { x: 0, y: 0 }, Velocity: { vx: 0, vy: 0 }, Controller: { aceleracao: 1000, velMax: 100 } }),
     cr({ nome: 'p2', Transform: { x: 0, y: 50 }, Velocity: { vx: 0, vy: 0 }, Controller: {} }),
     cr({ nome: 'sem_vel', Transform: { x: 0, y: 100 }, Controller: {} }), cr({ nome: 'sem_ctrl', Transform: { x: 0, y: 150 }, Velocity: { vx: 5, vy: 5 } }),
     { op: 'eixos', x: 1, y: 0 }, ...Array.from({ length: 10 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 1 }, { op: 'get', id: 2 }, { op: 'get', id: 3 }, { op: 'get', id: 4 },
     { op: 'eixos', x: 1, y: 1 }, ...Array.from({ length: 30 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 1 }, { op: 'get', id: 2 },
     { op: 'eixos', x: 0, y: 0 }, ...Array.from({ length: 5 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 1 }]],
  ['passo_jogo_top_down', 'Jogo de cima: jogador com Controller anda pelos eixos entre paredes fixas, a física o segura, sensores (moedas) emitem gatilho e a câmera segue.',
    [GRAV0, corpo('parede_n', 200, -10, { w: 400, h: 20, massa: 0 }), corpo('parede_s', 200, 310, { w: 400, h: 20, massa: 0 }), corpo('parede_o', -10, 150, { w: 20, h: 320, massa: 0 }), corpo('parede_l', 410, 150, { w: 20, h: 320, massa: 0 }),
     cr({ nome: 'jogador', Transform: { x: 50, y: 50 }, Velocity: { vx: 0, vy: 0 }, Body: { raio: 8, massa: 1, amortecimento: 6 }, Controller: { aceleracao: 1200, velMax: 140 } }),
     corpo('moeda1', 150, 50, { raio: 6, massa: 0, sensor: true }), corpo('moeda2', 150, 150, { raio: 6, massa: 0, sensor: true }),
     { op: 'estado', valor: { camera: { x: 200, y: 150, zoom: 1, seguir: 'jogador', suavizar: 6 } } },
     { op: 'eixos', x: 1, y: 0 }, ...Array.from({ length: 60 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 5 },
     { op: 'eixos', x: 0, y: 1 }, ...Array.from({ length: 90 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 5 },
     { op: 'eixos', x: -1, y: -1 }, ...Array.from({ length: 200 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 5 }, { op: 'ler_estado' }]],
  ['passo_tempo_depois', 'depois(seg, fn): dispara no passo em que o tempo acumulado chega a seg (tolerância 1e-9), na ordem de criação; seg 0 dispara no próximo passo; erros de argumento não agendam nada.',
    [cr({ nome: 'a', Transform: { x: 0, y: 0 } }),
     { op: 'depois', seg: 0.1, token: 1 }, { op: 'depois', seg: 0, token: 2 }, { op: 'depois', seg: 0.1, token: 3 }, { op: 'depois', seg: 1 / 60, token: 4 },
     { op: 'depois', seg: -1, token: 9 }, { op: 'depois', seg: NaN, token: 9 }, { op: 'depois', seg: Infinity, token: 9 },
     ...Array.from({ length: 12 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'depois', seg: 0.05, token: 5 }, ...Array.from({ length: 4 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'passos_tempo' }]],
  ['passo_tempo_tween', 'tween anima um campo numérico: curvas linear/entrada/saida/suave, substituição no mesmo campo (o fim antigo nunca dispara), duração 0 aplica já e dispara o fim no próximo passo, validações.',
    [cr({ nome: 'a', Transform: { x: 0, y: 0 }, Velocity: { vx: 0, vy: 0 } }), cr({ nome: 'b', Transform: { x: 100, y: 0 }, Sprite: { opacidade: 1 } }),
     { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: 60, dur: 0.5, curva: 'linear', fim: 11 },
     { op: 'tween', id: 1, comp: 'Transform', campo: 'y', valor: 30, dur: 0.25, curva: 'suave', fim: 12 },
     { op: 'tween', id: 2, comp: 'Transform', campo: 'x', valor: 0, dur: 0.3, curva: 'entrada' },
     { op: 'tween', id: 2, comp: 'Transform', campo: 'y', valor: 90, dur: 0.3, curva: 'saida', fim: 13 },
     { op: 'tween', id: 2, comp: 'Sprite', campo: 'opacidade', valor: 0, dur: 0.2 },
     ...Array.from({ length: 6 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 1 }, { op: 'get', id: 2 },
     { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: -20, dur: 0.1, fim: 14 },
     { op: 'tween', id: 1, comp: 'Velocity', campo: 'vx', valor: 5, dur: 0, fim: 15 },
     { op: 'get', id: 1 }, ...Array.from({ length: 30 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'get', id: 1 }, { op: 'get', id: 2 },
     { op: 'tween', id: 1, comp: 'Transform', campo: 'nada', valor: 1, dur: 1 }, { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: NaN, dur: 1 },
     { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: 1, dur: -1 }, { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: 1, dur: 1, curva: 'xyz' },
     { op: 'tween', id: 1, comp: 'Transform', campo: 'x', valor: 1, dur: 0.1, curva: 'saida', fim: 16 }, { op: 'destroy', id: 1 }, ...Array.from({ length: 10 }, () => ({ op: 'passo', dt: 1 / 60 })), { op: 'passos_tempo' }]],
  ['serializer_ids_e_contador', 'Entidades sem id recebem o próximo; id explícito sobe o contador; carregar zera as marcações de remoção.',
    [cr({ nome: 'antes' }), { op: 'destroy', id: 1 },
     { op: 'carregar', dados: { formato: 1, entidades: [{ nome: 'a' }, { id: 7, nome: 'b' }, { nome: 'c' }] } },
     { op: 'query', comp: [] }, cr({ nome: 'd' })]],
];

const todos = CENARIOS.map(([n, d, p]) => gravar(n, d, p));
const serializar = v => JSON.stringify(v, null, 1) + '\n';
const [a, b] = process.argv.slice(2);
if (a === '--verificar') {
  let falhas = 0;
  for (const v of todos) {
    const f = path.join(b, v.nome + '.json');
    const ok = fs.existsSync(f) && fs.readFileSync(f, 'utf8') === serializar(v);
    console.log((ok ? 'OK   ' : 'FALHA ') + v.nome); if (!ok) falhas++;
  }
  const extras = fs.readdirSync(b).filter(f => f.endsWith('.json') && !todos.some(v => v.nome + '.json' === f));
  for (const f of extras) { console.log('FALHA arquivo sem cenário: ' + f); falhas++; }
  process.exit(falhas ? 1 : 0);
} else if (a) {
  fs.mkdirSync(a, { recursive: true });
  for (const f of fs.readdirSync(a)) if (f.endsWith('.json')) fs.unlinkSync(path.join(a, f));
  for (const v of todos) fs.writeFileSync(path.join(a, v.nome + '.json'), serializar(v));
  console.log(todos.length + ' vetores em ' + a);
} else { console.error('uso: node tests/gerar-vetores.js <pasta> | --verificar <pasta>'); process.exit(2); }
