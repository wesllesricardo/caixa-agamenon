'use strict';
/* =========================================================================
   Caixa da Pizzaria — app local (PWA). Todos os dados ficam no aparelho.
   ========================================================================= */

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = n => BRL.format(+n || 0);
const num = (n, d = 0) => (+n || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const qtyFmt = n => Number.isInteger(+n) ? num(n) : num(n, 1);
const r2 = n => Math.round((+n || 0) * 100) / 100;
const sum = (arr, f = x => x) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function parseMoney(v) {
  v = String(v ?? '').trim().replace(/[R$\s]/g, '');
  if (!v) return 0;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(v);
  return isNaN(n) ? 0 : r2(n);
}
const mIn = n => (n || n === 0) && n !== '' ? (+n).toFixed(2).replace('.', ',') : '';
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dstr(new Date());
const addDays = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return dstr(d); };
const fmtD = s => { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; };
const fmtTime = ts => new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const fmtDT = ts => new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const monthKey = s => String(s || '').slice(0, 7);
const monthLabel = k => { const [y, m] = k.split('-'); return `${MONTHS[+m - 1]} ${y}`; };
const fileStamp = (ts = Date.now()) => { const d = new Date(ts); return `${dstr(d)}_${pad(d.getHours())}h${pad(d.getMinutes())}`; };
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();

// ---------- Constantes ----------
const SIZES = ['P', 'M', 'G', 'F'];
const PAG = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro' };
const STATUS = { preparo: 'Em preparo', saiu: 'Saiu p/ entrega', entregue: 'Entregue', cancelado: 'Cancelado' };
const CATS = { pizza: 'Pizzas', combo: 'Combos', borda: 'Bordas', bebida: 'Bebidas', adicional: 'Adicionais', outro: 'Outros' };
const CAT_ICON = { pizza: '🍕', combo: '🎁', borda: '🧀', bebida: '🥤', adicional: '➕', outro: '🍽' };
const DESP_CATS = {
  fornecedor: 'Fornecedor (insumos)', aluguel: 'Aluguel', energia: 'Energia', agua: 'Água', gas: 'Gás',
  internet: 'Internet/Telefone', motoboy: 'Motoboy/Entregas', funcionarios: 'Funcionários', impostos: 'Impostos/Taxas',
  embalagens: 'Embalagens', manutencao: 'Manutenção', marketing: 'Marketing', outros: 'Outros'
};
const FORMAS_DESP = { pix: 'Pix', dinheiro: 'Dinheiro', cartao: 'Cartão', boleto: 'Boleto', transferencia: 'Transferência' };
const DEFAULT_SETTINGS = {
  nome: 'Pizzaria Agamenon', regraMeio: 'maior', maxSabores: 2, taxaEntrega: 0, metaDiaria: 1500, virada: 5,
  taxas: { pix: 0, credito: 3.5, debito: 1.5, dinheiro: 0 },
  tamanhos: { P: 'Pequena', M: 'Média', G: 'Grande', F: 'Família' }
};

// ---------- Estado ----------
const S = {
  settings: null, produtos: [], clientes: [], caixas: [], pedidos: [], movimentos: [],
  fornecedores: [], despesas: [], seq: { caixa: 0 }
};
const UI = {
  periodo: 'caixa', de: todayStr(), ate: todayStr(),
  pedFiltro: 'ativos', pedEscopo: 'caixa', pedData: todayStr(), busca: '',
  cardTab: 'pizza', despTab: 'despesas', despMes: todayStr().slice(0, 7), despStatus: 'todas', despCat: '', despForn: '',
  cliBusca: ''
};

const save = (...keys) => Promise.all(keys.map(k => DB.set(k, S[k]))).catch(e => alert('Erro ao salvar: ' + e.message));
const saveAll = () => save(...Object.keys(S));

async function load() {
  await DB.open();
  for (const k of Object.keys(S)) { const v = await DB.get(k); if (v !== undefined) S[k] = v; }
  const st = S.settings || {};
  S.settings = { ...DEFAULT_SETTINGS, ...st, taxas: { ...DEFAULT_SETTINGS.taxas, ...(st.taxas || {}) }, tamanhos: { ...DEFAULT_SETTINGS.tamanhos, ...(st.tamanhos || {}) } };
  if (!S.settings.seeded) { seedMenu(); S.settings.seeded = true; S.settings.menuAgamenon = true; await saveAll(); }
  // Troca o cardápio de exemplo antigo pelo cardápio da Agamenon (uma vez só)
  if (!S.settings.menuAgamenon) {
    if (S.produtos.every(p => p.exemplo)) seedMenu();
    if (S.settings.nome === 'Minha Pizzaria') S.settings.nome = DEFAULT_SETTINGS.nome;
    S.settings.menuAgamenon = true;
    await saveAll();
  }
  if (!S.settings.bebidasV2) { atualizarBebidas(); S.settings.bebidasV2 = true; await save('produtos', 'settings'); }
  if (!S.settings.combosV1) { incluirCombos(); S.settings.combosV1 = true; await save('produtos', 'settings'); }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// Cardápio da Pizzaria Agamenon (P = 4 fatias, M = 6 fatias, G = 8 fatias)
function seedMenu() {
  const pz = (grupo, codigo, nome, descricao, [P, M, G]) => ({ id: uid(), nome, codigo, grupo, categoria: 'pizza', descricao, foto: '', precos: { P, M, G }, custos: {}, ativo: true });
  const sal = (n, nome, ing, pr) => pz('Salgadas', String(n), nome, `Molho de tomate, mussarela, ${ing} e orégano.`, pr);
  const doc = (n, nome, ing, pr) => pz('Doces', 'D' + n, nome, `Creme de leite, ${ing}.`, pr);
  const bd = nome => ({ id: uid(), nome, categoria: 'borda', descricao: `Borda recheada de ${nome.toLowerCase()}`, foto: '', precos: { P: 2, M: 2, G: 2 }, custos: {}, ativo: true });
  const bb = (nome, preco, foto) => ({ id: uid(), nome, categoria: 'bebida', descricao: '', foto, preco, custo: 0, ativo: true });
  const A = [20, 28, 38];
  S.produtos = [
    sal(1, '2 Queijos', 'catupiry', A),
    sal(2, '3 Queijos', 'catupiry, provolone', A),
    sal(3, '4 Queijos', 'cheddar cremoso, catupiry, provolone', A),
    sal(4, 'Atum Acebolado', 'atum, cebola', [28, 38, 48]),
    sal(5, 'Atum com Cream Cheese', 'atum, cream cheese', [30, 40, 50]),
    sal(6, 'Bacon', 'bacon', A),
    sal(7, 'Brasileira', 'milho', A),
    sal(8, 'Caipira Xiq Xiq', 'frango, bacon, cheddar', A),
    sal(9, 'Calabresa', 'calabresa, cebola', A),
    sal(10, 'Calabresa Catupiry', 'calabresa, catupiry', A),
    sal(11, 'Calabresa com Cheddar Cremoso', 'calabresa, cheddar cremoso', A),
    sal(12, 'Calabresa com Cream Cheese', 'calabresa, cream cheese', [23, 31, 41]),
    sal(13, 'Calabresa Especial', 'calabresa, barbecue, cebola', [22, 30, 40]),
    sal(14, 'Carne Moída', 'carne moída, tomate', A),
    sal(15, 'Carne Moída com Cream Cheese', 'carne moída, cream cheese', [25, 33, 43]),
    sal(16, 'Charque Acebolado', 'charque, cebola', [28, 38, 50]),
    sal(17, 'Charque com Catupiry', 'charque, catupiry', [28, 38, 50]),
    sal(18, 'Charque com Cream Cheese', 'charque, cream cheese', [30, 42, 52]),
    sal(19, 'Charque com Queijo Coalho', 'charque, cebola, queijo coalho', [30, 40, 52]),
    sal(20, 'Frango', 'frango', A),
    sal(21, 'Frango à Moda', 'frango, milho verde, bacon', A),
    sal(22, 'Frango Caipira', 'frango, bacon, cheddar, milho verde', A),
    sal(23, 'Frango Catupiry', 'frango, catupiry', A),
    sal(24, 'Frango com Cheddar', 'frango, cheddar', A),
    sal(25, 'Frango com Cream Cheese', 'frango, cream cheese', [23, 31, 41]),
    sal(26, 'Frango com Milho Verde', 'frango, milho verde', A),
    sal(27, 'Hot Dog', 'carne moída, salsicha, milho verde, ervilha, batata palha', [22, 30, 40]),
    sal(28, 'Italiana', 'calabresa, bacon, catupiry, tomate', [22, 30, 40]),
    sal(29, 'Italiana 2', 'calabresa, ovo, bacon, catupiry', [22, 30, 40]),
    sal(30, 'Mussarela', 'tomate', A),
    sal(31, 'Portuguesa', 'presunto, milho verde, ervilha, cebola, tomate, ovos, bacon', A),
    doc(1, 'Chocolate ao Leite com Morango', 'chocolate ao leite e morango', [24, 32, 42]),
    doc(2, 'Chocolate ao Leite e Chocolate Branco', 'chocolate ao leite e chocolate branco', A),
    doc(3, 'Chocolate Branco com M&M\'s', 'chocolate branco e M&M\'s', A),
    doc(4, 'Chocolate Branco com Morango', 'chocolate branco e morango', [24, 32, 42]),
    doc(5, 'Chocolate Branco com Nutella', 'chocolate branco e Nutella', A),
    doc(6, 'Chocolate com Amendoim', 'chocolate ao leite e amendoim', A),
    doc(7, 'Chocolate com Granulado', 'chocolate ao leite e granulado', A),
    doc(8, 'Chocolate com M&M\'s', 'chocolate ao leite e M&M\'s', A),
    doc(9, 'Nutella', 'Nutella', A),
    doc(10, 'Nutella com Amendoim', 'Nutella e amendoim', A),
    doc(11, 'Nutella com M&M\'s', 'Nutella e M&M\'s', A),
    doc(12, 'Nutella com Morango', 'Nutella e morango', [24, 32, 42]),
    { ...pz('Doces', 'D13', 'Romeu e Julieta', 'Molho de tomate, mussarela e goiabada cremosa.', A) },
    bd('Chocolate'), bd('Cheddar'), bd('Catupiry'),
    ...BEBIDAS.map(([nome, preco, foto]) => bb(nome, preco, foto)),
  ];
}
// Bebidas (tabela "Refrigerantes gelados")
const BEBIDAS = [
  ['Coca-Cola 1,5L', 11, 'img/coca-15l.jpg'],
  ['Coca-Cola 2L', 13, 'img/coca-2l.jpg'],
  ['Coca-Cola 2,5L', 16, ''],
  ['Kuat Guaraná 2L', 10, ''],
  ['Fanta Laranja 2L', 11, ''],
  ['Rochedo Tutifruti 1L', 5.5, 'img/rochedo-1l.jpg'],
  ['Rochedo Tutifruti 2L', 7, 'img/rochedo-2l.jpg'],
  ['Rochedo Guaraná 2L', 7, ''],
];
// Atualiza preços e inclui as bebidas novas em quem já tinha o cardápio (uma vez só)
function atualizarBebidas() {
  BEBIDAS.forEach(([nome, preco, foto]) => {
    const p = S.produtos.find(x => x.categoria === 'bebida' && x.nome === nome);
    if (p) p.preco = preco;
    else S.produtos.push({ id: uid(), nome, categoria: 'bebida', descricao: '', foto, preco, custo: 0, ativo: true });
  });
}

// Combos: preço fechado. pizzas = tamanho de cada pizza; bebida = palavras que o nome da bebida precisa ter
const COMBOS = [
  ['Combo Clone', ['G', 'G', 'P'], '', 90, '2g-p'],
  ['Combo Clone 2', ['G', 'G'], 'Rochedo 2L', 77, '2g-r2'],
  ['Combo Clone 2', ['G', 'G'], '', 73, '2g'],
  ['Combo Perfeito', ['G', 'M'], 'Rochedo 2L', 68, 'g-m-r2'],
  ['Combo Perfeito', ['G', 'M'], '', 63, 'g-m'],
  ['Combo Perfeito', ['G', 'P'], 'Rochedo 1L', 58, 'g-p-r1'],
  ['Combo Clone', ['M', 'M'], 'Rochedo 1L', 57, '2m-r1'],
  ['Combo Perfeito', ['G', 'P'], '', 55, 'g-p'],
  ['Pizza Clone', ['M', 'M'], '', 53, '2m'],
  ['Combo', ['G'], 'Rochedo 1L', 40, 'g-r1'],
  ['Combo', ['M'], 'Rochedo 1L', 32, 'm-r1'],
  ['Combo', ['P'], 'Rochedo 1L', 23, 'p-r1'],
];
// Inclui os combos em quem já tem o cardápio (uma vez só)
function incluirCombos() {
  COMBOS.forEach(([nome, pizzas, bebida, preco, foto]) => S.produtos.push({ id: uid(), nome, categoria: 'combo', descricao: '', foto: `img/combo-${foto}.jpg`, preco, custo: 0, combo: { pizzas, bebida }, ativo: true }));
}
const comboTem = p => {
  const c = p.combo || { pizzas: [], bebida: '' };
  const pz = SIZES.map(k => [k, c.pizzas.filter(x => x === k).length]).filter(x => x[1]).sort((a, b) => SIZES.indexOf(b[0]) - SIZES.indexOf(a[0])).map(([k, n]) => `${n} ${k}`);
  return [...pz, c.bebida].filter(Boolean).join(' + ');
};
const comboNome = p => `${p.nome} (${comboTem(p)})`;
const comboBebidas = p => {
  const w = norm(p.combo?.bebida).split(/\s+/).filter(Boolean);
  return w.length ? S.produtos.filter(b => b.categoria === 'bebida' && b.ativo && w.every(x => norm(b.nome).split(/\s+/).includes(x))) : [];
};

// ---------- Acesso ----------
const prod = id => S.produtos.find(p => p.id === id);
const rotulo = p => (p.codigo ? p.codigo + ' · ' : '') + p.nome;
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const caixaAberto = () => S.caixas.find(c => c.status === 'aberto');
const ultimoCaixa = () => caixaAberto() || [...S.caixas].sort((a, b) => b.abertura - a.abertura)[0];
const tamNome = k => S.settings.tamanhos[k] || k;
const bizDay = ts => dstr(new Date(ts - (S.settings.virada || 0) * 3600000));
const forn = id => S.fornecedores.find(f => f.id === id);

function precoPizza(size, saborIds, bordaId) {
  const sab = saborIds.map(prod).filter(Boolean);
  const ps = sab.map(p => +p.precos?.[size] || 0);
  const cs = sab.map(p => +p.custos?.[size] || 0);
  let base = 0;
  if (ps.length) base = S.settings.regraMeio === 'media' ? sum(ps) / ps.length : Math.max(...ps);
  const custoBase = cs.length ? sum(cs) / cs.length : 0;
  const b = bordaId ? prod(bordaId) : null;
  const bp = b ? (+b.precos?.[size] || +b.preco || 0) : 0;
  const bc = b ? (+b.custos?.[size] || +b.custo || 0) : 0;
  return { preco: r2(base + bp), custo: r2(custoBase + bc) };
}
// Combo em linhas: cada pizza e a bebida, para a cozinha ler fácil
const comboLinhas = it => it.tipo === 'combo' ? [...it.pizzas.map(z => itemNome({ ...z, tipo: 'pizza' })), ...(it.bebida ? [it.bebida] : [])] : [];
const comboHtml = it => comboLinhas(it).map(l => `<div class="small muted">• ${esc(l)}</div>`).join('');
function itemNome(it) {
  if (it.tipo !== 'pizza') return it.nome;
  const n = it.sabores.length;
  const sab = n > 1 ? it.sabores.map(s => `1/${n} ${s.nome}`).join(' + ') : (it.sabores[0]?.nome || '');
  return `Pizza ${tamNome(it.tamanho)} · ${sab}${it.borda ? ` · borda ${it.borda.nome}` : ''}`;
}
const pagTexto = p => p.pagamentos.map(x => p.pagamentos.length > 1 ? `${PAG[x.forma]} ${money(x.valor)}` : PAG[x.forma]).join(' + ');

// ---------- Cálculos ----------
// Quanto a maquininha fica de cada pagamento. O cliente paga o total; a pizzaria recebe o total menos isso.
const taxaPag = pg => r2((pg.valor || 0) * (pg.taxa || 0) / 100);
const taxaPedido = p => r2(sum(p.pagamentos, taxaPag));
function calc(peds) {
  const v = peds.filter(p => p.status !== 'cancelado');
  const canc = peds.filter(p => p.status === 'cancelado');
  const st = {
    pedidos: v.length, cancelados: canc.length, valorCancelado: sum(canc, p => p.total),
    fat: 0, sub: 0, entrega: 0, desconto: 0, taxas: 0, cmv: 0, pizzas: 0,
    pag: {}, sabores: {}, produtos: {}, combos: {}, hora: Array(24).fill(0), horaQtd: Array(24).fill(0), dia: {}
  };
  for (const p of v) {
    st.fat += p.total; st.sub += p.subtotal; st.entrega += p.taxaEntrega || 0; st.desconto += p.desconto || 0;
    for (const pg of p.pagamentos) {
      const o = st.pag[pg.forma] || (st.pag[pg.forma] = { qtd: 0, valor: 0, taxa: 0 });
      const t = taxaPag(pg);
      o.qtd++; o.valor += pg.valor; o.taxa += t; st.taxas += t;
    }
    for (const it of p.itens) {
      st.cmv += (it.custo || 0) * it.qtd;
      if (it.tipo === 'pizza') {
        st.pizzas += it.qtd;
        it.sabores.forEach(s => { st.sabores[s.nome] = (st.sabores[s.nome] || 0) + it.qtd / it.sabores.length; });
      } else if (it.tipo === 'combo') {
        st.pizzas += it.qtd * it.pizzas.length;
        it.pizzas.forEach(z => z.sabores.forEach(s => { st.sabores[s.nome] = (st.sabores[s.nome] || 0) + it.qtd / z.sabores.length; }));
        const o = st.combos[it.nome] || (st.combos[it.nome] = { qtd: 0, valor: 0 });
        o.qtd += it.qtd; o.valor += it.unit * it.qtd;
      } else {
        const o = st.produtos[it.nome] || (st.produtos[it.nome] = { qtd: 0, valor: 0 });
        o.qtd += it.qtd; o.valor += it.unit * it.qtd;
      }
    }
    const d = new Date(p.ts);
    st.hora[d.getHours()] += p.total; st.horaQtd[d.getHours()]++;
    const k = bizDay(p.ts);
    const dd = st.dia[k] || (st.dia[k] = { qtd: 0, valor: 0 });
    dd.qtd++; dd.valor += p.total;
  }
  st.ticket = st.pedidos ? st.fat / st.pedidos : 0;
  st.taxas = r2(st.taxas); st.liq = r2(st.fat - st.taxas);
  return st;
}
function caixaResumo(cx) {
  const peds = S.pedidos.filter(p => p.caixaId === cx.id);
  const st = calc(peds);
  const movs = S.movimentos.filter(m => m.caixaId === cx.id).sort((a, b) => a.ts - b.ts);
  const sang = sum(movs.filter(m => m.tipo === 'sangria'), m => m.valor);
  const sup = sum(movs.filter(m => m.tipo === 'suprimento'), m => m.valor);
  const din = st.pag.dinheiro?.valor || 0;
  const esperado = r2((cx.fundo || 0) + din + sup - sang);
  return { peds, st, movs, sang, sup, din, esperado };
}
function despStatus(d) {
  if (d.pago) return 'pago';
  return d.vencimento && d.vencimento < todayStr() ? 'vencido' : 'apagar';
}
const DESP_STATUS_TXT = { pago: 'Pago', apagar: 'A pagar', vencido: 'Vencido' };

// ---------- Gráficos ----------
function vbars(data, fmt = money) {
  if (!data.length || data.every(d => !d.value)) return '<div class="empty">Sem dados no período.</div>';
  const max = Math.max(...data.map(d => d.value)) || 1;
  const skip = data.length > 16;
  return `<div class="vbars">${data.map(d => `<div class="col"><div class="bar" style="height:${Math.max(0.5, d.value / max * 100).toFixed(1)}%"></div><div class="tip">${esc(d.tip || d.label)}: ${fmt(d.value)}</div></div>`).join('')}</div>
  <div class="vlabels">${data.map((d, i) => `<span>${skip && i % 2 ? '' : esc(d.label)}</span>`).join('')}</div>`;
}
function hbars(data, fmt = money) {
  if (!data.length) return '<div class="empty">Sem dados no período.</div>';
  const max = Math.max(...data.map(d => d.value)) || 1;
  return `<div class="hbars">${data.map(d => `<div class="hbar" title="${esc(d.label)}: ${esc(fmt(d.value))}${d.sub ? ' · ' + esc(d.sub) : ''}"><span class="name">${esc(d.label)}</span><div class="track"><div class="fill" style="width:${(d.value / max * 100).toFixed(1)}%"></div></div><span class="val">${fmt(d.value)}${d.sub ? `<small>${esc(d.sub)}</small>` : ''}</span></div>`).join('')}</div>`;
}
function hourOrder() { const v = S.settings.virada || 0; return Array.from({ length: 24 }, (_, i) => (i + v) % 24); }
function hourSeries(arr) {
  const order = hourOrder();
  const idx = order.map((h, i) => arr[h] ? i : -1).filter(i => i >= 0);
  if (!idx.length) return [];
  return order.slice(idx[0], idx[idx.length - 1] + 1).map(h => ({ label: `${pad(h)}h`, value: arr[h], tip: `${pad(h)}:00–${pad(h)}:59` }));
}

// ---------- UI base ----------
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, 2600);
}
function openModal(title, body, footer = '', cls = '') {
  const m = $('#modal');
  m.innerHTML = `<div class="box ${cls}"><div class="mh"><h2>${title}</h2><button class="close" data-act="closeModal" aria-label="Fechar">×</button></div><div class="mb">${body}</div>${footer ? `<div class="mf">${footer}</div>` : ''}</div>`;
  m.hidden = false; m.scrollTop = 0;
  const first = m.querySelector('input:not([type=checkbox]):not([type=file]),select,textarea');
  if (first && window.innerWidth > 760) setTimeout(() => first.focus(), 30);
}
let ASK = null;
function closeModal() {
  $('#modal').hidden = true; $('#modal').innerHTML = ''; OM = null;
  if (ASK) { const r = ASK; ASK = null; r(null); }
}
// Pergunta com campo de texto (substitui o prompt do navegador, que não existe no app instalado)
function askText(title, msg, { placeholder = '', okLabel = 'Confirmar', danger = false } = {}) {
  return new Promise(res => {
    openModal(esc(title), `<p style="margin-top:0;white-space:pre-line">${esc(msg)}</p><input type="text" id="ask-in" placeholder="${esc(placeholder)}">`,
      `<button class="btn" data-act="closeModal">Voltar</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-act="askOk">${esc(okLabel)}</button>`);
    ASK = res;
  });
}
const val = id => { const el = document.getElementById(id); return el ? el.value : ''; };
const chk = id => { const el = document.getElementById(id); return !!(el && el.checked); };
// App Android (Capacitor): arquivos são salvos e compartilhados pelo sistema
const NATIVE = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
const blobToBase64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
async function saveFile(blob, name) {
  if (NATIVE) {
    try {
      const { Filesystem, Share } = window.Capacitor.Plugins;
      const w = await Filesystem.writeFile({ path: name, data: await blobToBase64(blob), directory: 'CACHE' });
      await Share.share({ title: name, url: w.uri, dialogTitle: 'Salvar ou enviar o arquivo' });
    } catch (e) { if (!/cancel/i.test(e?.message || '')) alert('Não foi possível salvar o arquivo: ' + (e?.message || e)); }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
window.saveFile = saveFile;
const download = saveFile;
function readPhoto(file) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 640, s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = rej; img.src = url;
  });
}
const photoStyle = p => p.foto ? `style="background-image:url('${p.foto}')"` : '';
const photoInner = p => p.foto ? '' : (p.grupo === 'Doces' ? '🍫' : (CAT_ICON[p.categoria] || '🍽'));

