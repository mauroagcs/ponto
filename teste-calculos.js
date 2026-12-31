// Autoteste dos cálculos do Meu Ponto: node teste-calculos.js
const fs = require('fs'), assert = require('assert');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const core = html.split('// CORE START')[1].split('// CORE END')[0].replace(/^[^\n]*\n/, '');
const C = new Function(core + '; return {dkey, dayCalc, rangeCalc, banco, nightMin, parseDur, fmt, byDay, escalaDia, expDay, shiftMin, cargaSemana, shiftNight, valorHora};')();

const T = (k, h, m = 0) => { const [y, mo, d] = k.split('-').map(Number); return new Date(y, mo - 1, d, h, m).getTime(); };
const cfg = o => Object.assign({ sched: [0, 480, 480, 480, 480, 480, 0], tol: 10, he1: 50, he2: 100, ficta: false, inicio: '' }, o);
const day = (st, k, now = T('2027-01-10', 12)) => C.dayCalc(st, k, now, C.byDay(st.recs)[k] || []);
const SEG = '2026-12-28', SAB = '2027-01-02', DOM = '2027-01-03';
assert.strictEqual(new Date(T(SEG, 0)).getDay(), 1); assert.strictEqual(new Date(T(SAB, 0)).getDay(), 6); assert.strictEqual(new Date(T(DOM, 0)).getDay(), 0);

// 1. jornada normal com almoço: 8h trabalhadas, saldo 0
let st = { recs: [{ s: T(SEG, 8), e: T(SEG, 12) }, { s: T(SEG, 13), e: T(SEG, 17) }], marks: {}, cfg: cfg() };
let d = day(st, SEG); assert.strictEqual(d.worked, 480); assert.strictEqual(d.bal, 0);

// 2. hora extra em dia útil → 50%
st.recs = [{ s: T(SEG, 8), e: T(SEG, 17, 30) }];
d = day(st, SEG); assert.strictEqual(d.bal, 90); assert.strictEqual(d.he1, 90); assert.strictEqual(d.he2, 0);

// 3. tolerância: 5 min a menos não desconta; 11 min a menos desconta inteiro
st.recs = [{ s: T(SEG, 8), e: T(SEG, 15, 55) }]; assert.strictEqual(day(st, SEG).bal, 0);
st.recs = [{ s: T(SEG, 8), e: T(SEG, 15, 49) }]; assert.strictEqual(day(st, SEG).bal, -11);

// 4. plantão noturno sáb 19h → dom 7h: conta no sábado, 7h noturnas (22h–5h)
st.recs = [{ s: T(SAB, 19), e: T(DOM, 7) }];
d = day(st, SAB); assert.strictEqual(d.worked, 720); assert.strictEqual(d.night, 420); assert.strictEqual(d.he1, 720);
assert.strictEqual(day(st, DOM).has, false);
// com hora ficta: 420 min noturnos valem 480 → +60, só para o adicional; trabalhado e saldo seguem o tempo real
st.cfg.ficta = true; d = day(st, SAB); assert.strictEqual(d.worked, 720); assert.strictEqual(d.ficta, 60); st.cfg.ficta = false;

// 5. plantão de domingo 7h–19h → 100%
st.recs = [{ s: T(DOM, 7), e: T(DOM, 19) }];
d = day(st, DOM); assert.strictEqual(d.he2, 720); assert.strictEqual(d.he1, 0); assert.strictEqual(d.night, 0);

// 6. marcações: feriado sem trabalho = 0; falta = −jornada; atestado = 0; trabalho no feriado = 100%
st.recs = []; st.marks = { [SEG]: 'feriado' }; assert.strictEqual(day(st, SEG).bal, 0);
st.marks = { [SEG]: 'falta' }; assert.strictEqual(day(st, SEG).bal, -480);
st.marks = { [SEG]: 'fjust' }; assert.strictEqual(day(st, SEG).bal, 0);
st.marks = { [SEG]: 'feriado' }; st.recs = [{ s: T(SEG, 8), e: T(SEG, 12) }]; assert.strictEqual(day(st, SEG).he2, 240);

// 7. sobreaviso não entra no banco
st = { recs: [{ s: T(SEG, 8), e: T(SEG, 16), t: 'w' }, { s: T(SEG, 18), e: T(SEG, 23, 59) + 60000, t: 's' }], marks: {}, cfg: cfg() };
d = day(st, SEG); assert.strictEqual(d.sob, 360); assert.strictEqual(d.bal, 0);

