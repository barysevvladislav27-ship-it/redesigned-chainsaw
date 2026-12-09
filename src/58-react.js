/* ---------- тренажёр ОВР и таблица Менделеева (вкладка «Реакции» в химии) ----------
   Реакция решается в 4 шага: продукты (с ловушками), степени окисления, электронный баланс, коэффициенты.
   Весы показываются только после «Проверить». Ошибка или подсказка — минус звезда. Звёзды хранятся в этом браузере (study:rx) */
const RX_STEPS = ['Продукты', 'Степени окисления', 'Электронный баланс', 'Коэффициенты'];
const RX_ASK = [
  'Что получится? Отметь все продукты. Среди вариантов есть лишние.',
  'У каких элементов меняется степень окисления? Отметь их и поставь: какая была → какая стала.',
  'Кто окислитель, кто восстановитель, сколько электронов (e⁻) и какой множитель (×)?',
  'Расставь коэффициенты. Весы появятся, только когда нажмёшь «Проверить».'];
/* l, r — вещества через |, fake — ловушки, ans — коэффициенты по порядку (слева, потом справа),
   half — [элемент, было, стало, атомов в полуреакции, как пишется, в каком веществе], hint — подсказка к продуктам */
const REACTIONS = [
  { id: 'kmno4hcl', name: 'Перманганат калия и соляная кислота', cond: 'HCl конц.', l: 'KMnO4|HCl', r: 'KCl|MnCl2|Cl2|H2O', fake: 'MnO2|O2|KClO3|H2', ans: [2, 16, 2, 2, 5, 8],
    half: [['Mn', 7, 2, 1, 'Mn⁺⁷ → Mn⁺²', 'KMnO₄'], ['Cl', -1, 0, 2, '2Cl⁻ → Cl₂⁰', 'HCl']], hint: 'Концентрированная HCl восстанавливает перманганат до Mn²⁺, хлорид-ион окисляется до свободного хлора.' },
  { id: 'kmno4so3h', name: 'Перманганат и сульфит в кислой среде', cond: 'кислая среда, H₂SO₄', l: 'KMnO4|Na2SO3|H2SO4', r: 'MnSO4|Na2SO4|K2SO4|H2O', fake: 'MnO2|K2MnO4|SO2|S', ans: [2, 5, 3, 2, 5, 1, 3],
    half: [['Mn', 7, 2, 1, 'Mn⁺⁷ → Mn⁺²', 'KMnO₄'], ['S', 4, 6, 1, 'S⁺⁴ → S⁺⁶', 'Na₂SO₃']], hint: 'В кислой среде перманганат обесцвечивается: марганец уходит в Mn²⁺ (соль MnSO₄). Сульфит окисляется до сульфата.' },
  { id: 'kmno4so3n', name: 'Перманганат и сульфит в нейтральной среде', cond: 'нейтральная среда', l: 'KMnO4|Na2SO3|H2O', r: 'MnO2|Na2SO4|KOH', fake: 'MnSO4|K2MnO4|SO2|S', ans: [2, 3, 1, 2, 3, 2],
    half: [['Mn', 7, 4, 1, 'Mn⁺⁷ → Mn⁺⁴', 'KMnO₄'], ['S', 4, 6, 1, 'S⁺⁴ → S⁺⁶', 'Na₂SO₃']], hint: 'В нейтральной среде выпадает бурый осадок MnO₂ (в кислой было бы Mn²⁺, в щелочной MnO₄²⁻). Калий уходит в KOH.' },
  { id: 'kmno4so3oh', name: 'Перманганат и сульфит в щелочной среде', cond: 'щелочная среда, KOH', l: 'KMnO4|Na2SO3|KOH', r: 'K2MnO4|Na2SO4|H2O', fake: 'MnO2|MnSO4|SO2|K2O', ans: [2, 1, 2, 2, 1, 1],
    half: [['Mn', 7, 6, 1, 'Mn⁺⁷ → Mn⁺⁶', 'KMnO₄'], ['S', 4, 6, 1, 'S⁺⁴ → S⁺⁶', 'Na₂SO₃']], hint: 'В щелочной среде раствор зеленеет: получается манганат K₂MnO₄, марганец принимает всего один электрон.' },
  { id: 'kno2kmno4', name: 'Нитрит калия и перманганат', cond: 'кислая среда, H₂SO₄', l: 'KNO2|KMnO4|H2SO4', r: 'KNO3|MnSO4|K2SO4|H2O', fake: 'NO|NO2|MnO2|N2', ans: [5, 2, 3, 5, 2, 1, 3],
    half: [['N', 3, 5, 1, 'N⁺³ → N⁺⁵', 'KNO₂'], ['Mn', 7, 2, 1, 'Mn⁺⁷ → Mn⁺²', 'KMnO₄']], hint: 'Нитрит здесь восстановитель: окисляется до нитрата. Перманганат в кислой среде, значит Mn²⁺.' },
  { id: 'k2cr2o7hcl', name: 'Дихромат калия и соляная кислота', cond: 'HCl конц.', l: 'K2Cr2O7|HCl', r: 'KCl|CrCl3|Cl2|H2O', fake: 'CrCl2|Cr2O3|O2|H2', ans: [1, 14, 2, 2, 3, 7],
    half: [['Cr', 6, 3, 2, '2Cr⁺⁶ → 2Cr⁺³', 'K₂Cr₂O₇'], ['Cl', -1, 0, 2, '2Cl⁻ → Cl₂⁰', 'HCl']], hint: 'Дихромат в кислой среде восстанавливается до зелёного Cr³⁺. Хлорид-ион окисляется до Cl₂.' },
  { id: 'k2cr2o7h2s', name: 'Дихромат и сероводород', cond: 'кислая среда, H₂SO₄', l: 'K2Cr2O7|H2S|H2SO4', r: 'Cr2(SO4)3|S|K2SO4|H2O', fake: 'SO2|CrSO4|Cr(OH)3|H2', ans: [1, 3, 4, 1, 3, 1, 7],
    half: [['Cr', 6, 3, 2, '2Cr⁺⁶ → 2Cr⁺³', 'K₂Cr₂O₇'], ['S', -2, 0, 1, 'S⁻² → S⁰', 'H₂S']], hint: 'Сероводород окисляется до свободной серы (жёлтая муть). Хром уходит в сульфат хрома(III).' },
  { id: 'k2cr2o7so3', name: 'Дихромат и сульфит', cond: 'кислая среда, H₂SO₄', l: 'K2Cr2O7|Na2SO3|H2SO4', r: 'Cr2(SO4)3|Na2SO4|K2SO4|H2O', fake: 'SO2|S|Cr2O3|CrSO4', ans: [1, 3, 4, 1, 3, 1, 4],
    half: [['Cr', 6, 3, 2, '2Cr⁺⁶ → 2Cr⁺³', 'K₂Cr₂O₇'], ['S', 4, 6, 1, 'S⁺⁴ → S⁺⁶', 'Na₂SO₃']], hint: 'Сульфит окисляется до сульфата, хром(VI) восстанавливается до хрома(III).' },
  { id: 'fecl3ki', name: 'Хлорид железа(III) и иодид калия', cond: 'раствор', l: 'FeCl3|KI', r: 'FeCl2|I2|KCl', fake: 'Fe|FeI3|Cl2|KIO3', ans: [2, 2, 2, 1, 2],
    half: [['Fe', 3, 2, 1, 'Fe⁺³ → Fe⁺²', 'FeCl₃'], ['I', -1, 0, 2, '2I⁻ → I₂⁰', 'KI']], hint: 'Fe³⁺ — слабый окислитель: он только до Fe²⁺, а иодид окисляется до свободного иода. FeI₃ не существует.' },
  { id: 'fecl3h2s', name: 'Хлорид железа(III) и сероводород', cond: 'раствор', l: 'FeCl3|H2S', r: 'FeCl2|S|HCl', fake: 'Fe2S3|SO2|Fe|H2', ans: [2, 1, 2, 1, 2],
    half: [['Fe', 3, 2, 1, 'Fe⁺³ → Fe⁺²', 'FeCl₃'], ['S', -2, 0, 1, 'S⁻² → S⁰', 'H₂S']], hint: 'Железо(III) переходит в железо(II), сероводород окисляется до серы. Водород и хлор уходят в HCl.' },
  { id: 'mno2hcl', name: 'Оксид марганца(IV) и соляная кислота', cond: 'HCl конц., нагрев', l: 'MnO2|HCl', r: 'MnCl2|Cl2|H2O', fake: 'MnCl4|O2|H2|Mn', ans: [1, 4, 1, 1, 2],
    half: [['Mn', 4, 2, 1, 'Mn⁺⁴ → Mn⁺²', 'MnO₂'], ['Cl', -1, 0, 2, '2Cl⁻ → Cl₂⁰', 'HCl']], hint: 'Так в лаборатории получают хлор: MnO₂ восстанавливается до MnCl₂.' },
  { id: 'cuhno3c', name: 'Медь и концентрированная азотная кислота', cond: 'HNO₃ конц.', l: 'Cu|HNO3', r: 'Cu(NO3)2|NO2|H2O', fake: 'NO|H2|N2O|CuO', ans: [1, 4, 1, 2, 2],
    half: [['Cu', 0, 2, 1, 'Cu⁰ → Cu⁺²', 'Cu'], ['N', 5, 4, 1, 'N⁺⁵ → N⁺⁴', 'HNO₃']], hint: 'Медь стоит в ряду напряжений после водорода, H₂ не будет. Концентрированная HNO₃ даёт бурый NO₂.' },
  { id: 'cuhno3d', name: 'Медь и разбавленная азотная кислота', cond: 'HNO₃ разб.', l: 'Cu|HNO3', r: 'Cu(NO3)2|NO|H2O', fake: 'NO2|H2|NH4NO3|CuO', ans: [3, 8, 3, 2, 4],
    half: [['Cu', 0, 2, 1, 'Cu⁰ → Cu⁺²', 'Cu'], ['N', 5, 2, 1, 'N⁺⁵ → N⁺²', 'HNO₃']], hint: 'Разбавленная азотная кислота с медью даёт бесцветный NO. С азотной кислотой водород не выделяется никогда.' },
  { id: 'znhno3', name: 'Цинк и очень разбавленная азотная кислота', cond: 'HNO₃ очень разб.', l: 'Zn|HNO3', r: 'Zn(NO3)2|NH4NO3|H2O', fake: 'H2|NO2|N2|ZnO', ans: [4, 10, 4, 1, 3],
    half: [['Zn', 0, 2, 1, 'Zn⁰ → Zn⁺²', 'Zn'], ['N', 5, -3, 1, 'N⁺⁵ → N⁻³', 'HNO₃']], hint: 'Активный металл и очень разбавленная кислота: азот восстанавливается до самого низкого −3, получается NH₄NO₃.' },
  { id: 'alhno3', name: 'Алюминий и очень разбавленная азотная кислота', cond: 'HNO₃ очень разб.', l: 'Al|HNO3', r: 'Al(NO3)3|NH4NO3|H2O', fake: 'H2|NO2|Al2O3|N2', ans: [8, 30, 8, 3, 9],
    half: [['Al', 0, 3, 1, 'Al⁰ → Al⁺³', 'Al'], ['N', 5, -3, 1, 'N⁺⁵ → N⁻³', 'HNO₃']], hint: 'Как с цинком: азот до −3, соль аммония. С концентрированной HNO₃ алюминий пассивируется, а здесь кислота разбавленная.' },
  { id: 'aghno3', name: 'Серебро и концентрированная азотная кислота', cond: 'HNO₃ конц.', l: 'Ag|HNO3', r: 'AgNO3|NO2|H2O', fake: 'Ag2O|H2|NO|N2', ans: [1, 2, 1, 1, 1],
    half: [['Ag', 0, 1, 1, 'Ag⁰ → Ag⁺', 'Ag'], ['N', 5, 4, 1, 'N⁺⁵ → N⁺⁴', 'HNO₃']], hint: 'Серебро после водорода, H₂ нет. Концентрированная кислота — бурый NO₂.' },
  { id: 'cuh2so4', name: 'Медь и концентрированная серная кислота', cond: 'H₂SO₄ конц., нагрев', l: 'Cu|H2SO4', r: 'CuSO4|SO2|H2O', fake: 'H2|S|CuO|H2S', ans: [1, 2, 1, 1, 2],
    half: [['Cu', 0, 2, 1, 'Cu⁰ → Cu⁺²', 'Cu'], ['S', 6, 4, 1, 'S⁺⁶ → S⁺⁴', 'H₂SO₄']], hint: 'Малоактивный металл восстанавливает концентрированную серную кислоту только до SO₂.' },
  { id: 'znh2so4', name: 'Цинк и концентрированная серная кислота', cond: 'H₂SO₄ конц.', l: 'Zn|H2SO4', r: 'ZnSO4|H2S|H2O', fake: 'H2|ZnO|ZnS|SO3', ans: [4, 5, 4, 1, 4],
    half: [['Zn', 0, 2, 1, 'Zn⁰ → Zn⁺²', 'Zn'], ['S', 6, -2, 1, 'S⁺⁶ → S⁻²', 'H₂SO₄']], hint: 'Активный цинк восстанавливает серу далеко, до сероводорода (по Глинке). Водород с концентрированной H₂SO₄ не выделяется.' },
  { id: 'feh2so4', name: 'Железо и горячая концентрированная серная кислота', cond: 'H₂SO₄ конц., нагрев', l: 'Fe|H2SO4', r: 'Fe2(SO4)3|SO2|H2O', fake: 'FeSO4|H2|FeO|S', ans: [2, 6, 1, 3, 6],
    half: [['Fe', 0, 3, 2, '2Fe⁰ → 2Fe⁺³', 'Fe'], ['S', 6, 4, 1, 'S⁺⁶ → S⁺⁴', 'H₂SO₄']], hint: 'На холоде железо пассивируется, а при нагреве окисляется сразу до Fe³⁺ — сильный окислитель не оставит Fe²⁺.' },
  { id: 'ch2so4', name: 'Уголь и концентрированная серная кислота', cond: 'H₂SO₄ конц., нагрев', l: 'C|H2SO4', r: 'CO2|SO2|H2O', fake: 'CO|H2S|H2|S', ans: [1, 2, 1, 2, 2],
    half: [['C', 0, 4, 1, 'C⁰ → C⁺⁴', 'C'], ['S', 6, 4, 1, 'S⁺⁶ → S⁺⁴', 'H₂SO₄']], hint: 'Неметалл окисляется до высшего оксида CO₂, серная кислота — до SO₂.' },
  { id: 'alnaoh', name: 'Алюминий и щёлочь', cond: 'раствор NaOH', l: 'Al|NaOH|H2O', r: 'Na[Al(OH)4]|H2', fake: 'Al(OH)3|Na2O|O2|Al2O3', ans: [2, 2, 6, 2, 3],
    half: [['Al', 0, 3, 1, 'Al⁰ → Al⁺³', 'Al'], ['H', 1, 0, 2, '2H⁺ → H₂⁰', 'H₂O']], hint: 'Алюминий амфотерный: в щёлочи даёт комплекс Na[Al(OH)₄] (тетрагидроксоалюминат), окислитель — водород воды.' },
  { id: 'fehcl', name: 'Железо и соляная кислота', cond: 'HCl разб.', l: 'Fe|HCl', r: 'FeCl2|H2', fake: 'FeCl3|Cl2|H2O|Fe2O3', ans: [1, 2, 1, 1],
    half: [['Fe', 0, 2, 1, 'Fe⁰ → Fe⁺²', 'Fe'], ['H', 1, 0, 2, '2H⁺ → H₂⁰', 'HCl']], hint: 'Ион H⁺ — слабый окислитель, железо только до Fe²⁺. FeCl₃ получится с хлором, а не с кислотой.' },
  { id: 'nah2o', name: 'Натрий и вода', cond: 'без нагрева', l: 'Na|H2O', r: 'NaOH|H2', fake: 'Na2O|O2|NaH|H2O2', ans: [2, 2, 2, 1],
    half: [['Na', 0, 1, 1, 'Na⁰ → Na⁺', 'Na'], ['H', 1, 0, 2, '2H⁺ → H₂⁰', 'H₂O']], hint: 'Щелочной металл вытесняет водород из воды, остаётся щёлочь.' },
  { id: 'zncuso4', name: 'Цинк и сульфат меди', cond: 'как в элементе Даниэля – Якоби', l: 'Zn|CuSO4', r: 'ZnSO4|Cu', fake: 'ZnO|Cu2O|SO2|H2', ans: [1, 1, 1, 1],
    half: [['Zn', 0, 2, 1, 'Zn⁰ → Zn⁺²', 'Zn'], ['Cu', 2, 0, 1, 'Cu⁺² → Cu⁰', 'CuSO₄']], hint: 'Цинк левее меди в ряду напряжений (−0,76 В против +0,34 В) и вытесняет её из соли.' },
  { id: 'kih2o2', name: 'Иодид калия и пероксид водорода', cond: 'кислая среда, H₂SO₄', l: 'KI|H2O2|H2SO4', r: 'I2|K2SO4|H2O', fake: 'O2|KIO3|SO2|HI', ans: [2, 1, 1, 1, 1, 2],
    half: [['I', -1, 0, 2, '2I⁻ → I₂⁰', 'KI'], ['O', -1, -2, 2, '2O⁻¹ → 2O⁻²', 'H₂O₂']], hint: 'Пероксид здесь окислитель: кислород −1 переходит в −2 (вода). Иодид окисляется до иода.' },
  { id: 'elzcuso4', name: 'Электролиз раствора сульфата меди', cond: 'электролиз, инертные электроды', l: 'CuSO4|H2O', r: 'Cu|O2|H2SO4', fake: 'H2|SO2|CuO|S', ans: [2, 2, 2, 1, 2],
    half: [['Cu', 2, 0, 1, 'Cu⁺² → Cu⁰', 'CuSO₄'], ['O', -2, 0, 2, '2O⁻² → O₂⁰', 'H₂O']], hint: 'На катоде — медь (она правее водорода). На аноде сульфат-ион не окисляется, окисляется вода, выделяется O₂. В растворе копится кислота.' },
  { id: 'elznacl', name: 'Электролиз раствора хлорида натрия', cond: 'электролиз, инертные электроды', l: 'NaCl|H2O', r: 'H2|Cl2|NaOH', fake: 'Na|O2|HCl|NaClO', ans: [2, 2, 1, 1, 2],
    half: [['H', 1, 0, 2, '2H⁺ → H₂⁰', 'H₂O'], ['Cl', -1, 0, 2, '2Cl⁻ → Cl₂⁰', 'NaCl']], hint: 'Натрий из раствора не выделяется: на катоде восстанавливается вода (H₂), на аноде — хлорид-ион (Cl₂). В растворе остаётся щёлочь.' },
  { id: 'rust', name: 'Ржавление железа', cond: 'коррозия во влажном воздухе', l: 'Fe|O2|H2O', r: 'Fe(OH)3', fake: 'H2|H2O2|FeCO3|O3', ans: [4, 3, 6, 4],
    half: [['Fe', 0, 3, 1, 'Fe⁰ → Fe⁺³', 'Fe'], ['O', 0, -2, 2, 'O₂⁰ → 2O⁻²', 'O₂']], hint: 'Кислородная коррозия: железо в итоге окисляется до Fe³⁺, получается гидроксид железа(III) — ржавчина.' },
  { id: 'nh3cat', name: 'Окисление аммиака на катализаторе', cond: 'катализатор Pt, нагрев', l: 'NH3|O2', r: 'NO|H2O', fake: 'N2|NO2|H2|HNO3', ans: [4, 5, 4, 6],
    half: [['N', -3, 2, 1, 'N⁻³ → N⁺²', 'NH₃'], ['O', 0, -2, 2, 'O₂⁰ → 2O⁻²', 'O₂']], hint: 'На платине аммиак окисляется до NO — первая стадия получения азотной кислоты.' },
  { id: 'nh3burn', name: 'Горение аммиака', cond: 'без катализатора', l: 'NH3|O2', r: 'N2|H2O', fake: 'NO|NO2|H2|N2O', ans: [4, 3, 2, 6],
    half: [['N', -3, 0, 2, '2N⁻³ → N₂⁰', 'NH₃'], ['O', 0, -2, 2, 'O₂⁰ → 2O⁻²', 'O₂']], hint: 'Без катализатора аммиак горит до свободного азота. С катализатором было бы NO.' }
];
/* формула → число атомов: Cu(NO3)2, Na[Al(OH)4] */
function rxAtoms(f) {
  const stack = [{}];
  const addTo = (m, el, n) => { m[el] = (m[el] || 0) + n; };
  for (let i = 0; i < f.length;) {
    const ch = f[i];
    if (ch === '(' || ch === '[') { stack.push({}); i++; continue; }
    if (ch === ')' || ch === ']') {
      i++; let d = ''; while (/\d/.test(f[i] || '')) d += f[i++];
      const inner = stack.pop(), k = d ? parseInt(d, 10) : 1;
      for (const el in inner) addTo(stack[stack.length - 1], el, inner[el] * k);
      continue;
    }
    const m = /^([A-Z][a-z]?)(\d*)/.exec(f.slice(i));
    if (!m) { i++; continue; }
    addTo(stack[stack.length - 1], m[1], m[2] ? parseInt(m[2], 10) : 1);
    i += m[0].length;
  }
  return stack[0];
}
/* формула с подстрочными цифрами */
function rxFormula(f) {
  const out = [];
  let buf = '';
  for (let i = 0; i < f.length; i++) {
    if (/\d/.test(f[i]) && i > 0 && /[A-Za-z)\]]/.test(f[i - 1])) {
      let d = ''; while (/\d/.test(f[i] || '')) d += f[i++];
      i--;
      out.push(buf); buf = ''; out.push(h('sub', null, d));
    } else buf += f[i];
  }
  out.push(buf);
  return h('span', { class: 'fml' }, out);
}
function rxOf(r) {
  const l = r.l.split('|'), rr = r.r.split('|');
  return Object.assign({}, r, { L: l, R: rr, all: l.concat(rr), atoms: l.concat(rr).map(rxAtoms),
    halves: r.half.map((x) => ({ el: x[0], a: x[1], b: x[2], n: x[3], label: x[4], who: x[5], e: x[3] * Math.abs(x[2] - x[1]), ox: x[2] < x[1] })) });
}
const rxGcd = (a, b) => (b ? rxGcd(b, a % b) : a);
function rxDone() {
  let o = null;
  try { o = JSON.parse(lsGet('rx') || 'null'); } catch (e) { o = null; }
  return obj(o);
}
function rxSaveDone(id, stars) {
  const o = rxDone();
  o[id] = Math.max(Number.isInteger(o[id]) ? o[id] : -1, stars);
  lsSet('rx', JSON.stringify(o));
}
/* множители баланса: наименьшее общее кратное электронов делим на электроны полуреакции */
function rxMult(halves) {
  const e1 = halves[0].e, e2 = halves[1].e, lcm = e1 * e2 / rxGcd(e1, e2);
  return halves.map((x) => lcm / x.e);
}
function rxElems(R) {
  const seen = [];
  R.atoms.forEach((m) => Object.keys(m).forEach((el) => { if (seen.indexOf(el) < 0) seen.push(el); }));
  return seen;
}
function rxState() {
  if (!S.ui.rx) {
    const done = rxDone(), first = REACTIONS.findIndex((r) => !(r.id in done));
    S.ui.rx = { i: first < 0 ? 0 : first };
    rxReset();
  }
  return S.ui.rx;
}
function rxReset() {
  const st = S.ui.rx, R = rxOf(REACTIONS[st.i]);
  /* варианты продуктов перемешаны, но у каждой реакции всегда одинаково */
  let seed = 7;
  for (let i = 0; i < R.id.length; i++) seed = (seed * 31 + R.id.charCodeAt(i)) % 2147483647;
  const chips = R.R.map((f) => ({ f: f, ok: true })).concat(R.fake.split('|').map((f) => ({ f: f, ok: false })))
    .map((c) => { seed = seed * 16807 % 2147483647; return [seed, c]; }).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  Object.assign(st, { step: 0, stars: 3, chips: chips, pick: [], oxSel: [], ox: {}, half: {}, co: R.all.map(() => 1), bal: false, done: false, msg: '', good: false });
}
function rxCounts(R, co) {
  const L = {}, Rt = {};
  R.atoms.forEach((m, i) => { const side = i < R.L.length ? L : Rt; for (const el in m) side[el] = (side[el] || 0) + m[el] * co[i]; });
  return [L, Rt];
}
const rxSign = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0');
function rxSpin(val, text, onStep, label) {
  return h('span', { class: 'sp' },
    h('button', { 'aria-label': label + ': меньше', onclick: () => onStep(-1) }, '−'),
    h('output', null, text),
    h('button', { 'aria-label': label + ': больше', onclick: () => onStep(1) }, '+'));
}
function rxScale(L, Rt, els) {
  const sl = els.reduce((a, k) => a + L[k], 0), sr = els.reduce((a, k) => a + (Rt[k] || 0), 0), bad = els.some((k) => L[k] !== Rt[k]);
  const ang = Math.max(-12, Math.min(12, (sr - sl) * 1.2)), col = bad ? '#FF8A0A' : '#7BE38F';
  const mx = Math.max.apply(null, els.map((k) => Math.max(L[k], Rt[k] || 0)));
  return [art('<svg class="rx-scale" viewBox="0 0 300 64" aria-hidden="true"><path d="M150 60 L138 60 L150 28 L162 60 Z" fill="#3D2618"/><g style="transform-origin:150px 28px;transform:rotate(' + ang.toFixed(1) + 'deg)"><rect x="40" y="25" width="220" height="5" rx="2.5" fill="#BFA48E"/><path d="M60 30 L48 46 L72 46 Z M240 30 L228 46 L252 46 Z" fill="none" stroke="#BFA48E" stroke-width="1.5"/><rect x="40" y="46" width="40" height="5" rx="2" fill="' + col + '"/><rect x="220" y="46" width="40" height="5" rx="2" fill="' + col + '"/></g><circle cx="150" cy="28" r="4" fill="#EDE3D4"/></svg>'),
    h('div', { class: 'rx-bal', role: 'img', 'aria-label': els.map((k) => k + ': слева ' + L[k] + ', справа ' + (Rt[k] || 0)).join('; ') },
      els.map((k) => h('div', { class: 'rx-br ' + (L[k] === Rt[k] ? 'ok' : 'bad') },
        h('span', { class: 'l' }, h('span', { class: 'bar', style: 'width:' + Math.round(L[k] / mx * 100) + '%' }), String(L[k])),
        h('b', null, k),
        h('span', { class: 'r' }, h('span', { class: 'bar', style: 'width:' + Math.round((Rt[k] || 0) / mx * 100) + '%' }), String(Rt[k] || 0)))))];
}
function rxEquation(R, co, hideRight) {
  const parts = [];
  R.all.forEach((f, i) => {
    if (hideRight && i >= R.L.length) return;
    if (i === R.L.length) parts.push(h('span', { class: 'op' }, ' → '));
    else if (i) parts.push(h('span', { class: 'op' }, ' + '));
    if (co && co[i] > 1) parts.push(h('em', null, String(co[i])));
    parts.push(rxFormula(f));
  });
  if (hideRight) parts.push(h('span', { class: 'op' }, ' → ?'));
  return h('p', { class: 'rx-eq' }, parts, h('span', { class: 'rx-cond' }, R.cond));
}
function rxMiss(st, text) { st.stars = Math.max(0, st.stars - 1); st.msg = text; st.good = false; render(); }
function rxCheck() {
  const st = rxState(), R = rxOf(REACTIONS[st.i]);
  if (st.done) { rxNext(); return; }
  if (st.step === 0) {
    const extra = st.pick.filter((i) => !st.chips[i].ok).length, lack = st.chips.filter((c, i) => c.ok && st.pick.indexOf(i) < 0).length;
    if (extra || lack) return rxMiss(st, 'Не так: ' + [extra ? 'лишних ' + extra : '', lack ? 'не хватает ' + lack : ''].filter(Boolean).join(', ') + '.');
    Object.assign(st, { step: 1, msg: 'Продукты верные.', good: true }); return render();
  }
  if (st.step === 1) {
    const need = R.halves.map((x) => x.el);
    if (st.oxSel.length !== need.length || need.some((e) => st.oxSel.indexOf(e) < 0)) return rxMiss(st, 'Не те элементы. Проверь, у кого степень правда меняется.');
    const bad = R.halves.filter((x) => !st.ox[x.el] || st.ox[x.el][0] !== x.a || st.ox[x.el][1] !== x.b).map((x) => x.el);
    if (bad.length) return rxMiss(st, 'Элементы верные, но степени не сходятся у ' + bad.join(' и ') + '.');
    Object.assign(st, { step: 2, msg: 'Степени окисления верные.', good: true }); return render();
  }
  if (st.step === 2) {
    const k = rxMult(R.halves);
    const bad = R.halves.filter((x, j) => { const v = st.half[x.el] || {}; return v.role !== (x.ox ? 'ox' : 'red') || v.e !== x.e || v.k !== k[j]; }).map((x) => x.el);
    if (bad.length) return rxMiss(st, 'Ошибка в строке ' + bad.join(' и ') + '.');
    Object.assign(st, { step: 3, msg: 'Баланс верный.', good: true }); return render();
  }
  const [L, Rt] = rxCounts(R, st.co), bad = Object.keys(L).filter((el) => L[el] !== Rt[el]), g = st.co.reduce(rxGcd);
  st.bal = true;
  if (bad.length) return rxMiss(st, 'Не сходится: ' + bad.join(', ') + '.');
  if (g > 1) { Object.assign(st, { msg: 'Сходится, но всё делится на ' + g + '. Сократи.', good: false }); return render(); }
  rxSaveDone(R.id, st.stars);
  Object.assign(st, { done: true, good: true, msg: ['Решено, но без звёзд. Попробуй её ещё раз позже.', 'Решено на ★.', 'Решено на ★★.', 'Чисто, ★★★!'][st.stars] });
  render();
}
function rxHint() {
  const st = rxState(), R = rxOf(REACTIONS[st.i]);
  if (st.done) return;
  const h1 = R.halves[0], k = rxMult(R.halves), co = R.ans;
  const big = co.indexOf(Math.max.apply(null, co));
  const text = [
    R.hint,
    'Один из них — ' + h1.el + ': в ' + h1.who + ' он ' + rxSign(h1.a) + '. У остальных, кроме ещё одного элемента, степень не меняется.',
    'Степень падает — элемент принимает электроны, это окислитель. ' + h1.label + ': ' + h1.e + ' e⁻. Множители — общее кратное, делённое на электроны.',
    'Начни с множителей баланса (' + R.halves.map((x, j) => x.el + ' ×' + k[j]).join(', ') + '). Перед ' + R.all[big] + ' стоит ' + co[big] + '. В конце проверь кислород.'][st.step];
  st.stars = Math.max(0, st.stars - 1);
  st.msg = 'Подсказка (−★): ' + text; st.good = false;
  render();
}
function rxNext() {
  const st = rxState(), done = rxDone();
  let j = -1;
  for (let k = 1; k <= REACTIONS.length; k++) { const i = (st.i + k) % REACTIONS.length; if (!(REACTIONS[i].id in done)) { j = i; break; } }
  st.i = j < 0 ? (st.i + 1) % REACTIONS.length : j;
  rxReset(); render();
}
function rxPickReaction(i) { S.ui.rx.i = i; rxReset(); render(); window.scrollTo(0, 0); }
function rxBody(st, R) {
  if (st.done) {
    const k = rxMult(R.halves);
    return h('div', { class: 'rx-sum' }, R.halves.map((x, j) => h('p', null, x.label.replace('→', (x.ox ? '+ ' : '− ') + x.e + 'e⁻ →') + '   ×' + k[j] + '   ' + (x.ox ? 'окислитель ' : 'восстановитель ') + x.who)));
  }
  if (st.step === 0) {
    return h('div', { class: 'chips rx-chips' }, st.chips.map((c, i) => h('button', { class: 'rx-chip', 'aria-pressed': String(st.pick.indexOf(i) >= 0), onclick: () => {
      const at = st.pick.indexOf(i); if (at < 0) st.pick.push(i); else st.pick.splice(at, 1); render(); } }, rxFormula(c.f))));
  }
  if (st.step === 1) {
    return [h('div', { class: 'chips rx-chips' }, rxElems(R).map((el) => h('button', { class: 'rx-chip', 'aria-pressed': String(st.oxSel.indexOf(el) >= 0), onclick: () => {
      const at = st.oxSel.indexOf(el); if (at < 0) { st.oxSel.push(el); st.ox[el] = st.ox[el] || [0, 0]; } else st.oxSel.splice(at, 1); render(); } }, el))),
    h('div', { class: 'rx-rows' }, st.oxSel.map((el) => { const v = st.ox[el]; return h('div', { class: 'rx-ox' }, h('b', null, el),
      rxSpin(v[0], rxSign(v[0]), (d) => { v[0] = Math.max(-4, Math.min(8, v[0] + d)); render(); }, el + ', было'),
      h('span', { class: 'op' }, '→'),
      rxSpin(v[1], rxSign(v[1]), (d) => { v[1] = Math.max(-4, Math.min(8, v[1] + d)); render(); }, el + ', стало')); }))];
  }
  if (st.step === 2) {
    return h('div', { class: 'rx-rows' }, R.halves.map((x) => {
      const v = st.half[x.el] || (st.half[x.el] = { role: '', e: 0, k: 1 });
      return h('div', { class: 'rx-half' },
        h('div', { class: 'rx-hh' }, h('b', null, x.label),
          segmented([['ox', 'окислитель'], ['red', 'восстановитель']], v.role, (r) => { v.role = r; render(); }, 'Роль ' + x.el, 'mini')),
        h('div', { class: 'rx-ox' }, h('span', null, 'e⁻'), rxSpin(v.e, String(v.e), (d) => { v.e = Math.max(0, Math.min(12, v.e + d)); render(); }, x.el + ', электронов'),
          h('span', { class: 'op' }, '×'), rxSpin(v.k, String(v.k), (d) => { v.k = Math.max(1, Math.min(12, v.k + d)); render(); }, x.el + ', множитель')));
    }));
  }
  const kids = [h('div', { class: 'rx-coefs' }, R.all.map((f, i) => [
    i === R.L.length ? h('span', { class: 'op' }, '→') : i ? h('span', { class: 'op' }, '+') : null,
    h('span', { class: 'rx-co' }, rxSpin(st.co[i], String(st.co[i]), (d) => { st.co[i] = Math.max(1, Math.min(30, st.co[i] + d)); st.bal = false; st.msg = ''; render(); }, f), rxFormula(f))]))];
  if (st.bal) { const [L, Rt] = rxCounts(R, st.co); kids.push(rxScale(L, Rt, Object.keys(L))); }
  return kids;
}
/* ---------- таблица Менделеева ---------- */
const ELEMENTS = ('H Водород 1,008|He Гелий 4,003|Li Литий 6,94|Be Бериллий 9,012|B Бор 10,81|C Углерод 12,011|N Азот 14,007|O Кислород 15,999|F Фтор 18,998|Ne Неон 20,180|' +
  'Na Натрий 22,990|Mg Магний 24,305|Al Алюминий 26,982|Si Кремний 28,085|P Фосфор 30,974|S Сера 32,06|Cl Хлор 35,45|Ar Аргон 39,948|K Калий 39,098|Ca Кальций 40,078|' +
  'Sc Скандий 44,956|Ti Титан 47,867|V Ванадий 50,942|Cr Хром 51,996|Mn Марганец 54,938|Fe Железо 55,845|Co Кобальт 58,933|Ni Никель 58,693|Cu Медь 63,546|Zn Цинк 65,38|' +
  'Ga Галлий 69,723|Ge Германий 72,630|As Мышьяк 74,922|Se Селен 78,971|Br Бром 79,904|Kr Криптон 83,798|Rb Рубидий 85,468|Sr Стронций 87,62|Y Иттрий 88,906|Zr Цирконий 91,224|' +
  'Nb Ниобий 92,906|Mo Молибден 95,95|Tc Технеций [98]|Ru Рутений 101,07|Rh Родий 102,91|Pd Палладий 106,42|Ag Серебро 107,87|Cd Кадмий 112,41|In Индий 114,82|Sn Олово 118,71|' +
  'Sb Сурьма 121,76|Te Теллур 127,60|I Иод 126,90|Xe Ксенон 131,29|Cs Цезий 132,91|Ba Барий 137,33|La Лантан 138,91|Ce Церий 140,12|Pr Празеодим 140,91|Nd Неодим 144,24|' +
  'Pm Прометий [145]|Sm Самарий 150,36|Eu Европий 151,96|Gd Гадолиний 157,25|Tb Тербий 158,93|Dy Диспрозий 162,50|Ho Гольмий 164,93|Er Эрбий 167,26|Tm Тулий 168,93|Yb Иттербий 173,05|' +
  'Lu Лютеций 174,97|Hf Гафний 178,49|Ta Тантал 180,95|W Вольфрам 183,84|Re Рений 186,21|Os Осмий 190,23|Ir Иридий 192,22|Pt Платина 195,08|Au Золото 196,97|Hg Ртуть 200,59|' +
  'Tl Таллий 204,38|Pb Свинец 207,2|Bi Висмут 208,98|Po Полоний [209]|At Астат [210]|Rn Радон [222]|Fr Франций [223]|Ra Радий [226]|Ac Актиний [227]|Th Торий 232,04|' +
  'Pa Протактиний 231,04|U Уран 238,03|Np Нептуний [237]|Pu Плутоний [244]|Am Америций [243]|Cm Кюрий [247]|Bk Берклий [247]|Cf Калифорний [251]|Es Эйнштейний [252]|Fm Фермий [257]|' +
  'Md Менделевий [258]|No Нобелий [259]|Lr Лоуренсий [262]|Rf Резерфордий [267]|Db Дубний [268]|Sg Сиборгий [269]|Bh Борий [270]|Hs Хассий [269]|Mt Мейтнерий [278]|Ds Дармштадтий [281]|' +
  'Rg Рентгений [282]|Cn Коперниций [285]|Nh Нихоний [286]|Fl Флеровий [289]|Mc Московий [290]|Lv Ливерморий [293]|Ts Теннессин [294]|Og Оганесон [294]').split('|').map((s, i) => {
  const p = s.split(' ');
  return { z: i + 1, sym: p[0], name: p[1], mass: p[2] };
});
/* место в таблице: [ряд, столбец]; лантаноиды и актиноиды — отдельные ряды 9 и 10 */
function ptPos(z) {
  if (z === 1) return [1, 1];
  if (z === 2) return [1, 18];
  if (z <= 18) { const a = z <= 10 ? 3 : 11, i = z - a; return [z <= 10 ? 2 : 3, i < 2 ? i + 1 : i + 11]; }
  if (z <= 36) return [4, z - 18];
  if (z <= 54) return [5, z - 36];
  const s = z >= 87 ? 87 : 55, p = z >= 87 ? 7 : 6, i = z - s;
  if (i < 2) return [p, i + 1];
  if (i <= 16) return [p + 3, i + 1];
  return [p, i - 14];
}
/* русские основы названий, где окончание меняется (свинец — свинца) или слово путается с другим */
const EL_STEM = { Mn: 'марган(?:ец|ца|цем|цев[а-яё]{0,3})', Cu: 'мед(?:ь|и|ью)', Pb: 'свин(?:ец|ца|цом|цов[а-яё]{0,3})', S: 'сер(?:а|ы|е|у|ой|н[а-яё]{1,3})', Ra: '(?!)', In: '(?!)', B: 'бор(?:а|ом|н[а-яё]{1,3})?', I: '[ий]од(?:а|ом|ид[а-яё]{0,3})?', Ag: 'серебр[а-яё]{0,3}', Sn: 'олов[а-яё]{0,3}', Hg: 'ртут[а-яё]{0,3}' };
/* русское название (железо, железа…) — регуляркой по основе */
function elNameRe(e) {
  const low = e.name.toLowerCase(), stem = EL_STEM[e.sym] || (/[аяоеьйи]$/.test(low) ? low.slice(0, -1) : low) + '[а-яё]{0,3}';
  return new RegExp('(?:^|[^а-яё])' + stem + '(?![а-яё])', 'i');
}
/* символы из формул: латинское слово целиком разбирается на символы элементов (KMnO₄, NaCl, O₂, Fe);
   одна буква без цифры (C, K, I — концентрация, константа, ток) не считается, pH и Kw не разбираются */
