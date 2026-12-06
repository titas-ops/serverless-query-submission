/* =========================================================
   CAKÉ – storefront logic
   Edit PRODUCTS, FLAVOURS and prices below to suit your shop.
   ========================================================= */

const CUSTOMISATION_FEE = 0; // ₹ per item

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
  'cake':             [],
  'cake-choco':       [],
  'cake-stack':       [],
  'tarts':            ['Strawberry', 'Raspberry', 'Blueberry'],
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


/* ---------------- cart state ---------------- */
let cart = []; // { id, name, price, qty, custom, size, flavour }

/* ---------------- cart persistence (localStorage) ---------------- */
const CART_KEY = 'cakeshop_cart_v1';
const CART_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days in ms

function saveCart() {
  try {
    localStorage.setItem(CART_KEY, JSON.stringify({ items: cart, updatedAt: Date.now() }));
  } catch (_) { /* storage unavailable (private mode / blocked) */ }
}

function clearSavedCart() {
  try { localStorage.removeItem(CART_KEY); } catch (_) { /* ignore */ }
}

function loadCart() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    if (!data || !Array.isArray(data.items)) return [];
    if (typeof data.updatedAt === 'number' && Date.now() - data.updatedAt > CART_MAX_AGE) return [];

    return data.items.reduce((acc, it) => {
      if (!it || typeof it.id !== 'string' || typeof it.qty !== 'number') return acc;
      const p = PRODUCTS.find(x => x.id === it.id);
      if (!p) return acc; // product no longer exists -> drop

      let qty = Math.floor(it.qty);
      if (!isFinite(qty) || qty < 1) qty = 1;
      if (qty > 20) qty = 20;

      // Re-resolve current name & price from the live product data.
      const sizes = sizesFor(p);
      let idx = sizes.findIndex(s => s.label === it.size);
      if (idx < 0) idx = 0;

      acc.push({
        id: p.id,
        name: p.name,
        price: p.prices[idx],
        qty,
        custom: typeof it.custom === 'string' ? it.custom : '',
        size: typeof it.size === 'string' ? it.size : (sizes[idx] ? sizes[idx].label : ''),
        flavour: typeof it.flavour === 'string' ? it.flavour : ''
      });
      return acc;
    }, []);
  } catch (_) {
    return []; // corrupted JSON or storage error -> empty cart
  }
}

function cartTotal() {
  return cart.reduce((sum, it) => sum + it.price * it.qty, 0);
}

function cartItemCount() {
  return cart.reduce((sum, it) => sum + it.qty, 0);
}

function addToCart(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  const card = $(`.card[data-id="${id}"]`);
  const sizeSel = card ? $('.sel-size', card) : null;
  const flavourSel = card ? $('.sel-flavour', card) : null;
  const custom = card ? $('.chk-custom', card) : null;
  const customNote = card ? $('.custom-note', card) : null;
  const sizeIdx = sizeSel ? +sizeSel.value : 0;
  const price = p.prices[sizeIdx];
  const sizeLabel = sizesFor(p)[sizeIdx] ? sizesFor(p)[sizeIdx].label : '';
  const flavour = flavourSel ? flavourSel.value : '';
  const note = custom && custom.checked ? (customNote ? customNote.value.trim() : '') : '';
  const existing = cart.find(it => it.id === id && it.custom === note && it.size === sizeLabel && it.flavour === flavour);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id, name: p.name, price, qty: 1, custom: note || '', size: sizeLabel, flavour });
  }
  updateCartUI();
  showToast('Added to cart');
}

