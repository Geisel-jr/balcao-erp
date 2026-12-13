/**
 * Dados de demonstração: um mercadinho de bairro com 120 dias de operação.
 *
 * Tudo passa pelos serviços reais (entradas, vendas, cancelamentos, ajustes), então o
 * livro-razão, o custo médio e a auditoria ficam exatamente como ficariam em produção.
 * O gerador pseudoaleatório tem semente fixa: a mesma execução gera os mesmos dados.
 *
 *   npm run db:seed            popula se o banco estiver vazio
 *   npm run db:seed -- --force popula mesmo assim (use em banco recém-migrado)
 *   npm run db:demo            APAGA todos os dados e recria a demonstração do zero
 */
import { prisma } from '../src/lib/prisma.js';
import { audit, type Actor } from '../src/modules/audit/log.js';
import { hashPassword } from '../src/modules/auth/password.js';
import { seedRbac, type RoleName } from '../src/modules/auth/seed-rbac.js';
import { createPurchase } from '../src/modules/purchases/service.js';
import { STORE_TZ, addDays, todayInStore } from '../src/modules/reports/range.js';
import { cancelSale, createSale } from '../src/modules/sales/service.js';
import { applyMovement } from '../src/modules/stock/ledger.js';
import type { Product } from '../src/generated/prisma/client.js';
import type { PaymentMethod } from '../src/generated/prisma/enums.js';

const DAYS = 120;
const DEMO_PASSWORD = 'balcao123';

// ───────────────────────────── PRNG determinístico ─────────────────────────────
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261212);
const between = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const chance = (p: number) => rand() < p;
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
function weighted<T>(list: readonly T[], weight: (t: T) => number): T {
  const total = list.reduce((s, t) => s + weight(t), 0);
  let r = rand() * total;
  for (const t of list) {
    r -= weight(t);
    if (r <= 0) return t;
  }
  return list[list.length - 1]!;
}