// ---------- Roteamento ----------
const VIEWS = { pedidos: vPedidos, caixa: vCaixa, painel: vPainel, mais: vMais, cardapio: vCardapio, despesas: vDespesas, clientes: vClientes, ajustes: vAjustes };
const SUB_MAIS = ['cardapio', 'despesas', 'clientes', 'ajustes'];
function vMais() {
  const item = (v, ic, t, d) => `<a class="mais-item" data-act="goto" data-v="${v}"><span class="ic">${ic}</span><div><b>${t}</b><div class="small muted">${d}</div></div><span class="chev">›</span></a>`;
  return `<div class="page-head"><h1>Mais</h1></div><div class="mais-list">
    ${item('cardapio', '🍕', 'Cardápio', 'Sabores, preços, bordas e bebidas')}
    ${item('despesas', '📦', 'Contas e fornecedores', 'Contas do mês, boletos e fornecedores')}
    ${item('clientes', '👥', 'Clientes', 'Telefones e endereços salvos')}
    ${item('ajustes', '⚙', 'Ajustes e backup', 'Nome, taxas, backup e instalar em outro aparelho')}
  </div>`;
}
const viewHtml = v => (SUB_MAIS.includes(v) ? `<a class="back" data-act="goto" data-v="mais">‹ Mais</a>` : '') + VIEWS[v]();
const curView = () => (location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'pedidos');
function go(v) { if (location.hash.slice(1) === v) render(); else location.hash = v; }
function render() {
  const v = curView();
  const navV = SUB_MAIS.includes(v) ? 'mais' : v;
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === navV));
  $('#brandName').textContent = S.settings.nome;
  document.title = `${S.settings.nome} · Caixa`;
  const cx = caixaAberto(), b = $('#caixaBadge');
  b.textContent = cx ? `Caixa aberto · ${fmtTime(cx.abertura)}` : 'Caixa fechado';
  b.classList.toggle('open', !!cx);
  $('#main').innerHTML = viewHtml(v);
  window.scrollTo(0, 0);
}
function rerender() { const y = window.scrollY; $('#main').innerHTML = viewHtml(curView()); window.scrollTo(0, y); }

/* =========================================================================
   PAINEL
   ========================================================================= */