function updateCartUI(persist = true) {
  if (persist) saveCart();
  const itemsEl = $('#cartItems');
  const countEl = $('#cartCount');
  const itemCountEl = $('#cartItemCount');
  const totalEl = $('#cartTotal');
  const checkoutBtn = $('#checkoutBtn');
  const emptyEl = itemsEl.querySelector('.empty-cart');

  countEl.textContent = cartItemCount();
  itemCountEl.textContent = cartItemCount();
  totalEl.textContent = rupee(cartTotal());
  checkoutBtn.disabled = cart.length === 0;

  if (cart.length === 0) {
    if (emptyEl) emptyEl.style.display = 'block';
    itemsEl.querySelectorAll('.cart-line').forEach(n => n.remove());
    return;
  }
  if (emptyEl) emptyEl.style.display = 'none';

  itemsEl.querySelectorAll('.cart-line').forEach(n => n.remove());
  cart.forEach((it, i) => {
    const line = document.createElement('div');
    line.className = 'cart-line';
    line.innerHTML = `
      <div class="info">
        <strong>${it.name}</strong>
        ${it.custom ? `<div style="font-size:.7rem;color:var(--gold);margin-top:2px;">${it.custom}</div>` : ''}
        <div class="qty">
          <button class="qty-dec" data-i="${i}">−</button>
          <span>${it.qty}</span>
          <button class="qty-inc" data-i="${i}">+</button>
        </div>
      </div>
      <div class="line-price">
        <div>₹${(it.price * it.qty).toLocaleString('en-IN')}</div>
        <button class="remove" data-i="${i}">✕</button>
      </div>
    `;
    itemsEl.appendChild(line);
  });

  itemsEl.querySelectorAll('.qty-inc').forEach(b =>
    b.addEventListener('click', () => {
      const i = +b.dataset.i;
      cart[i].qty += 1;
      updateCartUI();
    })
  );
  itemsEl.querySelectorAll('.qty-dec').forEach(b =>
    b.addEventListener('click', () => {
      const i = +b.dataset.i;
      cart[i].qty -= 1;
      if (cart[i].qty <= 0) cart.splice(i, 1);
      updateCartUI();
    })
  );
  itemsEl.querySelectorAll('.remove').forEach(b =>
    b.addEventListener('click', () => {
      const i = +b.dataset.i;
      cart.splice(i, 1);
      updateCartUI();
    })
  );
}

function showToast(text) {
  const toast = $('#toast');
  toast.textContent = text;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2000);
}


