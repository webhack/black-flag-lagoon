'use strict';
// ───────────────────────── Порты: посёлок с причалом, цены, капитаны, жители ─────────────────────────
// Координаты порта: v — в сторону моря, u — вдоль берега. Место и рельеф готовит World.harbours().
const PIER = { w: 2.6, v0: -6, v1: 48, y: 2.2 };
const STALLS = [4, 8.6, 13.2], TABLES = [[-12.6, -10.9], [-7.2, -11.3]];
// Заведения: at — точка под вывеской, cam/look — вид, когда заведение выбрано (u, высота, v)
const PLACES = {
  yard: { name: 'Верфь', at: [25.5, 8, -17.5], cam: [19, 6.6, 2.5], look: [25, 4.2, -17] },
  tavern: { name: 'Таверна', at: [-9, 13, -16], cam: [-3.5, 6.2, 4.5], look: [-9.2, 5, -16] },
  market: { name: 'Рынок', at: [8.6, 7.2, -11.4], cam: [4.5, 5.8, 1.5], look: [8.8, 4.1, -12] },
  sails: { name: 'Парусный мастер', at: [1, 4, 12], cam: [21, 12.5, 55], look: [-7, 11, 28] },
};
// Краски для парусов: c — цвет (линейный), k — множитель цены
const DYES = {
  black: { name: 'Чёрный', c: [.1, .09, .088], k: 1 }, white: { name: 'Белый', c: [.92, .89, .82], k: 1 }, sand: { name: 'Песочный', c: [.8, .6, .34], k: 1 },
  red: { name: 'Багровый', c: [.55, .03, .025], k: 1.3 }, green: { name: 'Зелёный', c: [.05, .3, .1], k: 1.3 }, blue: { name: 'Синий', c: [.035, .13, .5], k: 1.4 },
  teal: { name: 'Бирюзовый', c: [.04, .42, .42], k: 1.6 }, gold: { name: 'Золотой', c: [.95, .52, .05], k: 1.8 }, purple: { name: 'Пурпурный', c: [.28, .05, .4], k: 2 },
};