function periodRange() {
  const v = (S.settings.virada || 0) * 3600000;
  const dayStart = s => new Date(s + 'T00:00').getTime() + v;
  const hoje = bizDay(Date.now());
  switch (UI.periodo) {
    case 'caixa': {
      const cx = ultimoCaixa();
      if (!cx) return { a: dayStart(hoje), b: dayStart(addDays(hoje, 1)), cx: null, label: 'Nenhum caixa ainda' };
      return { a: cx.abertura, b: cx.fechamento || Date.now(), cx, label: `Caixa nº ${cx.numero} · ${fmtDT(cx.abertura)}${cx.fechamento ? ' a ' + fmtTime(cx.fechamento) : ' (aberto)'}` };
    }
    case 'hoje': return { a: dayStart(hoje), b: dayStart(addDays(hoje, 1)), label: `Hoje, ${fmtD(hoje)}` };
    case '7d': return { a: dayStart(addDays(hoje, -6)), b: dayStart(addDays(hoje, 1)), label: `${fmtD(addDays(hoje, -6))} a ${fmtD(hoje)}` };
    case '30d': return { a: dayStart(addDays(hoje, -29)), b: dayStart(addDays(hoje, 1)), label: `${fmtD(addDays(hoje, -29))} a ${fmtD(hoje)}` };
    case 'mes': { const m = hoje.slice(0, 7); const ini = m + '-01'; const d = new Date(ini + 'T12:00'); d.setMonth(d.getMonth() + 1); return { a: dayStart(ini), b: dayStart(dstr(d)), label: monthLabel(m) }; }
    case 'custom': return { a: dayStart(UI.de), b: dayStart(addDays(UI.ate, 1)), label: `${fmtD(UI.de)} a ${fmtD(UI.ate)}` };
  }
}
function dadosPeriodo() {
  const r = periodRange();
  const peds = r.cx ? S.pedidos.filter(p => p.caixaId === r.cx.id) : (UI.periodo === 'caixa' ? [] : S.pedidos.filter(p => p.ts >= r.a && p.ts < r.b));
  const d1 = bizDay(r.a), d2 = bizDay(Math.max(r.a, r.b - 1));
  const desp = S.despesas.filter(d => d.data >= d1 && d.data <= d2);
  return { r, peds, desp, d1, d2, st: calc(peds), totDesp: sum(desp, d => d.valor) };
}
const fmtMin = m => { m = Math.max(0, Math.round(m)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${pad(m % 60)}`; };
const tsStatus = (p, s) => { const h = (p.historico || []).filter(x => x.status === s); return h.length ? h[h.length - 1].ts : null; };
const LIMITE_ATRASO = 45;   // minutos sem sair = atrasado
const LIMITE_ENTREGA = 60;  // minutos do pedido até a entrega
const footTaxa = st => st.taxas ? ` · vendido ${money(st.fat)} − taxa ${money(st.taxas)}` : '';
function vPainel() {
  const { r, peds, desp, st, totDesp } = dadosPeriodo();
  const sobrou = r2(st.liq - totDesp);
  const per = (k, t) => `<button class="${UI.periodo === k ? 'on' : ''}" data-act="periodo" data-p="${k}">${t}</button>`;
  const head = `
  <div class="page-head">
    <h1>Resultado</h1>
    <button class="btn" data-act="pdfPeriodo">⬇ Relatório em PDF</button>
    <div class="sub">${esc(r.label)}</div>
  </div>
  <div class="filters"><div class="tabs">${per('caixa', 'Caixa atual')}${per('hoje', 'Hoje')}${per('7d', '7 dias')}${per('30d', '30 dias')}${per('mes', 'Este mês')}</div></div>`;
  const kpis = `
  <div class="grid g4 kpis">
    <div class="card kpi"><div class="label">⬆ Entrou</div><div class="value pos">${money(st.liq)}</div><div class="foot">${st.pedidos} pedido(s)${footTaxa(st)}</div></div>
    <div class="card kpi"><div class="label">⬇ Saiu</div><div class="value neg">${money(totDesp)}</div><div class="foot">${desp.length} gasto(s)</div></div>
    <div class="card kpi accent"><div class="label">= Sobrou</div><div class="value">${money(sobrou)}</div><div class="foot">entrou − saiu</div></div>
    <div class="card kpi"><div class="label">Ticket médio</div><div class="value">${money(st.ticket)}</div><div class="foot">${num(st.pizzas)} pizza(s)</div></div>
  </div>`;
  if (!peds.length && !desp.length) return head + kpis + `<div class="card empty mt">Nenhum pedido neste período ainda.</div>`;

  // O que está dando certo
  const top = Object.entries(st.sabores).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ label: k, value: v }));
  const beb = Object.entries(st.produtos).sort((a, b) => b[1].qtd - a[1].qtd)[0];
  const cmb = Object.entries(st.combos).sort((a, b) => b[1].qtd - a[1].qtd)[0];
  const picoH = st.horaQtd.reduce((m, v, h) => v > st.horaQtd[m] ? h : m, 0);
  const pagTop = Object.entries(st.pag).sort((a, b) => b[1].qtd - a[1].qtd)[0];
  const linhas = [
    st.horaQtd[picoH] ? `🕖 Horário mais forte: <b>${pad(picoH)}h às ${pad((picoH + 1) % 24)}h</b> (${st.horaQtd[picoH]} pedido(s))` : '',
    cmb ? `🎁 Combo mais vendido: <b>${esc(cmb[0])}</b> (${qtyFmt(cmb[1].qtd)})` : '',
    beb ? `🥤 Mais vendido fora as pizzas: <b>${esc(beb[0])}</b> (${qtyFmt(beb[1].qtd)})` : '',
    pagTop ? `💳 Pagamento mais usado: <b>${PAG[pagTop[0]]}</b> (${pagTop[1].qtd}×)` : '',
  ].filter(Boolean);

  // O que precisa de atenção
  const validos = peds.filter(p => p.status !== 'cancelado');
  const tSaida = validos.map(p => { const t = tsStatus(p, 'saiu'); return t ? (t - p.ts) / 60000 : null; }).filter(x => x != null);
  const tEnt = validos.map(p => { const t = tsStatus(p, 'entregue'); return t ? (t - p.ts) / 60000 : null; }).filter(x => x != null);
  const media = a => a.length ? sum(a) / a.length : 0;
  const demorados = tEnt.filter(m => m > LIMITE_ENTREGA).length;
  const canc = peds.filter(p => p.status === 'cancelado');
  const motivos = {};
  canc.forEach(p => { const m = (p.motivoCancel || '').trim() || 'sem motivo'; motivos[m] = (motivos[m] || 0) + 1; });
  const parados = S.produtos.filter(p => p.categoria === 'pizza' && p.ativo && !st.sabores[p.nome]);
  const alertas = [];
  if (canc.length) alertas.push(`<div class="alert bad">✕ <b>${canc.length} pedido(s) cancelado(s)</b> · ${money(st.valorCancelado)} perdidos<div class="small" style="width:100%">Motivos: ${Object.entries(motivos).map(([m, n]) => `${esc(m)} (${n})`).join(', ')}</div></div>`);
  if (tSaida.length) alertas.push(`<div class="alert ${media(tSaida) > LIMITE_ATRASO ? 'warn' : 'info'}">⏱ O pedido leva em média <b>${fmtMin(media(tSaida))}</b> para sair${tEnt.length ? ` e <b>${fmtMin(media(tEnt))}</b> até chegar no cliente` : ''}.</div>`);
  if (demorados) alertas.push(`<div class="alert warn">🛵 <b>${demorados} entrega(s)</b> passaram de ${LIMITE_ENTREGA} min.</div>`);
  if (validos.length >= 15 && parados.length) alertas.push(`<div class="alert info">🍕 <b>${parados.length} sabor(es) não venderam</b> neste período: <span class="small">${parados.slice(0, 12).map(p => esc(p.nome)).join(', ')}${parados.length > 12 ? '…' : ''}</span></div>`);
  if (st.taxas) alertas.push(`<div class="alert info">💳 A maquininha ficou com <b>${money(st.taxas)}</b> das vendas.</div>`);
  if (sobrou < 0) alertas.push(`<div class="alert bad">⬇ Saiu mais dinheiro do que entrou: <b>${money(-sobrou)}</b> a menos.</div>`);
  if (!alertas.length) alertas.push(`<div class="alert good">👍 Nada fora do normal neste período.</div>`);

  const despCat = {};
  desp.forEach(d => despCat[d.categoria] = (despCat[d.categoria] || 0) + d.valor);
  const despData = Object.entries(despCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: DESP_CATS[k] || k, value: v }));

  return head + kpis + `
  <div class="grid g2 mt">
    <div class="card good-top"><h3>✅ O que está dando certo</h3>
      <div class="small muted" style="margin-bottom:8px">Sabores campeões</div>
      ${top.length ? hbars(top, v => qtyFmt(v)) : '<div class="empty">Nenhuma pizza vendida ainda.</div>'}
      ${linhas.length ? `<div class="facts mt">${linhas.map(l => `<div>${l}</div>`).join('')}</div>` : ''}
    </div>
    <div class="card warn-top"><h3>⚠ O que precisa de atenção</h3><div class="stack">${alertas.join('')}</div></div>
    <div class="card"><h3>Pedidos por horário</h3>${vbars(hourSeries(st.horaQtd), v => `${v} pedido(s)`)}</div>
    <div class="card"><h3>Para onde foi o dinheiro</h3>${despData.length ? hbars(despData) : '<div class="empty">Nenhuma saída registrada.</div>'}</div>
  </div>`;
}

/* =========================================================================
   PEDIDOS
   ========================================================================= */
function orderCard(p) {
  const c = p.cliente, id = p.id;
  const b = (s, txt, cls = 'btn sm ghost', title = '') => `<button class="${cls}" data-act="status" data-id="${id}" data-s="${s}"${title ? ` title="${title}"` : ''}>${txt}</button>`;
  let tempo = '', next = '', back = '';
  if (p.status === 'preparo') {
    const m = (Date.now() - p.ts) / 60000;
    tempo = `<span class="tempo ${m >= LIMITE_ATRASO ? 'late' : ''}">⏱ ${fmtMin(m)}</span>`;
    next = b('saiu', '🛵 Saiu para entrega', 'btn primary go');
  } else if (p.status === 'saiu') {
    tempo = `<span class="tempo">🛵 há ${fmtMin((Date.now() - (tsStatus(p, 'saiu') || p.ts)) / 60000)}</span>`;
    next = b('entregue', '✔ Entregue', 'btn good go');
    back = b('preparo', '↩', 'btn sm ghost', 'Voltar para "ainda não saiu"');
  } else if (p.status === 'entregue') {
    const t = tsStatus(p, 'entregue');
    tempo = t ? `<span class="tempo">em ${fmtMin((t - p.ts) / 60000)}</span>` : '';
    back = b('saiu', '↩ Desfazer');
  }
  return `<div class="order ${p.status}">
    <div class="top"><span class="num">#${p.numero}</span><span class="muted small">${fmtTime(p.ts)}</span>${tempo}</div>
    ${c.nome || c.endereco || c.telefone ? `<div class="who"><b>${esc(c.nome || c.telefone || 'Cliente')}</b>${c.bairro ? ` · ${esc(c.bairro)}` : ''}${c.endereco ? `<br><span class="muted small">📍 ${esc(c.endereco)}${c.ref ? ' · ' + esc(c.ref) : ''}</span>` : ''}</div>` : ''}
    <ul>${p.itens.map(it => `<li>${it.qtd}× ${esc(itemNome(it))}${it.obs ? ` <i class="muted">(${esc(it.obs)})</i>` : ''}${comboHtml(it)}</li>`).join('')}</ul>
    ${p.obs ? `<div class="small muted">Obs.: ${esc(p.obs)}</div>` : ''}
    <div class="bottom"><span class="small">${esc(pagTexto(p))}${p.troco ? ` · <b>troco ${money(p.troco)}</b>` : ''}</span><span class="total">${money(p.total)}</span></div>
    ${taxaPedido(p) ? `<div class="taxa-ped small"><span class="muted">Taxa da maquininha − ${money(taxaPedido(p))}</span><b>Recebe ${money(p.total - taxaPedido(p))}</b></div>` : ''}
    ${p.status === 'cancelado' ? `<div class="small muted">Motivo: ${esc(p.motivoCancel || '—')}</div>` : ''}
    <div class="actions">${next}<span class="sp"></span>${back}
      <button class="btn sm ghost" data-act="comanda" data-id="${id}" title="Imprimir / enviar comanda">🖨</button>
      ${p.status === 'cancelado'
        ? `<button class="btn sm ghost" data-act="reativar" data-id="${id}">Reativar</button>`
        : `<button class="btn sm ghost" data-act="editPedido" data-id="${id}" title="Editar">✎</button><button class="btn sm ghost danger" data-act="cancelPedido" data-id="${id}" title="Cancelar pedido">✕</button>`}
    </div>
  </div>`;
}
function cardAbrirCaixa() {
  const ult = [...S.caixas].filter(c => c.status === 'fechado').sort((a, b) => b.abertura - a.abertura)[0];
  return `<div class="card open-box">
    <h3>💵 Abrir o caixa do dia</h3>
    <p class="muted small" style="margin-top:0">Quanto dinheiro tem na gaveta para troco? Depois é só lançar os pedidos.</p>
    <label class="f">Dinheiro de troco na gaveta (R$)<input type="text" inputmode="decimal" id="cx-fundo" placeholder="0,00" value="${ult?.contadoProximo ? mIn(ult.contadoProximo) : ''}"></label>
    <button class="btn primary lg mt" style="width:100%;justify-content:center" data-act="abrirCaixa">Abrir caixa</button>
  </div>`;
}
function vPedidos() {
  const cx = caixaAberto();
  if (!cx) return `<div class="page-head"><h1>Pedidos</h1><div class="sub">O caixa está fechado.</div></div>${cardAbrirCaixa()}`;
  const peds = S.pedidos.filter(p => p.caixaId === cx.id);
  const by = s => peds.filter(p => p.status === s);
  const prep = by('preparo').sort((a, b) => a.ts - b.ts);
  const saiu = by('saiu').sort((a, b) => (tsStatus(a, 'saiu') || a.ts) - (tsStatus(b, 'saiu') || b.ts));
  const ent = by('entregue').sort((a, b) => b.ts - a.ts);
  const canc = by('cancelado').sort((a, b) => b.ts - a.ts);
  const vendido = sum(peds.filter(p => p.status !== 'cancelado'), p => p.total);
  const lane = (cls, titulo, list, vazio) => `<section class="lane ${cls}"><h2>${titulo} <span class="count">${list.length}</span></h2>${list.length ? list.map(orderCard).join('') : `<div class="empty">${vazio}</div>`}</section>`;
  const fold = (titulo, list) => list.length ? `<details class="fold mt"><summary>${titulo} <span class="count">${list.length}</span></summary><div class="order-list mt">${list.map(orderCard).join('')}</div></details>` : '';
  return `
  <div class="page-head">
    <h1>Pedidos</h1>
    <button class="btn primary lg" data-act="novoPedido">+ Novo pedido</button>
    <div class="sub">Caixa aberto às ${fmtTime(cx.abertura)} · ${peds.length - canc.length} pedido(s) · <b>${money(vendido)}</b> vendidos</div>
  </div>
  <div class="lanes">
    ${lane('preparo', '🔥 Ainda não saíram', prep, 'Nenhum pedido esperando.')}
    ${lane('saiu', '🛵 Saíram para entrega', saiu, 'Nenhuma entrega na rua.')}
  </div>
  ${fold('✔ Entregues', ent)}
  ${fold('✕ Cancelados', canc)}`;
}

// ----- Modal de pedido -----
let OM = null;
function sizesDisponiveis() {
  const s = SIZES.filter(k => S.produtos.some(p => p.categoria === 'pizza' && p.ativo && +p.precos?.[k]));
  return s.length ? s : SIZES;
}
function abrirPedido(edit) {
  const cx = caixaAberto();
  if (!cx) { toast('Abra o caixa primeiro'); go('caixa'); return; }
  const sizes = sizesDisponiveis();
  OM = edit ? JSON.parse(JSON.stringify(edit)) : {
    id: null, cliente: { nome: '', telefone: '', endereco: '', bairro: '', ref: '' }, itens: [],
    taxaEntrega: S.settings.taxaEntrega, desconto: 0, pagamentos: [{ forma: 'pix', valor: 0 }], trocoPara: 0, obs: ''
  };
  Object.assign(OM, { _tab: 'pizza', _size: sizes.includes('G') ? 'G' : sizes[sizes.length - 1], _sabores: [], _borda: null, _obs: '', _qtd: 1, _q: '', _combo: null });
  const c = OM.cliente;
  const body = `
  <div class="grid om-grid">
    <div id="om-left"></div>
    <div>
      <div class="card" style="box-shadow:none">
        <h3>Cliente</h3>
        <div class="form-grid">
          <label class="f">Telefone<input type="tel" id="c-tel" list="dl-tel" value="${esc(c.telefone)}" placeholder="(00) 00000-0000" data-chg="clienteTel"></label>
          <label class="f">Nome<input type="text" id="c-nome" list="dl-nome" value="${esc(c.nome)}" data-chg="clienteNome"></label>
          <label class="f full">Endereço<input type="text" id="c-end" value="${esc(c.endereco)}" placeholder="Rua, número, complemento"></label>
          <label class="f">Bairro<input type="text" id="c-bairro" value="${esc(c.bairro)}"></label>
          <label class="f">Referência<input type="text" id="c-ref" value="${esc(c.ref)}"></label>
        </div>
        <datalist id="dl-tel">${S.clientes.filter(x => x.telefone).map(x => `<option value="${esc(x.telefone)}">${esc(x.nome)}</option>`).join('')}</datalist>
        <datalist id="dl-nome">${S.clientes.filter(x => x.nome).map(x => `<option value="${esc(x.nome)}">${esc(x.telefone)}</option>`).join('')}</datalist>
      </div>
      <div class="cart mt">
        <h3 style="margin:0 0 6px">Itens do pedido</h3>
        <div id="om-cart"></div>
        <div class="form-grid mt">
          <label class="f">Taxa de entrega (R$)<input type="text" inputmode="decimal" id="o-entrega" value="${mIn(OM.taxaEntrega)}" data-inp="omSum"></label>
          <label class="f">Desconto (R$)<input type="text" inputmode="decimal" id="o-desc" value="${mIn(OM.desconto) === '0,00' ? '' : mIn(OM.desconto)}" data-inp="omSum"></label>
        </div>
        <h3 style="margin:16px 0 8px">Pagamento</h3>
        <div id="om-pag"></div>
        <div id="om-troco"></div>
        <label class="f mt">Observação do pedido<input type="text" id="o-obs" value="${esc(OM.obs)}" placeholder="Ex.: sem cebola, troco, interfone…"></label>
        <div id="om-sum" class="mt"></div>
      </div>
    </div>
  </div>`;
  const footer = `<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary lg" data-act="salvarPedido">${edit ? 'Salvar alterações' : 'Lançar pedido'}</button>`;
  openModal(edit ? `Editar pedido #${edit.numero}` : 'Novo pedido', body, footer, 'wide');
  renderOMLeft(); renderOMCart(); renderOMPag(); renderOMSum();
}
// Lista de sabores para tocar (usada na pizza avulsa e no combo)
function gradeSabores(size, sel, act, comPreco) {
  const q = norm(OM._q);
  const pizzas = S.produtos.filter(p => p.categoria === 'pizza' && p.ativo && +p.precos?.[size] && (!q || norm(p.codigo) === q || norm(p.nome).includes(q) || norm(p.descricao).includes(q)));
  const grupos = [...new Set(pizzas.map(p => p.grupo || 'Pizzas'))].sort((a, b) => b.localeCompare(a));
  const pick = p => `<button class="pick ${sel.includes(p.id) ? 'on' : ''}" data-act="${act}" data-id="${p.id}"><div class="ph" ${photoStyle(p)}>${photoInner(p)}</div><div class="t">${esc(rotulo(p))}</div>${comPreco ? `<div class="p">${money(p.precos[size])}</div>` : ''}</button>`;
  return `<input type="search" id="om-q" placeholder="Buscar pelo número ou nome (ex.: 9, D1, frango)" value="${esc(OM._q)}" data-inp="omQ" style="margin-bottom:8px">
      ${sel.length ? `<div class="small" style="margin-bottom:6px">Escolhido: <b>${sel.map(id => esc(prod(id)?.nome)).join(' + ')}</b></div>` : ''}
      ${pizzas.length ? `<div class="pick-grid">${grupos.map(g => (grupos.length > 1 ? `<div class="pick-group">${esc(g)}</div>` : '') + pizzas.filter(p => (p.grupo || 'Pizzas') === g).map(pick).join('')).join('')}</div>` : '<div class="empty">Nenhum sabor encontrado.</div>'}`;
}
const bordaPreco = (b, size) => +b?.precos?.[size] || +b?.preco || 0;
function bordasHtml(size, sel, act) {
  const bordas = S.produtos.filter(p => p.categoria === 'borda' && p.ativo && bordaPreco(p, size));
  return `<div class="seg"><button class="${!sel ? 'on' : ''}" data-act="${act}" data-id="">Sem borda</button>${bordas.map(b => `<button class="${sel === b.id ? 'on' : ''}" data-act="${act}" data-id="${b.id}">${esc(b.nome)} +${money(bordaPreco(b, size))}</button>`).join('')}</div>`;
}
// Aba Combos: primeiro escolhe o combo, depois o sabor de cada pizza
function comboHtmlMontar() {
  const c = OM._combo;
  if (!c) {
    const items = S.produtos.filter(p => p.categoria === 'combo' && p.ativo);
    return `<div class="small muted" style="margin-bottom:8px">Toque no combo para escolher os sabores</div>
      <div class="pick-grid combos">${items.map(p => `<button class="pick" data-act="omCombo" data-id="${p.id}"><div class="ph" ${photoStyle(p)}>${photoInner(p)}</div><div class="t">${esc(p.nome)}<div class="small muted">${esc(comboTem(p))}</div></div><div class="p"><b>${money(p.preco)}</b></div></button>`).join('')}</div>`;
  }
  const p = prod(c.id), z = c.pizzas[c.at], max = S.settings.maxSabores, bebs = comboBebidas(p);
  const falta = c.pizzas.findIndex(x => !x.sabores.length);
  const prox = z.sabores.length && falta >= 0;
  return `<div class="combo-top"><div><b>${esc(p.nome)}</b> · ${money(p.preco)}<div class="small muted">${esc(comboTem(p))}</div></div><button class="btn sm" data-act="omComboSair">Trocar combo</button></div>
    <div class="seg combo-slots">${c.pizzas.map((x, i) => `<button class="${i === c.at ? 'on' : ''}" data-act="omComboAt" data-i="${i}">${x.sabores.length ? '✔' : '○'} Pizza ${i + 1} · ${esc(tamNome(x.size))}<div class="small muted">${x.sabores.length ? x.sabores.map(id => esc(prod(id)?.nome)).join(' + ') : 'escolha o sabor'}</div></button>`).join('')}</div>
    <div class="small muted" style="margin:14px 0 6px">Sabor da pizza ${c.at + 1}${max > 1 ? ` (até ${max})` : ''} · <b>${z.sabores.length}/${max}</b></div>
    ${gradeSabores(z.size, z.sabores, 'omComboSabor', false)}
    <div class="small muted" style="margin:14px 0 6px">Borda da pizza ${c.at + 1} (cobrada à parte)</div>
    ${bordasHtml(z.size, z.borda, 'omComboBorda')}
    ${bebs.length > 1 ? `<div class="small muted" style="margin:14px 0 6px">Refrigerante</div><div class="seg">${bebs.map(b => `<button class="${c.beb === b.id ? 'on' : ''}" data-act="omComboBeb" data-id="${b.id}">${esc(b.nome)}</button>`).join('')}</div>` : ''}
    <label class="f mt">Observação do combo<input type="text" value="${esc(c.obs)}" placeholder="Ex.: calabresa sem cebola" data-inp="omCObs"></label>
    ${prox ? `<button class="btn primary lg mt" style="width:100%;justify-content:center" data-act="omComboAt" data-i="${falta}">Escolher o sabor da pizza ${falta + 1} →</button>`
      : `<button class="btn primary lg mt" style="width:100%;justify-content:center" data-act="omAddCombo" ${falta >= 0 ? 'disabled' : ''}>${falta >= 0 ? `Escolha o sabor da pizza ${c.at + 1}` : '+ Adicionar e escolher outro item'}</button>`}`;
}
// Combo que está sendo montado: já entra na soma, igual à pizza
function comboMontado() {
  const c = OM && OM._combo, p = c && prod(c.id);
  if (!p) return null;
  const beb = c.beb ? prod(c.beb) : null;
  const unit = r2((+p.preco || 0) + sum(c.pizzas, z => z.borda ? bordaPreco(prod(z.borda), z.size) : 0));
  const custo = +p.custo ? +p.custo + sum(c.pizzas, z => precoPizza(z.size, [], z.borda).custo) : sum(c.pizzas, z => precoPizza(z.size, z.sabores, z.borda).custo) + (+beb?.custo || 0);
  return { id: uid(), tipo: 'combo', produtoId: p.id, nome: comboNome(p),
    pizzas: c.pizzas.map(z => ({ tamanho: z.size, sabores: z.sabores.map(id => ({ id, nome: prod(id).nome })), borda: z.borda ? { id: z.borda, nome: prod(z.borda).nome } : null })),
    bebida: beb ? beb.nome : (p.combo.bebida || ''), obs: c.obs.trim(), qtd: 1, unit, custo: r2(custo) };
}
const comboFalta = () => OM._combo ? OM._combo.pizzas.findIndex(z => !z.sabores.length) : -1;
function renderOMLeft() {
  if (!OM) return;
  const rolagem = $('#om-left .pick-grid')?.scrollTop || 0;
  const cats = ['pizza', 'combo', 'bebida', 'adicional', 'outro'].filter(k => k === 'pizza' || S.produtos.some(p => p.categoria === k && p.ativo));
  const tabs = `<div class="tabs" style="margin-bottom:14px">${cats.map(k => `<button class="${OM._tab === k ? 'on' : ''}" data-act="omTab" data-t="${k}">${CAT_ICON[k]} ${CATS[k]}</button>`).join('')}</div>`;
  let html;
  if (OM._tab === 'pizza') {
    const size = OM._size, max = S.settings.maxSabores;
    html = `
      <div class="small muted" style="margin-bottom:6px">Tamanho</div>
      <div class="seg">${sizesDisponiveis().map(k => `<button class="${size === k ? 'on' : ''}" data-act="omSize" data-s="${k}">${esc(tamNome(k))}</button>`).join('')}</div>
      <div class="small muted" style="margin:14px 0 6px">Sabores ${max > 1 ? `(até ${max} — meio a meio, preço pela ${S.settings.regraMeio === 'media' ? 'média' : 'mais cara'})` : ''} · <b>${OM._sabores.length}/${max}</b></div>
      ${gradeSabores(size, OM._sabores, 'omSabor', true)}
      <div class="small muted" style="margin:14px 0 6px">Borda</div>
      ${bordasHtml(size, OM._borda, 'omBorda')}
      <div class="form-grid mt" style="grid-template-columns: 1fr auto">
        <label class="f">Observação da pizza<input type="text" id="om-pobs" value="${esc(OM._obs)}" placeholder="Ex.: sem cebola" data-inp="omPObs"></label>
        <label class="f">Qtd.<span class="qty" style="height:42px"><button data-act="omQtd" data-d="-1">−</button><b>${OM._qtd}</b><button data-act="omQtd" data-d="1">+</button></span></label>
      </div>
      <button class="btn primary lg mt" style="width:100%;justify-content:center" data-act="omAddPizza" ${OM._sabores.length ? '' : 'disabled'}>
        ${OM._sabores.length ? `+ Adicionar e escolher outra pizza` : 'Escolha o(s) sabor(es)'}
      </button>`;
  } else if (OM._tab === 'combo') {
    html = comboHtmlMontar();
  } else {
    const items = S.produtos.filter(p => p.categoria === OM._tab && p.ativo);
    html = `<div class="small muted" style="margin-bottom:8px">Toque para adicionar ao pedido</div>
      <div class="pick-grid" style="max-height:none">${items.map(p => `<button class="pick" data-act="omAddProd" data-id="${p.id}"><div class="ph" ${photoStyle(p)}>${photoInner(p)}</div><div class="t">${esc(p.nome)}</div><div class="p">${money(p.preco)}</div></button>`).join('')}</div>`;
  }
  $('#om-left').innerHTML = tabs + html;
  const grade = $('#om-left .pick-grid'); if (grade) grade.scrollTop = rolagem;
  renderOMCart(); renderOMSum();
}
// Pizza que está sendo montada (sabor escolhido, sem apertar "Adicionar"): já entra na soma e no pedido
function pizzaMontada() {
  if (!OM || !OM._sabores.length) return null;
  const { preco, custo } = precoPizza(OM._size, OM._sabores, OM._borda);
  const b = OM._borda ? prod(OM._borda) : null;
  return { id: uid(), tipo: 'pizza', tamanho: OM._size, sabores: OM._sabores.map(id => ({ id, nome: prod(id).nome })), borda: b ? { id: b.id, nome: b.nome } : null, obs: (OM._obs || '').trim(), qtd: OM._qtd, unit: preco, custo };
}
function omTotals() {
  const pm = pizzaMontada(), cm = comboMontado();
  const sub = r2(sum(OM.itens, i => i.unit * i.qtd) + (pm ? pm.unit * pm.qtd : 0) + (cm ? cm.unit : 0));
  const entrega = parseMoney(val('o-entrega'));
  const desc = parseMoney(val('o-desc'));
  return { sub, entrega, desc, total: r2(Math.max(0, sub + entrega - desc)) };
}
function renderOMCart() {
  if (!OM) return;
  $('#om-cart').innerHTML = OM.itens.length ? OM.itens.map((it, i) => `
    <div class="cart-item"><div><div>${esc(itemNome(it))}</div>${comboHtml(it)}${it.obs ? `<div class="small muted">${esc(it.obs)}</div>` : ''}
      <span class="qty small"><button data-act="omItemQtd" data-i="${i}" data-d="-1">−</button>${it.qtd}<button data-act="omItemQtd" data-i="${i}" data-d="1">+</button> × ${money(it.unit)}</span></div>
      <div style="text-align:right;white-space:nowrap"><b>${money(it.unit * it.qtd)}</b><br><button class="x" data-act="omItemDel" data-i="${i}" title="Remover">🗑</button></div></div>`).join('')
    : '';
  const pm = pizzaMontada();
  if (pm) $('#om-cart').innerHTML += `<div class="cart-item montando"><div><div>${esc(itemNome(pm))}</div><div class="small muted">escolhida agora · já está na soma</div><span class="small">${pm.qtd} × ${money(pm.unit)}</span></div><div style="text-align:right;white-space:nowrap"><b>${money(pm.unit * pm.qtd)}</b></div></div>`;
  const cm = comboMontado(), falta = comboFalta();
  if (cm) $('#om-cart').innerHTML += `<div class="cart-item montando"><div><div>${esc(cm.nome)}</div>${comboHtml({ ...cm, pizzas: cm.pizzas.filter(z => z.sabores.length) })}<div class="small ${falta >= 0 ? 'neg' : 'muted'}">${falta >= 0 ? `falta o sabor da pizza ${falta + 1}` : 'escolhido agora · já está na soma'}</div></div><div style="text-align:right;white-space:nowrap"><b>${money(cm.unit)}</b><br><button class="x" data-act="omComboSair" title="Remover">🗑</button></div></div>`;
  if (!OM.itens.length && !pm && !cm) $('#om-cart').innerHTML = '<div class="muted small" style="padding:8px 0">Nenhum item ainda. Escolha à esquerda.</div>';
}
function renderOMPag() {
  if (!OM) return;
  const multi = OM.pagamentos.length > 1;
  $('#om-pag').innerHTML = OM.pagamentos.map((p, i) => `
    <div class="pay-row">
      <select data-chg="omPagForma" data-i="${i}">${Object.entries(PAG).map(([k, t]) => `<option value="${k}" ${p.forma === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${multi ? `<input type="text" inputmode="decimal" placeholder="Valor" value="${p.valor ? mIn(p.valor) : ''}" data-inp="omPagVal" data-i="${i}">` : `<span class="small muted">valor total</span>`}
      ${multi ? `<button class="btn sm" data-act="omPagDel" data-i="${i}" title="Remover">×</button>` : '<span></span>'}
    </div>`).join('') + `<button class="btn sm" data-act="omPagAdd">+ Dividir em outra forma</button>`;
  const temDin = OM.pagamentos.some(p => p.forma === 'dinheiro');
  $('#om-troco').innerHTML = temDin ? `<label class="f mt">Troco para (R$)<input type="text" inputmode="decimal" id="o-troco" value="${OM.trocoPara ? mIn(OM.trocoPara) : ''}" placeholder="Ex.: 100,00" data-inp="omSum"></label>` : '';
}
function renderOMSum() {
  if (!OM) return;
  const t = omTotals();
  let extra = '';
  if (OM.pagamentos.length > 1) {
    const pago = r2(sum(OM.pagamentos, p => p.valor));
    const falta = r2(t.total - pago);
    extra = `<div class="sumline"><span class="muted">Soma dos pagamentos</span><span>${money(pago)}</span></div>` +
      (Math.abs(falta) > 0.009 ? `<div class="alert ${falta > 0 ? 'warn' : 'bad'}" style="margin-top:6px">${falta > 0 ? `Faltam ${money(falta)}` : `Passou ${money(-falta)}`} para fechar o total</div>` : '');
  }
  const din = OM.pagamentos.length > 1 ? sum(OM.pagamentos.filter(p => p.forma === 'dinheiro'), p => p.valor) : (OM.pagamentos[0].forma === 'dinheiro' ? t.total : 0);
  const tp = parseMoney(val('o-troco'));
  if (din && tp) extra += tp >= din ? `<div class="alert good" style="margin-top:6px">💵 Levar troco de <b>${money(tp - din)}</b></div>` : `<div class="alert bad" style="margin-top:6px">Troco para menor que o valor em dinheiro</div>`;
  // taxa da maquininha: não muda o que o cliente paga, mostra o que sobra para a pizzaria
  const pags = OM.pagamentos.length > 1 ? OM.pagamentos : [{ ...OM.pagamentos[0], valor: t.total }];
  const comTaxa = pags.map(p => ({ forma: p.forma, valor: p.valor, taxa: +S.settings.taxas[p.forma] || 0 })).filter(p => taxaPag(p) > 0);
  const taxa = r2(sum(comTaxa, taxaPag));
  if (taxa) extra = comTaxa.map(p => `<div class="sumline"><span class="muted">− Taxa da maquininha (${PAG[p.forma]} ${num(p.taxa, 2)}%)</span><span class="neg">− ${money(taxaPag(p))}</span></div>`).join('') +
    `<div class="sumline"><b>Você recebe</b><b class="pos">${money(t.total - taxa)}</b></div>` + extra;
  $('#om-sum').innerHTML = `
    <div class="sumline"><span class="muted">Itens</span><span>${money(t.sub)}</span></div>
    <div class="sumline"><span class="muted">Entrega</span><span>${money(t.entrega)}</span></div>
    ${t.desc ? `<div class="sumline"><span class="muted">Desconto</span><span>− ${money(t.desc)}</span></div>` : ''}
    <div class="sumline big"><span>${taxa ? 'Cliente paga' : 'Total'}</span><span>${money(t.total)}</span></div>${extra}`;
}
async function salvarPedido() {
  const cx = caixaAberto();
  if (!OM || !cx) return;
  const falta = comboFalta();
  if (falta >= 0) { OM._tab = 'combo'; OM._combo.at = falta; renderOMLeft(); return toast(`Falta escolher o sabor da pizza ${falta + 1} do combo`); }
  const cm = comboMontado();
  if (cm) { OM.itens.push(cm); OM._combo = null; }
  const pm = pizzaMontada();
  if (pm) { OM.itens.push(pm); Object.assign(OM, { _sabores: [], _borda: null, _obs: '', _qtd: 1, _q: '' }); }
  if (cm || pm) renderOMLeft();
  if (!OM.itens.length) return toast('Escolha pelo menos um sabor ou item');
  const t = omTotals();
  if (OM.pagamentos.length === 1) OM.pagamentos[0].valor = t.total;
  const pagSum = r2(sum(OM.pagamentos, p => p.valor));
  if (Math.abs(pagSum - t.total) > 0.009) return toast(`Os pagamentos (${money(pagSum)}) não batem com o total (${money(t.total)})`);
  const pagamentos = OM.pagamentos.filter(p => p.valor > 0).map(p => ({ forma: p.forma, valor: r2(p.valor), taxa: +S.settings.taxas[p.forma] || 0 }));
  if (!pagamentos.length) pagamentos.push({ forma: OM.pagamentos[0].forma, valor: 0, taxa: 0 });
  const din = sum(pagamentos.filter(p => p.forma === 'dinheiro'), p => p.valor);
  const trocoPara = din ? parseMoney(val('o-troco')) : 0;
  if (din && trocoPara && trocoPara < din) return toast('O "troco para" é menor que o valor em dinheiro');
  const cliente = { nome: val('c-nome').trim(), telefone: val('c-tel').trim(), endereco: val('c-end').trim(), bairro: val('c-bairro').trim(), ref: val('c-ref').trim() };
  // cadastro automático do cliente
  let cli = null;
  if (cliente.telefone || cliente.nome) {
    cli = S.clientes.find(c => cliente.telefone && c.telefone === cliente.telefone) || S.clientes.find(c => !cliente.telefone && c.nome.toLowerCase() === cliente.nome.toLowerCase());
    if (cli) Object.assign(cli, Object.fromEntries(Object.entries(cliente).filter(([, v]) => v)));
    else { cli = { id: uid(), ...cliente, obs: '' }; S.clientes.push(cli); }
  }
  const dados = {
    cliente, clienteId: cli?.id || null, itens: OM.itens, subtotal: t.sub, taxaEntrega: t.entrega, desconto: t.desc, total: t.total,
    pagamentos, trocoPara, troco: trocoPara ? r2(trocoPara - din) : 0, obs: val('o-obs').trim()
  };
  let p;
  if (OM.id) { p = S.pedidos.find(x => x.id === OM.id); Object.assign(p, dados); }
  else {
    const numero = S.pedidos.filter(x => x.caixaId === cx.id).length + 1;
    p = { id: uid(), numero, caixaId: cx.id, ts: Date.now(), status: 'preparo', historico: [{ status: 'preparo', ts: Date.now() }], ...dados };
    S.pedidos.push(p);
  }
  await save('pedidos', 'clientes');
  const novo = !OM.id;
  closeModal(); render();
  toast(novo ? `Pedido #${p.numero} lançado · ${money(p.total)}` : `Pedido #${p.numero} atualizado`);
}
function comandaTexto(p) {
  const c = p.cliente, L = [];
  L.push(`*${S.settings.nome}*`, `Pedido #${p.numero} · ${fmtDT(p.ts)}`, '');
  if (c.nome) L.push(c.nome); if (c.telefone) L.push(c.telefone);
  if (c.endereco) L.push(`${c.endereco}${c.bairro ? ' - ' + c.bairro : ''}`); if (c.ref) L.push(`Ref: ${c.ref}`);
  L.push('');
  p.itens.forEach(it => { L.push(`${it.qtd}x ${itemNome(it)} — ${money(it.unit * it.qtd)}`); comboLinhas(it).forEach(l => L.push(`   - ${l}`)); if (it.obs) L.push(`   > ${it.obs}`); });
  L.push('', `Entrega: ${money(p.taxaEntrega)}`);
  if (p.desconto) L.push(`Desconto: -${money(p.desconto)}`);
  L.push(`*TOTAL: ${money(p.total)}*`, `Pagamento: ${pagTexto(p)}`);
  if (p.troco) L.push(`Troco para ${money(p.trocoPara)} = levar ${money(p.troco)}`);
  if (p.obs) L.push(`Obs: ${p.obs}`);
  return L.join('\n');
}
function imprimirComanda(p) {
  if (NATIVE) {
    window.Capacitor.Plugins.Share.share({ title: `Pedido #${p.numero}`, text: comandaTexto(p), dialogTitle: 'Enviar ou imprimir a comanda' }).catch(() => {});
    return;
  }
  const w = window.open('', '_blank', 'width=380,height=640');
  if (!w) return toast('Permita pop-ups para imprimir a comanda');
  const c = p.cliente;
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Pedido ${p.numero}</title><style>
    body{font-family:ui-monospace,Consolas,monospace;font-size:13px;width:72mm;margin:0 auto;padding:6px;color:#000}
    h2{text-align:center;margin:2px 0;font-size:16px} .c{text-align:center} hr{border:0;border-top:1px dashed #000;margin:6px 0}
    .row{display:flex;justify-content:space-between;gap:6px} .big{font-size:16px;font-weight:bold} @page{margin:4mm}
  </style></head><body>
    <h2>${esc(S.settings.nome)}</h2><div class="c">Pedido <b>#${p.numero}</b> · ${fmtDT(p.ts)}</div><hr>
    ${c.nome ? `<div><b>${esc(c.nome)}</b></div>` : ''}${c.telefone ? `<div>${esc(c.telefone)}</div>` : ''}
    ${c.endereco ? `<div>${esc(c.endereco)}${c.bairro ? ' - ' + esc(c.bairro) : ''}</div>` : ''}${c.ref ? `<div>Ref: ${esc(c.ref)}</div>` : ''}<hr>
    ${p.itens.map(it => `<div class="row"><span>${it.qtd}x ${esc(itemNome(it))}</span><span>${money(it.unit * it.qtd)}</span></div>${comboLinhas(it).map(l => `<div>&nbsp;- ${esc(l)}</div>`).join('')}${it.obs ? `<div>  &gt; ${esc(it.obs)}</div>` : ''}`).join('')}
    <hr><div class="row"><span>Itens</span><span>${money(p.subtotal)}</span></div>
    <div class="row"><span>Entrega</span><span>${money(p.taxaEntrega)}</span></div>
    ${p.desconto ? `<div class="row"><span>Desconto</span><span>-${money(p.desconto)}</span></div>` : ''}
    <div class="row big"><span>TOTAL</span><span>${money(p.total)}</span></div><hr>
    <div>Pagamento: ${esc(pagTexto(p))}</div>${p.troco ? `<div><b>Troco para ${money(p.trocoPara)} = levar ${money(p.troco)}</b></div>` : ''}
    ${p.obs ? `<hr><div>Obs: ${esc(p.obs)}</div>` : ''}
    <script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
}

/* =========================================================================
   CAIXA
   ========================================================================= */
const SAIDA_CATS = ['fornecedor', 'motoboy', 'embalagens', 'gas', 'funcionarios', 'manutencao', 'outros'];
function saidasCaixa(cx) {
  const movIds = new Set(S.movimentos.filter(m => m.caixaId === cx.id).map(m => m.id));
  const desp = S.despesas.filter(d => d.caixaId === cx.id || (d.movId && movIds.has(d.movId))).sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const retiradas = S.movimentos.filter(m => m.caixaId === cx.id && m.tipo === 'sangria' && !m.despesaId);
  const suprimentos = S.movimentos.filter(m => m.caixaId === cx.id && m.tipo === 'suprimento');
  return { desp, retiradas, suprimentos, tot: sum(desp, d => d.valor) };
}
const linhasTaxa = st => Object.keys(PAG).filter(k => st.pag[k]?.taxa).map(k => `<div class="sumline"><span class="muted">− Taxa da maquininha (${PAG[k]})</span><span class="neg">− ${money(st.pag[k].taxa)}</span></div>`).join('');
function vCaixa() {
  const cx = caixaAberto();
  const hist = [...S.caixas].filter(c => c.status === 'fechado').sort((a, b) => b.abertura - a.abertura).slice(0, 30);
  const histHtml = `
    <div class="card mt"><h3>Caixas anteriores</h3>
    ${hist.length ? `<div class="table-wrap"><table><thead><tr><th>Dia</th><th class="r">Pedidos</th><th class="r">Entrou</th><th class="r">Saiu</th><th class="r">Gaveta</th><th></th></tr></thead><tbody>
    ${hist.map(c => { const r = caixaResumo(c), s = saidasCaixa(c); return `<tr><td>${fmtDT(c.abertura)}</td><td class="r">${r.st.pedidos}</td><td class="r pos">${money(r.st.liq)}</td><td class="r neg">${money(s.tot)}</td>
      <td class="r ${Math.abs(c.diferenca) < 0.01 ? '' : c.diferenca > 0 ? 'pos' : 'neg'}">${Math.abs(c.diferenca) < 0.01 ? 'bateu' : (c.diferenca > 0 ? 'sobrou ' : 'faltou ') + money(Math.abs(c.diferenca))}</td>
      <td class="r"><button class="btn sm" data-act="pdfCaixa" data-id="${c.id}">⬇ PDF</button></td></tr>`; }).join('')}
    </tbody></table></div>` : '<div class="empty">Nenhum caixa fechado ainda.</div>'}</div>`;
  if (!cx) return `<div class="page-head"><h1>Caixa</h1><div class="sub">O caixa está fechado.</div></div>${cardAbrirCaixa()}${histHtml}`;

  const r = caixaResumo(cx), st = r.st, s = saidasCaixa(cx);
  const sobrou = r2(st.liq - s.tot);
  const pend = r.peds.filter(p => p.status === 'preparo' || p.status === 'saiu').length;
  const linhaSaida = d => `<tr><td>${esc(d.descricao)}<div class="small muted">${esc(DESP_CATS[d.categoria] || d.categoria)} · ${esc(FORMAS_DESP[d.formaPagamento] || '')}</div></td>
    <td class="r neg"><b>− ${money(d.valor)}</b><br><button class="btn sm ghost danger" data-act="delSaida" data-id="${d.id}">Excluir</button></td></tr>`;
  const linhaMov = m => `<tr><td>${m.tipo === 'sangria' ? 'Retirada' : 'Colocou troco'}<div class="small muted">${fmtTime(m.ts)}${m.motivo ? ' · ' + esc(m.motivo) : ''} · não conta como gasto</div></td>
    <td class="r"><b>${m.tipo === 'sangria' ? '−' : '+'} ${money(m.valor)}</b><br><button class="btn sm ghost danger" data-act="delMov" data-id="${m.id}">Excluir</button></td></tr>`;
  return `
  <div class="page-head">
    <h1>Caixa</h1>
    <button class="btn primary" data-act="novaSaida">− Registrar saída</button>
    <button class="btn danger solid" data-act="fecharCaixa">Fechar caixa</button>
    <div class="sub">Aberto às ${fmtTime(cx.abertura)} de ${fmtD(bizDay(cx.abertura))}${pend ? ` · <b>${pend} pedido(s) ainda em andamento</b>` : ''}</div>
  </div>
  <div class="grid g3 kpis">
    <div class="card kpi"><div class="label">⬆ Entrou</div><div class="value pos">${money(st.liq)}</div><div class="foot">${st.pedidos} pedido(s)${footTaxa(st)}</div></div>
    <div class="card kpi"><div class="label">⬇ Saiu</div><div class="value neg">${money(s.tot)}</div><div class="foot">${s.desp.length} gasto(s)</div></div>
    <div class="card kpi accent"><div class="label">= Sobrou</div><div class="value">${money(sobrou)}</div><div class="foot">entrou − saiu</div></div>
  </div>
  <div class="grid g2 mt">
    <div class="card"><h3>⬆ O que entrou</h3>
      ${Object.keys(PAG).map(k => { const o = st.pag[k] || { qtd: 0, valor: 0 }; return `<div class="sumline"><span>${PAG[k]} <span class="muted small">${o.qtd ? `· ${o.qtd} pag.` : ''}</span></span><b>${money(o.valor)}</b></div>`; }).join('')}
      ${st.taxas ? `<div class="sumline" style="border-top:1px solid var(--line-2);margin-top:6px;padding-top:10px"><span class="muted">Total vendido</span><span>${money(st.fat)}</span></div>
      ${linhasTaxa(st)}` : ''}
      <div class="sumline big"><span>${st.taxas ? 'Entrou de verdade' : 'Total'}</span><span class="pos">${money(st.liq)}</span></div>
      ${st.cancelados ? `<div class="small muted mt">${st.cancelados} pedido(s) cancelado(s) não entram na conta (${money(st.valorCancelado)}).</div>` : ''}
    </div>
    <div class="card"><h3>⬇ O que saiu <button class="btn sm" style="margin-left:auto" data-act="novaSaida">+ Saída</button></h3>
      ${s.desp.length || s.retiradas.length || s.suprimentos.length ? `<table><tbody>${s.desp.map(linhaSaida).join('')}${[...s.retiradas, ...s.suprimentos].sort((a, b) => a.ts - b.ts).map(linhaMov).join('')}</tbody></table>`
        : '<div class="empty">Nada saiu ainda. Registre aqui compras, motoboy, gás, embalagens…</div>'}
    </div>
  </div>
  <div class="card mt"><h3>💵 Dinheiro na gaveta <button class="btn sm" style="margin-left:auto" data-act="movimento" data-t="suprimento">+ Colocar troco</button></h3>
    <div class="sumline"><span class="muted">Troco da abertura</span><span>${money(cx.fundo)}</span></div>
    <div class="sumline"><span class="muted">+ Vendas em dinheiro</span><span>${money(r.din)}</span></div>
    ${r.sup ? `<div class="sumline"><span class="muted">+ Troco colocado</span><span>${money(r.sup)}</span></div>` : ''}
    <div class="sumline"><span class="muted">− Saídas pagas com dinheiro da gaveta</span><span>${money(r.sang)}</span></div>
    <div class="sumline big"><span>Deve ter na gaveta</span><span>${money(r.esperado)}</span></div>
  </div>
  ${histHtml}`;
}
function modalSaida() {
  if (!caixaAberto()) return toast('Abra o caixa primeiro');
  openModal('Registrar saída', `
    <p class="muted small" style="margin-top:0">Todo dinheiro que saiu: compra de insumos, motoboy, gás, embalagens…</p>
    <div class="form-grid">
      <label class="f full">O que foi?<input type="text" id="sd-desc" placeholder="Ex.: mussarela, motoboy João"></label>
      <label class="f">Valor (R$)<input type="text" inputmode="decimal" id="sd-valor" placeholder="0,00"></label>
      <label class="f">Tipo<select id="sd-cat">${SAIDA_CATS.map(k => `<option value="${k}">${esc(DESP_CATS[k])}</option>`).join('')}<option value="retirada">Retirada do dono (não é gasto)</option></select></label>
      <label class="f full">Pago com<select id="sd-forma"><option value="dinheiro">Dinheiro da gaveta</option><option value="pix">Pix</option><option value="cartao">Cartão</option></select></label>
    </div>`,
    `<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary lg" data-act="salvarSaida">Registrar saída</button>`);
  setTimeout(() => $('#sd-desc')?.focus(), 50);
}
async function salvarSaida() {
  const cx = caixaAberto(); if (!cx) return;
  const descricao = val('sd-desc').trim(), valor = parseMoney(val('sd-valor')), cat = val('sd-cat'), forma = val('sd-forma');
  if (valor <= 0) return toast('Informe o valor');
  if (cat === 'retirada') {
    S.movimentos.push({ id: uid(), caixaId: cx.id, ts: Date.now(), tipo: 'sangria', valor, motivo: descricao || 'Retirada do dono' });
    await save('movimentos');
  } else {
    if (!descricao) return toast('Escreva o que foi');
    const dia = bizDay(Date.now());
    const d = { id: uid(), ts: Date.now(), caixaId: cx.id, descricao, valor, categoria: cat, fornecedorId: '', data: dia, vencimento: dia, fixa: false, pago: true, dataPagamento: dia, formaPagamento: forma, obs: '' };
    if (forma === 'dinheiro') {
      const mv = { id: uid(), caixaId: cx.id, ts: Date.now(), tipo: 'sangria', valor, motivo: `Saída: ${descricao}`, despesaId: d.id };
      S.movimentos.push(mv); d.movId = mv.id;
    }
    S.despesas.push(d);
    await save('despesas', 'movimentos');
  }
  closeModal(); render(); toast(`Saída de ${money(valor)} registrada`);
}
async function abrirCaixa() {
  if (caixaAberto()) return;
  S.seq.caixa = (S.seq.caixa || 0) + 1;
  const cx = { id: uid(), numero: S.seq.caixa, abertura: Date.now(), fechamento: null, fundo: parseMoney(val('cx-fundo')), responsavel: val('cx-resp').trim(), obs: val('cx-obs').trim(), status: 'aberto' };
  S.caixas.push(cx);
  await save('caixas', 'seq');
  toast(`Caixa nº ${cx.numero} aberto`);
  go('pedidos');
}
function modalMovimento(tipo) {
  const cx = caixaAberto(); if (!cx) return;
  openModal(tipo === 'sangria' ? 'Sangria / Retirada de dinheiro' : 'Suprimento (colocar dinheiro)', `
    <p class="muted small" style="margin-top:0">${tipo === 'sangria' ? 'Dinheiro que saiu da gaveta: pagamento de motoboy, compra rápida, retirada do dono…' : 'Dinheiro que entrou na gaveta sem ser venda, por exemplo reforço de troco.'}</p>
    <div class="form-grid"><label class="f">Valor (R$)<input type="text" inputmode="decimal" id="mv-valor"></label>
    <label class="f">Motivo<input type="text" id="mv-motivo" placeholder="${tipo === 'sangria' ? 'Ex.: pagamento motoboy' : 'Ex.: reforço de troco'}"></label></div>`,
    `<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary" data-act="salvarMov" data-t="${tipo}">Registrar</button>`);
}
async function salvarMov(tipo) {
  const v = parseMoney(val('mv-valor'));
  if (v <= 0) return toast('Informe o valor');
  S.movimentos.push({ id: uid(), caixaId: caixaAberto().id, ts: Date.now(), tipo, valor: v, motivo: val('mv-motivo').trim() });
  await save('movimentos'); closeModal(); render(); toast('Movimento registrado');
}
function modalFechar() {
  const cx = caixaAberto(); if (!cx) return;
  const r = caixaResumo(cx);
  const pend = r.peds.filter(p => p.status === 'preparo' || p.status === 'saiu').length;
  openModal(`Fechar caixa nº ${cx.numero}`, `
    ${pend ? `<div class="alert warn" style="margin-bottom:12px">Há ${pend} pedido(s) ainda em preparo ou em entrega. Eles entram no fechamento mesmo assim.</div>` : ''}
    <div class="sumline"><span class="muted">Total vendido</span><b>${money(r.st.fat)}</b></div>
    ${Object.keys(PAG).map(k => `<div class="sumline"><span class="muted">${PAG[k]}</span><span>${money(r.st.pag[k]?.valor || 0)}</span></div>`).join('')}
    ${r.st.taxas ? `${linhasTaxa(r.st)}<div class="sumline"><span class="muted">Vendido já sem a taxa</span><b>${money(r.st.liq)}</b></div>` : ''}
    <div class="sumline"><span class="muted">Troco da abertura</span><span>${money(cx.fundo)}</span></div>
    <div class="sumline"><span class="muted">− Saídas pagas com dinheiro da gaveta</span><span>${money(r.sang)}</span></div>
    <div class="sumline big"><span>Dinheiro esperado na gaveta</span><span>${money(r.esperado)}</span></div>
    <div class="form-grid mt">
      <label class="f">Dinheiro contado na gaveta (R$)<input type="text" inputmode="decimal" id="fc-contado" data-inp="fcDiff" placeholder="Conte as notas e moedas"></label>
      <label class="f">Deixar de troco p/ o próximo caixa (R$)<input type="text" inputmode="decimal" id="fc-prox" placeholder="Opcional"></label>
      <label class="f full">Observação<input type="text" id="fc-obs"></label>
    </div>
    <div id="fc-diff" class="mt"></div>`,
    `<button class="btn" data-act="closeModal">Voltar</button><button class="btn danger solid lg" data-act="confirmFechar">Fechar caixa e baixar PDF</button>`);
  $('#fc-contado').dataset.esperado = r.esperado;
}
async function confirmFechar() {
  const cx = caixaAberto(); if (!cx) return;
  const raw = val('fc-contado').trim();
  if (!raw) return toast('Informe o dinheiro contado na gaveta');
  const r = caixaResumo(cx);
  const contado = parseMoney(raw);
  Object.assign(cx, { status: 'fechado', fechamento: Date.now(), contado, esperado: r.esperado, diferenca: r2(contado - r.esperado), contadoProximo: parseMoney(val('fc-prox')), obsFechamento: val('fc-obs').trim() });
  await save('caixas');
  closeModal();
  pdfCaixa(cx);
  render();
  toast('Caixa fechado. Relatório baixado.');
}

/* =========================================================================
   CARDÁPIO
   ========================================================================= */
function vCardapio() {
  const tab = UI.cardTab;
  const codNum = p => parseInt(String(p.codigo || '').replace(/\D/g, '')) || 999;
  const items = S.produtos.filter(p => p.categoria === tab).sort((a, b) => (b.grupo || '').localeCompare(a.grupo || '') || codNum(a) - codNum(b));
  const exemplo = S.produtos.some(p => p.exemplo);
  const priceTxt = p => (p.categoria === 'pizza' || p.categoria === 'borda')
    ? SIZES.filter(s => +p.precos?.[s]).map(s => `${s} ${money(p.precos[s])}`).join(' · ') || 'sem preço'
    : money(p.preco);
  return `
  <div class="page-head"><h1>Cardápio</h1>
    <button class="btn primary" data-act="editProd" data-id="">+ Novo item</button>
    <div class="sub">Cadastre sabores, bordas, bebidas e adicionais com foto, preço e custo (o custo serve para calcular o lucro).</div></div>
  ${exemplo ? `<div class="alert info" style="margin-bottom:14px">Este é um cardápio de exemplo. Edite os itens ou apague todos para cadastrar o seu. <button class="btn sm" data-act="limparExemplo">Apagar itens de exemplo</button></div>` : ''}
  <div class="filters"><div class="tabs">${Object.entries(CATS).map(([k, t]) => `<button class="${tab === k ? 'on' : ''}" data-act="cardTab" data-t="${k}">${CAT_ICON[k]} ${t} <span class="muted small">${S.produtos.filter(p => p.categoria === k).length}</span></button>`).join('')}</div></div>
  ${items.length ? `<div class="menu-grid">${items.map(p => `<div class="prod ${p.ativo ? '' : 'off'}" data-act="editProd" data-id="${p.id}" style="cursor:pointer">
    <div class="ph" ${photoStyle(p)}>${photoInner(p)}</div>
    <div class="bd"><div class="nm">${esc(rotulo(p))} ${p.ativo ? '' : '<span class="chip neutral">pausado</span>'}</div>${p.grupo ? `<div class="small muted">${esc(p.grupo)}</div>` : ''}<div class="ds">${esc(p.categoria === 'combo' ? [comboTem(p), p.descricao].filter(Boolean).join(' · ') : p.descricao || '')}</div><div class="pr">${priceTxt(p)}</div></div></div>`).join('')}</div>`
    : `<div class="card empty">Nenhum item em ${CATS[tab]}. <button class="btn sm primary" data-act="editProd" data-id="">Cadastrar</button></div>`}`;
}
let PHOTO = null;
const FILE_INPUT = '<input type="file" accept="image/*" id="pf-file" hidden data-chg="foto">';
function modalProd(id) {
  const p = id ? prod(id) : { nome: '', categoria: UI.cardTab, descricao: '', foto: '', precos: {}, custos: {}, preco: '', custo: '', ativo: true };
  PHOTO = p.foto || '';
  const porTam = p.categoria === 'pizza' || p.categoria === 'borda';
  openModal(id ? 'Editar item' : 'Novo item', `
    <div class="grid" style="grid-template-columns: 170px 1fr; align-items:start">
      <div><label class="photo-drop" id="pf-drop" ${PHOTO ? `style="background-image:url('${PHOTO}')"` : ''}>${PHOTO ? '' : '📷<br>Adicionar foto'}${FILE_INPUT}</label>
        ${PHOTO ? '<button class="btn sm mt" data-act="tirarFoto">Remover foto</button>' : ''}</div>
      <div class="form-grid">
        <label class="f full">Nome<input type="text" id="pf-nome" value="${esc(p.nome)}"></label>
        <label class="f">Categoria<select id="pf-cat" data-chg="prodCat">${Object.entries(CATS).map(([k, t]) => `<option value="${k}" ${p.categoria === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="pf-ativo" ${p.ativo ? 'checked' : ''}> Disponível para venda</label>
        <label class="f">Número no cardápio<input type="text" id="pf-cod" value="${esc(p.codigo || '')}" placeholder="Ex.: 9 ou D1"></label>
        <label class="f">Grupo (pizzas)<select id="pf-grupo"><option value="">—</option>${['Salgadas', 'Doces'].map(g => `<option ${p.grupo === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
        <label class="f full">Descrição / ingredientes<input type="text" id="pf-desc" value="${esc(p.descricao || '')}"></label>
      </div>
    </div>
    <div id="pf-precos" class="mt">${precoFields(porTam, p, p.categoria === 'combo')}</div>`,
    `${id ? `<button class="btn danger" data-act="delProd" data-id="${id}" style="margin-right:auto">Excluir</button>` : ''}<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary" data-act="salvarProd" data-id="${id || ''}">Salvar</button>`, 'mid');
}
function precoFields(porTam, p, combo) {
  if (porTam) return `<table><thead><tr><th>Tamanho</th><th>Preço de venda (R$)</th><th>Custo dos insumos (R$)</th></tr></thead><tbody>
    ${SIZES.map(s => `<tr><td>${esc(tamNome(s))}</td><td><input type="text" inputmode="decimal" id="pf-p-${s}" value="${mIn(p.precos?.[s])}" placeholder="não vende"></td><td><input type="text" inputmode="decimal" id="pf-c-${s}" value="${mIn(p.custos?.[s])}" placeholder="opcional"></td></tr>`).join('')}
    </tbody></table><p class="small muted">Deixe o preço em branco nos tamanhos que não são vendidos.</p>`;
  const qt = k => (p.combo?.pizzas || []).filter(x => x === k).length;
  return `${combo ? `<div class="small muted" style="margin-bottom:6px">Quantas pizzas de cada tamanho vêm no combo</div>
    <div class="form-grid" style="margin-bottom:12px">${SIZES.map(k => `<label class="f">${esc(tamNome(k))}<input type="number" min="0" max="9" id="pf-cb-${k}" value="${qt(k)}"></label>`).join('')}
    <label class="f full">Refrigerante incluso<input type="text" id="pf-cb-beb" value="${esc(p.combo?.bebida || '')}" placeholder="Ex.: Rochedo 2L (deixe vazio se não tiver)"></label></div>` : ''}<div class="form-grid"><label class="f">Preço de venda (R$)<input type="text" inputmode="decimal" id="pf-preco" value="${mIn(p.preco)}"></label>
    <label class="f">Custo (R$)<input type="text" inputmode="decimal" id="pf-custo" value="${mIn(p.custo)}" placeholder="opcional"></label></div>`;
}
async function salvarProd(id) {
  const nome = val('pf-nome').trim();
  if (!nome) return toast('Informe o nome');
  const categoria = val('pf-cat');
  const porTam = categoria === 'pizza' || categoria === 'borda';
  const combo = categoria === 'combo' ? ['F', 'G', 'M', 'P'].flatMap(k => Array(Math.min(9, Math.max(0, parseInt(val('pf-cb-' + k)) || 0))).fill(k)) : [];
  if (categoria === 'combo' && !combo.length) return toast('Informe quantas pizzas vêm no combo');
  const p = id ? prod(id) : { id: uid() };
  Object.assign(p, { nome, categoria, codigo: val('pf-cod').trim(), grupo: categoria === 'pizza' ? val('pf-grupo') : '', descricao: val('pf-desc').trim(), foto: PHOTO, ativo: chk('pf-ativo'), exemplo: false });
  if (porTam) {
    p.precos = {}; p.custos = {};
    SIZES.forEach(s => { const pr = parseMoney(val('pf-p-' + s)), c = parseMoney(val('pf-c-' + s)); if (pr) p.precos[s] = pr; if (c) p.custos[s] = c; });
    if (!Object.keys(p.precos).length) return toast('Informe o preço de pelo menos um tamanho');
    delete p.preco; delete p.custo;
  } else {
    p.preco = parseMoney(val('pf-preco')); p.custo = parseMoney(val('pf-custo'));
    if (!p.preco) return toast('Informe o preço');
    if (categoria === 'combo') p.combo = { pizzas: combo, bebida: val('pf-cb-beb').trim() }; else delete p.combo;
    delete p.precos; delete p.custos;
  }
  if (!id) S.produtos.push(p);
  await save('produtos'); UI.cardTab = categoria; closeModal(); render(); toast('Item salvo');
}

/* =========================================================================
   FORNECEDORES E DESPESAS
   ========================================================================= */
function mesesOpcoes() {
  const set = new Set(S.despesas.map(d => monthKey(d.vencimento || d.data)));
  const now = new Date();
  for (let i = -12; i <= 3; i++) { const d = new Date(now.getFullYear(), now.getMonth() + i, 1); set.add(dstr(d).slice(0, 7)); }
  return [...set].sort().reverse();
}
const despMes = d => monthKey(d.vencimento || d.data);
function vDespesas() {
  const tabs = `<div class="tabs" style="margin-bottom:14px"><button class="${UI.despTab === 'despesas' ? 'on' : ''}" data-act="despTab" data-t="despesas">Contas e despesas</button><button class="${UI.despTab === 'fornecedores' ? 'on' : ''}" data-act="despTab" data-t="fornecedores">Fornecedores</button></div>`;
  if (UI.despTab === 'fornecedores') {
    const mes = UI.despMes;
    return `<div class="page-head"><h1>Fornecedores</h1><button class="btn primary" data-act="editForn" data-id="">+ Novo fornecedor</button></div>${tabs}
    <div class="card">${S.fornecedores.length ? `<div class="table-wrap"><table><thead><tr><th>Fornecedor</th><th>Fornece</th><th>Contato</th><th class="r">Comprado em ${MONTHS[+mes.slice(5) - 1]}</th><th class="r">A pagar (total)</th><th></th></tr></thead><tbody>
    ${S.fornecedores.map(f => { const ds = S.despesas.filter(d => d.fornecedorId === f.id); return `<tr><td><b>${esc(f.nome)}</b></td><td>${esc(f.fornece || '')}</td><td>${esc(f.contato || '')}${f.telefone ? `<div class="small muted">${esc(f.telefone)}</div>` : ''}</td>
      <td class="r">${money(sum(ds.filter(d => despMes(d) === mes), d => d.valor))}</td><td class="r">${money(sum(ds.filter(d => !d.pago), d => d.valor))}</td>
      <td class="r"><div class="btn-row" style="justify-content:flex-end"><button class="btn sm" data-act="novaDespForn" data-id="${f.id}">+ Compra</button><button class="btn sm" data-act="editForn" data-id="${f.id}">Editar</button></div></td></tr>`; }).join('')}
    </tbody></table></div>` : '<div class="empty">Nenhum fornecedor cadastrado.</div>'}</div>`;
  }
  const mes = UI.despMes;
  let list = S.despesas.filter(d => despMes(d) === mes);
  const all = list;
  if (UI.despStatus !== 'todas') list = list.filter(d => despStatus(d) === UI.despStatus);
  if (UI.despCat) list = list.filter(d => d.categoria === UI.despCat);
  if (UI.despForn) list = list.filter(d => d.fornecedorId === UI.despForn);
  list.sort((a, b) => (a.vencimento || a.data).localeCompare(b.vencimento || b.data));
  const tot = sum(all, d => d.valor), pago = sum(all.filter(d => d.pago), d => d.valor);
  const venc = sum(all.filter(d => despStatus(d) === 'vencido'), d => d.valor);
  const o = (k, t, cur) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${t}</option>`;
  return `<div class="page-head"><h1>Fornecedores e despesas</h1>
    <button class="btn" data-act="pdfDespesas">⬇ Relatório do mês (PDF)</button>
    <button class="btn" data-act="gerarFixas">↻ Lançar despesas fixas do mês</button>
    <button class="btn primary" data-act="editDesp" data-id="">+ Nova despesa</button>
    <div class="sub">Tudo o que a pizzaria gasta: compras de fornecedores, contas fixas, motoboy, funcionários…</div></div>
  ${tabs}
  <div class="filters">
    <select data-chg="despMes">${mesesOpcoes().map(k => o(k, monthLabel(k), mes)).join('')}</select>
    <select data-chg="despStatus">${o('todas', 'Todas', UI.despStatus)}${o('apagar', 'A pagar', UI.despStatus)}${o('vencido', 'Vencidas', UI.despStatus)}${o('pago', 'Pagas', UI.despStatus)}</select>
    <select data-chg="despCat"><option value="">Todas as categorias</option>${Object.entries(DESP_CATS).map(([k, t]) => o(k, t, UI.despCat)).join('')}</select>
    <select data-chg="despForn"><option value="">Todos os fornecedores</option>${S.fornecedores.map(f => o(f.id, esc(f.nome), UI.despForn)).join('')}</select>
  </div>
  <div class="grid g4 kpis" style="margin-bottom:14px">
    <div class="card kpi"><div class="label">Total do mês</div><div class="value">${money(tot)}</div><div class="foot">${all.length} lançamento(s)</div></div>
    <div class="card kpi"><div class="label">Pago</div><div class="value pos">${money(pago)}</div></div>
    <div class="card kpi"><div class="label">A pagar</div><div class="value" style="color:var(--warn)">${money(tot - pago)}</div></div>
    <div class="card kpi"><div class="label">Vencido</div><div class="value neg">${money(venc)}</div></div>
  </div>
  <div class="card">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Vencimento</th><th>Descrição</th><th>Categoria / fornecedor</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead><tbody>
  ${list.map(d => { const s = despStatus(d); return `<tr><td>${fmtD(d.vencimento || d.data)}</td><td><b>${esc(d.descricao)}</b>${d.fixa ? ' <span class="chip neutral">fixa</span>' : ''}${d.obs ? `<div class="small muted">${esc(d.obs)}</div>` : ''}</td>
    <td>${esc(DESP_CATS[d.categoria] || d.categoria)}${d.fornecedorId && forn(d.fornecedorId) ? `<div class="small muted">${esc(forn(d.fornecedorId).nome)}</div>` : ''}</td>
    <td class="r"><b>${money(d.valor)}</b></td><td><span class="chip ${s}">${DESP_STATUS_TXT[s]}</span>${d.pago && d.dataPagamento ? `<div class="small muted">${fmtD(d.dataPagamento)}${d.formaPagamento ? ' · ' + FORMAS_DESP[d.formaPagamento] : ''}</div>` : ''}</td>
    <td class="r"><div class="btn-row" style="justify-content:flex-end">${d.pago ? '' : `<button class="btn sm good" data-act="pagarDesp" data-id="${d.id}">Marcar pago</button>`}<button class="btn sm" data-act="editDesp" data-id="${d.id}">Editar</button></div></td></tr>`; }).join('')}
  </tbody></table></div>` : '<div class="empty">Nenhuma despesa neste filtro.</div>'}</div>`;
}
function modalDesp(id, preset = {}) {
  const d = id ? S.despesas.find(x => x.id === id) : { descricao: '', categoria: preset.fornecedorId ? 'fornecedor' : 'fornecedor', fornecedorId: preset.fornecedorId || '', valor: '', data: todayStr(), vencimento: todayStr(), pago: false, dataPagamento: todayStr(), formaPagamento: 'pix', fixa: false, obs: '' };
  const cx = caixaAberto();
  openModal(id ? 'Editar despesa' : 'Nova despesa', `
    <div class="form-grid">
      <label class="f full">Descrição<input type="text" id="dp-desc" value="${esc(d.descricao)}" placeholder="Ex.: 20 kg de mussarela, conta de luz…"></label>
      <label class="f">Categoria<select id="dp-cat">${Object.entries(DESP_CATS).map(([k, t]) => `<option value="${k}" ${d.categoria === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="f">Fornecedor<select id="dp-forn"><option value="">— nenhum —</option>${S.fornecedores.map(f => `<option value="${f.id}" ${d.fornecedorId === f.id ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label>
      <label class="f">Valor (R$)<input type="text" inputmode="decimal" id="dp-valor" value="${mIn(d.valor)}"></label>
      <label class="f">Data da compra / competência<input type="date" id="dp-data" value="${d.data || ''}"></label>
      <label class="f">Vencimento<input type="date" id="dp-venc" value="${d.vencimento || ''}"></label>
      <label class="check" style="align-self:end;padding-bottom:10px"><input type="checkbox" id="dp-fixa" ${d.fixa ? 'checked' : ''}> Despesa fixa mensal</label>
      <label class="check full"><input type="checkbox" id="dp-pago" ${d.pago ? 'checked' : ''} data-chg="dpPago"> Já está pago</label>
      <div id="dp-pago-box" class="full form-grid ${d.pago ? '' : 'hidden'}" style="grid-column:1/-1">
        <label class="f">Data do pagamento<input type="date" id="dp-dpag" value="${d.dataPagamento || todayStr()}"></label>
        <label class="f">Forma de pagamento<select id="dp-forma">${Object.entries(FORMAS_DESP).map(([k, t]) => `<option value="${k}" ${d.formaPagamento === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        ${cx && !d.movId ? `<label class="check full"><input type="checkbox" id="dp-dacaixa"> Paguei com dinheiro da gaveta (registra sangria no caixa)</label>` : ''}
      </div>
      <label class="f full">Observação<input type="text" id="dp-obs" value="${esc(d.obs || '')}"></label>
    </div>`,
    `${id ? `<button class="btn danger" data-act="delDesp" data-id="${id}" style="margin-right:auto">Excluir</button>` : ''}<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary" data-act="salvarDesp" data-id="${id || ''}">Salvar</button>`);
  if (!S.fornecedores.length) $('#dp-forn').closest('label').insertAdjacentHTML('beforeend', '<span class="small muted">Cadastre na aba Fornecedores</span>');
}
async function salvarDesp(id) {
  const descricao = val('dp-desc').trim(), valor = parseMoney(val('dp-valor'));
  if (!descricao) return toast('Informe a descrição');
  if (valor <= 0) return toast('Informe o valor');
  const d = id ? S.despesas.find(x => x.id === id) : { id: uid() };
  const pago = chk('dp-pago');
  Object.assign(d, {
    descricao, valor, categoria: val('dp-cat'), fornecedorId: val('dp-forn'), data: val('dp-data') || todayStr(), vencimento: val('dp-venc') || val('dp-data') || todayStr(),
    fixa: chk('dp-fixa'), pago, dataPagamento: pago ? (val('dp-dpag') || todayStr()) : null, formaPagamento: pago ? val('dp-forma') : null, obs: val('dp-obs').trim()
  });
  if (pago && chk('dp-dacaixa') && caixaAberto()) {
    const mv = { id: uid(), caixaId: caixaAberto().id, ts: Date.now(), tipo: 'sangria', valor, motivo: `Despesa: ${descricao}`, despesaId: d.id };
    S.movimentos.push(mv); d.movId = mv.id; d.formaPagamento = 'dinheiro';
  }
  if (!id) S.despesas.push(d);
  UI.despMes = despMes(d);
  await save('despesas', 'movimentos'); closeModal(); render(); toast('Despesa salva');
}
async function gerarFixas() {
  const mes = UI.despMes;
  const fixas = {};
  S.despesas.filter(d => d.fixa && despMes(d) < mes).forEach(d => {
    const k = d.categoria + '|' + d.descricao.toLowerCase();
    if (!fixas[k] || despMes(fixas[k]) < despMes(d)) fixas[k] = d;
  });
  const existentes = new Set(S.despesas.filter(d => despMes(d) === mes).map(d => d.categoria + '|' + d.descricao.toLowerCase()));
  const novas = Object.entries(fixas).filter(([k]) => !existentes.has(k)).map(([, d]) => {
    const dia = (d.vencimento || d.data).slice(8, 10);
    const [y, m] = mes.split('-').map(Number);
    const ult = new Date(y, m, 0).getDate();
    const venc = `${mes}-${pad(Math.min(+dia, ult))}`;
    return { id: uid(), descricao: d.descricao, categoria: d.categoria, fornecedorId: d.fornecedorId, valor: d.valor, data: `${mes}-01`, vencimento: venc, fixa: true, pago: false, dataPagamento: null, formaPagamento: null, obs: '' };
  });
  if (!novas.length) return toast(Object.keys(fixas).length ? 'As despesas fixas deste mês já estão lançadas' : 'Nenhuma despesa marcada como fixa nos meses anteriores');
  if (!confirm(`Lançar ${novas.length} despesa(s) fixa(s) em ${monthLabel(mes)}?\n\n${novas.map(n => `• ${n.descricao} — ${money(n.valor)}`).join('\n')}\n\nVocê pode ajustar os valores depois.`)) return;
  S.despesas.push(...novas); await save('despesas'); render(); toast(`${novas.length} despesa(s) fixa(s) lançada(s)`);
}
function modalForn(id) {
  const f = id ? forn(id) : { nome: '', fornece: '', telefone: '', contato: '', pix: '', obs: '' };
  openModal(id ? 'Editar fornecedor' : 'Novo fornecedor', `
    <div class="form-grid">
      <label class="f full">Nome<input type="text" id="fo-nome" value="${esc(f.nome)}"></label>
      <label class="f full">O que fornece<input type="text" id="fo-fornece" value="${esc(f.fornece)}" placeholder="Ex.: queijos, farinha, bebidas, gás"></label>
      <label class="f">Telefone / WhatsApp<input type="tel" id="fo-tel" value="${esc(f.telefone)}"></label>
      <label class="f">Pessoa de contato<input type="text" id="fo-contato" value="${esc(f.contato)}"></label>
      <label class="f full">Chave Pix / dados bancários<input type="text" id="fo-pix" value="${esc(f.pix)}"></label>
      <label class="f full">Observação<input type="text" id="fo-obs" value="${esc(f.obs)}" placeholder="Ex.: entrega às terças, prazo de 15 dias"></label>
    </div>`,
    `${id ? `<button class="btn danger" data-act="delForn" data-id="${id}" style="margin-right:auto">Excluir</button>` : ''}<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary" data-act="salvarForn" data-id="${id || ''}">Salvar</button>`);
}
async function salvarForn(id) {
  const nome = val('fo-nome').trim(); if (!nome) return toast('Informe o nome');
  const f = id ? forn(id) : { id: uid() };
  Object.assign(f, { nome, fornece: val('fo-fornece').trim(), telefone: val('fo-tel').trim(), contato: val('fo-contato').trim(), pix: val('fo-pix').trim(), obs: val('fo-obs').trim() });
  if (!id) S.fornecedores.push(f);
  await save('fornecedores'); closeModal(); render(); toast('Fornecedor salvo');
}

/* =========================================================================
   CLIENTES
   ========================================================================= */
function vClientes() {
  const q = UI.cliBusca.trim().toLowerCase();
  const stats = {};
  S.pedidos.filter(p => p.status !== 'cancelado' && p.clienteId).forEach(p => {
    const o = stats[p.clienteId] || (stats[p.clienteId] = { qtd: 0, total: 0, ult: 0 });
    o.qtd++; o.total += p.total; o.ult = Math.max(o.ult, p.ts);
  });
  let list = S.clientes.filter(c => !q || [c.nome, c.telefone, c.endereco, c.bairro].join(' ').toLowerCase().includes(q));
  list.sort((a, b) => (stats[b.id]?.total || 0) - (stats[a.id]?.total || 0));
  return `<div class="page-head"><h1>Clientes</h1><button class="btn primary" data-act="editCli" data-id="">+ Novo cliente</button>
    <div class="sub">Clientes são cadastrados automaticamente ao lançar um pedido com telefone ou nome.</div></div>
  <div class="filters"><input type="search" placeholder="Buscar nome, telefone, endereço…" value="${esc(UI.cliBusca)}" data-inp="cliBusca"></div>
  <div class="card">${list.length ? `<div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Endereço</th><th class="r">Pedidos</th><th class="r">Total gasto</th><th>Último pedido</th><th></th></tr></thead><tbody>
  ${list.map(c => { const s = stats[c.id] || { qtd: 0, total: 0, ult: 0 }; return `<tr><td><b>${esc(c.nome || '—')}</b><div class="small muted">${esc(c.telefone || '')}</div></td><td>${esc(c.endereco || '')}${c.bairro ? `<div class="small muted">${esc(c.bairro)}</div>` : ''}</td>
    <td class="r">${s.qtd}</td><td class="r">${money(s.total)}</td><td>${s.ult ? fmtDT(s.ult) : '—'}</td><td class="r"><button class="btn sm" data-act="editCli" data-id="${c.id}">Editar</button></td></tr>`; }).join('')}
  </tbody></table></div>` : '<div class="empty">Nenhum cliente encontrado.</div>'}</div>`;
}
function modalCli(id) {
  const c = id ? S.clientes.find(x => x.id === id) : { nome: '', telefone: '', endereco: '', bairro: '', ref: '', obs: '' };
  openModal(id ? 'Editar cliente' : 'Novo cliente', `<div class="form-grid">
    <label class="f">Nome<input type="text" id="cl-nome" value="${esc(c.nome)}"></label>
    <label class="f">Telefone<input type="tel" id="cl-tel" value="${esc(c.telefone)}"></label>
    <label class="f full">Endereço<input type="text" id="cl-end" value="${esc(c.endereco)}"></label>
    <label class="f">Bairro<input type="text" id="cl-bairro" value="${esc(c.bairro)}"></label>
    <label class="f">Referência<input type="text" id="cl-ref" value="${esc(c.ref)}"></label>
    <label class="f full">Observação<input type="text" id="cl-obs" value="${esc(c.obs || '')}"></label></div>`,
    `${id ? `<button class="btn danger" data-act="delCli" data-id="${id}" style="margin-right:auto">Excluir</button>` : ''}<button class="btn" data-act="closeModal">Cancelar</button><button class="btn primary" data-act="salvarCli" data-id="${id || ''}">Salvar</button>`);
}
async function salvarCli(id) {
  const c = id ? S.clientes.find(x => x.id === id) : { id: uid() };
  Object.assign(c, { nome: val('cl-nome').trim(), telefone: val('cl-tel').trim(), endereco: val('cl-end').trim(), bairro: val('cl-bairro').trim(), ref: val('cl-ref').trim(), obs: val('cl-obs').trim() });
  if (!c.nome && !c.telefone) return toast('Informe nome ou telefone');
  if (!id) S.clientes.push(c);
  await save('clientes'); closeModal(); render(); toast('Cliente salvo');
}

/* =========================================================================
   AJUSTES
   ========================================================================= */
function vAjustes() {
  const s = S.settings;
  return `<div class="page-head"><h1>Ajustes</h1><button class="btn primary" data-act="salvarAjustes">Salvar ajustes</button></div>
  <div class="grid g2">
    <div class="card"><h3>Pizzaria</h3><div class="form-grid">
      <label class="f full">Nome da pizzaria<input type="text" id="aj-nome" value="${esc(s.nome)}"></label>
      <label class="f">Taxa de entrega padrão (R$)<input type="text" inputmode="decimal" id="aj-entrega" value="${mIn(s.taxaEntrega)}"></label>
      <label class="f">Meta de faturamento diária (R$)<input type="text" inputmode="decimal" id="aj-meta" value="${mIn(s.metaDiaria)}"></label>
      <label class="f full">O dia de trabalho vira às<select id="aj-virada">${Array.from({ length: 9 }, (_, h) => `<option value="${h}" ${+s.virada === h ? 'selected' : ''}>${pad(h)}:00</option>`).join('')}</select>
        <span class="small muted">Vendas feitas depois da meia-noite contam no dia anterior até esse horário.</span></label>
    </div></div>
    <div class="card"><h3>Pizzas</h3><div class="form-grid">
      <label class="f">Preço do meio a meio<select id="aj-regra"><option value="maior" ${s.regraMeio === 'maior' ? 'selected' : ''}>Cobra o sabor mais caro</option><option value="media" ${s.regraMeio === 'media' ? 'selected' : ''}>Cobra a média dos sabores</option></select></label>
      <label class="f">Máximo de sabores por pizza<select id="aj-max">${[1, 2, 3, 4].map(n => `<option ${+s.maxSabores === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${SIZES.map(k => `<label class="f">Nome do tamanho ${k}<input type="text" id="aj-tam-${k}" value="${esc(s.tamanhos[k])}"></label>`).join('')}
    </div></div>
    <div class="card"><h3>Taxas da maquininha (%)</h3><p class="small muted" style="margin-top:0">Descontadas de cada pedido para mostrar quanto realmente entra. Mudar aqui vale para os próximos pedidos.</p><div class="form-grid">
      ${Object.keys(PAG).map(k => `<label class="f">${PAG[k]}<input type="text" inputmode="decimal" id="aj-tx-${k}" value="${String(s.taxas[k] ?? 0).replace('.', ',')}"></label>`).join('')}
    </div></div>
    <div class="card"><h3>Backup dos dados</h3>
      <p class="small muted" style="margin-top:0">Os dados ficam salvos somente neste aparelho. Faça um backup toda semana e guarde no Google Drive, e-mail ou pen drive. Se trocar de aparelho, é só importar o backup.</p>
      <div class="btn-row"><button class="btn primary" data-act="exportar">⬇ Baixar backup</button>
      <label class="btn">⬆ Restaurar backup<input type="file" accept=".json,application/json" hidden data-chg="importar"></label></div>
      <p class="small muted">${S.pedidos.length} pedidos · ${S.caixas.length} caixas · ${S.despesas.length} despesas · ${S.produtos.length} itens no cardápio</p>
      <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
      <button class="btn danger" data-act="apagarTudo">Apagar todos os dados</button>
    </div>
    <div class="card"><h3>📲 Instalar em outro aparelho</h3>
      <p class="small muted" style="margin-top:0">App para Android, Windows e iPhone. Cada aparelho guarda os próprios dados; use o backup para passar de um para outro.</p>
      <a class="btn primary" href="https://wesllesricardo.github.io/caixa-agamenon/baixar.html" target="_blank" rel="noopener">Abrir página de download</a>
    </div>
  </div>`;
}
async function salvarAjustes() {
  const s = S.settings;
  s.nome = val('aj-nome').trim() || 'Minha Pizzaria';
  s.taxaEntrega = parseMoney(val('aj-entrega'));
  s.metaDiaria = parseMoney(val('aj-meta'));
  s.virada = +val('aj-virada');
  s.regraMeio = val('aj-regra');
  s.maxSabores = +val('aj-max');
  SIZES.forEach(k => s.tamanhos[k] = val('aj-tam-' + k).trim() || k);
  Object.keys(PAG).forEach(k => s.taxas[k] = parseFloat(val('aj-tx-' + k).replace(',', '.')) || 0);
  await save('settings'); render(); toast('Ajustes salvos');
}

/* =========================================================================
   RELATÓRIOS EM PDF
   ========================================================================= */
function pdfResumoVendas(R, st) {
  R.stats([
    { label: 'Faturamento', value: money(st.fat) }, { label: 'Pedidos', value: String(st.pedidos) },
    { label: 'Ticket médio', value: money(st.ticket) }, { label: 'Pizzas vendidas', value: String(st.pizzas) },
    { label: 'Taxas de entrega', value: money(st.entrega) }, { label: 'Descontos', value: money(st.desconto) },
    { label: 'Taxas maquininha', value: money(st.taxas) }, { label: 'Cancelados', value: `${st.cancelados} (${money(st.valorCancelado)})` },
  ]);
  R.h2('Por forma de pagamento');
  const rows = Object.keys(PAG).map(k => { const o = st.pag[k] || { qtd: 0, valor: 0, taxa: 0 }; return [PAG[k], String(o.qtd), money(o.valor), money(o.taxa), money(o.valor - o.taxa)]; });
  R.table([{ t: 'Forma', w: 140 }, { t: 'Qtd', w: 60, a: 'right' }, { t: 'Valor', w: 110, a: 'right' }, { t: 'Taxa', w: 90, a: 'right' }, { t: 'Líquido', w: 110, a: 'right' }], rows,
    { total: ['Total', String(sum(Object.values(st.pag), o => o.qtd)), money(st.fat), money(st.taxas), money(st.fat - st.taxas)] });
  const sab = Object.entries(st.sabores).sort((a, b) => b[1] - a[1]);
  R.h2('Sabores vendidos');
  R.table([{ t: 'Sabor', w: 300 }, { t: 'Quantidade (pizzas)', w: 150, a: 'right' }], sab.map(([k, v]) => [k, qtyFmt(v)]), { empty: 'Nenhuma pizza vendida.' });
  const cb = Object.entries(st.combos).sort((a, b) => b[1].qtd - a[1].qtd);
  if (cb.length) {
    R.h2('Combos');
    R.table([{ t: 'Combo', w: 300 }, { t: 'Qtd', w: 80, a: 'right' }, { t: 'Valor', w: 120, a: 'right' }], cb.map(([k, v]) => [k, qtyFmt(v.qtd), money(v.valor)]));
  }
  const pr = Object.entries(st.produtos).sort((a, b) => b[1].qtd - a[1].qtd);
  if (pr.length) {
    R.h2('Bebidas e outros itens');
    R.table([{ t: 'Item', w: 300 }, { t: 'Qtd', w: 80, a: 'right' }, { t: 'Valor', w: 120, a: 'right' }], pr.map(([k, v]) => [k, qtyFmt(v.qtd), money(v.valor)]));
  }
}
function pdfListaPedidos(R, peds) {
  R.h2('Pedidos');
  R.table([{ t: 'Nº', w: 34 }, { t: 'Hora', w: 46 }, { t: 'Cliente', w: 120 }, { t: 'Itens', w: 170 }, { t: 'Pagamento', w: 90 }, { t: 'Status', w: 66 }, { t: 'Total', w: 66, a: 'right' }],
    [...peds].sort((a, b) => a.ts - b.ts).map(p => [String(p.numero), fmtTime(p.ts), p.cliente.nome || p.cliente.telefone || '-', p.itens.map(i => `${i.qtd}x ${i.tipo === 'pizza' ? i.sabores.map(s => s.nome).join('/') : i.nome}${i.tipo === 'combo' ? ': ' + i.pizzas.map(z => z.sabores.map(s => s.nome).join('/')).join(' + ') : ''}`).join(', '), pagTexto(p), STATUS[p.status], money(p.total)]),
    { empty: 'Nenhum pedido.' });
}
function pdfCaixa(cx) {
  const r = caixaResumo(cx);
  const R = new PDF.Report(S.settings.nome, `Fechamento de caixa nº ${cx.numero}`, `${fmtDT(cx.abertura)} a ${cx.fechamento ? fmtDT(cx.fechamento) : 'aberto'}`);
  R.kv([['Abertura', fmtDT(cx.abertura)], ['Fechamento', cx.fechamento ? fmtDT(cx.fechamento) : '—'], ['Responsável', cx.responsavel || '—']]);
  R.h2('Resumo de vendas');
  pdfResumoVendas(R, r.st);
  R.h2('Conferência do dinheiro');
  const dif = cx.diferenca ?? 0;
  R.kv([
    ['Fundo de troco (abertura)', money(cx.fundo)], ['+ Vendas em dinheiro', money(r.din)], ['+ Suprimentos', money(r.sup)], ['- Sangrias / retiradas', money(r.sang)],
    ['Dinheiro esperado na gaveta', money(r.esperado), { strong: true }],
    ['Dinheiro contado', cx.contado != null ? money(cx.contado) : '—', { strong: true }],
    ['Diferença', Math.abs(dif) < 0.01 ? 'Sem diferença' : `${dif > 0 ? 'Sobrou ' : 'Faltou '}${money(Math.abs(dif))}`, { strong: true, color: Math.abs(dif) < 0.01 ? '#23784A' : dif > 0 ? '#2457A6' : '#B42318' }],
    ...(cx.contadoProximo ? [['Deixado de troco para o próximo caixa', money(cx.contadoProximo)]] : []),
  ]);
  if (cx.obsFechamento) R.note('Observação: ' + cx.obsFechamento);
  R.h2('Sangrias e suprimentos');
  R.table([{ t: 'Hora', w: 60 }, { t: 'Tipo', w: 90 }, { t: 'Motivo', w: 260 }, { t: 'Valor', w: 100, a: 'right' }],
    r.movs.map(m => [fmtTime(m.ts), m.tipo === 'sangria' ? 'Sangria' : 'Suprimento', m.motivo || '-', (m.tipo === 'sangria' ? '- ' : '+ ') + money(m.valor)]), { empty: 'Nenhum movimento.' });
  const d1 = bizDay(cx.abertura);
  const pagas = S.despesas.filter(d => d.pago && d.dataPagamento === d1);
  if (pagas.length) {
    R.h2('Despesas pagas no dia');
    R.table([{ t: 'Descrição', w: 220 }, { t: 'Categoria', w: 130 }, { t: 'Forma', w: 80 }, { t: 'Valor', w: 90, a: 'right' }],
      pagas.map(d => [d.descricao, DESP_CATS[d.categoria] || d.categoria, FORMAS_DESP[d.formaPagamento] || '-', money(d.valor)]), { total: ['Total', null, null, money(sum(pagas, d => d.valor))] });
  }
  pdfListaPedidos(R, r.peds);
  R.save(`caixa-${cx.numero}_${fileStamp(cx.fechamento || Date.now())}.pdf`);
}
function pdfPeriodo() {
  const { r, peds, desp, st, totDesp } = dadosPeriodo();
  const R = new PDF.Report(S.settings.nome, 'Relatório de vendas e resultado', r.label);
  const lucro = st.fat - st.taxas - st.cmv - totDesp;
  R.h2('Resultado');
  R.kv([['Faturamento', money(st.fat)], ['- Taxas da maquininha', money(st.taxas)], ['- Custo dos insumos (CMV)', money(st.cmv)], ['- Despesas lançadas no período', money(totDesp)],
    ['Lucro estimado', money(lucro), { strong: true, color: lucro >= 0 ? '#23784A' : '#B42318' }]]);
  R.h2('Vendas');
  pdfResumoVendas(R, st);
  const dias = Object.entries(st.dia).sort();
  if (dias.length > 1) { R.h2('Vendas por dia'); R.table([{ t: 'Dia', w: 200 }, { t: 'Pedidos', w: 100, a: 'right' }, { t: 'Faturamento', w: 150, a: 'right' }], dias.map(([k, v]) => [fmtD(k), String(v.qtd), money(v.valor)])); }
  R.h2('Despesas do período');
  const cats = {}; desp.forEach(d => cats[d.categoria] = (cats[d.categoria] || 0) + d.valor);
  R.table([{ t: 'Categoria', w: 300 }, { t: 'Valor', w: 150, a: 'right' }], Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => [DESP_CATS[k] || k, money(v)]), { empty: 'Nenhuma despesa.', total: ['Total', money(totDesp)] });
  if (UI.periodo === 'caixa' || UI.periodo === 'hoje') pdfListaPedidos(R, peds);
  R.save(`relatorio_${slug(r.label)}.pdf`);
}
function pdfDespesas() {
  const mes = UI.despMes;
  const all = S.despesas.filter(d => despMes(d) === mes).sort((a, b) => (a.vencimento || a.data).localeCompare(b.vencimento || b.data));
  const R = new PDF.Report(S.settings.nome, 'Relatório de fornecedores e despesas', monthLabel(mes));
  const tot = sum(all, d => d.valor), pago = sum(all.filter(d => d.pago), d => d.valor);
  R.stats([{ label: 'Total do mês', value: money(tot) }, { label: 'Pago', value: money(pago), color: '#23784A' }, { label: 'A pagar', value: money(tot - pago), color: '#A86A0C' }, { label: 'Vencido', value: money(sum(all.filter(d => despStatus(d) === 'vencido'), d => d.valor)), color: '#B42318' }]);
  R.h2('Por fornecedor');
  const pf = {};
  all.filter(d => d.fornecedorId).forEach(d => { const o = pf[d.fornecedorId] || (pf[d.fornecedorId] = { qtd: 0, total: 0, pago: 0 }); o.qtd++; o.total += d.valor; if (d.pago) o.pago += d.valor; });
  R.table([{ t: 'Fornecedor', w: 200 }, { t: 'Compras', w: 70, a: 'right' }, { t: 'Total', w: 100, a: 'right' }, { t: 'Pago', w: 100, a: 'right' }, { t: 'A pagar', w: 100, a: 'right' }],
    Object.entries(pf).sort((a, b) => b[1].total - a[1].total).map(([id, o]) => [forn(id)?.nome || '(excluído)', String(o.qtd), money(o.total), money(o.pago), money(o.total - o.pago)]), { empty: 'Nenhuma compra de fornecedor no mês.' });
  R.h2('Por categoria');
  const pc = {}; all.forEach(d => pc[d.categoria] = (pc[d.categoria] || 0) + d.valor);
  R.table([{ t: 'Categoria', w: 300 }, { t: 'Valor', w: 120, a: 'right' }, { t: '% do total', w: 100, a: 'right' }],
    Object.entries(pc).sort((a, b) => b[1] - a[1]).map(([k, v]) => [DESP_CATS[k] || k, money(v), tot ? num(v / tot * 100, 1) + '%' : '-']), { empty: 'Nenhuma despesa.', total: ['Total', money(tot), '100%'] });
  R.h2('Todos os lançamentos');
  R.table([{ t: 'Vencimento', w: 66 }, { t: 'Descrição', w: 170 }, { t: 'Fornecedor / categoria', w: 130 }, { t: 'Situação', w: 80 }, { t: 'Valor', w: 80, a: 'right' }],
    all.map(d => [fmtD(d.vencimento || d.data), d.descricao, forn(d.fornecedorId)?.nome || DESP_CATS[d.categoria] || d.categoria, DESP_STATUS_TXT[despStatus(d)] + (d.pago && d.dataPagamento ? ' ' + fmtD(d.dataPagamento).slice(0, 5) : ''), money(d.valor)]),
    { empty: 'Nenhuma despesa.', total: ['Total', null, null, null, money(tot)] });
  R.save(`despesas_${mes}.pdf`);
}

/* =========================================================================
   AÇÕES (cliques, mudanças, digitação)
   ========================================================================= */
const ACT = {
  closeModal, goto: el => go(el.dataset.v),
  askOk() { const r = ASK, v = val('ask-in'); ASK = null; closeModal(); if (r) r(v); },
  novoPedido: () => abrirPedido(null),
  editPedido: el => abrirPedido(S.pedidos.find(p => p.id === el.dataset.id)),
  salvarPedido,
  comanda: el => imprimirComanda(S.pedidos.find(p => p.id === el.dataset.id)),
  async status(el) {
    const p = S.pedidos.find(x => x.id === el.dataset.id); const s = el.dataset.s;
    if (p.status === s) return;
    p.status = s; (p.historico ||= []).push({ status: s, ts: Date.now() });
    await save('pedidos'); rerender(); toast(`Pedido #${p.numero}: ${STATUS[s]}`);
  },
  async cancelPedido(el) {
    const p = S.pedidos.find(x => x.id === el.dataset.id);
    const motivo = await askText(`Cancelar pedido #${p.numero}`, `Pedido de ${money(p.total)}. Informe o motivo do cancelamento:`, { placeholder: 'Ex.: cliente desistiu', okLabel: 'Cancelar pedido', danger: true });
    if (motivo === null) return;
    p.status = 'cancelado'; p.motivoCancel = motivo.trim(); (p.historico ||= []).push({ status: 'cancelado', ts: Date.now() });
    await save('pedidos'); rerender(); toast(`Pedido #${p.numero} cancelado`);
  },
  async reativar(el) {
    const p = S.pedidos.find(x => x.id === el.dataset.id);
    p.status = 'preparo'; p.historico.push({ status: 'preparo', ts: Date.now() });
    await save('pedidos'); rerender();
  },
  // modal do pedido
  omTab(el) { OM._tab = el.dataset.t; OM._q = ''; renderOMLeft(); },
  omCombo(el) {
    const p = prod(el.dataset.id);
    if (!p.combo?.pizzas.length) return toast('Este combo está sem pizzas. Edite em Mais > Cardápio.');
    OM._combo = { id: p.id, at: 0, beb: comboBebidas(p)[0]?.id || null, obs: '', pizzas: p.combo.pizzas.map(size => ({ size, sabores: [], borda: null })) };
    OM._q = ''; renderOMLeft();
  },
  omComboSair() { OM._combo = null; OM._q = ''; renderOMLeft(); },
  omComboAt(el) { OM._combo.at = +el.dataset.i; OM._q = ''; renderOMLeft(); const g = $('#om-left .pick-grid'); if (g) g.scrollTop = 0; $('.combo-top')?.scrollIntoView({ block: 'nearest' }); },
  omComboSabor(el) {
    const z = OM._combo.pizzas[OM._combo.at], id = el.dataset.id, max = S.settings.maxSabores;
    if (z.sabores.includes(id)) z.sabores = z.sabores.filter(x => x !== id);
    else if (max === 1) z.sabores = [id];
    else if (z.sabores.length < max) z.sabores.push(id);
    else return toast(`Máximo de ${max} sabores por pizza`);
    renderOMLeft();
  },
  omComboBorda(el) { OM._combo.pizzas[OM._combo.at].borda = el.dataset.id || null; renderOMLeft(); },
  omComboBeb(el) { OM._combo.beb = el.dataset.id; renderOMLeft(); },
  omAddCombo() {
    if (comboFalta() >= 0) return;
    OM.itens.push(comboMontado()); OM._combo = null; OM._q = '';
    renderOMLeft(); toast('Combo adicionado');
  },
  omSize(el) {
    OM._size = el.dataset.s;
    OM._sabores = OM._sabores.filter(id => +prod(id)?.precos?.[OM._size]);
    if (OM._borda && !(+prod(OM._borda)?.precos?.[OM._size] || +prod(OM._borda)?.preco)) OM._borda = null;
    renderOMLeft();
  },
  omSabor(el) {
    const id = el.dataset.id, max = S.settings.maxSabores;
    if (OM._sabores.includes(id)) OM._sabores = OM._sabores.filter(x => x !== id);
    else if (max === 1) OM._sabores = [id];
    else if (OM._sabores.length < max) OM._sabores.push(id);
    else return toast(`Máximo de ${max} sabores por pizza`);
    renderOMLeft();
  },
  omBorda(el) { OM._borda = el.dataset.id || null; renderOMLeft(); },
  omQtd(el) { OM._qtd = Math.max(1, OM._qtd + +el.dataset.d); renderOMLeft(); },
  omAddPizza() {
    const pm = pizzaMontada(); if (!pm) return;
    OM.itens.push(pm);
    Object.assign(OM, { _sabores: [], _borda: null, _obs: '', _qtd: 1, _q: '' });
    renderOMLeft(); renderOMCart(); renderOMSum(); toast('Pizza adicionada');
  },
  omAddProd(el) {
    const p = prod(el.dataset.id);
    const ex = OM.itens.find(i => i.tipo === 'produto' && i.produtoId === p.id);
    if (ex) ex.qtd++; else OM.itens.push({ id: uid(), tipo: 'produto', produtoId: p.id, nome: p.nome, categoria: p.categoria, qtd: 1, unit: +p.preco || 0, custo: +p.custo || 0 });
    renderOMCart(); renderOMSum(); toast(`${p.nome} adicionado`);
  },
  omItemQtd(el) { const it = OM.itens[+el.dataset.i]; it.qtd = Math.max(1, it.qtd + +el.dataset.d); renderOMCart(); renderOMSum(); },
  omItemDel(el) { OM.itens.splice(+el.dataset.i, 1); renderOMCart(); renderOMSum(); },
  omPagAdd() {
    const t = omTotals().total;
    if (OM.pagamentos.length === 1) OM.pagamentos[0].valor = t;
    const resto = r2(t - sum(OM.pagamentos, p => p.valor));
    const usadas = OM.pagamentos.map(p => p.forma);
    OM.pagamentos.push({ forma: Object.keys(PAG).find(k => !usadas.includes(k)) || 'dinheiro', valor: Math.max(0, resto) });
    if (OM.pagamentos.length === 2 && resto <= 0) { OM.pagamentos[0].valor = r2(t / 2); OM.pagamentos[1].valor = r2(t - OM.pagamentos[0].valor); }
    renderOMPag(); renderOMSum();
  },
  omPagDel(el) { OM.pagamentos.splice(+el.dataset.i, 1); renderOMPag(); renderOMSum(); },
  // caixa
  abrirCaixa, fecharCaixa: modalFechar, confirmFechar,
  movimento: el => modalMovimento(el.dataset.t),
  salvarMov: el => salvarMov(el.dataset.t),
  async delMov(el) {
    const m = S.movimentos.find(x => x.id === el.dataset.id);
    if (!confirm(`Excluir este movimento de ${money(m.valor)}?`)) return;
    S.movimentos = S.movimentos.filter(x => x !== m);
    if (m.despesaId) { const d = S.despesas.find(x => x.id === m.despesaId); if (d) delete d.movId; }
    await save('movimentos', 'despesas'); render();
  },
  novaSaida: modalSaida, salvarSaida,
  async delSaida(el) {
    const d = S.despesas.find(x => x.id === el.dataset.id);
    if (!confirm(`Excluir a saída "${d.descricao}" de ${money(d.valor)}?`)) return;
    S.despesas = S.despesas.filter(x => x !== d);
    if (d.movId) S.movimentos = S.movimentos.filter(m => m.id !== d.movId);
    await save('despesas', 'movimentos'); render(); toast('Saída excluída');
  },
  pdfCaixa: el => pdfCaixa(S.caixas.find(c => c.id === el.dataset.id)),
  // painel
  periodo(el) { UI.periodo = el.dataset.p; render(); },
  pdfPeriodo,
  // cardápio
  cardTab(el) { UI.cardTab = el.dataset.t; render(); },
  editProd: el => modalProd(el.dataset.id),
  salvarProd: el => salvarProd(el.dataset.id),
  tirarFoto(el) { PHOTO = ''; const d = $('#pf-drop'); d.style.backgroundImage = ''; d.innerHTML = '📷<br>Adicionar foto' + FILE_INPUT; el.remove(); },
  async delProd(el) {
    const p = prod(el.dataset.id);
    if (!confirm(`Excluir "${p.nome}" do cardápio?\nOs pedidos antigos continuam com o nome registrado.`)) return;
    S.produtos = S.produtos.filter(x => x !== p); await save('produtos'); closeModal(); render(); toast('Item excluído');
  },
  async limparExemplo() {
    if (!confirm('Apagar todos os itens de exemplo do cardápio?')) return;
    S.produtos = S.produtos.filter(p => !p.exemplo); await save('produtos'); render();
  },
  // despesas
  despTab(el) { UI.despTab = el.dataset.t; render(); },
  editDesp: el => modalDesp(el.dataset.id),
  novaDespForn: el => modalDesp(null, { fornecedorId: el.dataset.id }),
  salvarDesp: el => salvarDesp(el.dataset.id),
  async pagarDesp(el) {
    const d = S.despesas.find(x => x.id === el.dataset.id);
    modalDesp(d.id);
    $('#dp-pago').checked = true; $('#dp-pago-box').classList.remove('hidden');
  },
  async delDesp(el) {
    const d = S.despesas.find(x => x.id === el.dataset.id);
    if (!confirm(`Excluir a despesa "${d.descricao}" de ${money(d.valor)}?`)) return;
    S.despesas = S.despesas.filter(x => x !== d);
    if (d.movId) S.movimentos = S.movimentos.filter(m => m.id !== d.movId);
    await save('despesas', 'movimentos'); closeModal(); render(); toast('Despesa excluída');
  },
  gerarFixas, pdfDespesas,
  editForn: el => modalForn(el.dataset.id),
  salvarForn: el => salvarForn(el.dataset.id),
  async delForn(el) {
    const f = forn(el.dataset.id);
    const n = S.despesas.filter(d => d.fornecedorId === f.id).length;
    if (!confirm(`Excluir o fornecedor "${f.nome}"?${n ? `\n${n} despesa(s) dele continuam salvas, sem fornecedor.` : ''}`)) return;
    S.fornecedores = S.fornecedores.filter(x => x !== f);
    S.despesas.forEach(d => { if (d.fornecedorId === f.id) d.fornecedorId = ''; });
    await save('fornecedores', 'despesas'); closeModal(); render();
  },
  // clientes
  editCli: el => modalCli(el.dataset.id),
  salvarCli: el => salvarCli(el.dataset.id),
  async delCli(el) {
    const c = S.clientes.find(x => x.id === el.dataset.id);
    if (!confirm(`Excluir o cliente "${c.nome || c.telefone}"?`)) return;
    S.clientes = S.clientes.filter(x => x !== c); await save('clientes'); closeModal(); render();
  },
  // ajustes
  salvarAjustes,
  exportar() {
    const data = JSON.stringify({ app: 'caixa-pizzaria', versao: 1, exportadoEm: new Date().toISOString(), dados: S });
    download(new Blob([data], { type: 'application/json' }), `backup-${slug(S.settings.nome)}_${fileStamp()}.json`);
    toast('Backup baixado');
  },
  async apagarTudo() {
    const r = await askText('Apagar todos os dados', 'Isso apaga TODOS os pedidos, caixas, despesas, clientes e o cardápio deste aparelho.\nFaça um backup antes.\n\nPara confirmar, digite APAGAR:', { placeholder: 'APAGAR', okLabel: 'Apagar tudo', danger: true });
    if (r?.trim().toUpperCase() !== 'APAGAR') return;
    Object.assign(S, { produtos: [], clientes: [], caixas: [], pedidos: [], movimentos: [], fornecedores: [], despesas: [], seq: { caixa: 0 } });
    await saveAll(); render(); toast('Dados apagados');
  },
};
const CHG = {
  de(el) { UI.de = el.value; render(); },
  ate(el) { UI.ate = el.value; render(); },
  pedEscopo(el) { UI.pedEscopo = el.value; render(); },
  pedData(el) { UI.pedData = el.value; render(); },
  pedFiltro(el) { UI.pedFiltro = el.value; render(); },
  despMes(el) { UI.despMes = el.value; render(); },
  despStatus(el) { UI.despStatus = el.value; render(); },
  despCat(el) { UI.despCat = el.value; render(); },
  despForn(el) { UI.despForn = el.value; render(); },
  dpPago(el) { $('#dp-pago-box').classList.toggle('hidden', !el.checked); },
  prodCat(el) {
    const porTam = el.value === 'pizza' || el.value === 'borda';
    const cur = { precos: {}, custos: {}, preco: parseMoney(val('pf-preco')), custo: parseMoney(val('pf-custo')) };
    SIZES.forEach(s => { cur.precos[s] = parseMoney(val('pf-p-' + s)) || ''; cur.custos[s] = parseMoney(val('pf-c-' + s)) || ''; });
    $('#pf-precos').innerHTML = precoFields(porTam, cur, el.value === 'combo');
  },
  async foto(el) {
    const f = el.files[0]; if (!f) return;
    try { PHOTO = await readPhoto(f); const d = $('#pf-drop'); d.style.backgroundImage = `url('${PHOTO}')`; d.innerHTML = FILE_INPUT; }
    catch { toast('Não foi possível ler a imagem'); }
  },
  clienteTel(el) {
    const c = S.clientes.find(x => x.telefone && x.telefone === el.value.trim());
    if (c) fillCliente(c);
  },
  clienteNome(el) {
    if (val('c-tel')) return;
    const c = S.clientes.find(x => x.nome && x.nome.toLowerCase() === el.value.trim().toLowerCase());
    if (c) fillCliente(c);
  },
  omPagForma(el) { OM.pagamentos[+el.dataset.i].forma = el.value; renderOMPag(); renderOMSum(); },
  importar(el) {
    const f = el.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      try {
        const j = JSON.parse(rd.result);
        if (j.app !== 'caixa-pizzaria' || !j.dados) throw new Error('arquivo inválido');
        if (!confirm(`Restaurar backup de ${new Date(j.exportadoEm).toLocaleString('pt-BR')}?\nOs dados atuais deste aparelho serão substituídos.`)) return;
        Object.keys(S).forEach(k => { if (j.dados[k] !== undefined) S[k] = j.dados[k]; });
        S.settings = { ...DEFAULT_SETTINGS, ...S.settings };
        await saveAll(); render(); toast('Backup restaurado');
      } catch (e) { alert('Não foi possível restaurar: ' + e.message); }
    };
    rd.readAsText(f);
    el.value = '';
  },
};
function fillCliente(c) {
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  set('c-tel', c.telefone); set('c-nome', c.nome); set('c-end', c.endereco); set('c-bairro', c.bairro); set('c-ref', c.ref);
  toast(`Cliente encontrado: ${c.nome || c.telefone}`);
}
const INP = {
  cliBusca(el) { UI.cliBusca = el.value; const pos = el.selectionStart; rerender(); const n = $('[data-inp=cliBusca]'); n.focus(); n.setSelectionRange(pos, pos); },
  omSum() { renderOMSum(); },
  omQ(el) { OM._q = el.value; const pos = el.selectionStart; renderOMLeft(); const n = $('#om-q'); n.focus(); n.setSelectionRange(pos, pos); },
  omPObs(el) { OM._obs = el.value; },
  omCObs(el) { OM._combo.obs = el.value; },
  omPagVal(el) { OM.pagamentos[+el.dataset.i].valor = parseMoney(el.value); renderOMSum(); },
  fcDiff(el) {
    const esp = +el.dataset.esperado, c = parseMoney(el.value), d = r2(c - esp);
    $('#fc-diff').innerHTML = el.value.trim() ? `<div class="alert ${Math.abs(d) < 0.01 ? 'good' : d > 0 ? 'info' : 'bad'}">${Math.abs(d) < 0.01 ? '✔ O caixa bateu certinho.' : `<span>${d > 0 ? 'Sobrou' : 'Faltou'}</span> <span class="big-diff">${money(Math.abs(d))}</span>`}</div>` : '';
  },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el, e); return; }
  const nav = e.target.closest('#nav a');
  if (nav) { e.preventDefault(); go(nav.dataset.view); }
});
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && CHG[el.dataset.chg]) CHG[el.dataset.chg](el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && INP[el.dataset.inp]) INP[el.dataset.inp](el, e); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden && !OM) closeModal(); });
window.addEventListener('hashchange', render);

// ---------- Início ----------
(async () => {
  try { await load(); }
  catch (e) { document.body.innerHTML = `<p style="padding:30px">Não foi possível abrir o banco de dados local: ${esc(e.message)}</p>`; return; }
  if (!location.hash) location.hash = 'pedidos';
  render();
  // Atualiza o painel/pedidos a cada minuto (horários e status)
  setInterval(() => { const a = document.activeElement; if ($('#modal').hidden && ['pedidos', 'painel'].includes(curView()) && !(a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) rerender(); }, 30000);
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
