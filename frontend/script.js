/* =========================================================
   CAKÉ – storefront logic
   Edit PRODUCTS, FLAVOURS and prices below to suit your shop.
   ========================================================= */

const CUSTOMISATION_FEE = 50; // ₹ per item

const FLAVOURS = [
  'Strawberry', 'Vanilla', 'Chocolate', 'Blueberry', 'Oreo Crème',
  'Biscoff Cheesecake', 'Coffee Delight', 'Coconut Crunch',
  'Dark Black Forest', 'Classic Black Forest (Vanilla / Red)',
  'Dark Choco Crunch with Hazelnut','brownie blast','pistachio'
];

// Flavours that make sense for each type of bake (by category).
// To give one product its own list, add a `flavours: [...]` field to that product.
const FLAVOUR_SETS = {
  cookies:      ['Chocolate Chip', 'Double Chocolate', 'Oreo Crème', 'Biscoff', 'Red Velvet', 'Coconut Crunch', 'Dark Choco Crunch with Hazelnut'],
  brownies:     ['Classic Chocolate', 'Brownie Blast', 'Walnut', 'Dark Choco Crunch with Hazelnut', 'Oreo Crème', 'Biscoff'],
  macarons:     ['Salted Caramel', 'Pistachio', 'Vanilla', 'Strawberry', 'Chocolate', 'Coffee Delight', 'Blueberry'],
  cakes:        ['Chocolate', 'Vanilla', 'Strawberry', 'Blueberry', 'Pistachio', 'Coffee Delight', 'Biscoff Cheesecake', 'Dark Black Forest', 'Classic Black Forest (Vanilla / Red)', 'Dark Choco Crunch with Hazelnut'],
  'Bento cake': ['Biscoff Cheesecake', 'Dark Chocolate', 'Strawberry', 'Vanilla', 'Blueberry', 'Oreo Crème', 'Coffee Delight', 'Dark Black Forest', 'Classic Black Forest (Vanilla / Red)'],
  treats:       ['Chocolate', 'Strawberry', 'Raspberry', 'Blueberry', 'Vanilla', 'Oreo Crème', 'Biscoff']
};
// Overrides for specific products (by id)
// An empty list [] means the product has NO flavour dropdown.
const FLAVOUR_BY_ID = {
  'brownies':         ['Classic Chocolate', 'Walnut'],
  'macarons':         ['Salted Caramel', 'Pistachio', 'Chocolate'],
  'cookies-assorted': ['Chocolate Chip', 'Oreo Crème', 'Red Velvet', 'Biscoff', 'Coconut Crunch'],
  'cookies-platter':  ['Chocolate Chip', 'Oreo Crème', 'Red Velvet', 'Biscoff', 'Coconut Crunch'],
  'cookies-jar':      [],
  'cake-choco':       [],
  'cake-stack':       [],
  'tarts':            ['Strawberry', 'Raspberry', 'Blueberry'],
  'tarts-2':          ['Strawberry', 'Raspberry', 'Blueberry'],
  'donuts':  ['Chocolate Glaze', 'Strawberry', 'Vanilla Glaze', 'Oreo Crème', 'Biscoff'],
  'muffins': ['Chocolate Chip', 'Double Chocolate', 'Blueberry', 'Vanilla']
};
const flavoursFor = p => p.flavours || (p.id in FLAVOUR_BY_ID ? FLAVOUR_BY_ID[p.id] : (FLAVOUR_SETS[p.cat] || FLAVOURS));

// Size options
const BOX_SIZES = [
  { label: 'Box of 4', mult: 0 },
  { label: 'Box of 6', mult: 1 },
  { label: 'Box of 10', mult: 2 }
];
const CAKE_SIZES = [
  { label: '0.5 lb/226 g', mult: 0 },
  { label: '1 lb /453 g', mult: 1 }
];
const BENTO_SIZES = [
  { label: 'Bento (0.33 lb/150 g)', mult: 0 }
];