const EL_SET = new Set(ELEMENTS.map((e) => e.sym));
function formulaSyms(text) {
  const out = new Set(), re = /[A-Za-z][A-Za-z0-9₀-₉()[\]]*/g;
  let m;
  while ((m = re.exec(text))) {
    const tok = m[0], bare = tok.replace(/[0-9₀-₉()[\]]/g, '');
    if (!/^(?:[A-Z][a-z]?)+$/.test(bare)) continue;
    const parts = bare.match(/[A-Z][a-z]?/g);
    if (!parts.every((x) => EL_SET.has(x))) continue;
    if (bare.length < 2 && bare.length === tok.length) continue;
    parts.forEach((x) => out.add(x));
  }
  return out;
}
let elCache = null;
function elTopics(sym) {
  const key = S.content.size + ':' + S.topics.size + ':' + topicList('chem').reduce((n, t) => n + itemsOf(t.id).length, 0);
  if (!elCache || elCache.key !== key) {
    elCache = { key: key, by: {}, texts: topicList('chem').map((t) => {
      const text = [t.title, t.about].concat(itemsOf(t.id).map((x) => [x.term, x.title, x.text, x.sym, x.answer].map(str).join('\n'))).join('\n');
      return { t: t, text: text, syms: formulaSyms(text) };
    }) };
  }
  if (!elCache.by[sym]) {
    const re = elNameRe(ELEMENTS.find((x) => x.sym === sym));
    elCache.by[sym] = elCache.texts.filter((x) => x.syms.has(sym) || re.test(x.text)).map((x) => x.t);
  }
  return elCache.by[sym];
}
function periodicTable(st, R) {
  const inRx = rxElems(R), sel = st.el || '';
  const cells = ELEMENTS.map((e) => {
    const p = ptPos(e.z), mine = inRx.indexOf(e.sym) >= 0;
    return h('button', { class: 'pt-el' + (mine ? ' rx' : '') + (sel === e.sym ? ' sel' : ''), style: 'grid-row:' + p[0] + ';grid-column:' + p[1], 'aria-label': e.name + ', ' + e.z, 'aria-pressed': String(sel === e.sym), onclick: () => { st.el = sel === e.sym ? '' : e.sym; render(); } }, e.sym);
  });
  const e = ELEMENTS.find((x) => x.sym === sel);
  const ts = e ? elTopics(e.sym) : [];
  return h('section', { class: 'pt-box' },
    h('h2', { class: 'th2' }, 'Таблица Менделеева'),
    h('div', { class: 'pt-wrap' }, h('div', { class: 'pt-grid' }, cells)),
    e ? h('div', { class: 'pt-info' },
      h('p', null, h('b', null, e.sym + ' — ' + e.name), ', № ' + e.z + ', Aᵣ ' + e.mass),
      ts.length ? h('div', { class: 'chips' }, h('span', { class: 'sub' }, 'В твоих темах:'), ts.slice(0, 8).map((t) => h('a', { class: 'chip', href: '#topic-' + t.id }, t.title)))
        : h('p', { class: 'sub' }, 'В твоих темах по химии пока не встречается.'))
      : h('p', { class: 'sub pt-info' }, 'Нажми на элемент: покажу номер, массу и темы, где он встречается. Яркие — элементы этой реакции.'));
}
function viewReactions() {
  document.body.dataset.sec = 'chem';
  const st = rxState(), R = rxOf(REACTIONS[st.i]), done = rxDone();
  const top = npTop('home', 'Назад на главную',
    segmented([['t', 'Темы'], ['x', 'Экзамен'], ['r', 'Реакции']], 'r', (v) => {
      if (v === 't') go('section-chem');
      else if (v === 'x') { const ex = examsByDate('chem')[0]; if (ex) go('topic-' + ex.id); else { S.ui.exam.sec = 'chem'; go('exam'); } }
    }, 'Что показать', 'seg4'));
  const nDone = REACTIONS.filter((r) => r.id in done).length;
  const card = h('div', { class: 'tglass rx-card' },
    h('div', { class: 'rx-top' }, h('span', { class: 'sub' }, 'Реакция ' + (st.i + 1) + ' из ' + REACTIONS.length + ', решено ' + nDone),
      h('span', { class: 'rx-stars', role: 'img', 'aria-label': plural(st.stars, 'звезда', 'звезды', 'звёзд') }, '★'.repeat(st.stars), h('i', null, '★'.repeat(3 - st.stars)))),
    h('div', { class: 'rx-steps', 'aria-hidden': 'true' }, RX_STEPS.map((n, i) => h('span', { class: st.done || i < st.step ? 'd' : i === st.step ? 'c' : '' }))),
    rxEquation(R, st.done ? R.ans : null, st.step === 0 && !st.done),
    h('h3', { class: 'rx-step' }, st.done ? 'Готово' : (st.step + 1) + '. ' + RX_STEPS[st.step]),
    h('p', { class: 'sub' }, st.done ? R.name : RX_ASK[st.step]),
    rxBody(st, R),
    st.msg ? h('p', { class: 'rx-msg' + (st.good ? ' good' : ''), role: 'status' }, st.msg) : null,
    h('div', { class: 'tg-acts' },
      st.done ? h('button', { class: 'btn line', onclick: () => { rxReset(); render(); } }, 'Ещё раз') : h('button', { class: 'btn line', onclick: rxHint }, 'Подсказка'),
      h('button', { class: 'btn', onclick: rxCheck }, st.done ? 'Следующая' : 'Проверить')));
  const a = [top, h('h1', { class: 'ptitle' }, 'Реакции'), h('p', { class: 'lead' }, 'Окислительно-восстановительные реакции за четыре шага, как на экзамене. Ошибка или подсказка — минус звезда.'), card];
  const b = [periodicTable(st, R),
    h('section', { class: 'tblock' }, h('h2', { class: 'th2' }, 'Все реакции'),
      h('div', { class: 'rep-list rx-list' }, REACTIONS.map((r, i) => {
        const s = r.id in done ? done[r.id] : -1;
        return h('button', { class: 'rrow' + (i === st.i ? ' cur' : ''), style: '--c:' + SEC.chem.color, onclick: () => rxPickReaction(i) },
          h('i', { class: s < 0 ? 'new' : '', 'aria-hidden': 'true' }),
          h('span', { class: 'grow' }, h('b', null, r.name), h('small', null, r.cond)),
          h('span', { class: 'rtag' }, s < 0 ? 'не решена' : s ? '★'.repeat(s) : 'решена'));
      })))];
  return h('div', { class: 'page npage tpage rx-page' }, npCols(null, a, b));
}
