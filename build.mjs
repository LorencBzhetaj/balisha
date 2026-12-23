import { preparation } from './src/content/preparation.mjs';
// Gjeneratori: një shabllon → të gjitha faqet e llojit, në çdo gjuhë.
// node build.mjs         → staging (vend-mbajtës dhe pyetje të dukshme, noindex)
// node build.mjs --prod  → refuzon nëse ka ende të dhëna që mungojnë ose pyetje pa përgjigje
import { mkdir, writeFile, rm, cp, readdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  site, langs, routes, t, cta, companies, experts, home, servicesHub, teamPage, lawyer, certificateList, aboutPage, contactPage, legal, notFound,
  services, related, M,
} from './src/content/site.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, 'dist');
const PROD = process.argv.includes('--prod');
const LANGS = Object.keys(langs);

/* ---------- Ndihmës ---------- */
// /assets/… → /assets/…?v=hash, që cache-i i gjatë (vercel.json) të mos mbajë kurrë version të vjetër
const versions = new Map();
const asset = (url) => {
  if (!versions.has(url)) versions.set(url, createHash('sha256').update(readFileSync(join(ROOT, 'src', url))).digest('hex').slice(0, 10));
  return `${url}?v=${versions.get(url)}`;
};
const cssSource = () => readFileSync(join(ROOT, 'src/assets/css/site.css'), 'utf8').replace(/url\('\.\.\/img\/([^']+)'\)/g, (_, f) => `url('${asset('/assets/img/' + f)}')`);
const cssUrl = () => `/assets/css/site.css?v=${createHash('sha256').update(cssSource()).digest('hex').slice(0, 10)}`;
// Foto WebP në 3 gjerësi (src/originals/ → src/assets/img/)
const photo = (name, { w, h, alt, sizes, lazy }) =>
  `<img src="${asset(`/assets/img/${name}-800.webp`)}" srcset="${[480, 800, 1280].map((x) => `${asset(`/assets/img/${name}-${x}.webp`)} ${x}w`).join(', ')}" sizes="${sizes}" width="${w}" height="${h}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let log; // { missing:Set, questions:Map } për faqen aktuale

// Vlerë → HTML. Pranon string, numër, {sq,en}, M(), Q(), PHONE/EMAIL, {link}, ose listë të tyre.
function tx(v, lang) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map((x) => tx(x, lang)).join('');
  if (typeof v !== 'object') return esc(v);
  if (v.missing) {
    log.missing.add(v.missing.sq);
    return `<span class="ls-missing" title="${lang === 'sq' ? 'Mungon nga klienti' : 'Missing from client'}">[${esc(v.missing[lang])}]</span>`;
  }
  if (v.question) {
    log.questions.set(v.question.sq, v.question.note);
    return PROD ? esc(v.question[lang]) : `<mark class="ls-question" title="${esc(v.question.note)}">${esc(v.question[lang])}</mark>`;
  }
  if (v.ref === 'phone') return `<a href="tel:${site.phone.tel}">${esc(site.phone.display)}</a>`;
  if (v.ref === 'email') return site.email.missing ? tx(site.email, lang) : `<a href="mailto:${esc(site.email)}">${esc(site.email)}</a>`;
  if (v.link) return `<a href="${routes[v.link][lang]}">${esc(v.label)}</a>`;
  if (lang in v) return tx(v[lang], lang);
  return '';
}
// Vlerë → tekst i thjeshtë (meta, JSON-LD); të dhënat që mungojnë hiqen
function plain(v, lang) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map((x) => plain(x, lang)).join('').replace(/\s+/g, ' ').trim();
  if (typeof v !== 'object') return String(v);
  if (v.missing) return '';
  if (v.question) return v.question[lang];
  if (v.ref === 'phone') return site.phone.display;
  if (v.ref === 'email') return site.email.missing ? '' : site.email;
  if (v.link) return v.label;
  return lang in v ? plain(v[lang], lang) : '';
}
const has = (v) => v != null && !(typeof v === 'object' && v.missing);
const other = (lang) => (lang === 'sq' ? 'en' : 'sq');
const svc = (id) => services.find((s) => s.id === id);
const svcPath = (s, lang) => routes.services[lang] + s.slug[lang] + '/';

const ICONS = {
  logo: '<path d="M16 4v24M8 28h16M6 10h20M6 10l-3 8h6zM26 10l-3 8h6z"/>',
  stop: '<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8z"/><path d="M12 7.5v5.5M12 16.5v.01"/>',
  person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.5M4 3v4h4M4 13a8 8 0 0 0 14.6 4.5M20 21v-4h-4"/>',
  chart: '<path d="M3 21h18M6 21V11M11 21V5M16 21v-7M21 21V9"/>',
  scale: '<path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6h5zM20 7l-2.5 6h5z"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M8.5 7h2M13.5 7h2M8.5 11h2M13.5 11h2M8.5 15h2M13.5 15h2M10 21v-3h4v3"/>',
  shield: '<path d="M12 3 4 7v5c0 4.4 3.4 8 8 9 4.6-1 8-4.6 8-9V7z"/><path d="m8.5 12 2.5 2.5 4.5-4.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
};
const icon = (name, cls = '') => `<svg class="${cls}" viewBox="${name === 'logo' ? '0 0 32 32' : '0 0 24 24'}" fill="none" stroke="currentColor" stroke-width="${name === 'logo' ? 2 : 1.8}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/* ---------- Blloqet e përbashkëta ---------- */
function servicesMenu(lang, key) {
  const sq = lang === 'sq';
  const groups = [
    [sq ? 'Kredi dhe kolateral' : 'Loans and collateral', [
      ['kolateral', 'Njoftimet dhe mbrojtja e pronës', 'Notices and property protection'],
      ['ristrukturim', 'Rishikimi i kësteve dhe afateve', 'Review of instalments and terms'],
      ['statusi', 'Kontrolli i raportit të kredisë', 'Credit report review'],
      ['borxh-individ', 'Detyrimet dhe buxheti familjar', 'Debt and household budgets'],
    ]],
    [sq ? 'Biznes dhe sigurime' : 'Business and insurance', [
      ['borxh-biznes', 'Likuiditeti dhe marrëveshjet me kreditorët', 'Cash flow and creditor agreements'],
      ['falimenti', 'Procedurat për individë dhe biznese', 'Options for individuals and businesses'],
      ['shoqeri', 'Kontratat dhe veprimtaria tregtare', 'Contracts and commercial operations'],
      ['sigurime', 'Kërkesat për dëmshpërblim', 'Insurance claims'],
    ]],
  ];
  return `<li><details class="ls-services-menu">
    <summary class="ls-nav__link${key === 'services' ? ' is-current' : ''}">${tx(t.nav.services, lang)}<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></summary>
    <div class="ls-dropdown">
      ${groups.map(([title, entries]) => `<div><p class="ls-eye">${title}</p>
        ${entries.map(([id, al, en]) => {
          const s = svc(id);
          return `<a class="ls-option" href="${svcPath(s, lang)}"><span class="ls-card__ic">${icon(s.icon)}</span><span>${tx(s.name, lang)}<small>${sq ? al : en}</small></span></a>`;
        }).join('')}
      </div>`).join('')}
      <div class="ls-dropdown__foot"><a href="${routes.services[lang]}">${tx(t.allServices, lang)} ${icon('arrow','ls-ic')}</a>
      <a href="${routes.contact[lang]}">${tx(t.book, lang)} ${icon('arrow','ls-ic')}</a></div>
    </div>
  </details></li>`;
}

