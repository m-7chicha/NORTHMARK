// IGNITE 3 — Growth Intelligence pitch deck, v2: exactly the 14 slides of the master prompt.
const pptxgen = require('pptxgenjs');
const React = require('react');
const RDS = require('react-dom/server');
const sharp = require('sharp');
const lu = require('react-icons/lu');
const { applyTheme } = require(process.env.PPTX_SKILL + '/scripts/apply_theme.js');

const OUT = process.argv[2] || 'deck2.pptx';
const IMG = (n) => __dirname + '/img/' + n;

const DT = '143B3A', GT = '157971', LIME = 'BFE66B', CAN = 'F3F4EE', WHITE = 'FFFFFF', MIST = 'E5EAE5',
  INK = '101D1C', GRA = '263432', MUTED = '5B6E6C', RED = 'B4432F', REDT = 'F6E1DB', AMB = '9A6212', AMBT = 'F6E7C8',
  TINT = 'E2EEEA', LIMET = 'EDF6D8', DT2 = '1E4C4A', DTL = '2E5E5B', SOFT = 'C9D8D5', FAINT = '9DB8B4';

const THEME = {
  name: 'Intelligent Teal', headFontFace: 'Arial', bodyFontFace: 'Arial',
  colors: { dk1: INK, lt1: WHITE, dk2: DT, lt2: CAN, accent1: GT, accent2: LIME, accent3: MUTED, accent4: RED, accent5: AMB, accent6: MIST, hlink: GT, folHlink: DT },
};