function buildPort() {
  const m = new MeshBuilder(), PL = [2.3, 2.1, 1.75], ST = [1.15, 1.1, 1.02], DK = [.55, .47, .4], WD = [1.5, 1.35, 1.15];
  // Поставить только что построенное (вершины с n0) на место: поворот вокруг Y и сдвиг
  const put = (n0, x, y, z, a) => { const c = Math.cos(a), s = Math.sin(a), V = m.v; for (let i = n0; i < m.n; i++) for (const [o, t] of [[0, 1], [3, 0]]) { const k = i * 14 + o, X = V[k], Z = V[k + 2]; V[k] = X * c + Z * s + x * t; V[k + 1] += y * t; V[k + 2] = -X * s + Z * c + z * t; } };
  const ground = v => 2.8 + Math.max(0, -v - 8) * .045;
  const house = (u, v, a, w, d, h, rh, wall, roof, shut) => {
    const n0 = m.n; m.box([0, h / 2 - .75, 0], [w, h + 1.5, d], wall, 16); m.box([0, .1, 0], [w + .3, .9, d + .3], ST, 16);
    for (const x of [-1, 1]) { for (const z of [-1, 1]) m.box([x * w / 2, h / 2, z * d / 2], [.3, h, .3], DK, 0); m.i.push(m.vert([x * w / 2, h, -d / 2], [x, 0, 0], wall, [0, 0], [0, 0], 16), m.vert([x * w / 2, h, d / 2], [x, 0, 0], wall, [0, 0], [0, 0], 16), m.vert([x * w / 2, h + rh, 0], [x, 0, 0], wall, [0, 0], [0, 0], 16)); }
    for (const z of [-1, 1]) {
      m.box([0, h - .12, z * d / 2], [w, .26, .3], DK, 0); if (h > 4) m.box([0, h * .5, z * d / 2], [w, .2, .28], DK, 0);
      // Крыша из рядов дранки, каждый ряд чуть приподнят над нижним
      const R = 8, D = d / 2 + .7, H = rh * (D / (d / 2)); m.grid((x, q) => [(x - .5) * (w + 1), h + rh - H * q - .03, z * D * q], 1, 1, V3.mul(roof, .5), 0); for (let r = 0; r < R; r++) { const t = [1 + (r % 2) * .14 - .07, 1, 1]; m.grid((x, q) => { const k = (r + q * 1.12) / R; return [(x - .5) * (w + 1.1), h + rh - H * k + .06 + q * .1, z * D * k]; }, 1, 1, V3.mul(roof, t[0]), 0); }
      const N = Math.max(2, Math.floor(w / 2.6)); for (let i = 0; i < N; i++) for (let fl = 0; fl < (h > 4 ? 2 : 1); fl++) {
        const x = ((i + .5) / N - .5) * w, y = 1.55 + fl * h * .5; if (z > 0 && !fl && i === (N >> 1)) { m.box([x, 1.05, z * d / 2 + .05], [1.15, 2.1, .14], [.8, .6, .45], 0); m.box([x, 2.2, z * d / 2 + .08], [1.45, .18, .2], DK, 0); continue; }
        m.box([x, y, z * d / 2 + z * .03], [.8, .95, .06], [.2, .105, .035], 4); m.box([x, y, z * d / 2 + z * .07], [.07, .95, .05], DK, 0); m.box([x, y, z * d / 2 + z * .07], [.8, .07, .05], DK, 0); m.box([x, y - .54, z * d / 2 + z * .1], [1, .1, .22], DK, 0);
        for (const q of [-1, 1]) m.box([x + q * .64, y, z * d / 2 + z * .06], [.42, 1, .07], shut, 0);
      }
    }
    m.cyl([0, h + rh + .02, 0], [0, h + rh + .03, 0], .01, .01, 3, DK, 0); m.box([w * .3, h + rh * .75, -d * .18], [.8, rh * 1.2 + .5, .8], ST, 16); put(n0, u, ground(v), v, a);
  };
  const barrel = (x, y, z, s = 1) => { m.cyl([x, y, z], [x, y + .5 * s, z], .3 * s, .37 * s, 10, [1.1, .9, .7], 0); m.cyl([x, y + .5 * s, z], [x, y + s, z], .37 * s, .3 * s, 10, [1.1, .9, .7], 0); for (const h of [.18, .82]) m.cyl([x, y + h * s - .03, z], [x, y + h * s + .03, z], .355 * s, .355 * s, 10, [.09, .09, .1], 3); };
  const crate = (x, y, z, s, a = 0) => { const n0 = m.n; m.box([0, s / 2, 0], [s, s, s], [1.35, 1.2, 1], 0); for (const q of [-1, 1]) for (const r of [-1, 1]) m.box([q * s * .46, s / 2, r * s * .5], [s * .12, s, .05], DK, 0); put(n0, x, y, z, a); };
  const lamp = (x, y, z) => { m.cyl([x, y, z], [x, y + 2.9, z], .07, .055, 6, DK, 0); m.box([x, y + 2.86, z + .28], [.07, .07, .6], DK, 0); m.box([x, y + 2.55, z + .5], [.2, .3, .2], [1, .52, .16], 4); m.box([x, y + 2.74, z + .5], [.28, .06, .28], [.06, .06, .06], 3); };
  // Причал: доски поперёк, прогоны, сваи
  for (let z = -9.5, i = 0; z < PIER.v1; z += .5, i++) { const k = 1 + (i * 37 % 11 - 5) * .035; m.box([(i * 13 % 7 - 3) * .025, PIER.y - .06, z], [5.2, .12, .44], [WD[0] * k, WD[1] * k, WD[2] * k], 0); }
  for (const s of [-1, 1]) { m.box([s * 2.1, PIER.y - .3, 19], [.3, .36, 58], DK, 0); for (let z = 1; z < 49; z += 5.85) { m.cyl([s * 2.55, -11, z], [s * 2.5, PIER.y + (z > 40 ? 1.3 : .75), z], .25, .22, 8, [.8, .72, .62], 0); m.cyl([s * 2.5, PIER.y + .35, z], [s * 2.5, PIER.y + .55, z], .27, .27, 8, [.4, .32, .2], 3); } }
  for (let z = 6.85; z < 49; z += 11.7) m.cyl([-2.5, -2.5, z], [2.5, 1.7, z], .12, .12, 5, DK, 0);
  for (const [z, s] of [[4, 1], [18, -1], [32, 1], [46, -1]]) lamp(s * 2.2, PIER.y, z);
  crate(-1.6, PIER.y, 11, 1, .2); crate(-1.5, PIER.y, 12.3, .8, .5); crate(-1.6, PIER.y + 1, 11.1, .7, .7); barrel(1.7, PIER.y, 24); barrel(1.6, PIER.y, 25, .9); barrel(-1.7, PIER.y, 38); crate(1.5, PIER.y, 39.5, .9, .3);
  // Набережная
  m.box([0, -.75, -6.4], [66, 7.2, 5.4], ST, 16); m.box([0, 2.88, -3.85], [66, .2, .5], [.95, .9, .82], 16); for (let u = -30; u <= 30; u += 7.5) if (Math.abs(u) > 4) m.cyl([u, 2.8, -4.4], [u, 3.35, -4.4], .14, .19, 8, [.1, .1, .11], 3);
  for (const u of [-24, -9, 9, 24]) lamp(u, 2.85, -8.2);
  for (const [x, z, s, a] of [[13, -7.6, 1.2, .1], [14.4, -7.4, 1, .6], [13.6, -8.9, .9, .3], [-14, -7.5, 1.1, .4], [-15.5, -7.8, .9, 1], [20, -7.8, 1, .2]]) crate(x, 2.85, z, s, a); crate(13.4, 4.05, -7.7, .8, .5); for (const [x, z] of [[-17.5, -7.4], [-18.3, -7.9], [-17.7, -8.6], [6.5, -8.4], [7.3, -8]]) barrel(x, 2.85, z);
  // Дома: таверна, склады, жильё
  const red = [1.5, .62, .42], brn = [.95, .72, .55], gry = [.8, .78, .76], BL = [.35, .75, 1.1], GR = [.5, 1, .55], RD = [1.5, .5, .35];
  house(-9, -17, .06, 11, 7.5, 5.8, 3.2, PL, red, GR); house(8, -18, -.05, 9.5, 7, 3.4, 2.7, [2.4, 1.9, 1.3], brn, BL); house(-23.5, -25, .3, 8, 6.5, 3.2, 2.6, [2.2, 2.1, 1.95], brn, RD); house(0, -31, .02, 8.5, 6.5, 5.4, 2.8, [2.5, 2.2, 1.6], red, BL);
  house(14, -33, -.22, 8, 6.5, 3.3, 2.7, PL, gry, GR); house(-13.5, -36, .16, 7.5, 6, 3.2, 2.6, [2.4, 1.7, 1.35], red, BL); house(28.5, -31, -.5, 8, 6, 3.3, 2.5, PL, red, RD); house(-31, -38, .4, 7, 6, 3.1, 2.5, [2.3, 2.2, 1.9], gry, GR);
  { const n0 = m.n; m.box([0, 0, 0], [.1, .1, 1.5], DK, 0); m.box([0, -.65, .75], [.08, .95, 1.15], [2, 1.35, .6], 0); put(n0, -7.4, 6.9, -13, 0); } // вывеска таверны
  // Рынок: прилавки под полосатыми навесами
  STALLS.forEach((u, i) => {
    const y = 2.8, v = -11.4, A = [[.62, .1, .07], [.08, .22, .42], [.5, .32, .07]][i], B = [.72, .66, .54]; m.box([u, y + .5, v], [2.8, 1, .9], WD, 0); m.box([u, y + 1.03, v], [3, .08, 1.1], DK, 0);
    for (const s of [-1, 1]) { m.cyl([u + s * 1.4, y, v + .6], [u + s * 1.4, y + 2.3, v + .6], .06, .06, 6, DK, 0); m.cyl([u + s * 1.4, y, v - 1.3], [u + s * 1.4, y + 2.9, v - 1.3], .06, .06, 6, DK, 0); }
    for (let k = 0; k < 8; k++) m.grid((x, q) => [u + (k + x - 4) * .39, y + 2.92 - q * .68 - Math.sin(q * Math.PI) * .1, v - 1.4 + q * 2.35], 1, 4, k % 2 ? A : B, 3);
    if (i === 0) for (let k = 0; k < 14; k++) m.ball([u - 1.1 + (k % 7) * .36, y + 1.15 + (k > 6 ? .05 : 0), v - .2 + (k > 6 ? .35 : 0)], [.14, .13, .14], 7, 5, k % 3 ? [.62, .25, .03] : [.4, .42, .05]);
    else if (i === 1) for (let k = 0; k < 5; k++) m.cyl([u - 1.1 + k * .55, y + 1.18, v - .35], [u - 1.1 + k * .55, y + 1.18, v + .35], .14, .14, 9, [[.4, .06, .06], [.08, .2, .4], [.5, .4, .12], [.12, .3, .16], [.35, .1, .3]][k], 3);
    else for (let k = 0; k < 4; k++) { m.cyl([u - .95 + k * .63, y + 1.05, v], [u - .95 + k * .63, y + 1.35, v], .2, .27, 9, [1.3, 1.1, .8], 0); m.ball([u - .95 + k * .63, y + 1.35, v], [.23, .12, .23], 8, 5, [[.55, .22, .04], [.6, .42, .06], [.3, .1, .05], [.62, .58, .5]][k]); }
  });
  // Столы у таверны: бочка, круглая столешница, кружки
  for (const [u, v] of TABLES) { barrel(u, 2.85, v, .8); m.cyl([u, 3.62, v], [u, 3.7, v], .62, .62, 14, WD, 0); for (let k = 0; k < 3; k++) { const a = k * 2.1 + u; m.cyl([u + Math.cos(a) * .36, 3.7, v + Math.sin(a) * .36], [u + Math.cos(a) * .36, 3.86, v + Math.sin(a) * .36], .06, .065, 7, [.5, .42, .2], 3); } }
  // Верфь: корпус на стапеле и навес
  { const n0 = m.n, L = 15; m.box([0, .7, 0], [.4, .5, L], WD, 0); for (let i = 0; i <= 10; i++) { const t = i / 10, z = (t - .5) * L, w = 2.5 * Math.pow(Math.sin(Math.PI * (.12 + t * .76)), .6), P = q => [w * Math.sin(q * 1.5), .75 + 3 * (1 - Math.cos(q * 1.5)), z]; for (const s of [-1, 1]) for (let j = 0; j < 5; j++) { const a = P(j / 5), b = P((j + 1) / 5); m.cyl([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], .13, .12, 5, [1.7, 1.45, 1.1], 0); } }
    for (const s of [-1, 1]) for (let j = 0; j < 5; j++) m.grid((x, y) => { const t = lerp(.03, .97, x), w = 2.6 * Math.pow(Math.sin(Math.PI * (.12 + t * .76)), .6), q = (j + y * .92) / 9; return [s * w * Math.sin(q * 1.5), .73 + 3 * (1 - Math.cos(q * 1.5)), (t - .5) * L]; }, 10, 1, [1.8, 1.5, 1.1], 0);
    for (const z of [-5, 0, 5]) for (const s of [-1, 1]) m.cyl([s * 3.4, -.4, z], [s * 2.2, 2.4, z], .11, .11, 5, DK, 0); put(n0, 25.5, 2.9, -17.5, .12); }
  // Кран на набережной
  m.cyl([-5.4, 2.8, -6.6], [-5.4, 9.2, -6.6], .28, .22, 8, DK, 0); m.cyl([-5.4, 5, -6.6], [-5.4, 10.4, .6], .17, .13, 6, DK, 0); m.cyl([-5.4, 9.1, -6.6], [-5.4, 10.3, .5], .035, .035, 4, [.4, .32, .2], 3); m.cyl([-5.4, 10.3, .5], [-5.4, 5.4, .5], .035, .035, 4, [.4, .32, .2], 3); crate(-5.4, 4.5, .5, .95, .4);
  // Башня с флагом: видно издалека
  { const x = -32, z = -13, y = 2.4; m.cyl([x, y - 5, z], [x, y + 11.5, z], 4.3, 3.3, 18, [1.35, 1.28, 1.15], 16); m.cyl([x, y + 11, z], [x, y + 12, z], 3.9, 3.9, 18, ST, 16); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, n0 = m.n; m.box([0, 0, 3.6], [1.15, 1.1, .6], ST, 16); put(n0, x, y + 12.5, z, a); } for (const a of [0, 1.1, 2.4]) { const n0 = m.n; m.box([0, 0, 3.72], [.45, 1.1, .2], [.03, .028, .025], 3); put(n0, x, y + 7, z, a); }
    m.box([x + 4.05, y + 1.2, z], [.3, 2.5, 1.4], [.8, .6, .45], 0); m.cyl([x, y + 12, z], [x, y + 23, z], .14, .09, 7, DK, 0); m.grid((u, v) => [x, y + 19.2 + v * 3.6, z + .1 + u * 5.6], 18, 5, [1, 1, 1], 2, { aux: () => [x, z] }); }
  return m;
}