function header(lang, key, altPath) {
  const items = servicesMenu(lang, key) + ['team', 'about', 'contact']
    .map((k) => `<li><a class="ls-nav__link" href="${routes[k][lang]}"${k === key ? ' aria-current="page"' : ''}>${tx(t.nav[k], lang)}</a></li>`)
    .join('');
  return `<a class="ls-skip" href="#main">${tx(t.skip, lang)}</a>
<header class="ls-head">
  <div class="ls-head__in">
    ${logo(lang)}
    <nav class="ls-nav" id="ls-nav" aria-label="${lang === 'sq' ? 'Kryesore' : 'Main'}">
      <ul class="ls-nav__list">${items}</ul>
      <a class="ls-btn ls-nav__cta" href="${routes.contact[lang]}">${tx(t.book, lang)}</a>
      <a class="ls-btn ls-btn--ghost ls-nav__cta" href="tel:${site.phone.tel}">${icon('phone', 'ls-ic')}${esc(site.phone.display)}</a>
    </nav>
    <a class="ls-lang" href="${altPath}" hreflang="${other(lang)}" lang="${other(lang)}" title="${tx(t.switchLang, lang)}"><span${lang === 'sq' ? ' class="is-on"' : ''}>SQ</span> · <span${lang === 'en' ? ' class="is-on"' : ''}>EN</span></a>
    <a class="ls-btn ls-head__cta" href="tel:${site.phone.tel}">${icon("phone","ls-ic")}${esc(site.phone.display)}</a>
    <button class="ls-burger" type="button" aria-controls="ls-nav" aria-expanded="false" data-open="${tx(t.menu, lang)}" data-close="${tx(t.close, lang)}">
      <span class="ls-burger__bars" aria-hidden="true"></span><span class="ls-sr">${tx(t.menu, lang)}</span>
    </button>
  </div>
</header>`;
}

const logo = (lang, light) =>
  `<a class="ls-logo${light ? ' ls-logo--light' : ''}" href="${routes.home[lang]}"><img width="30" height="54" src="${asset('/assets/img/logo.svg')}" alt=""><span class="ls-logo__txt"><b>${site.short}</b> <small>Studio Legale</small></span></a>`;

function footer(lang, altPath) {
  const li = (href, label) => `<li><a href="${href}">${label}</a></li>`;
  const sq = lang === 'sq';
  return `<footer class="ls-foot">
  <div class="ls-wrap">
    <div class="ls-foot__grid">
      <div class="ls-foot__intro">
        ${logo(lang, true)}
        <p>${sq ? 'Këshillim dhe përfaqësim ligjor për individë dhe biznese.' : 'Legal advice and representation for individuals and businesses.'}</p>
        <a class="ls-foot__action" href="${routes.contact[lang]}">${tx(t.book, lang)} ${icon('arrow','ls-ic')}</a>
      </div>
      <div>
        <h2 class="ls-foot__h">${sq ? 'Filloni këtu' : 'Start here'}</h2>
        <ul>
          ${li(routes.services[lang], tx(t.allServices, lang))}
          ${['about','team'].map(k => li(routes[k][lang], tx(t.nav[k], lang))).join('')}
          ${li(routes.team[lang]+'#licencat', sq ? 'Certifikatat' : 'Certificates')}
          ${li(routes.contact[lang], tx(t.nav.contact, lang))}
        </ul>
      </div>
      <div>
        <h2 class="ls-foot__h">${tx(t.footer.services, lang)}</h2>
        <ul>${services.map(s => li(svcPath(s, lang), tx(s.name, lang))).join('')}</ul>
      </div>
      <div>
        <h2 class="ls-foot__h">${sq ? 'Kontaktoni studion' : 'Contact the firm'}</h2>
        <address class="ls-foot__addr">
          <a class="ls-foot__phone" href="tel:${site.phone.tel}">${icon('phone','ls-ic')}${esc(site.phone.display)}</a>
          <span>${tx({ ref: 'email' }, lang)}</span>
          <span>${tx(site.address, lang)}</span>
          <span>${tx(site.hours, lang)}</span>
        </address>
      </div>
    </div>
    <div class="ls-foot__identity"><a href="${routes.team[lang]}">Av. ${lawyer.name}</a> <span>·</span> ${sq ? 'Licenca nr.' : 'Licence no.'} ${lawyer.license} <span>·</span> ${tx(site.nipt, lang)}</div>
    <div class="ls-foot__bottom">
      <span>© ${site.year} ${tx(site.name, lang)}</span>
      <ul aria-label="${tx(t.footer.legal, lang)}">${['privacy','cookies','terms'].map(k => li(routes[k][lang], tx(t.footer[k], lang))).join('')}</ul>
      <a href="${altPath || routes.home[other(lang)]}" hreflang="${other(lang)}">${tx(t.switchLang, lang)}</a>
    </div>
  </div>
</footer>`;
}