// ──────────────────────────── Documentos fictícios ─────────────────────────────
function checkDigit(digits: string, weights: number[]) {
  const sum = weights.reduce((acc, w, i) => acc + Number(digits[i]) * w, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}
function makeCnpj(base8: string) {
  let d = `${base8}0001`;
  d += checkDigit(d, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  d += checkDigit(d, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d;
}
function makeEan13(seq: number) {
  const body = `7898${String(40_000_000 + seq * 7919).slice(-8)}`;
  const sum = [...body].reduce((acc, ch, i) => acc + Number(ch) * (i % 2 ? 3 : 1), 0);
  return body + ((10 - (sum % 10)) % 10);
}

// ─────────────────────────────── Catálogo ──────────────────────────────────────
const SUPPLIERS = [
  {
    key: 'atacado',
    name: 'Atacadão Nordeste Distribuidora Ltda',
    contact: 'Sérgio Almeida',
    phone: '(81) 3456-7801',
  },
  {
    key: 'serra',
    name: 'Laticínios Serra Verde',
    contact: 'Patrícia Nunes',
    phone: '(31) 3221-4410',
  },
  {
    key: 'rioclaro',
    name: 'Bebidas Rio Claro',
    contact: 'Fernando Costa',
    phone: '(19) 3524-0099',
  },
  {
    key: 'higiplus',
    name: 'Higiplus Distribuidora',
    contact: 'Renata Gomes',
    phone: '(11) 4002-3381',
  },
  {
    key: 'trigo',
    name: 'Panificadora Trigo de Ouro',
    contact: 'Antônio Ribeiro',
    phone: '(81) 3091-2277',
  },
  {
    key: 'docelar',
    name: 'Doce Lar Alimentos',
    contact: 'Camila Freitas',
    phone: '(41) 3333-1290',
  },
  { key: 'limpabem', name: 'Limpa Bem Química', contact: 'Rogério Pinto', phone: '(11) 2675-5050' },
  {
    key: 'petvida',
    name: 'PetVida Distribuidora',
    contact: 'Larissa Moura',
    phone: '(21) 3987-6612',
  },
] as const;
type SupplierKey = (typeof SUPPLIERS)[number]['key'];

const CATEGORIES = {
  MER: 'Mercearia',
  BEB: 'Bebidas',
  LAT: 'Laticínios e Frios',
  PAD: 'Padaria',
  DOC: 'Snacks e Doces',
  LIM: 'Limpeza',
  HIG: 'Higiene Pessoal',
  CON: 'Congelados',
  UTI: 'Utilidades',
  PET: 'Pet',
} as const;
type Cat = keyof typeof CATEGORIES;

// [nome, categoria, fornecedor, preço, custo, mínimo, popularidade, unidade]
type Row = [string, Cat, SupplierKey, number, number, number, number, string?];
const PRODUCTS: Row[] = [
  ['Arroz Branco Tipo 1 5kg', 'MER', 'atacado', 2690, 2050, 10, 9],
  ['Feijão Carioca 1kg', 'MER', 'atacado', 899, 640, 15, 9],
  ['Feijão Preto 1kg', 'MER', 'atacado', 949, 680, 8, 5],
  ['Açúcar Refinado 1kg', 'MER', 'atacado', 499, 360, 15, 7],
  ['Café Torrado e Moído 500g', 'MER', 'atacado', 1890, 1390, 12, 9],
  ['Óleo de Soja 900ml', 'MER', 'atacado', 789, 590, 12, 8],
  ['Macarrão Espaguete 500g', 'MER', 'atacado', 469, 310, 12, 7],
  ['Farinha de Trigo 1kg', 'MER', 'atacado', 549, 380, 8, 4],
  ['Sal Refinado 1kg', 'MER', 'atacado', 299, 170, 6, 3],
  ['Molho de Tomate Tradicional 340g', 'MER', 'atacado', 329, 210, 12, 6],
  ['Extrato de Tomate 190g', 'MER', 'atacado', 389, 250, 6, 3],
  ['Leite Condensado 395g', 'MER', 'atacado', 699, 480, 10, 5],
  ['Creme de Leite 200g', 'MER', 'atacado', 399, 260, 10, 4],
  ['Achocolatado em Pó 400g', 'MER', 'atacado', 899, 620, 8, 5],
  ['Biscoito Cream Cracker 400g', 'MER', 'atacado', 579, 390, 10, 6],
  ['Farofa Temperada 400g', 'MER', 'atacado', 599, 380, 4, 2],
  ['Milho Verde em Conserva 170g', 'MER', 'atacado', 349, 220, 6, 3],
  ['Sardinha em Óleo 125g', 'MER', 'atacado', 599, 410, 6, 3],
  ['Refrigerante Cola 2L', 'BEB', 'rioclaro', 999, 690, 24, 9],
  ['Refrigerante Guaraná 2L', 'BEB', 'rioclaro', 849, 570, 24, 8],
  ['Água Mineral sem Gás 500ml', 'BEB', 'rioclaro', 249, 120, 48, 8],
  ['Água Mineral sem Gás 1,5L', 'BEB', 'rioclaro', 399, 210, 24, 5],
  ['Suco de Uva Integral 1L', 'BEB', 'rioclaro', 1490, 990, 6, 3],
  ['Cerveja Pilsen Lata 350ml', 'BEB', 'rioclaro', 429, 290, 48, 9],
  ['Cerveja Pilsen Fardo 12 latas', 'BEB', 'rioclaro', 4790, 3390, 6, 5, 'FD'],
  ['Energético 473ml', 'BEB', 'rioclaro', 999, 650, 12, 3],
  ['Chá Mate Gelado 1,5L', 'BEB', 'rioclaro', 699, 450, 8, 2],
  ['Leite UHT Integral 1L', 'LAT', 'serra', 549, 410, 36, 9],
  ['Leite UHT Desnatado 1L', 'LAT', 'serra', 569, 420, 12, 4],
  ['Iogurte Natural 170g', 'LAT', 'serra', 379, 240, 12, 4],
  ['Manteiga com Sal 200g', 'LAT', 'serra', 1299, 920, 8, 4],
  ['Queijo Muçarela Fatiado 150g', 'LAT', 'serra', 1190, 790, 10, 6],
  ['Presunto Cozido Fatiado 200g', 'LAT', 'serra', 999, 650, 10, 5],
  ['Requeijão Cremoso 200g', 'LAT', 'serra', 899, 590, 8, 5],
  ['Margarina com Sal 500g', 'LAT', 'serra', 899, 600, 8, 4],
  ['Pão de Forma Tradicional 500g', 'PAD', 'trigo', 899, 580, 10, 7],
  ['Pão de Forma Integral 400g', 'PAD', 'trigo', 1090, 720, 6, 3],
  ['Bolo de Chocolate 300g', 'PAD', 'trigo', 1290, 790, 4, 2],
  ['Torrada Tradicional 160g', 'PAD', 'trigo', 649, 410, 6, 2],
  ['Chocolate ao Leite 90g', 'DOC', 'docelar', 699, 430, 12, 6],
  ['Bala de Goma 100g', 'DOC', 'docelar', 349, 190, 10, 3],
  ['Batata Palha 120g', 'DOC', 'docelar', 799, 510, 6, 3],
  ['Salgadinho de Milho 90g', 'DOC', 'docelar', 749, 450, 10, 5],
  ['Amendoim Torrado 150g', 'DOC', 'docelar', 599, 360, 6, 2],
  ['Biscoito Recheado Chocolate 130g', 'DOC', 'docelar', 349, 210, 12, 7],
  ['Paçoca Rolha 20 unidades', 'DOC', 'docelar', 1290, 790, 4, 1, 'PCT'],
  ['Detergente Líquido 500ml', 'LIM', 'limpabem', 279, 170, 18, 7],
  ['Sabão em Pó 1,6kg', 'LIM', 'limpabem', 2190, 1590, 8, 5],
  ['Amaciante 2L', 'LIM', 'limpabem', 1690, 1150, 6, 4],
  ['Água Sanitária 1L', 'LIM', 'limpabem', 499, 290, 12, 5],
  ['Desinfetante Lavanda 2L', 'LIM', 'limpabem', 1190, 760, 8, 4],
  ['Esponja Dupla Face 3 unidades', 'LIM', 'limpabem', 599, 350, 10, 4, 'PCT'],
  ['Papel Toalha 2 rolos', 'LIM', 'limpabem', 699, 440, 8, 3, 'PCT'],
  ['Saco de Lixo 50L 10 unidades', 'LIM', 'limpabem', 799, 480, 8, 3, 'PCT'],
  ['Papel Higiênico Folha Dupla 12 rolos', 'HIG', 'higiplus', 2490, 1790, 10, 8, 'PCT'],
  ['Sabonete em Barra 85g', 'HIG', 'higiplus', 249, 140, 24, 6],
  ['Creme Dental 90g', 'HIG', 'higiplus', 599, 380, 12, 6],
  ['Shampoo 350ml', 'HIG', 'higiplus', 1690, 1090, 6, 4],
  ['Condicionador 350ml', 'HIG', 'higiplus', 1790, 1150, 6, 3],
  ['Desodorante Aerossol 150ml', 'HIG', 'higiplus', 1590, 1020, 8, 4],
  ['Escova Dental Macia', 'HIG', 'higiplus', 899, 520, 6, 2],
  ['Absorvente com Abas 8 unidades', 'HIG', 'higiplus', 799, 490, 8, 3, 'PCT'],
  ['Pizza Congelada Calabresa 460g', 'CON', 'atacado', 1990, 1290, 6, 3],
  ['Lasanha à Bolonhesa 600g', 'CON', 'atacado', 2290, 1490, 6, 3],
  ['Hambúrguer Bovino 672g', 'CON', 'atacado', 2490, 1690, 4, 3, 'CX'],
  ['Sorvete Napolitano 2L', 'CON', 'atacado', 2690, 1690, 4, 3],
  ['Pão de Queijo Congelado 1kg', 'CON', 'atacado', 2190, 1390, 4, 4, 'PCT'],
  ['Pilha Alcalina AA 4 unidades', 'UTI', 'atacado', 1990, 1190, 4, 2, 'PCT'],
  ['Fósforo 10 caixas', 'UTI', 'atacado', 549, 320, 4, 1, 'PCT'],
  ['Vela Branca 8 unidades', 'UTI', 'atacado', 899, 520, 2, 1, 'PCT'],
  ['Lâmpada LED 9W', 'UTI', 'atacado', 1290, 690, 4, 1],
  ['Ração Cães Adultos 1kg', 'PET', 'petvida', 1890, 1250, 6, 3],
  ['Ração Gatos Adultos 1kg', 'PET', 'petvida', 2190, 1450, 6, 2],
  ['Areia Sanitária 4kg', 'PET', 'petvida', 1690, 1050, 4, 2],
];

/** Produtos que o estoquista "esquece" de repor nas últimas semanas: aparecem na reposição. */
const NEGLECTED = new Set([
  'Leite Condensado 395g',
  'Sabão em Pó 1,6kg',
  'Queijo Muçarela Fatiado 150g',
  'Cerveja Pilsen Fardo 12 latas',
  'Creme Dental 90g',
  'Ração Cães Adultos 1kg',
  'Café Torrado e Moído 500g',
]);

const CUSTOMERS = [
  'Dona Lúcia',
  'Seu Raimundo',
  'Ana Paula',
  'Marcos Vinícius',
  'Tereza Cristina',
  'Joana Darc',
  'Carlos Eduardo',
  'Bruna Lopes',
  'Roberto Silva',
  'Fátima Bezerra',
];
const CANCEL_REASONS = [
  'Cliente desistiu da compra no caixa',
  'Item registrado em duplicidade',
  'Forma de pagamento recusada',
  'Erro de digitação na quantidade',
];
const LOSS_REASONS = ['Produto vencido', 'Embalagem danificada', 'Avaria no transporte interno'];
const WEEKDAY_FACTOR = [0.65, 0.8, 0.85, 0.9, 0.95, 1.25, 1.45]; // dom..sáb

// ─────────────────────────────── Datas ─────────────────────────────────────────
/** Data/hora local da loja (UTC−3, sem horário de verão) → instante UTC. */
const at = (day: string, minutesFromMidnight: number) => {
  const h = String(Math.floor(minutesFromMidnight / 60)).padStart(2, '0');
  const m = String(minutesFromMidnight % 60).padStart(2, '0');
  return new Date(`${day}T${h}:${m}:${String(between(0, 59)).padStart(2, '0')}-03:00`);
};
const weekday = (day: string) => new Date(`${day}T12:00:00-03:00`).getUTCDay();

// ─────────────────────────────── Execução ──────────────────────────────────────
async function main() {
  const reset = process.argv.includes('--reset');
  const force = reset || process.argv.includes('--force');

  if (reset) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('--reset apaga todos os dados e não roda em produção.');
    }
    console.log('Apagando todos os dados para recriar a demonstração...');
    // TRUNCATE não dispara os gatilhos de linha: o livro-razão segue imutável para UPDATE/DELETE.
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE audit_logs, stock_movements, sale_items, sales, purchase_items, purchases,
         products, suppliers, categories, users, role_permissions, roles, permissions
       RESTART IDENTITY CASCADE`,
    );
  }

  await seedRbac(prisma);

  if (!force && (await prisma.product.count()) > 0) {
    console.log('Banco já tem dados. Nada a fazer (use --force para popular mesmo assim).');
    return;
  }

  const started = Date.now();
  const today = todayInStore();
  const firstDay = addDays(today, -(DAYS - 1));
  console.log(`Gerando ${DAYS} dias de operação (${firstDay} → ${today}, fuso ${STORE_TZ})...`);

  // Usuários
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const roles = Object.fromEntries(
    (await prisma.role.findMany()).map((r) => [r.name, r.id]),
  ) as Record<RoleName, string>;
  const mkUser = (name: string, email: string, role: RoleName, active = true) =>
    prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        roleId: roles[role],
        active,
        createdAt: at(firstDay, 7 * 60),
      },
    });
  const admin = await mkUser('Marina Duarte', 'admin@balcao.dev', 'ADMIN');
  const manager = await mkUser('Rafael Lima', 'gerente@balcao.dev', 'MANAGER');
  const seller1 = await mkUser('Juliana Rocha', 'vendedor@balcao.dev', 'SELLER');
  const seller2 = await mkUser('Diego Matos', 'diego@balcao.dev', 'SELLER');
  const stockist = await mkUser('Paulo Henrique', 'estoque@balcao.dev', 'STOCKIST');
  await mkUser('Lucas Ferreira', 'lucas@balcao.dev', 'SELLER', false);
  const actor = (u: { id: string }): Actor => ({ id: u.id });

  // Cadastros
  const categoryIds = {} as Record<Cat, string>;
  for (const [code, name] of Object.entries(CATEGORIES) as [Cat, string][]) {
    categoryIds[code] = (
      await prisma.category.create({ data: { name, createdAt: at(firstDay, 7 * 60) } })
    ).id;
  }
  const supplierIds = {} as Record<SupplierKey, string>;
  for (const [i, s] of SUPPLIERS.entries()) {
    supplierIds[s.key] = (
      await prisma.supplier.create({
        data: {
          name: s.name,
          document: makeCnpj(String(12_345_670 + i * 1_111_111).slice(0, 8)),
          contactName: s.contact,
          phone: s.phone,
          email: `contato@${s.key}.com.br`,
          createdAt: at(firstDay, 7 * 60),
        },
      })
    ).id;
  }
  await prisma.supplier.create({
    data: {
      name: 'Frigorífico Boi Gordo (descredenciado)',
      active: false,
      createdAt: at(firstDay, 7 * 60),
    },
  });

  const counters: Partial<Record<Cat, number>> = {};
  type SeedProduct = Product & {
    baseCost: number;
    popularity: number;
    supplierKey: SupplierKey;
    cat: Cat;
  };
  const products: SeedProduct[] = [];
  for (const [i, [name, cat, sup, price, cost, min, popularity, unit]] of PRODUCTS.entries()) {
    counters[cat] = (counters[cat] ?? 0) + 1;
    const p = await prisma.product.create({
      data: {
        sku: `${cat}-${String(counters[cat]).padStart(3, '0')}`,
        barcode: makeEan13(i + 1),
        name,
        unit: unit ?? 'UN',
        categoryId: categoryIds[cat],
        supplierId: supplierIds[sup],
        priceCents: price,
        minStock: min,
        createdAt: at(firstDay, 7 * 60),
      },
    });
    products.push({ ...p, baseCost: cost, popularity, supplierKey: sup, cat });
  }

  const stock = new Map(products.map((p) => [p.id, 0]));
  let purchases = 0;
  let sales = 0;
  let cancels = 0;

  async function restock(day: string, dayIndex: number, everything = false) {
    const lateNeglect = dayIndex > DAYS - 24;
    for (const s of SUPPLIERS) {
      const items = products
        .filter((p) => p.supplierKey === s.key)
        .filter((p) => !(lateNeglect && NEGLECTED.has(p.name)))
        .filter((p) => everything || stock.get(p.id)! <= p.minStock * 2)
        .map((p) => {
          const target = p.minStock * 4 + between(0, p.minStock);
          const drift = 1 + dayIndex * 0.0004 + (rand() - 0.5) * 0.04; // inflação + negociação
          return {
            productId: p.id,
            quantity: Math.max(target - stock.get(p.id)!, p.minStock),
            unitCostCents: Math.round(p.baseCost * drift),
          };
        });
      if (!items.length) continue;
      await createPurchase(
        {
          supplierId: supplierIds[s.key],
          invoiceNumber: String(between(10_000, 999_999)),
          note: null,
          items,
        },
        actor(stockist),
        { at: at(day, between(7 * 60, 8 * 60 - 5)) },
      );
      for (const it of items) stock.set(it.productId, stock.get(it.productId)! + it.quantity);
      purchases++;
    }
  }

  const now = new Date();
  for (let d = 0; d < DAYS; d++) {
    const day = addDays(firstDay, d);
    const wd = weekday(day);

    if (d === 0) await restock(day, d, true);
    else if (wd === 1 || wd === 4) await restock(day, d);

    // Perdas semanais em perecíveis
    if (wd === 2 && d > 0) {
      for (const p of products.filter(
        (x) => (x.cat === 'LAT' || x.cat === 'PAD') && chance(0.35),
      )) {
        const qty = Math.min(between(1, 3), stock.get(p.id)!);
        if (qty <= 0) continue;
        const when = at(day, between(8 * 60, 9 * 60));
        await prisma.$transaction(async (tx) => {
          const m = await applyMovement(tx, {
            productId: p.id,
            type: 'LOSS',
            quantity: qty,
            userId: stockist.id,
            note: pick(LOSS_REASONS),
            at: when,
          });
          await audit(
            tx,
            actor(stockist),
            'stock.adjust',
            'product',
            p.id,
            { type: 'LOSS', quantity: m.quantity, note: m.note },
            when,
          );
        });
        stock.set(p.id, stock.get(p.id)! - qty);
      }
    }

    // Vendas do dia: sazonalidade semanal + crescimento ao longo do período
    const growth = 0.8 + (0.4 * d) / DAYS;
    const count = Math.round(26 * WEEKDAY_FACTOR[wd]! * growth * (0.85 + rand() * 0.3));
    const times = Array.from({ length: count }, () => between(8 * 60, 20 * 60 + 30)).sort(
      (a, b) => a - b,
    );

    for (const minute of times) {
      const when = at(day, minute);
      if (when > now) break;
      const lines = new Map<string, number>();
      const itemCount = Math.min(1 + Math.floor(-Math.log(1 - rand()) * 2.2), 8);
      for (let k = 0; k < itemCount; k++) {
        const p = weighted(products, (x) => x.popularity ** 1.6);
        const qty = p.cat === 'BEB' && chance(0.3) ? between(2, 6) : chance(0.15) ? 2 : 1;
        const wanted = (lines.get(p.id) ?? 0) + qty;
        if (wanted <= stock.get(p.id)!) lines.set(p.id, wanted);
      }
      if (!lines.size) continue;

      const items = [...lines].map(([productId, quantity]) => ({ productId, quantity }));
      const subtotal = items.reduce(
        (s, i) => s + products.find((p) => p.id === i.productId)!.priceCents * i.quantity,
        0,
      );
      const discountCents = chance(0.08)
        ? Math.floor((subtotal * between(3, 10)) / 100 / 50) * 50
        : 0;
      const seller = weighted([seller1, seller2, manager], (u) =>
        u === manager ? 1 : u === seller1 ? 6 : 4,
      );
      const paymentMethod = weighted<PaymentMethod>(
        ['PIX', 'DEBIT', 'CREDIT', 'CASH'],
        (m) => ({ PIX: 42, DEBIT: 24, CREDIT: 20, CASH: 14 })[m],
      );

      const sale = await createSale(
        {
          items,
          discountCents,
          paymentMethod,
          customerName: chance(0.18) ? pick(CUSTOMERS) : null,
        },
        actor(seller),
        { at: when },
      );
      sales++;
      for (const i of items) stock.set(i.productId, stock.get(i.productId)! - i.quantity);

      if (chance(0.015)) {
        const cancelAt = new Date(when.getTime() + between(2, 25) * 60_000);
        if (cancelAt < now) {
          await cancelSale(sale.id, pick(CANCEL_REASONS), actor(manager), { at: cancelAt });
          for (const i of items) stock.set(i.productId, stock.get(i.productId)! + i.quantity);
          cancels++;
        }
      }
    }

    // Inventário mensal: pequenas divergências de contagem
    if (d > 0 && d % 30 === 0) {
      for (const p of products.filter(() => chance(0.12))) {
        const diff = between(1, 2);
        const type = chance(0.5) && stock.get(p.id)! >= diff ? 'ADJUSTMENT_OUT' : 'ADJUSTMENT_IN';
        const when = at(day, 21 * 60);
        await prisma.$transaction(async (tx) => {
          await applyMovement(tx, {
            productId: p.id,
            type,
            quantity: diff,
            userId: stockist.id,
            note: 'Inventário mensal: divergência de contagem',
            at: when,
          });
          await audit(
            tx,
            actor(stockist),
            'stock.adjust',
            'product',
            p.id,
            { type, quantity: diff },
            when,
          );
        });
        stock.set(p.id, stock.get(p.id)! + (type === 'ADJUSTMENT_IN' ? diff : -diff));
      }
    }

    if (d % 20 === 0)
      process.stdout.write(`  dia ${d + 1}/${DAYS}: ${sales} vendas, ${purchases} entradas\n`);
  }

  // Um produto descontinuado no fim do período
  await prisma.product.update({ where: { sku: 'PAD-003' }, data: { active: false } });

  for (const u of [admin, manager, seller1, seller2, stockist]) {
    await prisma.user.update({
      where: { id: u.id },
      data: { lastLoginAt: at(today, between(7 * 60, 9 * 60)) },
    });
  }

  // Conferência dos invariantes
  const [check] = await prisma.$queryRaw<{ mismatches: number }[]>`
    SELECT COUNT(*)::int AS mismatches FROM products p
    WHERE p.stock_qty <> COALESCE((SELECT SUM(quantity) FROM stock_movements m WHERE m.product_id = p.id), 0)`;
  if (check?.mismatches)
    throw new Error(`${check.mismatches} produtos com saldo divergente do livro-razão`);

  console.log(
    `Pronto em ${((Date.now() - started) / 1000).toFixed(1)}s: ${products.length} produtos, ${purchases} entradas, ` +
      `${sales} vendas (${cancels} canceladas). Saldo = livro-razão em todos os produtos.`,
  );
  console.log(`Acesse com admin@balcao.dev / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
