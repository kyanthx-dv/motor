// Benchmark de física/passo (par do exemplo bench_fisica do motor-runtime: mesma cena, mesmos passos, mesmo formato de saída).
//   node tests/bench-fisica.js [repeticoes=5]
// 1) "equivalencia": posições finais de 60 corpos após 300 passos (o lado Rust precisa bater em 1e-9, senão o CI falha).
// 2) "divergencia": 300 corpos, 600 passos. SÓ informativo: colisões em cadeia amplificam diferenças de arredondamento.
// 3) "fisica_<N>": tempo de 120 passos completos de Engine.passo com N corpos (a cena é montada FORA da medição).
// Medição de passo usa o Engine real do JS; é o equivalente de Cena::passo do Rust.
const fs = require('fs'), vm = require('vm'), path = require('path');
globalThis.window = globalThis;
for (const f of ['events', 'scene', 'variaveis', 'listas', 'serializer', 'systems/controles', 'systems/ui', 'systems/scripts', 'systems/fisica', 'systems/animacao', 'systems/camera', 'systems/hierarquia', 'systems/tiles', 'systems/caminho', 'engine'])
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'core', f + '.js'), 'utf8'));
const C = globalThis.Core, REP = +(process.argv[2] || 5), DT = 1 / 60;

// Cena: 3 paredes fixas, uma rampa poligonal, uma zona sensor e n corpos dinâmicos (bolas e caixas) com valores determinísticos.
function dadosCena(n) {
  const E = [
    { nome: 'chao', Transform: { x: 200, y: 290 }, Body: { w: 400, h: 20, massa: 0 } },
    { nome: 'parede_e', Transform: { x: -10, y: 150 }, Body: { w: 20, h: 400, massa: 0 } },
    { nome: 'parede_d', Transform: { x: 410, y: 150 }, Body: { w: 20, h: 400, massa: 0 } },
    { nome: 'rampa', Transform: { x: 300, y: 265 }, Body: { forma: 'poligono', pontos: [[-70, 15], [70, 15], [70, -30]], massa: 0 } },
    { nome: 'zona', Transform: { x: 90, y: 250 }, Body: { w: 70, h: 40, massa: 0, sensor: true } },
  ];
  for (let i = 0; i < n; i++) {
    const bola = i % 2 === 0, k = i % 3, el = 0.2 + (i % 5) * 0.15;
    E.push({ nome: (bola ? 'bola' : 'caixa') + i, Transform: { x: 30 + (i * 37) % 340, y: -20 - (i * 23) % 260 }, Velocity: { vx: ((i * 13) % 60) - 30, vy: 0 },
      Body: bola ? { raio: 4 + k * 2, massa: 1 + k, elasticidade: el } : { w: 8 + (i % 4) * 3, h: 8 + k * 3, massa: 1 + k, elasticidade: el } });
  }
  return E;
}
function montar(n) {
  const eng = new C.Engine({}); eng.scene.estado.gravidade = { x: 0, y: 600 };
  for (const d of dadosCena(n)) eng.scene.create(d);
  return eng;
}
const posicoes = eng => eng.scene.query('Transform').map(e => [e.id, e.Transform.x, e.Transform.y]);
const saida = [];
const emitir = o => saida.push(JSON.stringify({ motor: 'js', ...o }));

for (const [op, n, passos] of [['equivalencia', 60, 300], ['divergencia', 300, 600]]) {
  const eng = montar(n); for (let t = 0; t < passos; t++) eng.passo(DT);
  emitir({ op, n, passos, posicoes: posicoes(eng) });
}
const PASSOS = 120;
for (const n of [60, 150, 300, 600]) {
  const t = [];
  for (let r = 0; r <= REP; r++) {   // a primeira rodada (r = 0) é aquecimento e é descartada
    const eng = montar(n), a = process.hrtime.bigint();
    for (let p = 0; p < PASSOS; p++) eng.passo(DT);
    const ms = Number(process.hrtime.bigint() - a) / 1e6; if (r > 0) t.push(ms);
  }
  t.sort((a, b) => a - b); emitir({ op: 'fisica_' + n, n, passos: PASSOS, min_ms: +t[0].toFixed(3), mediana_ms: +t[t.length >> 1].toFixed(3) });
}
console.log(saida.join('\n'));