function crumbs(lang, trail) {
  const items = [[t.home, routes.home[lang]], ...trail];
  return `<nav class="ls-crumbs" aria-label="Breadcrumb"><ol>${items
    .map(([label, href], i) => (i === items.length - 1 ? `<li><span aria-current="page">${tx(label, lang)}</span></li>` : `<li><a href="${href}">${tx(label, lang)}</a></li>`))
    .join('')}</ol></nav>`;
}
const crumbsLd = (lang, trail) => {
  const items = [[t.home, routes.home[lang]], ...trail];
  return { '@type': 'BreadcrumbList', itemListElement: items.map(([label, href], i) => ({ '@type': 'ListItem', position: i + 1, name: plain(label, lang), item: site.domain + href })) };
};

function pageHero(lang, trail, title, lead, extra = '') {
  return `<section class="ls-phero"><div class="ls-wrap">
  ${crumbs(lang, trail)}
  <h1 class="ls-phero__t">${tx(title, lang)}</h1>
  ${lead ? `<p class="ls-phero__lead">${tx(lead, lang)}</p>` : ''}${extra}
</div></section>`;
}

const ctaBand = (lang) => `<section class="ls-sec ls-sec--tight"><div class="ls-wrap">
  <div class="ls-cta"><div><h2 class="ls-cta__t">${tx(cta.title, lang)}</h2><p>${tx(cta.text, lang)}</p></div>
  <div class="ls-cta__row"><a class="ls-btn ls-btn--light" href="${routes.contact[lang]}">${tx(t.book, lang)}</a><a class="ls-btn ls-btn--ghost-light" href="tel:${site.phone.tel}">${icon('phone', 'ls-ic')}${esc(site.phone.display)}</a></div></div>
</div></section>`;

// Teksti i plotë: paragrafë, nëntituj, lista
function blocks(list, lang) {
  return list
    .map((b) => {
      if (typeof b === 'string' || Array.isArray(b)) return `<p>${tx(b, lang)}</p>`;
      if (b.h) return `<h2>${tx(b.h, lang)}</h2>`;
      if (b.ul) return `<ul class="ls-checks">${b.ul.map((i) => `<li>${tx(i, lang)}</li>`).join('')}</ul>`;
      if (b.ol) return `<ol class="ls-olist"${b.type ? ` type="${b.type}"` : ''}>${b.ol.map((i) => `<li>${tx(i, lang)}</li>`).join('')}</ol>`;
      return '';
    })
    .join('\n');
}

/* ---------- Kartat e shërbimeve ---------- */
function serviceCard(s, lang) {
  const name = tx(s.name, lang);
  const title = s.alert ? name.replace(/^(Ndal!|Stop!)/, '<span class="ls-card__stop">$1</span>') : name;
  return `<li class="ls-cards__item" data-audience="${s.audience.join(' ')}"><a class="ls-card${s.alert ? ' ls-card--alert' : ''}" href="${svcPath(s, lang)}">
  <span class="ls-card__ic">${icon(s.icon)}</span>
  <h3 class="ls-card__t">${title}</h3>
  <p class="ls-card__p">${tx(s.short, lang)}</p>
  <span class="ls-card__more">${tx(t.readMore, lang)} ${icon('arrow', 'ls-ic')}</span>
</a></li>`;
}

/* ---------- Shablloni i faqes ---------- */
function layout({ lang, key, title, desc, path, altPath, body, ld, noindex, preload = '' }) {
  const L = langs[lang];
  const alts = { [lang]: path, [other(lang)]: altPath };
  const robots = PROD && !noindex ? 'index,follow' : 'noindex,nofollow';
  return `<!doctype html>
<html lang="${L.code}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="${robots}">
${noindex ? '' : `<link rel="canonical" href="${site.domain + path}">
<link rel="alternate" hreflang="sq" href="${site.domain + alts.sq}">
<link rel="alternate" hreflang="en" href="${site.domain + alts.en}">
<link rel="alternate" hreflang="x-default" href="${site.domain + alts.sq}">
`}<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(plain(site.name, lang))}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${site.domain + path}">
<meta property="og:locale" content="${L.locale}">
<meta property="og:locale:alternate" content="${langs[other(lang)].locale}">
<meta property="og:image" content="${site.domain + asset('/assets/img/og.jpg')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(plain(site.name, lang))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0d2a33">
<meta name="format-detection" content="telephone=no">
<link rel="icon" href="${asset('/assets/img/favicon.ico')}" sizes="48x48">
<link rel="icon" href="${asset('/assets/img/favicon.svg')}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${asset('/assets/img/apple-touch-icon.png')}">
${preload}<link rel="stylesheet" href="${cssUrl()}">
${ld ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }).replace(/</g, '\\u003c')}</script>\n` : ''}<script src="${asset('/assets/js/site.js')}" defer></script>
</head>
<body class="ls${PROD ? '' : ' ls--staging'}">
${header(lang, key, altPath)}
<main id="main">
${body}
</main>
${footer(lang, altPath)}
</body>
</html>
`;
}

const orgLd = (lang) => {
  const o = {
    '@type': 'LegalService',
    '@id': site.domain + '/#org',
    name: plain(site.name, lang),
    url: site.domain + routes.home[lang],
    telephone: site.phone.tel,
    image: site.domain + '/assets/img/og.jpg',
    logo: site.domain + '/assets/img/apple-touch-icon.png',
    areaServed: { '@type': 'Country', name: 'Albania' },
    knowsAbout: services.map((s) => plain(s.name, lang)),
  };
  if (has(site.email)) o.email = site.email;
  if (has(site.address)) o.address = plain(site.address, lang);
  return o;
};

/* ---------- Faqet ---------- */
function certificates(lang) {
  const sq = lang === 'sq';
  return `<section class="ls-sec" id="licencat"><div class="ls-wrap">
    <p class="ls-eye">${sq ? 'Dhoma Kombëtare e Avokatëve' : 'National Chamber of Advocates'}</p>
    <h2 class="ls-h2">${sq ? 'Certifikatat e avokatisë' : 'Bar certificates'}</h2>
    <div class="licenses">${certificateList.map(({ name, number, date, w, h }) =>
      `<a href="${asset(`/assets/img/licenca-${number}-1280.webp`)}" target="_blank" rel="noopener">${photo('licenca-' + number, { w, h, alt: '', lazy: true, sizes: '(max-width:760px) calc(100vw - 68px), 560px' })}<span>Av. ${name}<br>${sq ? 'Licenca nr.' : 'Licence no.'} ${number} · ${date} ↗</span></a>`).join('')}</div>
  </div></section>`;
}

function pageHome(lang) {
  const sq = lang === 'sq';
  const body = `<section class="ls-hero" aria-labelledby="h-hero"><div class="ls-hero__in">
  <div>
    <p class="ls-eye ls-eye--light"><a href="${routes.team[lang]}">${sq ? 'Av. Gëzim Balisha' : 'Gëzim Balisha · Attorney at law'}</a></p>
    <h1 class="ls-hero__title" id="h-hero">Studio Legale <br><strong>BALISHA</strong></h1>
    <p class="ls-hero__lead">${sq ? 'Këshillim dhe përfaqësim ligjor për individë dhe biznese në çështje borxhi, kredie dhe pasurie.' : 'Legal advice and representation for individuals and businesses in debt, credit and property matters.'}</p>
    <div class="ls-hero__row"><a class="ls-btn" href="${routes.contact[lang]}">${tx(t.book, lang)} ${icon("arrow","ls-ic")}</a><a class="ls-btn ls-btn--ghost-light" href="#sherbimet">${tx(t.seeServices, lang)}</a></div>
  </div>