const sizesFor = p => {
  if (p.type === 'cake') return CAKE_SIZES;
  if (p.type === 'bento') return BENTO_SIZES;
  return BOX_SIZES;
  };
  const unitLabel = p => (p.type === 'box' ? 'box' : 'cake');


// prices: array matching the size list (box: 4 / 6 / 10, cake: 0.5 lb / 1 lb)
const PRODUCTS = [
  { id: 'cookies-classic', name: 'Signature Cookies',   cat: 'cookies',    type: 'box',  prices: [399, 549, 849], img: 'assets/box_cokie.jpg',  desc: 'Soft-centred, chunky chocolate cookies baked fresh.', best: true },
  { id: 'cookies-assorted', name: 'Love Cravings Box', cat: 'cookies',   type: 'box',  prices: [429, 579, 899], img: 'assets/6box.jpg',       desc: 'Cookies, brownies &  macarons in one gift box.' },
  { id: 'cookies-stuffed', name: 'Stuffed Cookies',     cat: 'cookies',    type: 'box',  prices: [449, 629, 979], img: 'assets/cookies_indulged.jpeg',    desc: 'Oreo, Biscoff, Nutella & pistachio centres.', best: true },
  { id: 'cookies-jar',     name: 'Almond Choco Cookies', cat: 'cookies',   type: 'box',  prices: [419, 589, 899], img: 'assets/almond.jpg',        desc: 'Crunchy almonds, dark chocolate chip .' },
  { id: 'cookies-platter', name: 'Cookie Platter',      cat: 'cookies',    type: 'box',  prices: [459, 639, 999], img: 'assets/box_cook.jpeg',  desc: 'A mixed assortment for sharing.' },
  { id: 'brownies',        name: 'Fudgy Choco Brownies', cat: 'brownies',  type: 'box',  prices: [349, 479, 729], img: 'assets/brownie.jpeg',           desc: 'Dense, glossy ganache-topped brownies.', best: true },
  { id: 'macarons',        name: 'Salted Caramel Macarons', cat: 'macarons', type: 'box', prices: [449, 649, 999], img: 'assets/salted.jpg',           desc: 'Delicate shells with silky caramel & chocolate fillings.', best: true },
  { id: 'cake',            name: 'Pistachio cake',          cat: 'cakes',     type: 'box', prices: [329, 459, 699], img: 'assets/pista.jpg',         desc: 'Buttery shortbread dipped in dark chocolate & pistachio.' },
  { id: 'cake-choco',      name: 'Chocolate Strawberry Cake', cat: 'cakes',    type: 'cake', prices: [499, 899],      img: 'assets/cakes.jpeg',         desc: 'Moist cocoa sponge, ganache & fresh strawberries.',  },
  { id: 'cake-stack',      name: 'Strawberry Cream Cake',       cat: 'cakes',    type: 'cake', prices: [459, 849],      img: 'assets/creamcake.jpg',   desc: 'Fluffy layers, whipped cream & fresh berries.' },
  { id: 'tarts',           name: 'Chocolate strawberry Tarts',  cat: 'treats',   type: 'box',  prices: [379, 529, 819], img: 'assets/strawberry.jpg',             desc: 'Crisp tart shell, ganache, fresh berries.' },
  { id: 'tarts-2',         name: 'Ganache Raspberry Tarts',      cat: 'treats',   type: 'box',  prices: [389, 539, 829], img: 'assets/strawbeery_chco tart.jpg',             desc: 'Golden shell, dark ganache, powdered sugar.' },
  { id: 'donuts',          name: 'Luxe Dough Donuts',              cat: 'treats',   type: 'box',  prices: [399, 569, 879], img: 'assets/doughnut.jpg',             desc: 'Flavourful doughnuts with strawberries & drizzles.' },
  { id: 'muffins',         name: 'Choco Chip Muffins',             cat: 'treats',    type: 'box',  prices: [299, 419, 649], img: 'assets/muffin.jpeg',            desc: 'Bakery-style muffins loaded with chocolate chips.',best: true },
  { id: 'Bento-Biscoff',   name: 'Biscoff Bento Cake',             cat: 'Bento cake', type:'bento',prices: [299],          img: 'assets/biscoff33.jpg',        desc: 'cakes for small gathering or just for you.'},
  { id: 'Bento-Choco',     name: 'Dark Choco Bento Cake',          cat: 'Bento cake',  type:'bento', prices: [299],        img: 'assets/bento.jpg',        desc: 'cakes for small gathering or just for you.',best: true } 
];