const cache = {};
async function icon(name, color, px = 256) {
  const k = name + color; if (cache[k]) return cache[k];
  const C = lu[name]; if (!C) throw new Error('icon ' + name);
  const svg = RDS.renderToStaticMarkup(React.createElement(C, { color: '#' + color, size: px }));
  return (cache[k] = 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64'));
}
async function logo(bg) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#${bg}"/><polyline points="13,45 26,31 36,39 51,21" fill="none" stroke="#${LIME}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="51" cy="21" r="5" fill="#${LIME}"/></svg>`;
  return 'image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}

(async () => {
  const pres = new pptxgen();
  pres.layout = 'LAYOUT_WIDE';
  pres.title = 'Growth Intelligence — IGNITE 3';
  pres.author = 'Growth Intelligence team';
  pres.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
  const LOGO = await logo(DT), LOGO2 = await logo(GT);
  const SH = (o = 0.1) => ({ type: 'outer', color: '0E2A29', opacity: o, blur: 10, offset: 2, angle: 90 });

  const head = (dark) => [
    { image: { x: 0.5, y: 0.3, w: 0.28, h: 0.28, data: dark ? LOGO2 : LOGO } },
    { text: { text: 'Growth Intelligence', options: { x: 0.86, y: 0.28, w: 3, h: 0.32, fontSize: 11.5, bold: true, color: dark ? WHITE : DT, margin: 0, valign: 'middle' } } },
    { placeholder: { options: { name: 'title', type: 'title', x: 0.5, y: 0.76, w: 12.33, h: 0.62, fontSize: 28, bold: true, color: dark ? WHITE : DT, align: 'left', valign: 'top', margin: 0 }, text: '' } },
    { placeholder: { options: { name: 'sub', type: 'body', x: 0.5, y: 1.35, w: 12.33, h: 0.4, fontSize: 13, color: dark ? SOFT : MUTED, align: 'left', valign: 'top', margin: 0 }, text: '' } },
  ];
  pres.defineSlideMaster({ title: 'LIGHT', background: { path: IMG('bg-light.jpg') }, objects: head(false), slideNumber: { x: 12.33, y: 7.08, w: 0.5, h: 0.25, fontSize: 9, color: MUTED, align: 'right' } });
  pres.defineSlideMaster({ title: 'DARK', background: { path: IMG('bg-dark.jpg') }, objects: head(true), slideNumber: { x: 12.33, y: 7.08, w: 0.5, h: 0.25, fontSize: 9, color: FAINT, align: 'right' } });
  pres.defineSlideMaster({ title: 'COVER', background: { path: IMG('bg-title.jpg') }, objects: [] });
  pres.defineSlideMaster({ title: 'END', background: { path: IMG('bg-end.jpg') }, objects: [] });

  // ── helpers ──
  const T = (s, text, x, y, w, h, o = {}) => s.addText(text, { x, y, w, h, margin: 0, isTextBox: true, color: GRA, fontSize: 12, valign: 'top', ...o });
  const box = (s, x, y, w, h, o = {}) => s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: o.r ?? 0.1, fill: { color: o.fill ?? WHITE, transparency: o.tr ?? 0 }, line: { color: o.line ?? o.fill ?? MIST, width: o.lw ?? 0.75 }, shadow: o.sh ? SH(o.sh) : undefined });
  const card = (s, x, y, w, h, o = {}) => box(s, x, y, w, h, { line: MIST, sh: 0.09, ...o });
  const pill = (s, text, x, y, w, o = {}) => { const h = o.h ?? 0.3; s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: h / 2, fill: { color: o.fill ?? LIME }, line: { color: o.line ?? o.fill ?? LIME, width: o.line ? 1 : 0 } }); T(s, text, x, y, w, h, { fontSize: o.fs ?? 10, bold: o.bold ?? true, color: o.color ?? DT, align: 'center', valign: 'middle' }); };
  const ic = async (s, name, color, x, y, d) => s.addImage({ data: await icon(name, color), x, y, w: d, h: d });
  const badge = async (s, name, x, y, d, bg = TINT, fg = GT, rr = false) => { s.addShape(rr ? pres.shapes.ROUNDED_RECTANGLE : pres.shapes.OVAL, { x, y, w: d, h: d, rectRadius: d * 0.22, fill: { color: bg }, line: { color: bg, width: 0 } }); const k = d * 0.54; await ic(s, name, fg, x + (d - k) / 2, y + (d - k) / 2, k); };
  const num = (s, n, x, y, d, bg = GT, fg = WHITE, ring) => { s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: bg }, line: { color: ring ?? bg, width: ring ? 2.5 : 0 } }); T(s, String(n), x, y, d, d, { fontSize: Math.max(9, d * 24), bold: true, color: fg, align: 'center', valign: 'middle' }); };
  const line = (s, x1, y1, x2, y2, color = GT, w = 1.5, o = {}) => s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001, flipH: (x2 < x1) !== (y2 < y1) && x2 !== x1 && y2 !== y1, line: { color, width: w, dashType: o.dash, endArrowType: o.arrow ? 'triangle' : undefined } });
  const arrowR = (s, x1, x2, y, color = GT, w = 1.75) => s.addShape(pres.shapes.LINE, { x: x1, y, w: x2 - x1, h: 0, line: { color, width: w, endArrowType: 'triangle' } });
  const kick = (s, n, label, dark) => T(s, [{ text: 'IGNITE 3   ', options: { color: dark ? LIME : GT, bold: true } }, { text: n + '  ' + label.toUpperCase(), options: { color: dark ? SOFT : MUTED } }], 8.33, 0.28, 4.5, 0.32, { fontSize: 10, align: 'right', valign: 'middle', charSpacing: 1.5 });
  const title = (s, parts, sub) => { s.addText(parts.map((p, i) => ({ text: p, options: i % 2 ? { color: s._dark ? LIME : GT } : {} })), { placeholder: 'title' }); if (sub) s.addText(sub, { placeholder: 'sub' }); };
  const slide = (master, sec) => { const s = pres.addSlide({ masterName: master, sectionTitle: sec }); s._dark = master === 'DARK'; return s; };
  const foot = (s, text, dark) => T(s, text, 0.5, 7.06, 11.6, 0.26, { fontSize: 8.5, color: dark ? FAINT : MUTED, valign: 'middle' });
  const sdg = (s, list, y = 1.35) => { let x = 12.83; list.slice().reverse().forEach(([n, c, t]) => { const w = 0.62 + t.length * 0.075; x -= w; s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.36, rectRadius: 0.06, fill: { color: c }, line: { color: c, width: 0 } }); T(s, [{ text: 'SDG ' + n + '  ', options: { bold: true } }, { text: t }], x, y, w, 0.36, { fontSize: 9.5, color: WHITE, align: 'center', valign: 'middle' }); x -= 0.1; }); };
  const AR = { lap: 2040 / 1272, ph: 828 / 1550, camp: 1920 / 645, risk: 1920 / 1041 };

  // ═════════ SLIDE 1 — PROJECT TITLE ═════════
  pres.addSection({ title: '01 Title' });
  {
    const s = pres.addSlide({ masterName: 'COVER', sectionTitle: '01 Title' });
    s.addImage({ data: LOGO2, x: 0.7, y: 0.6, w: 0.44, h: 0.44 });
    T(s, [{ text: 'Growth ', options: { color: WHITE } }, { text: 'Intelligence', options: { color: LIME } }], 1.27, 0.6, 4, 0.44, { fontSize: 15, bold: true, valign: 'middle' });
    pill(s, 'IGNITE 3', 11.35, 0.66, 1.3, { fs: 11.5, h: 0.34 });
    T(s, 'UNIVERSAL SME GROWTH INTELLIGENCE PLATFORM', 0.7, 1.75, 6.2, 0.3, { fontSize: 11.5, bold: true, color: LIME, charSpacing: 2.5 });
    T(s, [{ text: 'See beyond', options: { breakLine: true } }, { text: 'the ' }, { text: 'numbers.', options: { color: LIME } }], 0.7, 2.15, 6.3, 1.95, { fontSize: 54, bold: true, color: WHITE, lineSpacingMultiple: 0.92 });
    T(s, 'AI-powered growth intelligence for shops, online sellers and SMEs — to understand the business, anticipate risks and grow profitably, on top of the tools they already use.', 0.7, 4.25, 5.6, 1.0, { fontSize: 15, color: SOFT });
    box(s, 0.7, 5.6, 5.55, 1.2, { fill: DT2, line: DTL });
    T(s, 'OUR TEAM', 0.95, 5.74, 3, 0.25, { fontSize: 9.5, bold: true, color: LIME, charSpacing: 2.5 });
    ['Zakaria', 'Mouad', 'Anes', 'Anfel'].forEach((n, i) => { const x = 0.95 + i * 1.3; num(s, n[0], x, 6.08, 0.42, LIME, DT); T(s, n, x + 0.5, 6.08, 0.82, 0.42, { fontSize: 12.5, bold: true, color: WHITE, valign: 'middle' }); });
    s.addImage({ path: IMG('lap-ecom.png'), x: 6.35, y: 1.25, w: 6.7, h: 6.7 / AR.lap, altText: 'E-commerce workspace on a laptop (prototype)' });
    s.addImage({ path: IMG('ph-shop.png'), x: 10.95, y: 2.75, w: 2.05, h: 2.05 / AR.ph, altText: 'Physical shop workspace on a phone (prototype)' });
    T(s, 'Working prototype · synthetic demo data', 6.95, 5.5, 4, 0.3, { fontSize: 10, color: FAINT });
    s.addNotes(`Good morning. We are Zakaria, Mouad, Anes and Anfel, and this is Growth Intelligence — a universal SME growth intelligence platform.
In one sentence: we help small businesses see what their own numbers mean, early enough to act on them.
On the right: real screens from our working prototype — the online-seller workspace on a laptop and the shop workspace on a phone — running on synthetic demo companies. (≈20 s)`);
  }

  // ═════════ SLIDE 2 — PROBLEM STATEMENT ═════════
  pres.addSection({ title: '02 Problem' });
  {
    const s = slide('LIGHT', '02 Problem'); kick(s, '02', 'Problem');
    title(s, ['The data exists. The ', 'decisions', ' don’t.'], 'Algerian SMEs produce business data every day — it never comes together in time to act on it.');
    // fragmentation diagram
    card(s, 0.5, 1.95, 5.95, 4.05);
    T(s, 'WHERE THE DATA LIVES TODAY', 0.75, 2.1, 4, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1.5 });
    const cx = 3.48, cy = 4.1;
    const src = [['LuNotebookPen', 'Notebook'], ['LuFileSpreadsheet', 'Excel files'], ['LuReceipt', 'Paper invoices'], ['LuInstagram', 'Facebook & Instagram'], ['LuMegaphone', 'TikTok & ad accounts'], ['LuTruck', 'Delivery company'], ['LuBanknote', 'Cash drawer']];
    const pos = src.map((_, k) => { const a = (-90 + k * (360 / 7)) * Math.PI / 180; return [cx + 2.0 * Math.cos(a), cy + 1.38 * Math.sin(a)]; });
    pos.forEach(([x, y]) => line(s, x, y, cx, cy, 'B9C4C2', 1.25, { dash: 'dash' }));
    s.addShape(pres.shapes.OVAL, { x: cx - 0.72, y: cy - 0.72, w: 1.44, h: 1.44, fill: { color: DT }, line: { color: LIME, width: 2.5 }, shadow: SH(0.2) });
    await ic(s, 'LuUserRound', LIME, cx - 0.17, cy - 0.5, 0.34);
    T(s, 'The owner decides alone', cx - 0.62, cy - 0.1, 1.24, 0.6, { fontSize: 10, bold: true, color: WHITE, align: 'center' });
    for (let k = 0; k < 7; k++) { const [x, y] = pos[k]; const w = 1.62; box(s, x - w / 2, y - 0.23, w, 0.46, { fill: WHITE, line: MIST, sh: 0.12 }); await ic(s, src[k][0], GT, x - w / 2 + 0.1, y - 0.12, 0.24); T(s, src[k][1], x - w / 2 + 0.4, y - 0.23, w - 0.45, 0.46, { fontSize: 9.5, bold: true, color: DT, valign: 'middle' }); }
    // stats
    const st = [['1.32M', 'registered SMEs in Algeria (June 2022)'], ['~98%', 'employ fewer than 10 people — no analyst, no finance team']];
    st.forEach(([n, l], i) => { const x = 6.7 + i * 3.11; box(s, x, 1.95, 2.98, 1.3, { fill: DT, line: DT, sh: 0.15 }); T(s, n, x + 0.22, 2.03, 2.6, 0.62, { fontSize: 32, bold: true, color: LIME, valign: 'middle' }); T(s, l, x + 0.22, 2.65, 2.6, 0.55, { fontSize: 10.5, color: WHITE }); });
    const P = [
      ['LuLayers', 'Scattered data', 'paper, files, social media and couriers never meet'],
      ['LuPuzzle', 'Tools built for bigger firms', 'ERPs are heavy, spreadsheets never warn'],
      ['LuThumbsUp', 'Marketing judged by likes', 'not by delivered, paid, profitable orders'],
      ['LuShieldAlert', 'Risks seen too late', 'stock-outs, unpaid COD and cash gaps surface after the loss'],
    ];
    for (let i = 0; i < 4; i++) { const y = 3.42 + i * 0.66; card(s, 6.7, y, 6.13, 0.56, { sh: 0.06 }); await badge(s, P[i][0], 6.8, y + 0.08, 0.4); T(s, [{ text: P[i][1] + '  ', options: { bold: true, color: DT } }, { text: P[i][2], options: { color: MUTED } }], 7.32, y, 5.4, 0.56, { fontSize: 11.5, valign: 'middle' }); }
    // domino consequences
    T(s, 'THE COST', 0.5, 6.22, 1.0, 0.55, { fontSize: 10, bold: true, color: RED, charSpacing: 1.5, valign: 'middle' });
    const C = ['Lost growth', 'Poor purchasing', 'Uncontrolled expenses', 'Stock losses', 'Wasted ad spend', 'Unpaid deliveries', 'Late reactions'];
    const cw = 1.4, cg = 0.21; C.forEach((t, i) => { const x = 1.5 + i * (cw + cg); box(s, x, 6.27, cw, 0.46, { fill: REDT, line: REDT, r: 0.08 }); T(s, t, x, 6.27, cw, 0.46, { fontSize: 10, bold: true, color: RED, align: 'center', valign: 'middle' }); if (i < 6) arrowR(s, x + cw + 0.02, x + cw + cg - 0.02, 6.5, RED, 1.25); });
    foot(s, 'Source: Ministry of Industry, SME statistical bulletin (data to end of June 2022), as reported by Le Jeune Indépendant, 19 Feb 2023.');
    s.addNotes(`Algeria has about 1.32 million registered SMEs, and roughly 98% of them employ fewer than ten people — no analyst, no finance team. The owner decides alone.
The problem is not a lack of data. It lives in a notebook, Excel files, paper invoices, Facebook and Instagram, ad accounts, the delivery company and the cash drawer — and these never meet.
Existing tools don't fix it: ERPs are built for bigger firms, spreadsheets never warn, ad dashboards count likes and clicks, not delivered and paid orders. So risks appear only after the money is lost.
The result is a chain reaction: lost growth, poor purchasing, uncontrolled expenses, stock losses, wasted ad spend, unpaid deliveries and late reactions. (≈50 s)`);
  }

  // ═════════ SLIDE 3 — THE SOLUTION ═════════
  pres.addSection({ title: '03 Solution' });
  {
    const s = slide('LIGHT', '03 Solution'); kick(s, '03', 'Solution');
    title(s, ['One platform. Three workspaces. ', 'One shared AI engine.'], 'It plugs into the tools a business already uses. The goal is profitable growth, not digitalisation for its own sake.');
    // 7-step loop as chevrons
    const steps = ['Connect', 'Understand', 'Analyze', 'Opportunities & risks', 'Strategize', 'Execute with approval', 'Measure results'];
    const fills = ['D6E8E3', 'BFDCD5', '9CCBC2', '5FA39C', '2C8279', LIME, DT];
    const tc = [DT, DT, DT, WHITE, WHITE, DT, WHITE];
    const chw = 1.88, chx = 0.5, chy = 1.98;
    steps.forEach((t, i) => { const x = chx + i * (chw - 0.14); s.addShape(i === 0 ? pres.shapes.PENTAGON : pres.shapes.CHEVRON, { x, y: chy, w: chw, h: 0.82, fill: { color: fills[i] }, line: { color: CAN, width: 1.5 } }); T(s, t, x + (i ? 0.26 : 0.1), chy, chw - (i ? 0.48 : 0.4), 0.82, { fontSize: 10.5, bold: true, color: tc[i], align: 'center', valign: 'middle' }); });
    T(s, '↻  A continuous loop: measured results feed the next analysis.', 0.5, 2.88, 8, 0.28, { fontSize: 10.5, italic: true, color: MUTED });
    T(s, 'Works with Excel · photos · invoices · online stores · Meta · TikTok · couriers', 6.2, 2.88, 6.63, 0.28, { fontSize: 10.5, color: GT, bold: true, align: 'right' });
    // engine band
    box(s, 0.5, 3.35, 12.33, 0.82, { fill: DT, line: DT, sh: 0.18 });
    await ic(s, 'LuCpu', LIME, 0.72, 3.56, 0.4);
    T(s, [{ text: 'ONE SHARED AI ENGINE', options: { bold: true, color: LIME, breakLine: true } }, { text: 'same data model, same intelligence', options: { color: SOFT } }], 1.25, 3.35, 2.6, 0.82, { fontSize: 10.5, valign: 'middle', charSpacing: 0.5 });
    const caps = ['8 AI specialists', 'Risk engine & alerts', 'Data intake', 'Opportunities & strategies', 'Approvals', 'Measurement'];
    let px = 3.95; caps.forEach((t) => { const w = 0.28 + t.length * 0.072; pill(s, t, px, 3.6, w, { fill: DT2, line: DTL, color: WHITE, fs: 10, h: 0.34 }); px += w + 0.1; });
    // three workspaces
    const W = [
      ['LuBuilding2', 'General SME', 'Service firms, distributors, multi-department SMEs', 'Growth overview · finance & invoicing · CRM · projects · suppliers · HR · market', 'Will we have enough cash in 60 days?'],
      ['LuStore', 'Physical Shop', 'Groceries, retailers, cash-based shops', 'Shop dashboard · sales · stock · customers · suppliers · expenses · AI assistant', 'What should I reorder this week?'],
      ['LuShoppingBag', 'E-commerce', 'Social sellers, own website, marketplaces', 'Dashboard · orders · inventory · delivery & COD · customers · profitability · marketing', 'Which ads bring paid, profitable orders?'],
    ];
    for (let i = 0; i < 3; i++) {
      const x = 0.5 + i * 4.18, w = 3.97, y = 4.5; const [icn, n, who, mods, q] = W[i];
      line(s, x + w / 2, 4.17, x + w / 2, 4.5, GT, 1.5);
      card(s, x, y, w, 2.42);
      await badge(s, icn, x + 0.22, y + 0.22, 0.56, DT, LIME, true);
      T(s, n, x + 0.92, y + 0.2, 2.9, 0.34, { fontSize: 16, bold: true, color: DT });
      T(s, who, x + 0.92, y + 0.53, 2.95, 0.3, { fontSize: 9.5, color: MUTED });
      T(s, mods, x + 0.22, y + 0.98, w - 0.44, 0.62, { fontSize: 10.5, color: GRA });
      box(s, x + 0.18, y + 1.68, w - 0.36, 0.56, { fill: LIMET, line: LIMET, r: 0.06 });
      T(s, '“' + q + '”', x + 0.32, y + 1.68, w - 0.6, 0.56, { fontSize: 11, italic: true, bold: true, color: DT, valign: 'middle' });
    }
    s.addNotes(`Our solution is one platform with three workspaces on one shared AI engine.
It runs a continuous loop: connect to what the business already uses, understand and clean the data, analyse it, surface opportunities and risks, build a strategy, execute only with the owner's approval — in lime — and measure the result, which feeds the next round.
The engine in the dark band is shared: eight AI specialists, the risk engine, data intake, opportunities and strategies, approvals and measurement.
On top, each business picks its workspace at onboarding. General SME is built around cash, clients and projects. Physical Shop is deliberately simple. E-commerce covers orders, delivery, cash on delivery and marketing. Each answers the question that owner actually asks. One product configured three ways — not three products. (≈50 s)`);
  }

  // ═════════ SLIDE 4 — INNOVATION HIGHLIGHTS ═════════
  pres.addSection({ title: '04 Innovation' });
  {
    const s = slide('DARK', '04 Innovation'); kick(s, '04', 'Innovation', true);
    title(s, ['Innovation: ', 'one AI brain', ' that sees the whole business'], 'Seven innovations, one system: every source feeds one engine; every finding can become a measured action.');
    const mark = (n, x, y) => num(s, n, x, y, 0.32, LIME, DT);
    // sources
    T(s, 'ANY DATA', 0.5, 1.92, 2.2, 0.25, { fontSize: 9.5, bold: true, color: LIME, charSpacing: 1.5 });
    const srcs = [['LuFileSpreadsheet', 'Excel & CSV'], ['LuCamera', 'Photos & scans'], ['LuFileText', 'PDF invoices'], ['LuShoppingBag', 'Online stores'], ['LuMegaphone', 'Meta & TikTok'], ['LuTruck', 'Couriers & COD']];
    for (let i = 0; i < 6; i++) { const y = 2.24 + i * 0.6; box(s, 0.5, y, 2.15, 0.5, { fill: DT2, line: DTL }); await ic(s, srcs[i][0], LIME, 0.62, y + 0.12, 0.26); T(s, srcs[i][1], 0.98, y, 1.6, 0.5, { fontSize: 11, bold: true, color: WHITE, valign: 'middle' }); }
    // intake bar
    arrowR(s, 2.7, 2.92, 4.0, LIME);
    box(s, 2.95, 2.24, 0.55, 3.5, { fill: LIME, line: LIME, r: 0.12 });
    T(s, 'UNIVERSAL DATA INTAKE', 2.95 - 1.5, 2.24 + 1.75 - 0.15, 3.5, 0.3, { fontSize: 10.5, bold: true, color: DT, align: 'center', valign: 'middle', rotate: 270, charSpacing: 1.5 });
    mark(5, 3.08, 1.86);
    // engine ring
    const ex = 6.6, ey = 4.0, rx = 2.12, ry = 1.5;
    const sp = ['Finance Analyst', 'Marketing Analyst', 'Market Researcher', 'Customer Analyst', 'Strategy Architect', 'Product Analyst', 'Operations Analyst', 'Supplier Analyst'];
    const pp = sp.map((_, k) => { const a = (-90 + k * 45) * Math.PI / 180; return [ex + rx * Math.cos(a), ey + ry * Math.sin(a)]; });
    arrowR(s, 3.55, 3.85, 4.0, LIME);
    s.addShape(pres.shapes.OVAL, { x: ex - rx - 0.15, y: ey - ry - 0.12, w: 2 * rx + 0.3, h: 2 * ry + 0.24, fill: { color: DT2, transparency: 55 }, line: { color: DTL, width: 1, dashType: 'dash' } });
    pp.forEach(([x, y]) => line(s, x, y, ex, ey, DTL, 1));
    s.addShape(pres.shapes.OVAL, { x: ex - 0.85, y: ey - 0.85, w: 1.7, h: 1.7, fill: { color: DT }, line: { color: LIME, width: 3 }, shadow: { type: 'outer', color: LIME, opacity: 0.35, blur: 18, offset: 0, angle: 90 } });
    await ic(s, 'LuBrainCircuit', LIME, ex - 0.22, ey - 0.62, 0.44);
    T(s, 'AI orchestration engine', ex - 0.72, ey - 0.12, 1.44, 0.6, { fontSize: 11, bold: true, color: WHITE, align: 'center' });
    sp.forEach((t, k) => { const [x, y] = pp[k]; const w = 1.62, star = t === 'Strategy Architect'; box(s, x - w / 2, y - 0.2, w, 0.4, { fill: star ? LIME : DT, line: star ? LIME : FAINT, r: 0.2 }); T(s, t, x - w / 2, y - 0.2, w, 0.4, { fontSize: 9.5, bold: true, color: star ? DT : WHITE, align: 'center', valign: 'middle' }); });
    mark(1, ex + 0.55, ey - 1.0); mark(2, ex + rx + 0.62, ey - 0.95);
    // outputs
    arrowR(s, 9.55, 9.9, 4.0, LIME);
    T(s, 'WHAT THE OWNER GETS', 10.0, 1.92, 2.83, 0.25, { fontSize: 9.5, bold: true, color: LIME, charSpacing: 1.5 });
    const outs = [['LuLightbulb', 'Opportunities', 6], ['LuShieldAlert', 'Early risk warnings', 4], ['LuBadgeDollarSign', 'Marketing judged in cash', 3], ['LuCircleCheck', 'Approved actions', 6], ['LuChartLine', 'Measured results', 6]];
    for (let i = 0; i < 5; i++) { const y = 2.24 + i * 0.6; box(s, 10.0, y, 2.83, 0.5, { fill: WHITE, line: WHITE, sh: 0.2 }); await ic(s, outs[i][0], GT, 10.12, y + 0.12, 0.26); T(s, outs[i][1], 10.48, y, 2.0, 0.5, { fontSize: 11, bold: true, color: DT, valign: 'middle' }); if (i === 0 || i === 1 || i === 2) mark(outs[i][2], 12.62, y - 0.1); }
    T(s, 'through 3 workspaces: SME · Shop · E-commerce', 10.0, 5.25, 2.83, 0.45, { fontSize: 10, color: SOFT, italic: true });
    mark(7, 12.62, 5.15);
    // legend
    const L = ['Universal engine — one brain for every business model', 'Cross-functional — specialists reason together', 'Marketing in cash — ads vs delivered, paid orders', 'Predictive risk — likelihood × impact, early', 'Universal intake — photos and PDFs become data', 'Insight → execution — strategy, tasks, approval', 'Specific workspaces — no duplicated product'];
    box(s, 0.5, 6.0, 12.33, 0.92, { fill: DT2, line: DTL });
    const lw = 12.33 / 7; L.forEach((t, i) => { const x = 0.5 + i * lw; num(s, i + 1, x + 0.12, 6.12, 0.3, LIME, DT); const [a, b] = t.split(' — '); T(s, [{ text: a, options: { bold: true, color: WHITE, breakLine: true } }, { text: b, options: { color: SOFT } }], x + 0.5, 6.08, lw - 0.58, 0.8, { fontSize: 9.5 }); });
    s.addNotes(`This diagram is our innovation, read left to right.
Any data — Excel, photos of notebooks, PDF invoices, online stores, Meta and TikTok, couriers — passes through Universal Data Intake (5), which turns unstructured documents into records.
Everything feeds one AI orchestration engine (1): one brain for every business model. Around it, eight specialists reason together (2) — finance, marketing, market research, customers, products, operations, suppliers — and the Strategy Architect combines their findings into one plan.
The owner gets opportunities and approved actions (6), early risk warnings scored by likelihood and impact (4), marketing judged in delivered cash (3), and measured results — through the workspace that fits the business (7).
Dashboards report and chatbots answer. The innovation is that these pieces are connected: evidence, decision and result in one system. (≈55 s)`);
  }

  // ═════════ SLIDE 5 — PROTOTYPE (three workspaces) ═════════
  pres.addSection({ title: '05–06 Prototype' });
  {
    const s = slide('LIGHT', '05–06 Prototype'); kick(s, '05', 'Prototype');
    title(s, ['Prototype: ', 'three workspaces', ', one product'], 'Real screens from our working web prototype, running on three synthetic demo companies.');
    pill(s, 'Working prototype · synthetic demo data', 9.98, 1.38, 2.85, { fill: DT, color: LIME, fs: 9.5, h: 0.32 });
    // devices
    s.addImage({ path: IMG('lap-sme.png'), x: 0.42, y: 1.78, w: 4.1, h: 4.1 / AR.lap, altText: 'General SME growth overview (prototype)' });
    s.addImage({ path: IMG('ph-shop.png'), x: 5.95, y: 1.7, w: 1.45, h: 1.45 / AR.ph, altText: 'Physical shop overview on a phone (prototype)' });
    s.addImage({ path: IMG('lap-ecom.png'), x: 8.8, y: 1.78, w: 4.1, h: 4.1 / AR.lap, altText: 'E-commerce overview (prototype)' });
    const toast = async (x, y, w, icn, color, text) => { box(s, x, y, w, 0.5, { fill: WHITE, line: MIST, sh: 0.22, r: 0.12 }); await ic(s, icn, color, x + 0.1, y + 0.13, 0.24); T(s, text, x + 0.42, y, w - 0.5, 0.5, { fontSize: 9, bold: true, color: DT, valign: 'middle' }); };
    await toast(4.72, 2.35, 1.55, 'LuPackageX', RED, 'UHT milk runs out in ~4 days');
    await toast(7.1, 3.35, 1.55, 'LuTrendingUp', AMB, 'Oil supplier price +16%');
    await toast(0.55, 3.95, 2.0, 'LuTriangleAlert', RED, 'Lowest cash in 60 days: −1.35M DZD');
    await toast(10.75, 3.95, 2.05, 'LuCoins', RED, '229,310 DZD of COD not yet collected');
    const C = [
      ['General SME', 'Demo Atlas Services · services firm', ['See cash, clients and projects in one view', 'Warned of a cash gap 60 days ahead', 'Approve a plan, then measure the result'], 'Overview · Intelligence · Business data · Strategies · Risk Center · Assistant'],
      ['Physical Shop', 'Demo Corner Market · grocery', ['Record today’s sales in one line', 'Photograph the notebook or invoice → records', 'Ask “what should I reorder?”'], 'Dashboard · Sales · Stock · Suppliers · Expenses · Assistant · Risk alerts'],
      ['E-commerce', 'Demo Nova Store · online seller', ['Orders → delivered → collected → profit', 'Couriers and COD reconciled', 'Ads judged on delivered cash'], 'Dashboard · Orders · Inventory · Suppliers · Logistics · Marketing · Finance · Risk Center'],
    ];
    for (let i = 0; i < 3; i++) {
      const x = 0.5 + i * 4.18, w = 3.97, y = 4.55; const [n, who, steps, mods] = C[i];
      card(s, x, y, w, 2.37);
      T(s, n, x + 0.2, y + 0.13, w - 0.4, 0.34, { fontSize: 15, bold: true, color: DT });
      T(s, who, x + 0.2, y + 0.45, w - 0.4, 0.26, { fontSize: 10, bold: true, color: GT });
      steps.forEach((t, j) => { num(s, j + 1, x + 0.2, y + 0.83 + j * 0.36, 0.26); T(s, t, x + 0.55, y + 0.8 + j * 0.36, w - 0.7, 0.32, { fontSize: 10.5, color: GRA, valign: 'middle' }); });
      T(s, mods, x + 0.2, y + 1.88, w - 0.4, 0.42, { fontSize: 9, color: MUTED });
    }
    s.addNotes(`This is not a mock-up: these are screens from our working prototype, running on three synthetic companies.
Karim runs a services firm. He sees cash, clients and projects in one view, and the platform warns him that his cash could drop to minus 1.35 million dinars within 60 days — so he can approve a plan and measure the result.
Samir runs a grocery, from his phone. He records today's sales in one line, photographs his notebook or supplier invoice instead of retyping it, and is warned that milk runs out in four days and his oil supplier raised prices 16%.
Lina sells online. She sees orders, delivered sales, collected cash and profit as four different numbers, her couriers and cash on delivery are reconciled, and 229,000 dinars of COD not yet collected is flagged. (≈50 s)`);
  }

  // ═════════ SLIDE 6 — PROTOTYPE (Marketing Intelligence & Risk Center) ═════════
  {
    const s = slide('LIGHT', '05–06 Prototype'); kick(s, '06', 'Prototype');
    title(s, ['Marketing judged in ', 'cash', '. Risks flagged ', 'early', '.']);
    // left panel: marketing
    card(s, 0.5, 1.5, 6.05, 4.7);
    pill(s, 'E-COMMERCE · MARKETING INTELLIGENCE', 0.7, 1.66, 3.3, { fill: TINT, color: GT, fs: 9.5 });
    s.addImage({ path: IMG('br-campaign.png'), x: 0.55, y: 2.0, w: 5.95, h: 5.95 / AR.camp, altText: 'Campaign detail (prototype, synthetic data)' });
    s.addChart(pres.charts.BAR, [{ name: 'Orders', labels: ['Ad platform says', 'Store orders', 'Delivered'], values: [410, 255, 131] }], {
      x: 0.65, y: 4.05, w: 3.35, h: 2.05, barDir: 'col', chartColors: ['A9BDB9', '5FA39C', DT], barGapWidthPct: 55,
      showValue: true, dataLabelPosition: 'outEnd', dataLabelFontSize: 10, dataLabelColor: DT, dataLabelFontBold: true, dataLabelFontFace: '+mn-lt',
      catAxisLabelColor: MUTED, catAxisLabelFontSize: 9, catAxisLabelFontFace: '+mn-lt', valAxisHidden: true, valGridLine: { style: 'none' }, catGridLine: { style: 'none' }, showLegend: false, catAxisLineShow: false,
    });
    T(s, 'ROAS', 4.15, 4.12, 2.2, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1.5 });
    T(s, [{ text: '3.38', options: { color: 'A9BDB9', strike: 'sngStrike' } }, { text: '  →  ' , options: { color: MUTED } }, { text: '1.37', options: { color: DT } }], 4.15, 4.35, 2.3, 0.55, { fontSize: 26, bold: true, valign: 'middle' });
    T(s, 'reported by the platform vs. on delivered sales', 4.15, 4.9, 2.25, 0.42, { fontSize: 9.5, color: MUTED });
    box(s, 4.15, 5.38, 2.25, 0.7, { fill: REDT, line: REDT, r: 0.08 });
    T(s, [{ text: '−168,000 DZD', options: { bold: true, fontSize: 15, breakLine: true } }, { text: 'profit after ads', options: { fontSize: 9.5 } }], 4.27, 5.38, 2.05, 0.7, { color: RED, valign: 'middle' });
    // right panel: risk
    card(s, 6.78, 1.5, 6.05, 4.7);
    pill(s, 'ALL WORKSPACES · RISK CENTER', 6.98, 1.66, 2.75, { fill: TINT, color: GT, fs: 9.5 });
    s.addImage({ path: IMG('br-risk.png'), x: 6.8, y: 1.98, w: 3.85, h: 3.85 / AR.risk, altText: 'Risk detail (prototype, synthetic data)' });
    const MX = 10.85, MY = 2.32, c = 0.36;
    T(s, 'Score = Likelihood × Impact', 10.55, 1.98, 2.25, 0.26, { fontSize: 9.5, bold: true, color: DT, align: 'center' });
    const col = (v) => (v >= 15 ? 'D9826F' : v >= 10 ? 'EDB9A9' : v >= 5 ? 'F2DFAE' : 'D8E8E3');
    for (let l = 5; l >= 1; l--) for (let im = 1; im <= 5; im++) { const v = l * im, x = MX + (im - 1) * c, y = MY + (5 - l) * c, hit = l === 4 && im === 3; s.addShape(pres.shapes.RECTANGLE, { x, y, w: c - 0.03, h: c - 0.03, fill: { color: col(v) }, line: { color: hit ? DT : col(v), width: hit ? 2.25 : 0 } }); T(s, String(v), x, y, c - 0.03, c - 0.03, { fontSize: hit ? 10.5 : 8, bold: hit, color: hit ? INK : '4A5A58', align: 'center', valign: 'middle' }); }
    T(s, 'Likelihood', 10.05, MY + 0.78, 1.15, 0.24, { fontSize: 8.5, color: MUTED, rotate: 270, align: 'center' });
    T(s, 'Impact', MX, MY + 5 * c + 0.01, 5 * c, 0.22, { fontSize: 8.5, color: MUTED, align: 'center' });
    T(s, 'Unmatched COD: 4 × 3 = 12 / 25', 10.55, 4.38, 2.25, 0.3, { fontSize: 9.5, bold: true, color: RED, align: 'center' });
    const RS = ['Collect', 'Validate', 'Detect', 'Evaluate', 'Prioritise', 'Alert', 'Recommend', 'Monitor', 'Report'];
    RS.forEach((t, i) => { const r = i < 5 ? 0 : 1, k = i < 5 ? i : i - 5; const w = 1.1, x = 6.98 + k * (w + 0.06) + (r ? 0.58 : 0), y = 4.82 + r * 0.42; pill(s, t, x, y, w, { fill: t === 'Alert' ? LIME : DT, color: t === 'Alert' ? DT : WHITE, fs: 9.5, h: 0.32 }); });
    T(s, 'Facts and predictions are labelled apart · no accusation without evidence · every alert has an owner and a status', 6.98, 5.68, 5.7, 0.42, { fontSize: 9.5, italic: true, color: MUTED });
    // marketing workflow band
    box(s, 0.5, 6.35, 12.33, 0.62, { fill: DT, line: DT, sh: 0.15 });
    T(s, 'MARKETING WORKFLOW', 0.7, 6.35, 1.75, 0.62, { fontSize: 9.5, bold: true, color: LIME, charSpacing: 1, valign: 'middle' });
    const WF = ['Connect Meta & TikTok (official APIs)', 'Research public market data', 'Plan budget & audience', 'Create in AR · Darja · FR · EN', 'Merchant approves', 'Measure in delivered cash'];
    const ww = [1.95, 1.65, 1.4, 1.75, 1.25, 1.62]; let wx = 2.45;
    WF.forEach((t, i) => { T(s, t, wx, 6.35, ww[i], 0.62, { fontSize: 9, bold: i === 5, color: i === 5 ? LIME : WHITE, valign: 'middle', align: 'center' }); if (i < 5) arrowR(s, wx + ww[i] - 0.02, wx + ww[i] + 0.12, 6.66, LIME, 1.25); wx += ww[i] + 0.14; });
    foot(s, 'Synthetic demo data. Only authorised account data (Meta Marketing API Insights, TikTok API for Business) and public information — never competitors’ private analytics, budgets or sales.');
    s.addNotes(`Two capabilities deserve special attention.
Left — marketing intelligence. In the demo store, the ad platform reports 410 conversions and a return on ad spend of 3.38. We match the campaign to real orders: 255 store orders, only 131 delivered. On delivered sales the ROAS is 1.37, and after product, delivery and ad costs the campaign lost 168,000 dinars. That's why we're more than a content generator: we connect Meta and TikTok through their official APIs, research public market data, plan, create content in Arabic, Darja, French and English, publish only with the merchant's approval, and measure in delivered cash.
Right — the Risk Center, shared by all workspaces. The engine collects, validates, detects, evaluates, prioritises, alerts, recommends, monitors and reports. This real alert — delivered COD orders not matched by collected cash — scores likelihood 4 times impact 3: 12 out of 25. Facts are separated from predictions, nobody is accused without evidence, and every alert has an owner. (≈60 s)`);
  }

  // ═════════ SLIDE 7 — BUSINESS MODEL CANVAS ═════════
  pres.addSection({ title: '07 Business Model' });
  {
    const s = slide('LIGHT', '07 Business Model'); kick(s, '07', 'Business model');
    title(s, ['Business Model ', 'Canvas']);
    const Y0 = 1.5, TH = 3.72, G = 0.12, CW = (12.33 - 4 * G) / 5, half = (TH - G) / 2;
    const blk = async (x, y, w, h, icn, n, head, items, o = {}) => {
      box(s, x, y, w, h, { fill: o.fill ?? WHITE, line: o.fill ?? MIST, sh: 0.07 });
      num(s, n, x + 0.14, y + 0.14, 0.28, o.dark ? LIME : TINT, DT);
      T(s, head, x + 0.5, y + 0.12, w - 0.85, 0.32, { fontSize: 11.5, bold: true, color: o.dark ? LIME : DT, valign: 'middle' });
      await ic(s, icn, o.dark ? LIME : GT, x + w - 0.38, y + 0.15, 0.24);
      T(s, items.map((t, j) => ({ text: t, options: { bullet: { indent: 10 }, breakLine: j < items.length - 1 } })), x + 0.15, y + 0.55, w - 0.28, h - 0.62, { fontSize: o.fs ?? 10.5, color: o.dark ? WHITE : GRA, paraSpaceAfter: 3 });
    };
    const x = (i) => 0.5 + i * (CW + G);
    await blk(x(0), Y0, CW, TH, 'LuHandshake', 8, 'Key Partners', ['Cloud & AI model providers', 'Meta & TikTok (official APIs)', 'E-commerce platforms', 'Delivery companies', 'SME associations & incubators', 'Accountants & consultants', 'Universities & innovation programmes']);
    await blk(x(1), Y0, CW, half, 'LuWorkflow', 7, 'Key Activities', ['Product & AI development', 'Integrations upkeep', 'Data quality & security', 'Onboarding, pilots, support']);
    await blk(x(1), Y0 + half + G, CW, half, 'LuBoxes', 6, 'Key Resources', ['Shared AI engine & data model', 'Working prototype & code', 'Knowledge of Algerian SMEs', 'Product, AI & business team']);
    await blk(x(2), Y0, CW, TH, 'LuGem', 2, 'Value Proposition', ['Affordable business intelligence', 'Three workspaces, one AI engine', 'Marketing measured in delivered cash', 'Early risk warnings with evidence', 'Insight → approved action → measured result', 'Less fragmentation between tools'], { fill: DT, dark: true, fs: 11 });
    await blk(x(3), Y0, CW, half, 'LuHeartHandshake', 4, 'Customer Relationships', ['Personalised onboarding', 'Assistant + human support', 'Training & assistance', 'Subscription, continuous updates']);
    await blk(x(3), Y0 + half + G, CW, half, 'LuMegaphone', 3, 'Channels', ['Direct B2B sales & demos', 'Pilot projects', 'LinkedIn & SME networks', 'Partners & digital marketing']);
    await blk(x(4), Y0, CW, TH, 'LuUsers', 1, 'Customer Segments', ['Micro, small & medium enterprises', 'Traditional physical retailers', 'E-commerce & social sellers', 'Multi-branch SMEs', 'Firms that need growth management']);
    const BY = Y0 + TH + G, BW = (12.33 - G) / 2, BH = 6.95 - BY;
    await blk(0.5, BY, BW, BH, 'LuReceipt', 9, 'Cost Structure', ['Product development, R&D · AI & cloud infrastructure · data storage & processing', 'API & integration maintenance · security & compliance', 'Customer support · marketing & sales']);
    await blk(0.5 + BW + G, BY, BW, BH, 'LuCoins', 5, 'Revenue Streams', ['Monthly & annual subscriptions · edition plans (Shop · E-commerce · SME)', 'Premium AI & analytics · advanced integrations', 'Add-ons: branches, storage, AI usage · enterprise packages where justified'], { fill: LIMET });
    s.addNotes(`Our business model, read in the usual order — the small numbers.
(1) We serve micro, small and medium enterprises: traditional retailers, online sellers and multi-branch SMEs. (2) Our value: affordable intelligence — three workspaces on one engine, marketing measured in cash, early risk warnings, and a path from insight to measured result. (3) We reach them through direct sales and demos, pilot projects, SME networks and partners, and (4) keep them with personalised onboarding, support and training.
(5) Revenue is recurring: monthly or annual subscriptions by edition, plus premium AI, advanced integrations and add-ons. (6–8) Our resources are the shared engine, the prototype and our knowledge of Algerian SMEs; key partners include cloud and AI providers, Meta and TikTok, couriers and SME associations. (9) Main costs: development, AI and cloud, integrations, security and support. (≈45 s)`);
  }

  // ═════════ SLIDE 8 — FEASIBILITY, VIABILITY & PROFITABILITY ═════════
  pres.addSection({ title: '08 Feasibility' });
  {
    const s = slide('LIGHT', '08 Feasibility'); kick(s, '08', 'Feasibility');
    title(s, ['Feasible. Viable. ', 'Profitable.']);
    const col = async (i, icn, h, q, draw, items, nxt) => {
      const x = 0.5 + i * 4.18, w = 3.97;
      card(s, x, 1.5, w, 5.43);
      await badge(s, icn, x + 0.25, 1.7, 0.58, i === 2 ? LIME : DT, i === 2 ? DT : LIME, true);
      T(s, h, x + 0.98, 1.66, 2.8, 0.38, { fontSize: 19, bold: true, color: DT });
      T(s, q, x + 0.98, 2.03, 2.8, 0.28, { fontSize: 11.5, italic: true, color: GT });
      await draw(x, w);
      T(s, items.map((t, j) => ({ text: t, options: { bullet: { indent: 12 }, breakLine: j < items.length - 1 } })), x + 0.25, 4.22, w - 0.45, 1.75, { fontSize: 11, color: GRA, paraSpaceAfter: 5 });
      box(s, x + 0.18, 6.08, w - 0.36, 0.68, { fill: i === 2 ? LIMET : TINT, line: i === 2 ? LIMET : TINT, r: 0.06 });
      T(s, nxt, x + 0.32, 6.08, w - 0.64, 0.68, { fontSize: 10, italic: true, color: DT, valign: 'middle' });
    };
    await col(0, 'LuWrench', 'Feasibility', 'Can we build it?', async (x, w) => {
      const L = [['Web app — three workspaces', 'Built', LIME], ['API & PostgreSQL, data isolated per company', 'Built', LIME], ['AI engine, risk scoring, data intake', 'Prototype', LIMET], ['Meta & TikTok official APIs', 'Access to obtain', AMBT]];
      L.forEach(([t, st, c], j) => { const y = 2.5 + j * 0.42; box(s, x + 0.25, y, w - 0.5, 0.36, { fill: j % 2 ? 'F7F8F4' : CAN, line: MIST, r: 0.06 }); T(s, t, x + 0.38, y, 2.2, 0.36, { fontSize: 9.5, bold: true, color: DT, valign: 'middle' }); pill(s, st, x + w - 1.4, y + 0.05, 1.08, { fill: c, fs: 8.5, h: 0.26 }); });
    }, ['Proven building blocks: web, cloud, LLM APIs, document extraction', 'Modular architecture: one engine, editions as configuration', 'Progressive build: foundation first, integrations next'], 'Next: verify integrations on live accounts and obtain API access.');
    await col(1, 'LuUsers', 'Viability', 'Do SMEs need it?', async (x, w) => {
      T(s, '1.32M', x + 0.25, 2.45, 1.9, 0.62, { fontSize: 30, bold: true, color: GT, valign: 'middle' }); T(s, 'SMEs in Algeria', x + 0.25, 3.05, 1.8, 0.3, { fontSize: 10, color: MUTED });
      T(s, '~98%', x + 2.1, 2.45, 1.7, 0.62, { fontSize: 30, bold: true, color: GT, valign: 'middle' }); T(s, 'fewer than 10 people', x + 2.1, 3.05, 1.8, 0.3, { fontSize: 10, color: MUTED });
      T(s, 'Ministry of Industry SME bulletin, June 2022 (as reported)', x + 0.25, 3.45, w - 0.5, 0.3, { fontSize: 8.5, color: MUTED, italic: true });
    }, ['Data scattered, no in-house analysts', 'Online sellers juggle ads, couriers and cash on delivery', 'One reusable engine serves several business models'], 'Next: pilots with shops and online sellers to confirm willingness to pay.');
    await col(2, 'LuTrendingUp', 'Profitability', 'Can it earn?', async (x, w) => {
      const R = [['Subscription', 0.5], ['Editions', 0.78], ['Premium AI', 1.06], ['Add-ons', 1.34]];
      R.forEach(([t, h], j) => { const bx = x + 0.3 + j * 0.86, bw = 0.72; s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: bx, y: 3.82 - h, w: bw, h, rectRadius: 0.06, fill: { color: ['BFDCD5', '5FA39C', GT, DT][j] }, line: { width: 0, color: WHITE } }); T(s, t, bx - 0.1, 3.86, bw + 0.2, 0.25, { fontSize: 8.5, bold: true, color: DT, align: 'center' }); });
      T(s, 'Revenue layers per customer (illustrative)', x + 0.3, 2.38, w - 0.5, 0.25, { fontSize: 8.5, italic: true, color: MUTED });
    }, ['Recurring SaaS: monthly & annual plans', 'Low marginal cost: cloud + AI calls, fast models first', 'Expansion: new industry editions, new markets'], 'Prices and margins will be set from pilot data — no projections claimed yet.');
    s.addNotes(`Three separate questions.
Feasibility — can we build it? The prototype shows it: the web app with three workspaces and a backend with per-company data isolation are built; the AI engine, risk scoring and data intake work as a prototype on demo data. The Meta and TikTok official APIs exist, but we still have to obtain access — we don't claim it.
Viability — do SMEs need it? 1.32 million SMEs, almost all micro-enterprises without analysts, with data scattered everywhere. One reusable engine serves several business models.
Profitability — recurring subscriptions, layered with editions, premium AI and add-ons, on a low marginal cost. Prices will come from pilot data; we show no invented projections. (≈45 s)`);
  }

  // ═════════ SLIDE 9 — ECONOMIC IMPACT ═════════
  pres.addSection({ title: '09–11 Impact' });
  {
    const s = slide('LIGHT', '09–11 Impact'); kick(s, '09', 'Economic impact');
    title(s, ['Economic impact: ', 'plug the leaks', ' in SME profit'], 'Each leak has a lever in the platform and an indicator we will track from pilot baselines.');
    sdg(s, [['8', 'A21942', 'Economic growth'], ['9', 'FD6925', 'Innovation']]);
    card(s, 0.5, 1.95, 6.65, 4.98);
    T(s, 'WHERE PROFIT LEAKS (illustrative, not measured data)', 0.72, 2.08, 6.2, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1 });
    const bars = [['Sales', 100, 'total'], ['Poor purchasing', 9], ['Stock losses', 11], ['Wasted ads', 10], ['Failed delivery & unpaid COD', 9], ['Uncontrolled expenses', 8], ['Protected margin', 53, 'end']];
    const base = 6.05, sc = 0.033, bw = 0.62, gap = 0.27; let lvl = 100;
    bars.forEach(([t, v, k], i) => {
      const x = 0.85 + i * (bw + gap); let top, h, c;
      if (k === 'total') { top = base - v * sc; h = v * sc; c = GT; }
      else if (k === 'end') { top = base - v * sc; h = v * sc; c = LIME; }
      else { top = base - lvl * sc; h = v * sc; c = 'E39A88'; lvl -= v; }
      s.addShape(pres.shapes.RECTANGLE, { x, y: top, w: bw, h, fill: { color: c }, line: { color: c, width: 0 } });
      if (i < bars.length - 1) { const ny = k === 'total' ? top : top + h; line(s, x + bw, ny, x + bw + gap, ny, 'A9B5B3', 0.75, { dash: 'dash' }); }
      T(s, t, x - 0.13, base + 0.05, bw + 0.26, 0.6, { fontSize: 8.5, bold: true, color: k ? DT : RED, align: 'center' });
    });
    line(s, 0.75, base, 6.95, base, MUTED, 0.75);
    const E = [['LuTag', 'Purchasing', 'cost & price alerts', 'Gross margin %'], ['LuPackage', 'Stock', 'reorder, slow-mover, expiry', 'Stock-outs · dead stock'], ['LuMegaphone', 'Advertising', 'budget to ads profitable after delivery', 'Profit after ads'], ['LuTruck', 'Delivery & COD', 'courier analysis, reconciliation', 'Failed deliveries · unpaid COD'], ['LuWallet', 'Expenses & cash', '60-day forecast, receivables', 'Lowest cash point'], ['LuRepeat', 'Customers', 'reactivate inactive clients', 'Repeat-purchase rate']];
    T(s, 'LEVER', 7.45, 2.0, 2.5, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1 }); T(s, 'WE MEASURE', 10.55, 2.0, 2.2, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1 });
    for (let i = 0; i < 6; i++) { const y = 2.32 + i * 0.6; card(s, 7.4, y, 5.43, 0.52, { sh: 0.05 }); await badge(s, E[i][0], 7.48, y + 0.07, 0.38); T(s, [{ text: E[i][1], options: { bold: true, color: DT, breakLine: true } }, { text: E[i][2], options: { color: MUTED, fontSize: 9 } }], 7.95, y + 0.02, 2.55, 0.5, { fontSize: 10.5, valign: 'middle' }); T(s, E[i][3], 10.55, y, 2.2, 0.52, { fontSize: 10, bold: true, color: GT, valign: 'middle' }); }
    box(s, 7.4, 5.98, 5.43, 0.95, { fill: DT, line: DT, sh: 0.12 });
    T(s, [{ text: 'No impact percentages claimed. ', options: { bold: true, color: LIME } }, { text: 'Targets will be set once pilots give us a measured baseline — stronger, more competitive SMEs, growing sustainably.', options: { color: WHITE } }], 7.6, 5.98, 5.05, 0.95, { fontSize: 10.5, valign: 'middle' });
    s.addNotes(`Economic impact is about plugging the leaks in SME profit. The waterfall on the left is illustrative, not measured: sales lose value through poor purchasing, stock losses, wasted ads, failed deliveries and unpaid cash on delivery, and uncontrolled expenses — what's left is the margin.
For each leak, the platform has a lever — cost alerts, stock and expiry warnings, ad budget moved to campaigns profitable after delivery, courier analysis and COD reconciliation, cash forecasting, customer reactivation — and an indicator we'll track in pilots.
We deliberately claim no percentages yet: targets come from measured baselines. This supports SDG 8 and SDG 9. (≈40 s)`);
  }

  // ═════════ SLIDE 10 — SOCIAL IMPACT ═════════
  {
    const s = slide('LIGHT', '09–11 Impact'); kick(s, '10', 'Social impact');
    title(s, ['Social impact: ', 'intelligence for every owner'], 'Analysis that only large companies could afford, made usable at the shop counter.');
    sdg(s, [['8', 'A21942', 'Decent work'], ['9', 'FD6925', 'Innovation']]);
    box(s, 0.5, 1.95, 3.75, 4.98, { fill: DT, line: DT, sh: 0.15 });
    T(s, '~98%', 0.78, 2.2, 3.3, 0.95, { fontSize: 54, bold: true, color: LIME });
    T(s, 'of Algerian SMEs have fewer than 10 people.', 0.78, 3.2, 3.2, 0.7, { fontSize: 15, bold: true, color: WHITE });
    T(s, 'They are the least able to pay for analysts or consultants — and the ones we are built for.', 0.78, 4.0, 3.2, 1.1, { fontSize: 12.5, color: SOFT });
    T(s, 'Ministry of Industry SME bulletin (June 2022), as reported by Le Jeune Indépendant.', 0.78, 6.25, 3.2, 0.5, { fontSize: 8.5, color: FAINT });
    T(s, 'FROM', 4.55, 1.98, 2.5, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1.5 }); T(s, 'TO', 7.75, 1.98, 2.5, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1.5 });
    const R = [
      ['Notebook and memory', 'A clear daily view, even on a phone', 'Digital inclusion', 'LuSmartphone'],
      ['Gut feeling', 'Evidence labelled fact or estimate', 'Better decisions', 'LuScale'],
      ['Retyping invoices', 'Photo and Excel intake', 'Less admin work', 'LuScanLine'],
      ['Alone with every decision', 'AI specialists that explain in plain words', 'Analytical skills', 'LuGraduationCap'],
      ['Surprises after the loss', 'Early warnings with a next step', 'Resilience', 'LuShield'],
      ['Fragile micro-business', 'Healthier SME, better able to keep jobs', 'Employment (indirect)', 'LuBriefcase'],
    ];
    for (let i = 0; i < 6; i++) {
      const y = 2.3 + i * 0.77;
      box(s, 4.55, y, 2.85, 0.64, { fill: 'E9ECE6', line: 'E9ECE6', r: 0.08 }); T(s, R[i][0], 4.72, y, 2.6, 0.64, { fontSize: 11, color: MUTED, valign: 'middle' });
      arrowR(s, 7.43, 7.7, y + 0.32, GT, 1.75);
      card(s, 7.75, y, 3.45, 0.64, { sh: 0.07 }); await ic(s, R[i][3], GT, 7.87, y + 0.18, 0.28); T(s, R[i][1], 8.25, y, 2.9, 0.64, { fontSize: 11, bold: true, color: DT, valign: 'middle' });
      pill(s, R[i][2], 11.35, y + 0.16, 1.48, { fill: i === 5 ? AMBT : LIMET, fs: 9, h: 0.32 });
    }
    s.addNotes(`The social impact starts with who we serve: about 98% of Algerian SMEs have fewer than ten people — the businesses least able to afford analysts.
Read each line from left to right. From a notebook and memory to a clear daily view, even on a phone. From gut feeling to evidence that says whether it's a fact or an estimate. From retyping invoices to photo intake. From deciding alone to AI specialists that explain in plain words — so owners build real analytical skills. From surprises after the loss to early warnings. And, indirectly, healthier small businesses are better able to keep jobs. SDG 8 and 9. (≈40 s)`);
  }

  // ═════════ SLIDE 11 — ENVIRONMENTAL IMPACT ═════════
  {
    const s = slide('LIGHT', '09–11 Impact'); kick(s, '11', 'Environmental impact');
    title(s, ['Environmental impact: ', 'less waste through better planning'], 'Indirect effects with a clear mechanism, measured through business indicators, not CO₂ claims.');
    sdg(s, [['12', 'BF8B2E', 'Responsible consumption']]);
    const hdr = [['THE PLATFORM', 0.5], ['WHAT CHANGES', 4.05], ['ENVIRONMENTAL EFFECT', 7.35], ['INDICATOR', 10.55]];
    hdr.forEach(([t, x]) => T(s, t, x + (x === 0.5 ? 0.85 : 0), 1.95, 3, 0.25, { fontSize: 9.5, bold: true, color: MUTED, charSpacing: 1.5 }));
    const R = [
      ['LuPackage', 'Stock alerts & demand trends', 'Smaller, better-timed purchase orders', 'Fewer unsold, over-stocked products', 'Dead-stock value'],
      ['LuCalendarClock', 'Expiry & slow-mover warnings', 'Sell, promote or discount before the date', 'Less food and product waste', 'Expired stock written off'],
      ['LuTruck', 'Courier & region failure analysis', 'Confirm risky orders, pick the right courier', 'Fewer failed trips and returns', 'Failed-delivery rate'],
      ['LuFileText', 'Digital records & photo intake', 'Notebooks and printed invoices move online', 'Less paper administration', 'Share of digital records'],
    ];
    for (let r = 0; r < 4; r++) {
      const y = 2.3 + r * 0.98;
      await badge(s, R[r][0], 0.5, y + 0.1, 0.64, DT, LIME, true);
      card(s, 1.3, y, 2.55, 0.84, { sh: 0.06 }); T(s, R[r][1], 1.45, y, 2.3, 0.84, { fontSize: 11.5, bold: true, color: DT, valign: 'middle' });
      arrowR(s, 3.88, 4.02, y + 0.42);
      card(s, 4.05, y, 3.1, 0.84, { sh: 0.06 }); T(s, R[r][2], 4.2, y, 2.85, 0.84, { fontSize: 11.5, color: GRA, valign: 'middle' });
      arrowR(s, 7.18, 7.32, y + 0.42);
      box(s, 7.35, y, 3.0, 0.84, { fill: LIMET, line: LIMET }); await ic(s, 'LuLeaf', GT, 7.47, y + 0.28, 0.28); T(s, R[r][3], 7.85, y, 2.4, 0.84, { fontSize: 11.5, bold: true, color: DT, valign: 'middle' });
      box(s, 10.55, y, 2.28, 0.84, { fill: TINT, line: TINT }); T(s, R[r][4], 10.7, y, 2.05, 0.84, { fontSize: 11, color: DT, valign: 'middle' });
    }
    box(s, 0.5, 6.3, 12.33, 0.62, { fill: DT, line: DT, sh: 0.12 });
    await ic(s, 'LuSprout', LIME, 0.7, 6.45, 0.32);
    T(s, [{ text: 'One alert, two wins: ', options: { bold: true, color: LIME } }, { text: 'for a grocery, an expired product is lost money and lost food — the same warning protects both.', options: { color: WHITE } }], 1.15, 6.3, 11.5, 0.62, { fontSize: 12.5, valign: 'middle' });
    s.addNotes(`Our environmental impact is indirect, so each line shows the mechanism.
Stock alerts lead to smaller, better-timed orders, so fewer products go unsold. Expiry warnings let a grocer sell or discount before the date — less food waste. Courier and region analysis means fewer failed trips and returns. Digital records and photo intake replace paper.
We measure this through business indicators — dead stock, expired stock written off, failed-delivery rate — not invented CO2 numbers. For a grocery, an expired product is lost money and lost food: the same alert protects both. SDG 12. (≈35 s)`);
  }

  // ═════════ SLIDE 12 — ROADMAP ═════════
  pres.addSection({ title: '12 Roadmap' });
  {
    const s = slide('LIGHT', '12 Roadmap'); kick(s, '12', 'Roadmap');
    title(s, ['Roadmap: ', 'pilot first, then scale'], 'Phases 1–3 are the MVP for pilots. Each status shows where the work stands today.');
    const PH = [
      ['Shared platform foundation', ['Authentication & onboarding', 'Three workspace profiles', 'Shared database', 'Universal data intake', 'Core AI assistant'], 'Prototype built', LIME],
      ['Business workspaces', ['General SME core', 'Shop: sales, stock, suppliers, expenses', 'E-com: orders, products, customers, delivery'], 'Prototype built', LIME],
      ['Intelligence & risk', ['Financial & operational analysis', 'Product & customer intelligence', 'Risk scoring & early alerts', 'Risk Center & reports'], 'Prototype built', LIME],
      ['Marketing & integrations', ['Meta APIs', 'Eligible TikTok APIs', 'Ad analytics & public market research', 'AI content & campaign planning'], 'Designed · access to obtain', AMBT],
      ['Advanced AI & execution', ['Coordinated AI specialists', 'Cross-functional recommendations', 'Strategy generation', 'Approved execution & measurement'], 'Next', TINT],
      ['Expansion & scaling', ['More integrations', 'Forecasting', 'New industry editions', 'Multi-branch & enterprise', 'Wider markets'], 'Later', TINT],
    ];
    const cw = (12.33 - 5 * 0.14) / 6;
    const nodes = PH.map((_, i) => [0.5 + i * (cw + 0.14) + cw / 2, 3.0 - i * 0.2]);
    // rising growth line
    for (let i = 0; i < 5; i++) { const [x1, y1] = nodes[i], [x2, y2] = nodes[i + 1]; line(s, x1, y1, x2, y2, i < 2 ? GT : FAINT, 3, i < 2 ? {} : { dash: 'dash' }); }
    PH.forEach(([t, items, st, stc], i) => {
      const x = 0.5 + i * (cw + 0.14), [nx, ny] = nodes[i]; const built = i < 3;
      num(s, '0' + (i + 1), nx - 0.32, ny - 0.32, 0.64, built ? GT : WHITE, built ? WHITE : GT, built ? LIME : GT);
      card(s, x, 3.45, cw, 2.88, { fill: built ? WHITE : 'FAFBF8' });
      T(s, t, x + 0.14, 3.55, cw - 0.28, 0.55, { fontSize: 12.5, bold: true, color: DT });
      T(s, items.map((m, j) => ({ text: m, options: { bullet: { indent: 10 }, breakLine: j < items.length - 1 } })), x + 0.1, 4.12, cw - 0.18, 1.7, { fontSize: 10, color: GRA, paraSpaceAfter: 3 });
      pill(s, st, x + 0.1, 5.9, cw - 0.2, { fill: stc, fs: 8.5, h: 0.3 });
    });
    const band = (i0, i1, text, fill, color) => { const x = 0.5 + i0 * (cw + 0.14), w = (i1 - i0 + 1) * cw + (i1 - i0) * 0.14; pill(s, text, x, 6.47, w, { fill, color, fs: 10, h: 0.34 }); };
    band(0, 2, 'MVP — pilot-ready scope', DT, LIME); band(3, 4, 'Growth', GT, WHITE); band(5, 5, 'Scale', MUTED, WHITE);
    foot(s, '“Prototype built” = working screens on synthetic demo data; integrations with live provider accounts are not yet verified.');
    s.addNotes(`Our roadmap is pilot-first, and it rises like the growth we want to create.
Phases one to three — the shared foundation, the three business workspaces, and intelligence with the Risk Center — form the MVP. They exist today as a working prototype on demo data; the next step is running them with real pilot businesses.
Phase four adds marketing intelligence and integrations — Meta and eligible TikTok APIs, which need platform access approval. Phase five brings coordinated AI specialists and approved execution. Phase six is scale: more integrations, forecasting, new industry editions, multi-branch and wider markets.
We clearly separate what's built from what's planned. (≈40 s)`);
  }

  // ═════════ SLIDE 13 — CONCLUSION ═════════
  pres.addSection({ title: '13 Conclusion' });
  {
    const s = pres.addSlide({ masterName: 'END', sectionTitle: '13 Conclusion' });
    s.addImage({ data: LOGO2, x: 0.7, y: 0.6, w: 0.4, h: 0.4 });
    T(s, [{ text: 'Growth ', options: { color: WHITE } }, { text: 'Intelligence', options: { color: LIME } }], 1.22, 0.6, 4, 0.4, { fontSize: 13, bold: true, valign: 'middle' });
    T(s, [{ text: 'IGNITE 3   ', options: { color: LIME, bold: true } }, { text: '13  CONCLUSION', options: { color: SOFT } }], 8.33, 0.6, 4.3, 0.4, { fontSize: 10, align: 'right', valign: 'middle', charSpacing: 1.5 });
    T(s, [{ text: 'SMEs don’t need more software.', options: { breakLine: true, color: SOFT } }, { text: 'They need to ' }, { text: 'see', options: { color: LIME } }, { text: ' what their numbers mean — in time to act.' }], 0.7, 1.45, 11.6, 1.95, { fontSize: 36, bold: true, color: WHITE, lineSpacingMultiple: 1.05 });
    const K = [['LuTriangleAlert', 'What we solve', 'Data scattered across paper, Excel, social media and couriers — decisions made late and alone.'], ['LuSparkles', 'What makes us different', 'One shared AI engine across three workspaces: marketing judged in cash, risks flagged early, every action measured.'], ['LuTrendingUp', 'Why it scales', 'One engine, many editions: recurring subscriptions, low marginal cost, new industries and markets.']];
    for (let i = 0; i < 3; i++) { const x = 0.7 + i * 3.62, w = 3.4; box(s, x, 3.75, w, 2.05, { fill: DT2, line: DTL, tr: 10 }); await ic(s, K[i][0], LIME, x + 0.25, 3.98, 0.38); T(s, K[i][1], x + 0.75, 3.96, w - 0.9, 0.42, { fontSize: 14.5, bold: true, color: LIME, valign: 'middle' }); T(s, K[i][2], x + 0.25, 4.55, w - 0.45, 1.15, { fontSize: 12, color: WHITE }); }
    T(s, [{ text: 'See beyond the numbers. ', options: { color: LIME, bold: true } }, { text: 'Grow with evidence.', options: { color: WHITE, bold: true } }], 0.7, 6.2, 9, 0.6, { fontSize: 24 });
    s.addNotes(`To conclude: small businesses don't need more software. They need to see what their numbers mean, in time to act.
What we solve: scattered data and decisions made late and alone. What makes us different: one shared AI engine across three workspaces that judges marketing in cash, flags risks early and measures every action. Why it scales: one engine serves many editions, with recurring revenue and a low marginal cost.
Growth Intelligence — see beyond the numbers, grow with evidence. (≈30 s)`);
  }

  // ═════════ SLIDE 14 — OUR TEAM ═════════
  pres.addSection({ title: '14 Team' });
  {
    const s = slide('LIGHT', '14 Team'); kick(s, '14', 'Team');
    title(s, ['Our ', 'team']);
    const w = (12.33 - 3 * 0.25) / 4;
    ['Zakaria', 'Mouad', 'Anes', 'Anfel'].forEach((n, i) => {
      const x = 0.5 + i * (w + 0.25);
      card(s, x, 1.7, w, 3.3);
      s.addShape(pres.shapes.OVAL, { x: x + w / 2 - 0.9, y: 2.1, w: 1.8, h: 1.8, fill: { color: DT }, line: { color: LIME, width: 3.5 }, shadow: SH(0.2) });
      T(s, n[0], x + w / 2 - 0.9, 2.1, 1.8, 1.8, { fontSize: 50, bold: true, color: LIME, align: 'center', valign: 'middle' });
      T(s, n, x, 4.2, w, 0.5, { fontSize: 22, bold: true, color: DT, align: 'center' });
    });
    box(s, 0.5, 5.45, 12.33, 1.12, { fill: DT, line: DT, sh: 0.15 });
    await ic(s, 'LuSprout', LIME, 0.82, 5.78, 0.46);
    T(s, [{ text: 'Thank you. ', options: { color: LIME, bold: true } }, { text: 'We’re ready for your questions — and for our first pilot businesses.', options: { color: WHITE } }], 1.5, 5.45, 11.1, 1.12, { fontSize: 20, valign: 'middle' });
    s.addNotes(`We are Zakaria, Mouad, Anes and Anfel.
[Each member: one sentence on your role in the project.]
Thank you — we're ready for your questions, and for our first pilot businesses.`);
  }

  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log('wrote', OUT);
})().catch((e) => { console.error(e); process.exit(1); });