// prices: array matching the size list (box: 4 / 6 / 10, cake: 0.5 lb / 1 lb)
const PRODUCTS = [
  { id: 'cookies-classic', name: 'Signature Cookies',   cat: 'cookies',    type: 'box',  prices: [399, 549, 849], img: 'assets/box_cokie.jpg',  desc: 'Soft-centred, chunky chocolate cookies baked fresh.', best: true },
  { id: 'cookies-assorted', name: 'Love Cravings Box', cat: 'cookies',   type: 'box',  prices: [429, 579, 899], img: 'assets/6box.jpg',       desc: 'Cookies, brownies &  macarons in one gift box.' },
  { id: 'cookies-stuffed', name: 'Stuffed Cookies',     cat: 'cookies',    type: 'box',  prices: [449, 629, 979], img: 'assets/cookies_indulged.jpeg',    desc: 'Oreo, Biscoff, Nutella & pistachio centres.', best: true },
  { id: 'cookies-jar',     name: 'Almond Choco Cookies', cat: 'cookies',   type: 'box',  prices: [419, 589, 899], img: 'assets/almond.jpg',        desc: 'Crunchy almonds, dark chocolate chip .' },
  { id: 'cookies-platter', name: 'Cookie Platter',      cat: 'cookies',    type: 'box',  prices: [459, 639, 999], img: 'assets/box_cook.jpeg',  desc: 'A mixed assortment for sharing.' },
  { id: 'brownies',        name: 'Fudgy Choco Brownies', cat: 'brownies',  type: 'box',  prices: [349, 479, 729], img: 'assets/brownie.jpeg',           desc: 'Dense, glossy ganache-topped brownies.', best: true },
  { id: 'macarons',        name: 'Macarons', cat: 'macarons', type: 'box', prices: [449, 649, 999], img: 'assets/salted.jpg',           desc: 'Delicate shells with silky caramel & chocolate fillings.', best: true, imageCaption: 'Pictured: Salted Caramel' },
  { id: 'cake',            name: 'Pistachio cake',          cat: 'cakes',     type: 'box', prices: [329, 459, 699], img: 'assets/pista.jpg',         desc: 'Buttery shortbread dipped in dark chocolate & pistachio.' },
  { id: 'cake-choco',      name: 'Chocolate Strawberry Cake', cat: 'cakes',    type: 'cake', prices: [499, 899],      img: 'assets/cakes.jpeg',         desc: 'Moist cocoa sponge, ganache & fresh strawberries.',  },
  { id: 'cake-stack',      name: 'Strawberry Cream Cake',       cat: 'cakes',    type: 'cake', prices: [459, 849],      img: 'assets/creamcake.jpg',   desc: 'Fluffy layers, whipped cream & fresh berries.' },
  { id: 'tarts',           name: 'Chocolate Tart',               cat: 'treats',   type: 'box',  prices: [379, 529, 819], img: 'assets/strawberry_chco tart.jpg',             desc: 'Crisp tart shell, ganache, fresh berries.', imageCaption: 'Pictured: Strawberry Chocolate Tart' },
  { id: 'donuts',          name: 'Luxe Dough Donuts',              cat: 'treats',   type: 'box',  prices: [399, 569, 879], img: 'assets/doughnut.jpg',             desc: 'Flavourful doughnuts with strawberries & drizzles.' },
  { id: 'muffins',         name: 'Muffins',                        cat: 'treats',    type: 'box',  prices: [299, 419, 649], img: 'assets/muffin.jpeg',            desc: 'Bakery-style muffins loaded with chocolate chips.',best: true, imageCaption: 'Pictured: Choco Chip Muffin' },
  { id: 'bento',         name: 'Bento Cake',                    cat: 'Bento cake', type:'bento',prices: [299],          img: 'assets/biscoff33.jpg',        desc: 'cakes for small gathering or just for you.',best: true, imageCaption: 'Pictured: Biscoff Cheesecake' } 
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
      ${p.imageCaption ? `<p class="card-caption">${p.imageCaption}</p>` : ''}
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
        Customise it
      </label>
      <input type="text" class="custom-note" placeholder="Name on cake / message / special request" />

      <div class="card-foot">
        <div class="price"><span class="price-val"></span><small> /${unitLabel(p)}</small></div>
        <button class="add-btn" data-id="${p.id}">Add to Cart</button>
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
    $('.add-btn', card).addEventListener('click', () => addToCart(card.dataset.id));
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

/* ---------------- cart drawer ---------------- */
const cartBtn = $('#cartBtn');
const cartDrawer = $('#cartDrawer');
const overlay = $('#overlay');
const cartClose = $('#cartClose');
const checkoutBtn = $('#checkoutBtn');

function openCart() {
  cartDrawer.classList.add('open');
  overlay.classList.add('show');
  cartBtn.setAttribute('aria-expanded', 'true');
}
function closeCart() {
  cartDrawer.classList.remove('open');
  overlay.classList.remove('show');
  cartBtn.setAttribute('aria-expanded', 'false');
}

cartBtn.addEventListener('click', openCart);
cartClose.addEventListener('click', closeCart);
overlay.addEventListener('click', closeCart);

// Place order -> open modal order form (stored in Orders table + SES email to owner)
function renderOrderSummary() {
  const el = $('#orderSummary');
  el.innerHTML = cart.map(it => `
    <div class="order-line">
      <div>
        <strong>${it.name}</strong>
        ${it.size ? `<div class="order-meta">${it.size}</div>` : ''}
        ${it.flavour ? `<div class="order-meta">${it.flavour}</div>` : ''}
        ${it.custom ? `<div class="order-meta">${it.custom}</div>` : ''}
      </div>
      <div class="order-line-price">
        <div>Qty: ${it.qty}</div>
        <div>${rupee(it.price * it.qty)}</div>
      </div>
    </div>`).join('') +
    `<div class="order-total"><span>Total</span><strong>${rupee(cartTotal())}</strong></div>`;
}

function openOrderModal() {
  if (cart.length === 0) return;
  renderOrderSummary();
  clearOrderErrors();
  $('#orderModal').hidden = false;
  $('#oName').focus();
}

function closeOrderModal() {
  $('#orderModal').hidden = true;
}

function clearOrderErrors() {
  ['oName', 'oPhone', 'oEmail', 'oAddress'].forEach(id => {
    const err = $('#' + id + 'Err');
    if (err) err.textContent = '';
  });
  const msg = $('#orderMsg');
  msg.textContent = '';
  msg.style.color = '';
}

function setFieldError(id, text) {
  const err = $('#' + id + 'Err');
  if (err) err.textContent = text;
}

checkoutBtn.addEventListener('click', openOrderModal);
$('#orderClose').addEventListener('click', closeOrderModal);
$('#orderModal').addEventListener('click', e => {
  if (e.target.id === 'orderModal') closeOrderModal();
});

$('#orderForm').addEventListener('submit', async e => {
  e.preventDefault();
  clearOrderErrors();
  const msg = $('#orderMsg');
  const btn = $('#orderSubmit');

  const name = $('#oName').value.trim();
  const phone = $('#oPhone').value.trim();
  const email = $('#oEmail').value.trim();
  const address = $('#oAddress').value.trim();

  let ok = true;
  if (!name) { setFieldError('oName', 'Please enter your name.'); ok = false; }
  if (!phone) { setFieldError('oPhone', 'Please enter your phone number.'); ok = false; }
  else if (!/^\d{10}$/.test(phone)) { setFieldError('oPhone', 'Enter a valid 10-digit phone number.'); ok = false; }
  if (!email) { setFieldError('oEmail', 'Please enter your email.'); ok = false; }
  else if (!/[^@\s]+@[^@\s]+\.[^@\s]+/.test(email)) { setFieldError('oEmail', 'Enter a valid email address.'); ok = false; }
  if (!address) { setFieldError('oAddress', 'Please enter a delivery address.'); ok = false; }
  if (!ok) return;

  const payload = {
    name,
    email,
    mobileno: phone,
    address,
    items: cart.map(it => ({ id: it.id, name: it.name, qty: it.qty, price: it.price, size: it.size, flavour: it.flavour, custom: it.custom })),
    total: cartTotal()
  };

  btn.disabled = true;
  btn.textContent = 'Placing order…';
  msg.textContent = '';

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = {};
    try { data = await res.json(); } catch (_) { }

    if (res.ok) {
      cart = [];
      updateCartUI();
      clearSavedCart();
      closeOrderModal();
      closeCart();
      $('#orderForm').reset();
      showToast('Thanks for ordering! We’ll get back to you shortly.');
    } else {
      msg.style.color = 'var(--rose)';
      msg.textContent = 'Error: ' + (data.error || 'Unable to place order.');
    }
  } catch (err) {
    console.error('Order error:', err);
    msg.style.color = 'var(--rose)';
    msg.textContent = 'Network error. Please try again.';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirm Order';
  }
});

/* ---------------- mobile nav ---------------- */
$('#menuToggle').addEventListener('click', () => $('#mainNav').classList.toggle('open'));
$$('#mainNav a').forEach(a => a.addEventListener('click', () => $('#mainNav').classList.remove('open')));

/* ---------------- cross-tab sync (optional) ---------------- */
window.addEventListener('storage', e => {
  if (e.key === CART_KEY) {
    cart = loadCart();
    updateCartUI(false); // render restored cart without writing back (avoids loops)
  }
});

/* ---------------- init ---------------- */
cart = loadCart(); // restore saved cart before first render
updateCartUI();    // render drawer + badge from restored cart
renderBestsellers();
renderProducts();