// ───────── Капитаны: каждый даёт кораблю постоянное умение ─────────
const CAPTAINS = [
  { id: 'wind', name: 'Мария Ветер', skill: 'Попутный ветер', text: 'корабль идёт на 20% быстрее', price: 220, m: { speed: 1.2 } },
  { id: 'gun', name: 'Бешеный Том', skill: 'Беглый огонь', text: 'пушки заряжают на 25% быстрее', price: 260, m: { reload: .75 } },
  { id: 'eye', name: 'Одноглазый Хуан', skill: 'Меткий глаз', text: 'разброс ядер вдвое меньше', price: 200, m: { err: .5 } },
  { id: 'sword', name: 'Рыжая Бет', skill: 'Гроза абордажа', text: 'в рукопашной команда дерётся в полтора раза сильнее', price: 240, m: { board: 1.5 } },
  { id: 'helm', name: 'Старый Ван Дейк', skill: 'Крутой разворот', text: 'корабль поворачивает на 35% быстрее', price: 180, m: { turn: 1.35 } },
  { id: 'iron', name: 'Железный Олаф', skill: 'Крепкий борт', text: 'корпус получает на 25% меньше урона', price: 280, m: { armor: .75 } },
  { id: 'bosun', name: 'Боцман Нгози', skill: 'Золотые руки', text: 'паруса ставят вдвое быстрее и чинят прямо в море', price: 170, m: { sail: 2, mend: 6 } },
  { id: 'trade', name: 'Хитрый Соломон', skill: 'Нюх на золото', text: 'груз продаётся на 40% дороже, а ремонт и наём на 20% дешевле', price: 250, m: { sell: 1.4, price: .8 } },
];