// 8. registro em andamento conta até agora
st.recs = [{ s: T(SEG, 8), e: null }];
assert.strictEqual(day(st, SEG, T(SEG, 10)).worked, 120);

// 9. banco: soma só dias com registro/marcação, desde o primeiro
st.recs = [{ s: T(SEG, 8), e: T(SEG, 18) }, { s: T(SAB, 19), e: T(DOM, 7) }]; st.marks = { '2026-12-30': 'falta' };
assert.strictEqual(C.banco(st, T('2027-01-10', 12)), 120 - 480 + 720);
st.cfg.inicio = '2026-12-31'; assert.strictEqual(C.banco(st, T('2027-01-10', 12)), 720);

// 10. leitura de horas e formatação
assert.strictEqual(C.parseDur('8'), 480); assert.strictEqual(C.parseDur('8:30'), 510); assert.strictEqual(C.parseDur('8h30'), 510);
assert.strictEqual(C.parseDur('7,5'), 450); assert.strictEqual(C.parseDur('24'), 1440); assert.ok(isNaN(C.parseDur('abc')));
assert.strictEqual(C.fmt(90, true), '+1h30'); assert.strictEqual(C.fmt(-45, true), '−0h45'); assert.strictEqual(C.fmt(0, true), '0h00');

// 11. escala de plantões
const TUR = [{ id:'d', nome:'Diurno', ini:'07:00', fim:'19:00' }, { id:'n', nome:'Noturno', ini:'19:00', fim:'07:00' },
             { id:'m', nome:'Manhã', ini:'07:00', fim:'13:00' }, { id:'x', nome:'24h', ini:'07:00', fim:'07:00' }];
assert.strictEqual(C.shiftMin(TUR[1]), 720); assert.strictEqual(C.shiftMin(TUR[2]), 360); assert.strictEqual(C.shiftMin(TUR[3]), 1440);
const SEG2 = '2027-01-04', SEG3 = '2027-01-11', SEG4 = '2027-01-18', TER = '2026-12-29';
st = { recs: [], marks: {}, turnos: TUR, cfg: cfg({ modo: 'escala' }),
       escala: { semanal: [{ id:'r1', wd:1, tid:'d', desde: SEG }], dias: {} } };
// semanal repete toda segunda a partir de SEG, não antes nem em outro dia da semana
assert.strictEqual(C.expDay(st, SEG), 720); assert.strictEqual(C.expDay(st, SEG3), 720);
assert.strictEqual(C.expDay(st, '2026-12-21'), 0); assert.strictEqual(C.expDay(st, TER), 0);
// troca: tirar só de um dia
st.escala.dias[SEG2] = { rem: ['r1'] }; assert.strictEqual(C.expDay(st, SEG2), 0); assert.strictEqual(C.expDay(st, SEG3), 720);
// plantão avulso + soma de dois turnos no mesmo dia
st.escala.dias[TER] = { add: ['m', 'n'] }; assert.strictEqual(C.expDay(st, TER), 360 + 720);
// parar de repetir a partir de SEG4
st.escala.semanal[0].ate = '2027-01-17'; assert.strictEqual(C.expDay(st, SEG3), 720); assert.strictEqual(C.expDay(st, SEG4), 0);
// turno excluído é ignorado
st.escala.dias[TER] = { add: ['zzz'] }; assert.strictEqual(C.expDay(st, TER), 0);
// plantão personalizado do dia (sem turno salvo), inclusive virando a noite, somado a um turno salvo
st.escala.dias[TER] = { add: [{ nome:'Excepcional', ini:'15:30', fim:'02:00' }, 'm'] }; assert.strictEqual(C.expDay(st, TER), 630 + 360);
assert.strictEqual(C.escalaDia(st, TER)[0].t.nome, 'Excepcional');
// personalizado com horário inválido (backup corrompido) é ignorado
st.escala.dias[TER] = { add: [{ nome:'x', ini:'', fim:'19:00' }] }; assert.strictEqual(C.expDay(st, TER), 0);
// saldo com escala: noturno escalado na segunda, trabalhou 19h→7h10 → +10 (dentro da tolerância = 0); 19h→7h30 → +30
st.escala = { semanal: [], dias: { [SEG]: { add: ['n'] } } };
st.recs = [{ s: T(SEG, 19), e: T('2026-12-29', 7, 10) }]; d = day(st, SEG); assert.strictEqual(d.exp, 720); assert.strictEqual(d.bal, 0);
st.recs = [{ s: T(SEG, 19), e: T('2026-12-29', 7, 30) }]; assert.strictEqual(day(st, SEG).bal, 30);
// feriado zera o previsto mesmo com plantão na escala
st.marks = { [SEG]: 'feriado' }; assert.strictEqual(day(st, SEG).exp, 0);
// modo fixa ignora a escala
st.marks = {}; st.cfg.modo = 'fixa'; assert.strictEqual(C.expDay(st, SEG), 480);