</div></section>

<section class="ls-sec" id="sherbimet" aria-labelledby="h-services"><div class="ls-wrap">
  <div class="ls-sec__head"><div><p class="ls-eye">${tx(home.servicesEyebrow, lang)}</p><h2 class="ls-h2" id="h-services">${tx(home.servicesTitle, lang)}</h2></div>${serviceFilters(lang)}</div>
  <ul class="ls-cards" data-filterable>${services.map((s) => serviceCard(s, lang)).join('')}</ul>
</div></section>

${proof(lang)}
${certificates(lang)}
${ctaBand(lang)}`;

  return {
    path: routes.home[lang],
    html: layout({
      lang, key: 'home',
      title: `${plain(site.name, lang)} · ${plain(home.seoTitle, lang)}`,
      desc: plain(home.meta, lang),
      path: routes.home[lang], altPath: routes.home[other(lang)], body,
      preload: `<link rel="preload" as="image" href="${asset('/assets/img/peshorja-m.webp')}" media="(max-width:519px)" fetchpriority="high">\n<link rel="preload" as="image" href="${asset('/assets/img/peshorja.webp')}" media="(min-width:520px)" fetchpriority="high">\n`,
      ld: [orgLd(lang), { '@type': 'WebSite', url: site.domain + routes.home[lang], name: plain(site.name, lang), inLanguage: lang }],
    }),
  };
}

function proof(lang) {
  return `<section class="ls-sec ls-sec--stone" aria-labelledby="h-proof"><div class="ls-wrap">
  <p class="ls-eye">${tx(home.proofEyebrow, lang)}</p><h2 class="ls-h2" id="h-proof">${tx(home.proofTitle, lang)}</h2><p class="ls-sub">${tx(home.proofSub, lang)}</p>
  <ul class="ls-cos">${companies
    .map((c) => `<li class="ls-co"><span class="ls-co__field">${tx(c.field, lang)}</span><h3 class="ls-co__name">${esc(c.name)}</h3>${c.now ? `<span class="ls-co__now">${tx(home.today, lang)}: <b>${esc(c.now)}</b></span>` : ''}<span class="ls-co__role">${tx(c.role, lang)}</span></li>`)
    .join('')}</ul>
  <h3 class="ls-h3">${tx(home.expertsTitle, lang)}</h3>
  <ul class="ls-chips">${experts.types[lang].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
</div></section>`;
}

function serviceFilters(lang) {
  const count = (a) => services.filter((s) => s.audience.includes(a)).length;
  const filters = [['all', services.length], ['individ', count('individ')], ['biznes', count('biznes')]]
    .map(([k, n], i) => `<button type="button" class="ls-filter__btn" data-filter="${k}" aria-pressed="${i === 0}">${tx(t.audience[k], lang)} <span class="ls-filter__n">${n}</span></button>`)
    .join('');
  return `<div class="ls-filter" role="group" aria-label="${lang === 'sq' ? 'Filtro shërbimet' : 'Filter services'}">${filters}</div>`;
}

function pageServicesHub(lang) {
  const trail = [[t.nav.services, routes.services[lang]]];
  const body = `${pageHero(lang, trail, servicesHub.title, servicesHub.lead, serviceFilters(lang))}
<section class="ls-sec"><div class="ls-wrap">
  <div class="ls-directory"><h2 class="ls-h2">${lang === 'sq' ? 'Si ju ndihmojmë' : 'How we can help'}</h2>
  <a href="${routes.contact[lang]}">${lang === 'sq' ? 'Nuk jeni të sigurt cilin shërbim të zgjidhni?' : 'Unsure which service to choose?'} →</a></div>
  <ul class="ls-cards" data-filterable>${services.map((s) => serviceCard(s, lang)).join('')}</ul>
</div></section>
${ctaBand(lang)}`;
  return {
    path: routes.services[lang],
    html: layout({
      lang, key: 'services',
      title: `${plain(servicesHub.title, lang)} · ${plain(site.name, lang)}`,
      desc: plain(servicesHub.meta, lang),
      path: routes.services[lang], altPath: routes.services[other(lang)], body,
      ld: [orgLd(lang), crumbsLd(lang, trail), { '@type': 'ItemList', itemListElement: services.map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: plain(s.name, lang), url: site.domain + svcPath(s, lang) })) }],
    }),
  };
}

function consultationSteps(lang) {
  const sq = lang === 'sq';
  const steps = sq ? [
    ['Përshkruani çështjen', 'Na tregoni çfarë ka ndodhur, datat kryesore dhe çfarë doni të zgjidhni.'],
    ['Shqyrtojmë dokumentet', 'Gjatë konsultës shohim dokumentet që keni dhe sqarojmë çfarë mungon.'],
    ['Diskutojmë mundësitë', 'Krahasojmë alternativat dhe përcaktojmë bashkë hapin e radhës.'],
  ] : [
    ['Describe your situation', 'Tell us what happened, the key dates and what you want to resolve.'],
    ['Review the documents', 'During the consultation we review what you have and identify any missing information.'],
    ['Discuss your options', 'We compare the alternatives and agree on the next step together.'],
  ];
  return `<section class="ls-sec ls-sec--stone"><div class="ls-wrap">
    <h2 class="ls-h2">${sq ? 'Si nis bashkëpunimi' : 'How we get started'}</h2>
    <ol class="ls-steps">${steps.map(([title, text], i) => `<li><span>0${i+1}</span><h3>${title}</h3><p>${text}</p></li>`).join('')}</ol>
  </div></section>`;
}

function pageService(s, lang) {
  const path = svcPath(s, lang);
  const trail = [[t.nav.services, routes.services[lang]], [s.name, path]];
  const sq = lang === 'sq';
  const [question, ...docs] = preparation[s.id][lang];
  const contact = routes.contact[lang] + '?service=' + s.id;
  const prepare = sq ? 'Përgatitja për konsultën' : 'Preparing for your consultation';
  const body = `<div class="ls-practice">
  ${pageHero(lang, trail, s.name, s.short, `<div class="ls-hero__row">
    <a class="ls-btn" href="${contact}">${tx(t.book, lang)} ${icon('arrow','ls-ic')}</a>
    <a class="ls-jump" href="#konsulta">${prepare} ↓</a></div>`)}
  <div class="ls-wrap ls-split">
    <article class="ls-prose ls-split__main">
      <p class="ls-eye">${tx(t.nav.services, lang)}</p>
      <h2>${sq ? 'Si ju ndihmojmë' : 'How we can help'}</h2>
      ${blocks(s.body[lang], lang)}
      <section id="konsulta">
        <h2>${prepare}</h2>
        <p>${sq ? 'Për takimin e parë, merrni me vete dokumentet që keni në dispozicion.' : 'For the first meeting, bring any of these documents you have available.'}</p>
        <ul class="ls-checks">${docs.map(d => `<li>${esc(d)}</li>`).join('')}</ul>
      </section>
    </article>
    <aside class="ls-side">
      <span class="ls-card__ic">${icon(s.icon)}</span>
      <h2 class="ls-side__t">${sq ? 'Biseda e parë' : 'Your first conversation'}</h2>
      <p><strong>${esc(question)}</strong></p>
      <p>${sq ? 'Nëse keni një afat të afërt, përmendni datën kur na kontaktoni.' : 'If a deadline is approaching, mention the date when you contact us.'}</p>
      <a class="ls-btn ls-btn--block" href="${contact}">${tx(t.book, lang)}</a>
      <a class="ls-btn ls-btn--ghost ls-btn--block" href="tel:${site.phone.tel}">${icon('phone','ls-ic')}${esc(site.phone.display)}</a>
    </aside>
  </div></div>
  ${consultationSteps(lang)}
  <section class="ls-sec"><div class="ls-wrap">
    <h2 class="ls-h2">${tx(t.service.related, lang)}</h2>
    <ul class="ls-cards ls-related">${related[s.id].map(id => serviceCard(svc(id), lang)).join('')}</ul>
  </div></section>`;
  return {
    path,
    html: layout({
      lang, key: 'services',
      title: `${plain(s.name, lang)} · ${plain(site.name, lang)}`,
      desc: plain(s.short, lang),
      path, altPath: svcPath(s, other(lang)), body,
      ld: [orgLd(lang), crumbsLd(lang, trail), { '@type': 'Service', name: plain(s.name, lang), description: plain(s.short, lang), provider: { '@id': site.domain + '/#org' }, areaServed: 'AL', url: site.domain + path }],
    }),
  };
}

function pageTeam(lang) {
  const trail = [[t.nav.team, routes.team[lang]]];
  const sq = lang === 'sq';
  const areas = [
    [sq ? 'Kredi dhe pronë' : 'Loans and property', ['kolateral','ristrukturim','statusi']],
    [sq ? 'Borxhe dhe faliment' : 'Debt and bankruptcy', ['borxh-individ','borxh-biznes','falimenti']],
    [sq ? 'Biznes dhe sigurime' : 'Business and insurance', ['shoqeri','sigurime']],
  ];
  const body = `<section class="ls-profile">
  <div class="ls-wrap">
    ${crumbs(lang, trail)}
    <div class="ls-profile__grid">
      <div>
        <p class="ls-eye">${sq ? 'Ekipi i studios' : 'Our team'}</p>
        <h1>${sq ? 'Av. ' : ''}${lawyer.name}</h1>
        <p>${sq ? 'Gëzim Balisha u diplomua për drejtësi në Universitetin e Tiranës në vitin 2000. Më 31 maj 2003, Dhoma Kombëtare e Avokatëve i dha titullin “Avokat” dhe licencën nr. 1803.' : 'Gëzim Balisha graduated in law from the University of Tirana in 2000. On 31 May 2003, the National Chamber of Advocates awarded him the title of attorney and licence no. 1803.'}</p>
        <div class="ls-hero__row"><a class="ls-btn" href="${routes.contact[lang]}">${tx(t.book,lang)} ${icon('arrow','ls-ic')}</a>
        <a class="ls-jump" href="#licencat">${sq ? 'Shihni certifikatat' : 'View certificates'}</a></div>
      </div>
      ${photo('studio-balisha', { w: 1280, h: 960, alt: sq ? 'Pllaka e studios së avokatit Gëzim Balisha' : 'Office plaque of attorney Gëzim Balisha', sizes: '(max-width:849px) calc(100vw - 36px), 480px' })}
    </div>
  </div>
</section>
<section class="ls-sec"><div class="ls-wrap ls-background">
  <div>
    <h2 class="ls-h2">${sq ? 'Formimi profesional' : 'Professional background'}</h2>
    <dl>
      <dt>${tx(lawyer.graduation,lang)}</dt>
      <dd>${sq ? 'Diplomë për drejtësi' : 'Law degree'}<small>${tx(lawyer.university,lang)}</small></dd>
      <dt>${tx(lawyer.admission,lang)}</dt>
      <dd>${sq ? 'Licencë avokatie nr.' : 'Law licence no.'} ${lawyer.license}<small>${sq ? 'Dhoma Kombëtare e Avokatëve' : 'National Chamber of Advocates'}</small></dd>
    </dl>
  </div>
  <div>
    <h2 class="ls-h2">${sq ? 'Ekipi i BALISHA-s' : 'The BALISHA team'}</h2>
    <p class="ls-p">${tx(teamPage.lead,lang)}</p>
    ${[['profilesTitle','types'],['focusTitle','focus']].map(([heading,list]) => `<h3 class="ls-h3">${tx(teamPage[heading],lang)}</h3><ul class="ls-chips">${experts[list][lang].map(x => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}
  </div>
</div></section>
<section class="ls-sec ls-sec--stone"><div class="ls-wrap">
  <h2 class="ls-h2">${sq ? 'Fushat e praktikës së studios' : 'Our practice areas'}</h2>
  <ul class="ls-steps ls-practices">${areas.map(([heading,ids]) => `<li><h3>${heading}</h3>${ids.map(id => `<a href="${svcPath(svc(id),lang)}">${tx(svc(id).name,lang)} ${icon('arrow','ls-ic')}</a>`).join('')}</li>`).join('')}</ul>
  <a class="ls-jump" href="${routes.about[lang]}">${sq ? 'Përvoja e studios me shoqëritë tregtare' : 'Our experience with commercial companies'}</a>
</div></section>
${certificates(lang)}
<section class="ls-sec ls-sec--tight"><div class="ls-wrap">
  <div class="ls-cta"><div><h2 class="ls-cta__t">${sq ? 'Takimet në studio' : 'Office appointments'}</h2>
    <p>${sq ? 'Telefononi për të caktuar takimin. Në faqen e kontaktit mund të zgjidhni shërbimin dhe të shihni cilat dokumente ju duhen për bisedën e parë.' : 'Call to arrange a meeting. Select a service on our contact page to see which documents to bring.'}</p></div>
    <div class="ls-cta__row"><a class="ls-btn ls-btn--light" href="tel:${site.phone.tel}">${icon('phone','ls-ic')}${esc(site.phone.display)}</a><a class="ls-btn ls-btn--ghost-light" href="${routes.contact[lang]}">${tx(t.nav.contact,lang)}</a></div>
  </div>
</div></section>`;
  return {
    path: routes.team[lang],
    html: layout({ lang, key: 'team', title: `${lawyer.name} · ${plain(teamPage.title, lang)} · ${plain(site.name, lang)}`, desc: plain(teamPage.meta, lang), path: routes.team[lang], altPath: routes.team[other(lang)], body, ld: [orgLd(lang), crumbsLd(lang, trail), { '@type': 'Person', '@id': site.domain + '/#gezim-balisha', name: lawyer.name, jobTitle: sq ? 'Avokat' : 'Attorney at law', worksFor: { '@id': site.domain + '/#org' }, alumniOf: { '@type': 'CollegeOrUniversity', name: plain(lawyer.university, lang) }, hasCredential: { '@type': 'EducationalOccupationalCredential', credentialCategory: 'license', identifier: lawyer.license } }] }),
  };
}

function pageAbout(lang) {
  const trail = [[t.nav.about, routes.about[lang]]];
  const body = `${pageHero(lang, trail, aboutPage.title, aboutPage.lead)}
<section class="ls-sec"><div class="ls-wrap ls-two">
  <div><h2 class="ls-h2">${tx(aboutPage.approachTitle, lang)}</h2><ul class="ls-quotes">${aboutPage.approach[lang].map((q) => `<li>${esc(q)}</li>`).join('')}</ul></div>
  <div><h2 class="ls-h2">${tx(aboutPage.representTitle, lang)}</h2><p class="ls-p">${tx(aboutPage.represent, lang)}</p>
    <h3 class="ls-h3">${tx(teamPage.focusTitle, lang)}</h3><ul class="ls-chips">${experts.focus[lang].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
</div></section>
${consultationSteps(lang)}
${proof(lang)}
${ctaBand(lang)}`;
  return {
    path: routes.about[lang],
    html: layout({ lang, key: 'about', title: `${plain(aboutPage.title, lang)} · ${plain(site.name, lang)}`, desc: plain(aboutPage.meta, lang), path: routes.about[lang], altPath: routes.about[other(lang)], body, ld: [orgLd(lang), crumbsLd(lang, trail), { '@type': 'AboutPage', url: site.domain + routes.about[lang] }] }),
  };
}

function pageContact(lang) {
  const f = contactPage.form;
  const trail = [[t.nav.contact, routes.contact[lang]]];
  const sq = lang === 'sq';
  const options = sq ? ['Konsultë', 'Informacion', 'Tarifat', 'Përgatitja e dokumenteve'] : ['Consultation', 'Information', 'Fees', 'Document preparation'];
  const lead = sq ? 'Telefononi studion për të caktuar një takim ose përgatitni një përmbledhje të çështjes suaj.' : 'Call the firm to arrange a meeting or prepare a summary of your situation.';
  const body = `${pageHero(lang, trail, contactPage.title, lead)}
<div class="ls-wrap"><div class="ls-contact">
  <div class="ls-office">
    <section class="ls-direct">
      <p class="ls-eye">${sq ? 'Kontakt i drejtpërdrejtë' : 'Direct contact'}</p>
      <h2>Studio Legale BALISHA</h2>
      <a class="ls-call" href="tel:${site.phone.tel}">${icon('phone','ls-ic')}${esc(site.phone.display)} ${icon('arrow','ls-ic')}</a>
      <dl>
        <div><dt>${tx(t.email, lang)}</dt><dd>${tx({ ref:'email' }, lang)}</dd></div>
        <div><dt>${tx(t.address, lang)}</dt><dd>${tx(site.address, lang)}</dd></div>
        <div><dt>${tx(t.hours, lang)}</dt><dd>${tx(site.hours, lang)}</dd></div>
      </dl>
      ${site.address.missing ? '' : `<a href="https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(plain(site.address,lang))}" target="_blank" rel="noopener noreferrer">${sq ? 'Hapni hartën' : 'Open map'} ↗</a>`}
    </section>
    <section class="ls-prepare" aria-live="polite">
      <h2>${sq ? 'Për takimin e parë' : 'For your first meeting'}</h2>
      <p data-general>${sq ? 'Shënoni datat kryesore dhe afatet e afërta. Zgjidhni një shërbim për të parë cilat dokumente mund të merrni me vete.' : 'Note key dates and upcoming deadlines. Select a service to see which documents you can bring.'}</p>
      ${services.map(s => `<div hidden data-guide="${s.id}"><ul>${preparation[s.id][lang].slice(1).map(d => `<li>${esc(d)}</li>`).join('')}</ul><a href="${svcPath(s,lang)}">${tx(s.name,lang)} →</a></div>`).join('')}
    </section>
  </div>
  <form class="ls-form" method="post" novalidate data-msg-required="${esc(plain(f.required, lang))}">
    <p class="ls-eye">${sq ? 'Kërkesë për konsultë' : 'Consultation request'}</p>
    <div data-edit>
      <h2>${sq ? 'Si mund t’ju ndihmojmë?' : 'How can we help?'}</h2>
      <p class="ls-form__hint">${sq ? 'Ky formular përgatit një draft. Kërkesa nuk dërgohet online.' : 'This form prepares a draft. No request is sent online.'}</p>
      <div class="ls-form__two">
        <label class="ls-field"><span>${tx(f.service,lang)}</span><select name="service"><option value="">${sq ? 'Kam nevojë për orientim' : 'I need guidance'}</option>${services.map(s => `<option value="${s.id}">${tx(s.name, lang)}</option>`).join('')}</select></label>
        <label class="ls-field"><span>${sq ? 'Çfarë kërkoni?' : 'Request type'}</span><select name="intent">${options.map(x => `<option>${x}</option>`).join('')}</select></label>
      </div>
      <label class="ls-field"><span>${tx(f.name, lang)} *</span><input name="name" autocomplete="name" required></label>
      <div class="ls-form__two">
        <label class="ls-field"><span>${tx(f.phone, lang)}</span><input name="phone" type="tel" autocomplete="tel" aria-describedby="reach"></label>
        <label class="ls-field"><span>${tx(f.email, lang)}</span><input name="email" type="email" autocomplete="email" aria-describedby="reach"></label>
      </div>
      <p id="reach" class="ls-form__hint">${tx(f.phoneOrEmail, lang)}</p>
      <label class="ls-field"><span>${tx(f.message, lang)} *</span><textarea name="message" rows="4" required placeholder="${sq ? 'Çfarë ka ndodhur dhe kur?' : 'What happened and when?'}"></textarea></label>
      <label class="ls-consent"><input type="checkbox" name="consent" required><span>${tx(f.consent[lang], lang)}</span></label>
      <button class="ls-btn" type="submit" disabled>${sq ? 'Kontrolloni kërkesën' : 'Review request'} ${icon('arrow','ls-ic')}</button>
      <noscript>${sq ? 'Aktivizoni JavaScript ose telefononi studion.' : 'Enable JavaScript or call the firm.'}</noscript>
    </div>
    <div data-review hidden>
      <h2>${sq ? 'Drafti i kërkesës' : 'Request draft'}</h2>
      <p>${sq ? 'Kërkesa nuk është dërguar. Kopjoni tekstin ose telefononi studion për të caktuar takimin.' : 'Your request has not been sent. Copy the text or call the firm to arrange a meeting.'}</p>
      <textarea rows="10" readonly aria-label="${sq ? 'Drafti' : 'Draft'}"></textarea>
      <div class="ls-form__row">
        <button class="ls-btn" type="button" data-copy>${sq ? 'Kopjoni tekstin' : 'Copy text'}</button>
        <button class="ls-btn ls-btn--ghost" type="button" data-back>${sq ? 'Ndryshoni' : 'Edit'}</button>
      </div>
      <a href="tel:${site.phone.tel}">${tx(t.call,lang)} ${esc(site.phone.display)}</a>
    </div>
    <p class="ls-form__status" role="status"></p>
  </form>
</div></div>`;
  return {
    path: routes.contact[lang],
    html: layout({ lang, key: 'contact', title: `${plain(t.nav.contact, lang)} · ${plain(site.name, lang)}`, desc: plain(contactPage.meta, lang), path: routes.contact[lang], altPath: routes.contact[other(lang)], body, ld: [orgLd(lang), crumbsLd(lang, trail), { '@type': 'ContactPage', url: site.domain + routes.contact[lang] }] }),
  };
}

function pageLegal(key, lang) {
  const L = legal[key];
  const trail = [[L.title, routes[key][lang]]];
  const id = (i) => `s${i + 1}`;
  const table = (sec) =>
    sec.table
      ? `<div class="ls-table"><table><thead><tr>${L.table.head[lang].map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody><tr><td colspan="3">${tx(L.table.empty, lang)}</td></tr></tbody></table></div>`
      : '';
  const body = `${pageHero(lang, trail, L.title, null, `<p class="ls-tag">${tx(t.updated, lang)} ${tx(site.updated, lang)}${PROD ? '' : ` · <mark class="ls-question">${tx(t.draft, lang)}</mark>`}</p>`)}
<div class="ls-wrap"><div class="ls-legal">
  <nav class="ls-legal__nav" aria-label="${tx(t.sections, lang)}"><ol>${L.sections.map((s, i) => `<li><a href="#${id(i)}">${i + 1}. ${tx(s.h, lang)}</a></li>`).join('')}</ol></nav>
  <div class="ls-prose">${L.sections.map((s, i) => `<h2 id="${id(i)}">${i + 1}. ${tx(s.h, lang)}</h2>${blocks(s.body[lang], lang)}${table(s)}`).join('\n')}</div>
</div></div>`;
  if (!L.approved) log.questions.set(`Faqja ${plain(L.title, 'sq')}`, 'Draft i hartuar nga ne: duhet rishikuar dhe miratuar nga studioja.');
  return {
    path: routes[key][lang],
    html: layout({ lang, key, title: `${plain(L.title, lang)} · ${plain(site.name, lang)}`, desc: plain(L.meta, lang), path: routes[key][lang], altPath: routes[key][other(lang)], body, ld: [crumbsLd(lang, trail)] }),
  };
}

function page404() {
  const lang = 'sq';
  const links = (l) =>
    [['home', t.home], ['services', t.nav.services], ['about', t.nav.about], ['contact', t.nav.contact]]
      .map(([k, label]) => `<li><a class="ls-btn ls-btn--ghost" href="${routes[k][l]}">${tx(label, l)}</a></li>`)
      .join('');
  const body = `<section class="ls-404"><div class="ls-wrap">
  <p class="ls-404__code">404</p>
  <h1 class="ls-phero__t">${tx(notFound.title, 'sq')}</h1>
  <p class="ls-phero__lead">${tx(notFound.lead, 'sq')}</p>
  <ul class="ls-404__links">${links('sq')}</ul>
  <div lang="en" class="ls-404__en">
    <h2 class="ls-h3">${tx(notFound.title, 'en')}</h2>
    <p class="ls-p">${tx(notFound.lead, 'en')}</p>
    <ul class="ls-404__links">${links('en')}</ul>
  </div>
</div></section>`;
  return { path: '/404.html', file: '404.html', html: layout({ lang, key: '', title: `404 · ${plain(site.name, lang)}`, desc: plain(notFound.lead, lang), path: '/404.html', altPath: routes.home.en, body, noindex: true }) };
}

/* ---------- Ndërtimi ---------- */
async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await cp(join(ROOT, 'src', 'assets'), join(OUT, 'assets'), { recursive: true });
  await writeFile(join(OUT, 'assets/css/site.css'), cssSource());

  const jobs = [];
  for (const lang of LANGS) {
    jobs.push(() => pageHome(lang), () => pageServicesHub(lang));
    for (const s of services) jobs.push(() => pageService(s, lang));
    jobs.push(() => pageTeam(lang), () => pageAbout(lang), () => pageContact(lang));
    for (const k of ['privacy', 'cookies', 'terms']) jobs.push(() => pageLegal(k, lang));
  }
  jobs.push(page404);

  const report = [];
  const built = new Set();
  for (const job of jobs) {
    log = { missing: new Set(), questions: new Map() };
    const { path, html, file } = job();
    const out = file ? join(OUT, file) : join(OUT, path, 'index.html');
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, html);
    built.add(path);
    report.push({ path, html, ...log });
  }

  const pages = [...built].filter((p) => p !== '/404.html');
  const pairs = [...Object.values(routes), ...services.map((s) => ({ sq: svcPath(s, 'sq'), en: svcPath(s, 'en') }))];
  const altOf = (p) => pairs.find((r) => r.sq === p || r.en === p);
  await writeFile(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${pages.map((p) => `  <url><loc>${site.domain}${p}</loc>${LANGS.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${site.domain}${altOf(p)[l]}"/>`).join('')}</url>`).join('\n')}\n</urlset>\n`);
  await writeFile(join(OUT, 'robots.txt'), PROD ? `User-agent: *\nAllow: /\n\nSitemap: ${site.domain}/sitemap.xml\n` : '# Staging: çdo faqe ka noindex. Nuk bllokohet leximi, që motorët ta shohin noindex-in.\nUser-agent: *\nAllow: /\n');

  // Kontrolli i lidhjeve dhe ID-ve të brendshme
  const assets = new Set();
  async function walk(dir, base = '/assets/') {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      if (e.isDirectory()) await walk(join(dir, e.name), base + e.name + '/');
      else assets.add(base + e.name);
    }
  }
  await walk(join(OUT, 'assets'));

  let broken = 0;
  console.log(`\nBuild ${PROD ? 'PROD' : 'STAGING'} → dist/  (${built.size} faqe)\n`);
  for (const r of report) {
    const bad = [];
    for (const [, h] of r.html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) if (!built.has(h.split('?')[0]) && !assets.has(h.split('?')[0])) bad.push(h);
    for (const [, set] of r.html.matchAll(/srcset="([^"]+)"/g)) for (const u of set.split(', ')) if (!assets.has(u.split('?')[0])) bad.push(u);
    const ids = new Set([...r.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const [, h] of r.html.matchAll(/href="#([^"]+)"/g)) if (!ids.has(h)) bad.push('#' + h);
    for (const [, h] of r.html.matchAll(/data-dialog="([^"]+)"/g)) if (!ids.has(h)) bad.push('dialog:' + h);
    const h1 = (r.html.match(/<h1[\s>]/g) || []).length;
    if (h1 !== 1) bad.push(`H1×${h1}`);
    broken += bad.length;
    console.log(`  ${r.path.padEnd(44)} mungojnë: ${String(r.missing.size).padStart(2)}  pyetje: ${String(r.questions.size).padStart(2)}${bad.length ? `  ✖ ${[...new Set(bad)].join(', ')}` : ''}`);
  }
  const allMissing = new Set(report.flatMap((r) => [...r.missing]));
  const allQ = new Map(report.flatMap((r) => [...r.questions]));
  if (!site.domainConfirmed) allQ.set(`Domeni ${site.domain}`, 'A është ky domeni i saktë?');
  console.log(`\n  Të dhëna që mungojnë nga klienti: ${allMissing.size}`);
  for (const m of allMissing) console.log(`    - ${m}`);
  console.log(`  Pyetje për klientin: ${allQ.size}`);
  for (const [q, n] of allQ) console.log(`    - "${q}": ${n}`);

  if (broken) {
    console.error(`\n✖ ${broken} probleme (lidhje të prishura / H1).`);
    process.exit(1);
  }
  if (PROD && (allMissing.size || allQ.size)) {
    console.error('\n✖ Build-i prod refuzohet: ka të dhëna që mungojnë ose pyetje pa përgjigje.');
    process.exit(1);
  }
  console.log('\n✔ Gati.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