// ───────── Товары: единица любого груза занимает одно место в трюме, price — средняя цена ─────────
const GOODS = { silver: { name: 'Серебро', price: 24 }, spice: { name: 'Пряности', price: 16 }, cloth: { name: 'Ткани', price: 12 }, tobacco: { name: 'Табак', price: 10 }, rum: { name: 'Ром', price: 8 }, sugar: { name: 'Сахар', price: 6 } };
const CARGO = { merchant: ['sugar', 'sugar', 'tobacco', 'cloth', 'spice', 'rum'], navy: ['rum', 'rum', 'cloth', 'silver'], rival: ['rum', 'tobacco', 'sugar', 'silver'] };

const Ports = {
  names: ['Тортуга', 'Порт-Ройал', 'Нассау', 'Сен-Мари', 'Рока-Негра', 'Кампече'],
  MAN: 8, BASE: { sloop: 120, brig: 320, galleon: 800 }, // золото: матрос; ремонт полностью разбитого корпуса
  toLocal(q, x, z) { const dx = x - q.x, dz = z - q.z; return [dx * q.fz - dz * q.fx, dx * q.fx + dz * q.fz]; },
  toWorld(q, u, v) { return [q.x + u * q.fz + v * q.fx, q.z - u * q.fx + v * q.fz]; },
  // Лучшая скидка среди капитанов эскадры
  best(g, k, low) { let r = 1; for (const s of g.ships) if (s.alive && s.faction === 'player') r = low ? Math.min(r, s.mod(k)) : Math.max(r, s.mod(k)); return r; },
  repairCost(g, s) { return Math.ceil(this.BASE[s.type] * ((1 - s.hull / s.maxHull) + .4 * (1 - s.rig)) * this.best(g, 'price', true)); },
  manCost(g) { return Math.ceil(this.MAN * this.best(g, 'price', true)); },
  DYE: { sloop: 60, brig: 110, galleon: 200 },
  dyeCost(g, s, k) { return Math.ceil(this.DYE[s.type] * DYES[k].k * this.best(g, 'price', true)); },
  capCost(g, c) { return Math.ceil(c.price * this.best(g, 'price', true)); },
  // ───────── Трюм эскадры: у флагмана весь, у остальных половина (вторую занимают порох и припасы) ─────────
  holdOf: s => s.isPlayer ? s.cls.hold : s.cls.hold / 2,
  cap(g) { let n = 0; for (const s of g.ships) if (s.alive && s.faction === 'player' && !(g.choice && g.choice.s === s)) n += this.holdOf(s); return n; },
  used(h) { let n = 0; for (const k in h) n += h[k]; return n; },
  // Груз захваченного корабля: купцы набиты доверху, у военных места меньше
  cargo(s, rich) { const c = {}, kinds = rich ? ['silver', 'silver', 'spice'] : s.kinds || CARGO[s.faction] || CARGO.rival; let n = Math.round(s.cls.hold * (s.faction === 'merchant' ? rnd(.85, 1.1) : rich ? 1 : rnd(.5, .75))); while (n > 0) { const k = pick(kinds), q = Math.min(n, Math.ceil(s.cls.hold * rnd(.15, .35))); c[k] = (c[k] || 0) + q; n -= q; } return c; },
  list(c) { return Object.keys(GOODS).filter(k => c[k]).map(k => `${tr(GOODS[k].name).toLowerCase()} ${c[k]}`).join(', '); },
  // Погрузка: если места не хватает, за борт идёт самое дешёвое. Возвращает, сколько не поместилось
  stow(g, add) { const all = {}; let room = this.cap(g), over = 0; for (const k in GOODS) { const n = (g.hold[k] || 0) + (add[k] || 0), t = Math.min(n, room); if (t) all[k] = t; room -= t; over += n - t; } g.hold = all; return over; },
  // Потопленный корабль уносит свою долю груза
  lose(g, share) { const n = this.used(g.hold); for (const k in g.hold) { g.hold[k] = Math.floor(g.hold[k] * (1 - share)); if (!g.hold[k]) delete g.hold[k]; } this.stow(g, {}); return n - this.used(g.hold); },
  price(g, q, k) { return Math.max(1, Math.round(GOODS[k].price * q.rate[k] * this.best(g, 'sell'))); },
  value(g, q) { let v = 0; for (const k in g.hold) v += g.hold[k] * this.price(g, q, k); return v; },
  // Кто ищет место в порту. Капитан сидит только в одном порту, новый приходит через несколько минут плавания, а не при каждом заходе
  HANDS: 14, // больше матросов порт не соберёт
  busy(g) { return new Set([...g.ships.filter(s => s.alive && s.cap).map(s => s.cap.id), ...World.ports.flatMap(q => (q.caps || []).map(c => c.id))]); },
  newcomer(g, q) { const B = this.busy(g), P = CAPTAINS.filter(c => !B.has(c.id)); if (!P.length) return; if (q.caps.length > 1) q.caps.splice(Math.random() * q.caps.length | 0, 1); q.caps.push(pick(P)); },
  fresh(g) { g.ships = []; for (const q of World.ports) { q.caps = []; q.hands = q.foe ? 0 : 9 + (Math.random() * 5 | 0); q.capT = rnd(360, 600); } for (const q of World.ports) if (!q.foe) for (let i = 0; i < 2; i++) this.newcomer(g, q); },
  // Идёт только время в море: стоянка у причала запас не пополняет
  trickle(dt, g) { for (const q of World.ports) if (!q.foe) { q.hands = Math.min(this.HANDS, q.hands + dt / 24); if (g.seaT > q.capT) { q.capT = g.seaT + rnd(360, 600); this.newcomer(g, q); } } },

  // Причал для кораблей твёрдый
  block(s, dt) {
    for (const q of World.ports) {
      if (Math.abs(s.x - q.x) > 90 || Math.abs(s.z - q.z) > 90) continue; const c = s.cls, f = s.fwd;
      for (const k of [.5, .25, 0, -.25, -.48]) {
        const [u, v] = this.toLocal(q, s.x + f[0] * c.L * k, s.z + f[1] * c.L * k), hw = PIER.w + c.B * .45 * (1.1 - Math.abs(k)); if (v < PIER.v0 || v > PIER.v1 + .6 || Math.abs(u) > hw) continue;
        const pu = hw - Math.abs(u), pv = PIER.v1 + .6 - v, side = pu < pv, d = Math.min(side ? pu : pv, 14 * dt), sg = u < 0 ? -1 : 1; if (side) { s.x += q.fz * sg * d; s.z -= q.fx * sg * d; } else { s.x += q.fx * d; s.z += q.fz * d; } s.speed *= Math.exp(-dt * 1.2);
      }
    }
  },

  // ───────── Жители: у каждого своё дело, next() выдаёт следующую точку маршрута ─────────
  ground(u, v) { return Math.abs(u) < 2.65 && v > -3.6 ? PIER.y + .03 : v > -9.2 ? 2.87 : 2.68 + Math.max(0, -v - 8) * .045; },
  person(p, next, o = {}) { const r = Math.random; return Object.assign({ next, u: p[0], w: p[1], tu: p[0], tw: p[1], job: 0, face: null, yaw: r() * TAU, act: 0, nx: 0, st: 1, ph: r() * 9, t: r() * 4, v0: rnd(1, 1.3), scale: 1.05 * (.94 + r() * .12), col: pick([[.3, .24, .16], [.45, .42, .35], [.12, .18, .24], [.33, .1, .07], [.16, .2, .11], [.4, .3, .12]]), v: (r() < .2 ? 0 : r() < .5 ? 1 : 2) | (r() < .5 ? 4 : 0) | (r() * 4 | 0) << 3 | (r() * 3 | 0) << 5 | (r() < .3 ? 128 : 0) | (r() < .5 ? 256 : 0) }, o); },
  crowd() {
    const M = [], go = (u, w, job, t, face) => ({ u, w, job, t, face }), P = (...a) => M.push(this.person(...a));
    // Грузчики носят ящики с причала на набережную
    for (let i = 0; i < 4; i++) { const R = [go(rnd(-1, -.3), 36 - i * 3, ACT.haul, 2, 0), go(rnd(-.7, .7), -5.6, 0, 0), go(17.5 + rnd(-1, 1), -6.2, ACT.haul, 1.6, 2.4), go(rnd(.2, .9), -5.8, 0, 0)]; let k = i; const s = R[(i + 3) % 4]; P([s.u, s.w], m => { const q = R[k++ % 4]; m.carry = (k % 4) === 2 || (k % 4) === 3; return q; }, { v0: 1.35 }); }
    // Плотники на верфи
    const Y = [[21.4, -14.2], [21.3, -19.5], [29.7, -15.4], [29.6, -21], [25.2, -8.9]]; for (let i = 0; i < 4; i++) P(Y[i], () => { const [u, w] = pick(Y); return go(u, w, pick([ACT.ram, ACT.ram, ACT.haul]), rnd(6, 14), Math.atan2(25.5 - u, -17.5 - w)); });
    // Торговцы за прилавками и покупатели
    for (const u of STALLS) P([u, -12.5], () => go(u + rnd(-.8, .8), -12.5, pick([0, 0, ACT.swab]), rnd(3, 8), 0)); for (let i = 0; i < 5; i++) P([rnd(3, 14), -9.8], () => { const u = pick(STALLS) + rnd(-1, 1); return Math.random() < .75 ? go(u, -10.2 + rnd(-.1, .3), 0, rnd(3, 8), Math.PI + rnd(-.3, .3)) : go(rnd(-20, 16), rnd(-9, -6), 0, rnd(1, 4)); });
    // Компании у столов таверны
    for (const [u, w] of TABLES) for (let i = 0; i < 3; i++) { const a = i * 2.1 + .5 + u, x = u + Math.sin(a) * 1.02, z = w + Math.cos(a) * 1.02; P([x, z], () => go(x, z, 0, rnd(5, 12), a + Math.PI)); }
    // Прохожие, один драит причал
    for (let i = 0; i < 5; i++) P([rnd(-29, 18), rnd(-8.6, -5.4)], () => go(rnd(-29, 29), rnd(-8.6, -5.4), pick([0, 0, 0, ACT.spy]), rnd(1, 6))); P([1.2, 20], () => go(rnd(-1, 1.2), rnd(2, 45), ACT.swab, rnd(6, 12)));
    return M;
  },
  // Нанятые матросы выходят из таверны и бегут по причалу к кораблю
  recruit(q, n) { if (q.men) for (let i = 0; i < Math.min(n, 9); i++) { const R = [[-6 + rnd(-.5, .5), -8.5], [rnd(-.8, .8), -5.5], [rnd(-1.2, .4), rnd(22, 32)], [-1.9, rnd(24, 31)]]; let k = 0; q.men.push(this.person([-9 + rnd(-.4, .4), -12.6 + i * .25], m => { const p = R[k++]; if (!p) { m.gone = true; return { u: m.u, w: m.w, job: 0, t: 1 }; } return { u: p[0], w: p[1], job: 0, t: 0 }; }, { v0: rnd(2.3, 2.9), t: i * .45 })); } },
  update(dt, cam) {
    for (const q of World.ports) {
      if (Math.hypot(q.x - cam[0], q.z - cam[2]) > 260) { q.men = null; continue; } if (!q.men) { q.men = q.foe && (q.alert > 0 || q.sack > 0 || q.hp <= 0) ? Towns.guard(q) : this.crowd(); q.gulls = Array.from({ length: 7 }, () => ({ r: rnd(9, 30), h: rnd(12, 25), a: rnd(TAU), s: rnd(.16, .3) * (Math.random() < .5 ? -1 : 1), u: rnd(-18, 18), w: rnd(-12, 30), ph: rnd(9) })); }
      for (const m of q.men) {
        if (m.nx !== m.act) { m.st -= dt * 6; if (m.st <= 0) { m.st = 0; m.act = m.nx; } } else m.st = Math.min(1, m.st + dt * 5);
        const du = m.tu - m.u, dw = m.tw - m.w, d = Math.hypot(du, dw);
        if (d > .12) { const st = Math.min(d, dt * m.v0); m.u += du / d * st; m.w += dw / d * st; m.ph += st * 3.9; m.yaw += angDiff(Math.atan2(du, dw), m.yaw) * Math.min(1, dt * 8); m.nx = ACT.walk; }
        else { if (m.t > .05) m.nx = m.job; if (m.face != null) m.yaw += angDiff(m.face, m.yaw) * Math.min(1, dt * 5); m.ph += dt * (m.nx ? 3 : 1.4); if ((m.t -= dt) <= 0) { const g = m.next(m); m.tu = g.u; m.tw = g.w; m.job = g.job; m.t = g.t; m.face = g.face; } }
      }
      q.men = q.men.filter(m => !m.gone);
      const smoke = (u, y, v) => { const [x, z] = this.toWorld(q, u, v); Render.emit(0, 1, [x, y, z], [0, 1.6, 0], { spread: .25, life: 4, size: .55 }); }; if (Math.random() < dt * 5) smoke(-5.8, 13.2, -18.5); if (Math.random() < dt * 3) smoke(2.5, 12.4, -32.2);
    }
  },
  instances(I, t) {
    for (const q of World.ports) if (q.men) {
      for (const m of q.men) { const [x, z] = this.toWorld(q, m.u, m.w), y = this.ground(m.u, m.w), a = q.yaw + m.yaw; Crew.push(I, [x, y, z], m, a, 0, 0, m.act, m.st, m.ph); if (m.carry) I.crate.push(x + Math.sin(a) * .42, y + 1.02, z + Math.cos(a) * .42, .33, a, 0, 0, 1, 1, 1, 1, 0); }
      // Чайки: два крыла и тело
      for (const g of q.gulls) { if (Weather.k > .4) break; const a = g.a + t * g.s, [x, z] = this.toWorld(q, g.u + Math.sin(a) * g.r, g.w + Math.cos(a) * g.r), yaw = q.yaw + a + (g.s > 0 ? Math.PI / 2 : -Math.PI / 2), y = g.h + Math.sin(t * .5 + g.ph) * 1.5, f = Math.sin(t * 7 + g.ph) * (.3 + .3 * Math.sin(t * .8 + g.ph)) - .12, W = [4.2, 4.3, 4.6]; for (const s of [1, -1]) { const wy = yaw + s * Math.PI / 2, c = Math.cos(f) * .4; I.plank.push(x + Math.sin(wy) * c, y - Math.sin(f) * .4, z + Math.cos(wy) * c, .95, wy, f, 0, 1.2, ...W, 1); } I.plank.push(x, y - .03, z, .9, yaw, 0, 0, .9, ...W, 1); }
    }
  },
};