// 12. carga semanal de 24h (domingo 03/01 a sábado 09/01/2027), banco pela semana
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b);
const D = n => '2027-01-' + pad2(n), pad2 = n => String(n).padStart(2, '0'), FIM = T('2027-01-12', 12);
st = { recs: [{ s: T(D(4), 7), e: T(D(4), 19) }, { s: T(D(6), 19), e: T(D(7), 7) }], marks: {}, turnos: TUR,
       escala: { semanal: [], dias: {} }, cfg: cfg({ semanal: 1440, inicio: D(3), modo: 'escala' }) };
let w = C.rangeCalc(st, D(3), D(9), FIM);
near(w.worked, 1440); near(w.exp, 1440); near(w.bal, 0); near(w.he1 + w.he2, 0);          // 24h feitas = semana zerada
assert.strictEqual(w.night, 420);                                                         // noturno 22h–5h do plantão de quarta
// dia sem registro também desconta 24h ÷ 7; antes do início não conta
near(C.dayCalc(st, D(5), FIM, [], D(3)).exp, 1440 / 7); assert.strictEqual(C.dayCalc(st, '2027-01-02', FIM, [], D(3)).exp, 0);
// 6h a mais no sábado → +6h; com 12h no domingo, essa parte vai para 100%
st.recs.push({ s: T(D(9), 7), e: T(D(9), 13) }); w = C.rangeCalc(st, D(3), D(9), FIM); near(w.bal, 360); near(w.he1, 360); near(w.he2, 0);
st.recs.push({ s: T(D(3), 7), e: T(D(3), 19) }); w = C.rangeCalc(st, D(3), D(9), FIM); near(w.bal, 1080); near(w.he2, 720); near(w.he1, 360);
// semana em andamento (hoje terça 05/01): desconta só os dias que já passaram
near(C.banco(st, T(D(5), 12)), 1440 - 3 * 1440 / 7);
// férias abatem 1/7 da carga por dia; feriado não abate
st.marks = { [D(7)]: 'ferias', [D(8)]: 'feriado' };
assert.strictEqual(C.dayCalc(st, D(7), FIM, [], D(3)).exp, 0); near(C.dayCalc(st, D(8), FIM, [], D(3)).exp, 1440 / 7);
near(C.cargaSemana(st, D(3)), 1440 * 6 / 7);
// noturno previsto de um plantão da escala e valor da hora (R$ 12.000 ÷ 120h)
assert.strictEqual(C.shiftNight(D(4), TUR[1]), 420); assert.strictEqual(C.shiftNight(D(4), TUR[0]), 0);
assert.strictEqual(C.valorHora({ salario: 12000, semanal: 1440 }), 100);
assert.strictEqual(C.valorHora({ salario: 12000, semanal: 0, modo: 'escala' }), 0);
assert.strictEqual(C.valorHora({ salario: 4400, semanal: 0, modo: 'fixa', sched: [0, 528, 528, 528, 528, 528, 0] }), 4400 / 220);
// dia futuro com marcação e dia anterior ao início não descontam carga (achados da revisão)
st.marks = { '2027-01-20': 'falta' }; assert.strictEqual(C.dayCalc(st, '2027-01-20', FIM, [], D(3)).exp, 0);
st.marks = {}; const antes = [{ s: T('2027-01-01', 7), e: T('2027-01-01', 19) }];
assert.strictEqual(C.dayCalc(st, '2027-01-01', FIM, antes, D(3)).has, false);
// semana do início começando na quarta: só 4 dias de carga
st.cfg.inicio = D(6); near(C.cargaSemana(st, D(3)), 1440 * 4 / 7); st.cfg.inicio = D(3);
// semana exata não mostra "−0h00"
assert.strictEqual(C.fmt(-0.4, true), '0h00'); assert.strictEqual(C.fmt(-1e-13, true), '0h00'); assert.strictEqual(C.fmt(-0.6, true), '−0h01');

console.log('Todos os testes de cálculo passaram.');