const COUPONS = {
  BLACK10: { pct: 10, onlineOnly: false, label: '10% off applied' },
  BLACK15: { pct: 15, onlineOnly: true,  label: '15% online-order discount applied' }
};

/* ---------------- helpers ---------------- */
const $  = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const rupee = n => '₹' + n.toLocaleString('en-IN');




/* ---------------- product cards ---------------- */
function cardHTML(p) {
  const sizes = sizesFor(p);
  const label = p.type === 'cake' ? 'Weight' : p.type === 'bento' ? 'Size' : 'Quantity';
  return  `
  <article class="card" data-id="${p.id}">
    <div class="card-img">
      ${p.best ? '<span class="badge">BESTSELLER</span>' : ''}
      <img src="${p.img}" alt="${p.name}" loading="lazy"
           onerror="this.style.display='none'" />
    </div>
    <div class="card-body">
      <h3>${p.name}</h3>
      <p class="desc">${p.desc}</p>

      <label class="field">${label}
        <select class="sel-size">
          ${sizes.map((s, i) => `<option value="${i}">${s.label} — ${rupee(p.prices[i])}</option>`).join('')}
        </select>
      </label>

      ${flavoursFor(p).length ? `
      <label class="field">Flavour
        <select class="sel-flavour">
          ${flavoursFor(p).map(f => `<option>${f}</option>`).join('')}
        </select>
      </label>` : ''}

      <label class="custom-row">
        <input type="checkbox" class="chk-custom" />
        Customise it (+${rupee(CUSTOMISATION_FEE)})
      </label>
      <input type="text" class="custom-note" placeholder="Name on cake / message / special request" />

      <div class="card-foot">
        <div class="price"><span class="price-val"></span><small> /${unitLabel(p)}</small></div>
      </div>
    </div>
  </article>`;
}

function updateCardPrice(card) {
  const p = PRODUCTS.find(x => x.id === card.dataset.id);
  const idx = +$('.sel-size', card).value;
  const custom = $('.chk-custom', card).checked;
  $('.price-val', card).textContent = rupee(p.prices[idx] + (custom ? CUSTOMISATION_FEE : 0));
}

function bindCards(root) {
  $$('.card', root).forEach(card => {
    updateCardPrice(card);
    $('.sel-size', card).addEventListener('change', () => updateCardPrice(card));
    $('.chk-custom', card).addEventListener('change', e => {
      $('.custom-note', card).classList.toggle('show', e.target.checked);
      updateCardPrice(card);
    });
  });
}

function renderBestsellers() {
  const el = $('#bestsellerGrid');
  el.innerHTML = PRODUCTS.filter(p => p.best).map(cardHTML).join('');
  bindCards(el);
}

let activeCat = 'all';
let searchTerm = '';

function renderProducts() {
  const el = $('#productGrid');
  const list = PRODUCTS.filter(p => {
    const catOk = activeCat === 'all' || p.cat === activeCat;
    const q = searchTerm.trim().toLowerCase();
    const qOk = !q || (p.name + ' ' + p.cat + ' ' + p.desc).toLowerCase().includes(q);
    return catOk && qOk;
  });
  el.innerHTML = list.map(cardHTML).join('');
  $('#noResults').hidden = list.length > 0;
  bindCards(el);
}

function setCategory(cat) {
  activeCat = cat;
  $$('#filters .chip').forEach(c => c.classList.toggle('active', c.dataset.cat === cat));
  renderProducts();
}

$('#filters').addEventListener('click', e => {
  const chip = e.target.closest('.chip');
  if (chip) setCategory(chip.dataset.cat);
});

$$('.mood-card').forEach(btn =>
  btn.addEventListener('click', () => {
    setCategory(btn.dataset.filter);
    $('#shop').scrollIntoView({ behavior: 'smooth' });
  })
);



/* ---------------- hero slider (2 s) ---------------- */
(function heroSlider() {
  const slides = $$('#heroSlider .slide');
  const dotsBox = $('#heroDots');
  if (!slides.length || !dotsBox) return;

  let cur = 0;

  // Create navigation dots
  slides.forEach(() => {
    dotsBox.appendChild(document.createElement('span'));
  });

  const dots = $$('span', dotsBox);

  function show(n) {

    slides[cur].classList.remove('active');
    dots[cur].classList.remove('active');

    cur = (n + slides.length) % slides.length;

    slides[cur].classList.add('active');
    dots[cur].classList.add('active');
  }

  // First image
  slides[0].classList.add('active');
  dots[0].classList.add('active');

  // Change image every 2 seconds
  setInterval(() => {
    show(cur + 1);
  }, 2000);

})();
/* ---------------- query form ---------------- */
$('#queryFab')?.addEventListener('click', () => {
  const open = $('#queryForm').classList.toggle('open');
  $('#queryFab').setAttribute('aria-expanded', open);
});
$('#queryClose').addEventListener('click', () => $('#queryForm').classList.remove('open'));

// The CONTACT link in the header opens the same questions form
$('#navContact')?.addEventListener('click', e => {
  e.preventDefault();
  $('#queryForm').classList.add('open');
  $('#queryFab').setAttribute('aria-expanded', true);
  $('#qName').focus();
});

// API Gateway endpoint of the AWS serverless backend (same one the original form used)
const API_URL = 'https://krg98rpskb.execute-api.ap-south-1.amazonaws.com/contact';

$('#queryForm').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target;
  const msg = $('#queryMsg');
  const btn = $('#querySubmit');

  // Field names must match what the backend (Lambda) expects:
  // name, email, mobileno, address, query
  const payload = {
    name:     $('#qName').value.trim(),
    email:    $('#qEmail').value.trim(),
    mobileno: $('#qPhone').value.trim(),
    address:  $('#qAddress').value.trim(),
    query:    $('#qMsg').value.trim()
  };

  if (!payload.name || !payload.email || !payload.mobileno || !payload.query) {
    msg.style.color = '#b42318';
    msg.textContent = 'Please fill in all required fields.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Sending…';
  msg.style.color = '';
  msg.textContent = '';

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = {};
    try { data = await res.json(); } catch (_) { /* response may have no JSON body */ }

    if (res.ok) {
      msg.style.color = '#3c8a4a';
      msg.textContent = 'Thank you! We’ll get back to you shortly.';
      form.reset();
    } else {
      msg.style.color = '#b42318';
      msg.textContent = 'Error: ' + (data.error || 'Unable to send your query. Please try again.');
    }
  } catch (err) {
    console.error('Network Error:', err);
    msg.style.color = '#b42318';
    msg.textContent = 'Network error. Please check your internet connection and try again.';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send Message';
  }
});

/* ---------------- mobile nav ---------------- */
$('#menuToggle').addEventListener('click', () => $('#mainNav').classList.toggle('open'));
$$('#mainNav a').forEach(a => a.addEventListener('click', () => $('#mainNav').classList.remove('open')));

/* ---------------- init ---------------- */
renderBestsellers();
renderProducts();


