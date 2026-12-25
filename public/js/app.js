const API_BASE = "/api";
const FREE_SHIP_THRESHOLD = 2000000;
const FALLBACK_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='420' viewBox='0 0 600 420'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23101a2e'/%3E%3Cstop offset='100%25' stop-color='%231e293b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='600' height='420' fill='url(%23g)'/%3E%3Cpath d='M250 175h100v70H250z' fill='none' stroke='%2322d3ee' stroke-width='4' stroke-opacity='0.45' rx='8'/%3E%3Ccircle cx='280' cy='200' r='8' fill='%2322d3ee' fill-opacity='0.45'/%3E%3Cpath d='M258 232l28-24 20 18 16-14 20 20' fill='none' stroke='%2322d3ee' stroke-width='4' stroke-opacity='0.45' stroke-linecap='round' stroke-linejoin='round'/%3E%3Ctext x='300' y='282' fill='%2394a3b8' font-family='sans-serif' font-size='18' text-anchor='middle'%3ENovaTech Product%3C/text%3E%3C/svg%3E";

const STATUS_META = {
  Pending: { label: "Chờ xác nhận", cls: "bg-amber-400/15 text-amber-300 border-amber-400/30" },
  Confirmed: { label: "Đã xác nhận", cls: "bg-sky-400/15 text-sky-300 border-sky-400/30" },
  Shipping: { label: "Đang giao hàng", cls: "bg-indigo-400/15 text-indigo-300 border-indigo-400/30" },
  Completed: { label: "Hoàn thành", cls: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30" },
  Cancelled: { label: "Đã hủy", cls: "bg-rose-500/15 text-rose-300 border-rose-400/30" },
};

let allProducts = []; // unfiltered snapshot for spotlight / wishlist
let products = []; // current API result
let categories = [];
let myOrders = [];
let orderStatusFilter = "ALL";
let cart = safeParseJSON(localStorage.getItem("cart"), []);
let wishlist = safeParseJSON(localStorage.getItem("wishlist"), []);
let currentCategory = "";
let currentUser = safeParseJSON(localStorage.getItem("user"), null);
let token = localStorage.getItem("token") || null;
let searchTimeout = null;
let detailQty = 1;

function safeParseJSON(str, fallback) {
  try {
    const val = JSON.parse(str);
    return val ?? fallback;
  } catch {
    return fallback;
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function handleImgError(img) {
  if (!img) return;
  img.onerror = null;
  img.src = FALLBACK_IMG;
}

function safeImageUrl(url) {
  if (!url) return FALLBACK_IMG;
  const trimmed = String(url).trim();
  if (trimmed.startsWith("/") || trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }
  return FALLBACK_IMG;
}

function formatPrice(price) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(Number(price || 0));
}

function getCategoryIcon(name) {
  const lower = String(name || "").toLowerCase();
  if (lower.includes("laptop") || lower.includes("máy tính")) {
    return `<svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6a2 2 0 012-2h12a2 2 0 012 2v9H4V6zm-2 11h20l-1.5 2.5a1 1 0 01-.86.5H4.36a1 1 0 01-.86-.5L2 17z"/></svg>`;
  }
  if (lower.includes("phone") || lower.includes("điện thoại")) {
    return `<svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path stroke-linecap="round" d="M11 18h2"/></svg>`;
  }
  return `<svg class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 18v-6a9 9 0 0118 0v6M5 18a2 2 0 002 2h1a1 1 0 001-1v-4a1 1 0 00-1-1H5v4zm14 0a2 2 0 01-2 2h-1a1 1 0 01-1-1v-4a1 1 0 011-1h3v4z"/></svg>`;
}

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;
  const styles = {
    success: "bg-slate-900 border-emerald-400/40 text-emerald-100",
    error: "bg-slate-900 border-rose-400/45 text-rose-100",
    info: "bg-slate-900 border-cyan-400/40 text-cyan-100",
    warning: "bg-slate-900 border-amber-400/45 text-amber-100",
  };
  const iconColors = {
    success: "text-emerald-400",
    error: "text-rose-400",
    info: "text-cyan-400",
    warning: "text-amber-400",
  };
  const icons = {
    success: `<path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>`,
    error: `<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>`,
    info: `<path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>`,
    warning: `<path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>`,
  };
  // Backward compatibility if boolean passed
  const kind = type === true ? "error" : type === false ? "success" : type;

  const el = document.createElement("div");
  el.className = `toast-item pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-2xl text-sm font-medium ${styles[kind] || styles.info}`;
  el.innerHTML = `
    <svg class="w-5 h-5 shrink-0 ${iconColors[kind] || iconColors.info}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">${icons[kind] || icons.info}</svg>
    <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
    <button class="text-slate-400 hover:text-white text-lg leading-none cursor-pointer">×</button>
  `;
  el.querySelector("button").addEventListener("click", () => el.remove());
  container.appendChild(el);
  setTimeout(() => {
    el.style.transition = "opacity 0.22s ease, transform 0.22s ease";
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    setTimeout(() => el.remove(), 220);
  }, 3000);
}

function showInlineError(id, message) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!message) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = message;
  el.classList.remove("hidden");
}

function togglePassword(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "Ẩn";
  } else {
    input.type = "password";
    btn.textContent = "Hiện";
  }
}

/* ==================== Navigation ==================== */
function toggleMobile() {
  document.getElementById("mobileNav").classList.toggle("hidden");
}

function setActiveNav(name) {
  document.querySelectorAll(".nav-link").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.nav === name);
  });
}

function showPage(name) {
  ["home", "shop", "about", "contact", "orders"].forEach((p) => {
    const el = document.getElementById("page-" + p);
    if (el) el.classList.add("hidden");
  });

  if (name === "home") {
    document.getElementById("page-home").classList.remove("hidden");
    document.getElementById("page-shop").classList.remove("hidden");
  } else {
    const target = document.getElementById("page-" + name);
    if (target) target.classList.remove("hidden");
    if (name === "orders") loadMyOrders();
    if (name === "contact" && currentUser) {
      const ctName = document.getElementById("ctName");
      const ctEmail = document.getElementById("ctEmail");
      if (ctName && !ctName.value) ctName.value = currentUser.fullName || "";
      if (ctEmail && !ctEmail.value) ctEmail.value = currentUser.email || "";
    }
  }

  setActiveNav(name);
  document.getElementById("mobileNav").classList.add("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function scrollToShop() {
  document.getElementById("page-home").classList.remove("hidden");
  document.getElementById("page-shop").classList.remove("hidden");
  document.getElementById("page-shop").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ==================== Auth UI & Session Sync ==================== */
function updateAuthUI() {
  const authButtons = document.getElementById("authButtons");
  const userInfo = document.getElementById("userInfo");
  const adminBtn = document.getElementById("adminBtn");
  const adminMenuLink = document.getElementById("adminMenuLink");
  const mobileAuthSection = document.getElementById("mobileAuthSection");

  if (currentUser && token) {
    authButtons.className = "hidden";
    userInfo.classList.remove("hidden");
    userInfo.classList.add("flex");

    const name = currentUser.fullName || "User";
    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "U";

    document.getElementById("userAvatar").textContent = initials;
    document.getElementById("userName").textContent = name;
    document.getElementById("userMenuName").textContent = name;
    document.getElementById("userMenuEmail").textContent = currentUser.email || "";

    const roleBadge = document.getElementById("userRoleBadge");
    const isAdmin = currentUser.role === "admin";
    roleBadge.textContent = isAdmin ? "Quản trị viên" : "Khách hàng";
    roleBadge.className = isAdmin
      ? "inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30"
      : "inline-block mt-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-cyan-400/15 text-cyan-300 border border-cyan-400/25";

    adminBtn.classList.toggle("hidden", !isAdmin);
    adminBtn.classList.toggle("inline-flex", isAdmin);
    adminMenuLink.classList.toggle("hidden", !isAdmin);
    adminMenuLink.classList.toggle("flex", isAdmin);

    mobileAuthSection.innerHTML = `
      <div class="flex items-center gap-3 mb-3">
        <div class="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-400 to-indigo-500 text-slate-950 font-extrabold flex items-center justify-center text-xs">${escapeHtml(initials)}</div>
        <div class="min-w-0">
          <p class="text-sm font-semibold text-white truncate">${escapeHtml(name)}</p>
          <p class="text-xs text-slate-400 truncate">${escapeHtml(currentUser.email || "")}</p>
        </div>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <button onclick="showPage('orders')" class="px-3 py-2 rounded-xl bg-white/5 text-sm text-slate-200 font-medium">Đơn hàng</button>
        <button onclick="openProfileModal(); toggleMobile();" class="px-3 py-2 rounded-xl bg-white/5 text-sm text-slate-200 font-medium">Tài khoản</button>
        ${isAdmin ? `<a href="/admin.html" class="col-span-2 text-center px-3 py-2 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm">Trang quản trị Admin</a>` : ""}
        <button onclick="logout()" class="col-span-2 px-3 py-2 rounded-xl bg-rose-500/15 text-rose-300 text-sm font-semibold">Đăng xuất</button>
      </div>
    `;
  } else {
    authButtons.className = "hidden sm:flex items-center gap-2 ml-1";
    userInfo.classList.add("hidden");
    userInfo.classList.remove("flex");
    adminBtn.classList.add("hidden");
    adminBtn.classList.remove("inline-flex");
    adminMenuLink.classList.add("hidden");
    adminMenuLink.classList.remove("flex");

    mobileAuthSection.innerHTML = `
      <div class="grid grid-cols-2 gap-2">
        <button onclick="openLoginModal(); toggleMobile();" class="px-3 py-2.5 rounded-xl border border-white/15 text-sm font-semibold text-white">Đăng nhập</button>
        <button onclick="openRegisterModal(); toggleMobile();" class="px-3 py-2.5 rounded-xl bg-cyan-400 text-slate-950 text-sm font-bold">Đăng ký</button>
      </div>
    `;
  }
}

async function verifySession() {
  if (!token) return;
  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403) {
      token = null;
      currentUser = null;
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      updateAuthUI();
      return;
    }
    const json = await res.json();
    if (json.success && json.data) {
      currentUser = json.data;
      localStorage.setItem("user", JSON.stringify(currentUser));
      updateAuthUI();
    }
  } catch {
    // Keep existing cached session if offline
  }
}

function toggleUserMenu(e) {
  if (e) e.stopPropagation();
  document.getElementById("userMenu").classList.toggle("hidden");
}

function closeUserMenu() {
  const menu = document.getElementById("userMenu");
  if (menu) menu.classList.add("hidden");
}

/* ==================== Badges ==================== */
function updateBadges() {
  const cartQty = cart.reduce((s, i) => s + Number(i.quantity || 0), 0);
  const cartBadge = document.getElementById("cartBadge");
  cartBadge.textContent = cartQty > 99 ? "99+" : cartQty;
  cartBadge.classList.toggle("hidden", cartQty === 0);

  const wishBadge = document.getElementById("wishBadge");
  wishBadge.textContent = wishlist.length > 99 ? "99+" : wishlist.length;
  wishBadge.classList.toggle("hidden", wishlist.length === 0);

  const drawerCount = document.getElementById("cartDrawerCount");
  if (drawerCount) drawerCount.textContent = `${cartQty} SP`;
}

/* ==================== Categories & Spotlight ==================== */
async function loadCategories() {
  try {
    const res = await fetch(`${API_BASE}/categories`);
    const json = await res.json();
    if (json.success && Array.isArray(json.data)) {
      categories = json.data;
    }
  } catch {
    categories = [];
  }

  renderCategoryFilters();
  renderCategoryCards();
  renderFooterCategories();
}

function renderCategoryFilters() {
  const wrap = document.getElementById("categoryFilter");
  if (!wrap) return;
  const totalCount = categories.reduce((s, c) => s + Number(c.ProductCount || 0), 0);

  const allBtn = `
    <button
      data-category=""
      class="cat-btn cursor-pointer px-4 py-2 rounded-full text-sm font-semibold transition flex items-center gap-1.5 ${
        currentCategory === ""
          ? "bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
          : "bg-panel border border-white/12 text-slate-200 hover:border-cyan-400/50"
      }"
    >
      <span>Tất cả</span>
      ${totalCount ? `<span class="text-xs opacity-75">(${totalCount})</span>` : ""}
    </button>`;

  const catBtns = categories
    .map((c) => {
      const active = currentCategory === c.CategoryName;
      return `
        <button
          data-category="${escapeHtml(c.CategoryName)}"
          class="cat-btn cursor-pointer px-4 py-2 rounded-full text-sm font-semibold transition flex items-center gap-1.5 ${
            active
              ? "bg-cyan-400 text-slate-950 shadow-md shadow-cyan-500/20"
              : "bg-panel border border-white/12 text-slate-200 hover:border-cyan-400/50"
          }"
        >
          <span>${escapeHtml(c.CategoryName)}</span>
          ${c.ProductCount !== undefined ? `<span class="text-xs opacity-75">(${c.ProductCount})</span>` : ""}
        </button>`;
    })
    .join("");

  wrap.innerHTML = allBtn + catBtns;
  wrap.querySelectorAll(".cat-btn").forEach((btn) => {
    btn.addEventListener("click", () => filterCategory(btn.dataset.category || ""));
  });
}

function renderCategoryCards() {
  const wrap = document.getElementById("categoryCards");
  if (!wrap) return;
  if (!categories.length) {
    wrap.innerHTML = "";
    return;
  }
  wrap.innerHTML = categories
    .map(
      (c) => `
      <button
        data-category="${escapeHtml(c.CategoryName)}"
        class="cat-card cursor-pointer text-left rounded-2xl border border-white/10 bg-panel/80 p-5 flex items-center gap-4 group"
      >
        <div class="w-12 h-12 rounded-2xl bg-cyan-400/12 border border-cyan-400/20 text-cyan-300 flex items-center justify-center shrink-0 group-hover:scale-105 transition">
          ${getCategoryIcon(c.CategoryName)}
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-bold text-white group-hover:text-cyan-300 transition truncate">${escapeHtml(c.CategoryName)}</h3>
            <span class="text-xs font-semibold text-cyan-300 bg-cyan-400/10 px-2 py-0.5 rounded-full shrink-0">${Number(c.ProductCount || 0)} SP</span>
          </div>
          <p class="text-xs text-slate-400 mt-1 line-clamp-2">${escapeHtml(c.Description || "Khám phá các sản phẩm chính hãng")}</p>
        </div>
      </button>
    `
    )
    .join("");
  wrap.querySelectorAll(".cat-card").forEach((btn) => {
    btn.addEventListener("click", () => filterCategory(btn.dataset.category || ""));
  });
}

function renderFooterCategories() {
  const wrap = document.getElementById("footerCategories");
  if (!wrap || !categories.length) return;
  wrap.innerHTML = categories
    .map(
      (c) => `<li><button data-category="${escapeHtml(c.CategoryName)}" class="footer-cat-btn hover:text-cyan-300 transition cursor-pointer">${escapeHtml(c.CategoryName)}</button></li>`
    )
    .join("");
  wrap.querySelectorAll(".footer-cat-btn").forEach((btn) => {
    btn.addEventListener("click", () => filterCategory(btn.dataset.category || ""));
  });
}

function renderHeroSpotlight() {
  const wrap = document.getElementById("heroSpotlight");
  if (!wrap || !allProducts.length) return;

  // Pick the highest-priced in-stock product as flagship spotlight
  const sorted = [...allProducts].filter((p) => p.Stock > 0).sort((a, b) => Number(b.Price) - Number(a.Price));
  const p = sorted[0] || allProducts[0];
  if (!p) return;

  wrap.innerHTML = `
    <div class="absolute -top-24 -right-24 w-64 h-64 rounded-full bg-cyan-500/20 blur-3xl pointer-events-none"></div>
    <div class="flex items-center justify-between relative">
      <span class="px-3 py-1 rounded-full text-xs font-bold bg-amber-400/15 text-amber-300 border border-amber-400/30">
        Flagship nổi bật
      </span>
      <span class="text-xs font-medium text-cyan-300">${escapeHtml(p.CategoryName || "")}</span>
    </div>

    <div
      onclick="openDetail(${p.ProductID})"
      class="relative my-5 rounded-2xl overflow-hidden bg-slate-950/70 border border-white/10 cursor-pointer group"
    >
      <img
        src="${escapeHtml(safeImageUrl(p.ImageURL))}"
        onerror="handleImgError(this)"
        alt="${escapeHtml(p.ProductName)}"
        class="w-full h-52 sm:h-56 object-cover group-hover:scale-105 transition duration-500"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent"></div>
      <span class="absolute bottom-3 left-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-950/75 text-emerald-300 border border-emerald-400/30 backdrop-blur">
        Còn ${p.Stock} sản phẩm
      </span>
    </div>

    <div class="relative flex items-end justify-between gap-4">
      <div class="min-w-0">
        <h3 class="text-xl font-black text-white truncate">${escapeHtml(p.ProductName)}</h3>
        <p class="text-2xl font-extrabold text-amber-400 tabular-nums mt-1">${formatPrice(p.Price)}</p>
      </div>
      <button
        onclick="openDetail(${p.ProductID})"
        class="cursor-pointer shrink-0 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-cyan-400 text-white hover:text-slate-950 text-sm font-bold transition"
      >
        Xem ngay
      </button>
    </div>
  `;
}

/* ==================== Products ==================== */
async function fetchProducts(search = "", category = "", isInitial = false) {
  const loading = document.getElementById("loading");
  const empty = document.getElementById("emptyState");
  const grid = document.getElementById("productGrid");

  loading.classList.remove("hidden");
  empty.classList.add("hidden");
  grid.innerHTML = "";

  try {
    const params = new URLSearchParams();
    if (search) params.append("search", search);
    if (category) params.append("category", category);

    const res = await fetch(`${API_BASE}/products?${params}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    products = Array.isArray(json.data) ? json.data : [];
    if (isInitial || (!search && !category)) {
      allProducts = [...products];
      syncCartWithLatestProducts();
      renderHeroSpotlight();
    }

    updateResetFilterBtn();
    applySort();
  } catch {
    showToast("Không thể tải danh sách sản phẩm", "error");
    document.getElementById("resultCount").textContent = "Không thể kết nối máy chủ";
  } finally {
    loading.classList.add("hidden");
  }
}

function syncCartWithLatestProducts() {
  if (!allProducts.length || !cart.length) return;
  let changed = false;
  cart = cart
    .map((item) => {
      const latest = allProducts.find((p) => p.ProductID === item.productId);
      if (!latest) return item;
      const clampedQty = latest.Stock > 0 ? Math.min(item.quantity, latest.Stock) : 0;
      if (
        item.price !== Number(latest.Price) ||
        item.stock !== latest.Stock ||
        item.name !== latest.ProductName ||
        item.quantity !== clampedQty
      ) {
        changed = true;
      }
      return {
        ...item,
        name: latest.ProductName,
        price: Number(latest.Price),
        image: latest.ImageURL,
        stock: latest.Stock,
        quantity: clampedQty,
      };
    })
    .filter((i) => i.quantity > 0);
  if (changed) {
    localStorage.setItem("cart", JSON.stringify(cart));
    updateBadges();
  }
}

function updateResetFilterBtn() {
  const search = document.getElementById("searchInput").value.trim();
  const priceRange = document.getElementById("priceRangeSelect")?.value || "all";
  const hasFilter = Boolean(search || currentCategory || priceRange !== "all");
  document.getElementById("resetFilterBtn").classList.toggle("hidden", !hasFilter);
  document.getElementById("clearSearchBtn").classList.toggle("hidden", !search);
}

function applySort() {
  const sortMode = document.getElementById("sortSelect").value;
  const priceMode = document.getElementById("priceRangeSelect").value;
  let list = [...products];

  if (priceMode === "under10") list = list.filter((p) => Number(p.Price) < 10000000);
  if (priceMode === "10to30") list = list.filter((p) => Number(p.Price) >= 10000000 && Number(p.Price) <= 30000000);
  if (priceMode === "over30") list = list.filter((p) => Number(p.Price) > 30000000);

  if (sortMode === "priceAsc") list.sort((a, b) => Number(a.Price) - Number(b.Price));
  if (sortMode === "priceDesc") list.sort((a, b) => Number(b.Price) - Number(a.Price));
  if (sortMode === "name") list.sort((a, b) => a.ProductName.localeCompare(b.ProductName, "vi"));

  updateResetFilterBtn();
  renderProducts(list);
}

function stockBadge(stock) {
  if (stock <= 0) {
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-400/30 backdrop-blur">Hết hàng</span>`;
  }
  if (stock <= 5) {
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-400/20 text-amber-200 border border-amber-400/30 backdrop-blur">Sắp hết (${stock})</span>`;
  }
  return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/18 text-emerald-200 border border-emerald-400/30 backdrop-blur">Còn hàng (${stock})</span>`;
}

function renderProducts(list) {
  const grid = document.getElementById("productGrid");
  const empty = document.getElementById("emptyState");
  const countEl = document.getElementById("resultCount");
  const search = document.getElementById("searchInput").value.trim();

  if (search) {
    countEl.innerHTML = `Tìm thấy <strong class="text-white">${list.length}</strong> sản phẩm cho "<span class="text-cyan-300">${escapeHtml(search)}</span>"`;
  } else if (currentCategory) {
    countEl.innerHTML = `Hiển thị <strong class="text-white">${list.length}</strong> sản phẩm trong danh mục <span class="text-cyan-300">${escapeHtml(currentCategory)}</span>`;
  } else {
    countEl.innerHTML = `Hiển thị <strong class="text-white">${list.length}</strong> sản phẩm chính hãng`;
  }

  if (!list.length) {
    empty.classList.remove("hidden");
    grid.innerHTML = "";
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list
    .map((p) => {
      const loved = wishlist.includes(p.ProductID);
      const outOfStock = p.Stock <= 0;
      return `
        <article class="product-card rounded-2xl bg-panel/90 border border-white/10 overflow-hidden flex flex-col">
          <div class="relative overflow-hidden bg-slate-950/60 cursor-pointer" onclick="openDetail(${p.ProductID})">
            <img
              src="${escapeHtml(safeImageUrl(p.ImageURL))}"
              onerror="handleImgError(this)"
              alt="${escapeHtml(p.ProductName)}"
              loading="lazy"
              class="product-img w-full h-48 object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent pointer-events-none"></div>

            <div class="absolute top-3 left-3">
              ${stockBadge(p.Stock)}
            </div>

            <button
              type="button"
              onclick="event.stopPropagation(); toggleWish(${p.ProductID})"
              aria-label="${loved ? "Bỏ yêu thích" : "Thêm yêu thích"}"
              class="cursor-pointer absolute top-3 right-3 h-9 w-9 rounded-full bg-slate-950/70 hover:bg-slate-950 backdrop-blur border border-white/15 flex items-center justify-center transition ${loved ? "text-rose-400" : "text-slate-200 hover:text-rose-300"}"
            >
              <svg class="w-4 h-4" fill="${loved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
              </svg>
            </button>
          </div>

          <div class="p-4 flex-1 flex flex-col">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">${escapeHtml(p.CategoryName || "")}</p>
            <h3
              onclick="openDetail(${p.ProductID})"
              class="font-bold text-white mt-1 leading-snug cursor-pointer hover:text-cyan-300 transition line-clamp-2"
            >${escapeHtml(p.ProductName)}</h3>
            <p class="text-xs text-slate-400 mt-1.5 line-clamp-2 flex-1 leading-relaxed">${escapeHtml(p.Description || "Sản phẩm chính hãng, bảo hành 12 tháng tại NovaTech.")}</p>

            <div class="mt-4 pt-3 border-t border-white/8 flex items-end justify-between gap-2">
              <div>
                <p class="text-[11px] text-slate-400">Giá bán</p>
                <p class="text-lg font-extrabold text-amber-400 tabular-nums leading-tight">${formatPrice(p.Price)}</p>
              </div>
              <button
                onclick="openDetail(${p.ProductID})"
                class="cursor-pointer text-xs text-slate-300 hover:text-cyan-300 font-medium underline-offset-2 hover:underline"
              >
                Chi tiết
              </button>
            </div>

            <button
              onclick="addToCart(${p.ProductID})"
              ${outOfStock ? "disabled" : ""}
              class="mt-3 w-full py-2.5 rounded-xl font-bold text-sm transition flex items-center justify-center gap-2 ${
                outOfStock
                  ? "bg-white/5 text-slate-500 cursor-not-allowed border border-white/10"
                  : "cursor-pointer bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-md shadow-cyan-500/15"
              }"
            >
              ${
                outOfStock
                  ? "Tạm hết hàng"
                  : `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.3 2.3a1 1 0 00.7 1.7H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg><span>Thêm vào giỏ</span>`
              }
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

/* ==================== Search & Filters ==================== */
function handleSearch() {
  const value = document.getElementById("searchInput").value;
  const mobile = document.getElementById("searchInputMobile");
  if (mobile && mobile.value !== value) mobile.value = value;
  updateResetFilterBtn();

  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    const keyword = value.trim();
    if (document.getElementById("page-shop").classList.contains("hidden")) {
      showPage("shop");
    }
    fetchProducts(keyword, currentCategory);
  }, 300);
}

function syncSearch(v) {
  document.getElementById("searchInput").value = v;
  handleSearch();
}

function clearSearch() {
  document.getElementById("searchInput").value = "";
  const mobile = document.getElementById("searchInputMobile");
  if (mobile) mobile.value = "";
  fetchProducts("", currentCategory);
}

function filterCategory(cat) {
  currentCategory = cat;
  renderCategoryFilters();

  const shopEl = document.getElementById("page-shop");
  const isHomeHidden = document.getElementById("page-home").classList.contains("hidden");
  if (shopEl.classList.contains("hidden") || isHomeHidden) {
    showPage("shop");
  } else {
    shopEl.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  fetchProducts(document.getElementById("searchInput").value.trim(), cat);
}

function resetFilters() {
  currentCategory = "";
  document.getElementById("searchInput").value = "";
  const mobile = document.getElementById("searchInputMobile");
  if (mobile) mobile.value = "";
  document.getElementById("priceRangeSelect").value = "all";
  document.getElementById("sortSelect").value = "new";
  renderCategoryFilters();
  fetchProducts("", "");
}

/* ==================== Product Detail Modal ==================== */
function findProductById(id) {
  return products.find((x) => x.ProductID === id) || allProducts.find((x) => x.ProductID === id);
}

function openDetail(id) {
  const p = findProductById(id);
  if (!p) return;
  detailQty = 1;
  const loved = wishlist.includes(p.ProductID);
  const outOfStock = p.Stock <= 0;

  document.getElementById("detailContent").innerHTML = `
    <div class="grid md:grid-cols-2 gap-6 items-start">
      <div class="rounded-2xl overflow-hidden bg-slate-950/70 border border-white/10">
        <img
          src="${escapeHtml(safeImageUrl(p.ImageURL))}"
          onerror="handleImgError(this)"
          alt="${escapeHtml(p.ProductName)}"
          class="w-full h-64 sm:h-72 object-cover"
        />
      </div>
      <div class="flex flex-col">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-400/15 text-cyan-300 border border-cyan-400/25">${escapeHtml(p.CategoryName || "")}</span>
          ${stockBadge(p.Stock)}
        </div>
        <h3 class="text-2xl font-black text-white mt-3 leading-snug">${escapeHtml(p.ProductName)}</h3>
        <p class="text-2xl font-black text-amber-400 tabular-nums mt-3">${formatPrice(p.Price)}</p>
        <p class="text-sm text-slate-300 mt-3 leading-relaxed">${escapeHtml(p.Description || "Sản phẩm chính hãng, đầy đủ phụ kiện và bảo hành tại NovaTech.")}</p>

        <ul class="mt-4 space-y-1.5 text-xs text-slate-300 border-y border-white/10 py-3">
          <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span> Bảo hành chính hãng 12–24 tháng</li>
          <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span> Miễn phí đổi trả trong 7 ngày</li>
          <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span> Giao nhanh 2h nội thành, hỗ trợ COD</li>
        </ul>

        ${
          !outOfStock
            ? `
          <div class="flex items-center gap-3 mt-4">
            <span class="text-xs text-slate-400">Số lượng:</span>
            <div class="inline-flex items-center border border-white/15 rounded-xl bg-slate-950/60">
              <button type="button" onclick="adjustDetailQty(-1, ${p.Stock})" class="cursor-pointer w-9 h-9 text-slate-200 hover:bg-white/10 rounded-l-xl font-bold">-</button>
              <span id="detailQtyVal" class="w-10 text-center text-sm font-bold text-white tabular-nums">1</span>
              <button type="button" onclick="adjustDetailQty(1, ${p.Stock})" class="cursor-pointer w-9 h-9 text-slate-200 hover:bg-white/10 rounded-r-xl font-bold">+</button>
            </div>
          </div>`
            : ""
        }

        <div class="flex flex-wrap gap-2.5 mt-5">
          <button
            onclick="addToCart(${p.ProductID}, detailQty); closeDetail();"
            ${outOfStock ? "disabled" : ""}
            class="flex-1 py-3 px-4 rounded-xl font-bold text-sm transition ${
              outOfStock
                ? "bg-white/5 text-slate-500 cursor-not-allowed"
                : "cursor-pointer bg-cyan-400 hover:bg-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/20"
            }"
          >
            ${outOfStock ? "Tạm hết hàng" : "Thêm vào giỏ"}
          </button>
          ${
            !outOfStock
              ? `<button onclick="addToCart(${p.ProductID}, detailQty, false); closeDetail(); showCheckoutForm();" class="cursor-pointer py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition">Mua ngay</button>`
              : ""
          }
          <button
            onclick="toggleWish(${p.ProductID}); openDetail(${p.ProductID});"
            title="${loved ? "Bỏ yêu thích" : "Thêm yêu thích"}"
            class="cursor-pointer w-11 h-11 rounded-xl border border-white/15 hover:bg-white/10 flex items-center justify-center transition ${loved ? "text-rose-400 border-rose-400/40" : "text-slate-300"}"
          >
            <svg class="w-5 h-5" fill="${loved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  `;

  openModal("detailModal");
}

function adjustDetailQty(delta, maxStock) {
  detailQty = Math.max(1, Math.min(maxStock, detailQty + delta));
  const el = document.getElementById("detailQtyVal");
  if (el) el.textContent = detailQty;
}

function closeDetail() {
  closeModal("detailModal");
}

/* ==================== Cart ==================== */
function saveCart() {
  localStorage.setItem("cart", JSON.stringify(cart));
  updateBadges();
}

function addToCart(productId, qty = 1, notify = true) {
  const product = findProductById(productId);
  if (!product) return showToast("Không tìm thấy sản phẩm", "error");
  if (product.Stock <= 0) return showToast("Sản phẩm đã hết hàng", "warning");

  const existing = cart.find((i) => i.productId === productId);
  if (existing) {
    const nextQty = existing.quantity + qty;
    if (nextQty > product.Stock) {
      return showToast(`Chỉ còn ${product.Stock} sản phẩm trong kho`, "warning");
    }
    existing.quantity = nextQty;
    existing.stock = product.Stock;
    existing.price = Number(product.Price);
  } else {
    cart.push({
      productId: product.ProductID,
      name: product.ProductName,
      price: Number(product.Price),
      image: product.ImageURL,
      quantity: Math.min(qty, product.Stock),
      stock: product.Stock,
    });
  }
  saveCart();
  if (notify) showToast(`Đã thêm "${product.ProductName}" vào giỏ hàng`);
}

function openCart() {
  renderCart();
  document.getElementById("cartOverlay").classList.remove("hidden");
  document.getElementById("cartPanel").classList.remove("translate-x-full");
  document.body.classList.add("overflow-y-hidden");
}

function closeCart() {
  document.getElementById("cartPanel").classList.add("translate-x-full");
  document.body.classList.remove("overflow-y-hidden");
  setTimeout(() => document.getElementById("cartOverlay").classList.add("hidden"), 250);
}

function renderCart() {
  const box = document.getElementById("cartItems");
  const clearBtn = document.getElementById("clearCartBtn");
  const shippingText = document.getElementById("shippingProgressText");
  const shippingPct = document.getElementById("shippingProgressPct");
  const shippingBar = document.getElementById("shippingProgressBar");
  const shippingLabel = document.getElementById("cartShipping");

  if (!cart.length) {
    clearBtn.classList.add("hidden");
    box.innerHTML = `
      <div class="text-center py-14 px-4">
        <div class="w-14 h-14 mx-auto rounded-2xl bg-white/5 flex items-center justify-center text-slate-400 mb-3">
          <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.3 2.3a1 1 0 00.7 1.7H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z"/></svg>
        </div>
        <p class="font-semibold text-white">Giỏ hàng của bạn đang trống</p>
        <p class="text-xs text-slate-400 mt-1 mb-4">Hãy thêm sản phẩm yêu thích để bắt đầu mua sắm.</p>
        <button onclick="closeCart(); scrollToShop();" class="cursor-pointer px-4 py-2 rounded-full bg-cyan-400 text-slate-950 font-bold text-xs">Khám phá sản phẩm</button>
      </div>`;
    document.getElementById("cartTotal").textContent = formatPrice(0);
    shippingText.textContent = `Mua thêm ${formatPrice(FREE_SHIP_THRESHOLD)} để freeship`;
    shippingPct.textContent = "0%";
    shippingBar.style.width = "0%";
    shippingLabel.textContent = "—";
    shippingLabel.className = "font-medium text-slate-400";
    return;
  }

  clearBtn.classList.remove("hidden");
  let total = 0;
  box.innerHTML = cart
    .map((item, i) => {
      const sub = Number(item.price) * item.quantity;
      total += sub;
      return `
        <div class="flex gap-3.5 p-3 rounded-2xl bg-slate-950/55 border border-white/10">
          <img
            src="${escapeHtml(safeImageUrl(item.image))}"
            onerror="handleImgError(this)"
            alt="${escapeHtml(item.name)}"
            class="w-18 h-18 rounded-xl object-cover shrink-0 bg-slate-900"
          />
          <div class="flex-1 min-w-0">
            <div class="flex items-start justify-between gap-2">
              <p class="text-sm font-semibold text-white leading-snug line-clamp-2">${escapeHtml(item.name)}</p>
              <button
                onclick="removeItem(${i})"
                title="Xóa sản phẩm"
                class="cursor-pointer text-slate-500 hover:text-rose-400 transition p-0.5 shrink-0"
              >
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
              </button>
            </div>
            <p class="text-xs text-slate-400 mt-0.5">${formatPrice(item.price)} / SP</p>
            <div class="flex items-center justify-between mt-2.5">
              <div class="inline-flex items-center border border-white/12 rounded-lg bg-panel">
                <button onclick="changeQty(${i}, -1)" class="cursor-pointer w-7 h-7 text-slate-200 hover:bg-white/10 rounded-l-lg text-sm font-bold">-</button>
                <span class="w-8 text-center text-xs font-bold text-white tabular-nums">${item.quantity}</span>
                <button onclick="changeQty(${i}, 1)" class="cursor-pointer w-7 h-7 text-slate-200 hover:bg-white/10 rounded-r-lg text-sm font-bold">+</button>
              </div>
              <span class="text-sm font-bold text-amber-400 tabular-nums">${formatPrice(sub)}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  const pct = Math.min(100, Math.round((total / FREE_SHIP_THRESHOLD) * 100));
  const remain = Math.max(0, FREE_SHIP_THRESHOLD - total);
  shippingPct.textContent = `${pct}%`;
  shippingBar.style.width = `${pct}%`;
  if (remain === 0) {
    shippingText.innerHTML = `<span class="text-emerald-300 font-semibold">Bạn đã được miễn phí giao hàng!</span>`;
    shippingLabel.textContent = "Miễn phí";
    shippingLabel.className = "font-semibold text-emerald-400";
  } else {
    shippingText.textContent = `Mua thêm ${formatPrice(remain)} để miễn phí giao hàng`;
    shippingLabel.textContent = "Tính khi xác nhận";
    shippingLabel.className = "font-medium text-slate-300";
  }

  document.getElementById("cartTotal").textContent = formatPrice(total);
}

function changeQty(index, delta) {
  const item = cart[index];
  if (!item) return;
  const next = item.quantity + delta;
  if (next < 1) {
    removeItem(index);
    return;
  }
  if (next > item.stock) {
    return showToast(`Tối đa ${item.stock} sản phẩm trong kho`, "warning");
  }
  item.quantity = next;
  saveCart();
  renderCart();
}

function removeItem(index) {
  cart.splice(index, 1);
  saveCart();
  renderCart();
  showToast("Đã xóa khỏi giỏ hàng", "info");
}

function clearCart() {
  cart = [];
  saveCart();
  renderCart();
  showToast("Đã làm trống giỏ hàng", "info");
}

/* ==================== Wishlist ==================== */
function toggleWish(id) {
  const existed = wishlist.includes(id);
  if (existed) {
    wishlist = wishlist.filter((x) => x !== id);
    showToast("Đã bỏ khỏi yêu thích", "info");
  } else {
    wishlist.push(id);
    showToast("Đã thêm vào danh sách yêu thích");
  }
  localStorage.setItem("wishlist", JSON.stringify(wishlist));
  updateBadges();
  applySort();
}

function openWishlist() {
  renderWishlist();
  openModal("wishModal");
}

function renderWishlist() {
  const box = document.getElementById("wishList");
  const source = allProducts.length ? allProducts : products;
  const items = source.filter((p) => wishlist.includes(p.ProductID));

  if (!items.length) {
    box.innerHTML = `
      <div class="text-center py-10">
        <p class="text-slate-300 font-medium">Chưa có sản phẩm yêu thích</p>
        <p class="text-xs text-slate-400 mt-1">Nhấn biểu tượng trái tim trên sản phẩm để lưu lại nhé.</p>
      </div>`;
    return;
  }

  box.innerHTML = items
    .map(
      (p) => `
      <div class="flex items-center gap-3.5 border border-white/10 bg-slate-950/50 rounded-2xl p-3">
        <img
          src="${escapeHtml(safeImageUrl(p.ImageURL))}"
          onerror="handleImgError(this)"
          alt="${escapeHtml(p.ProductName)}"
          class="w-16 h-16 rounded-xl object-cover shrink-0 cursor-pointer"
          onclick="closeWishlist(); openDetail(${p.ProductID});"
        />
        <div class="flex-1 min-w-0">
          <p class="text-sm font-semibold text-white truncate cursor-pointer hover:text-cyan-300" onclick="closeWishlist(); openDetail(${p.ProductID});">${escapeHtml(p.ProductName)}</p>
          <p class="text-sm font-bold text-amber-400 tabular-nums mt-0.5">${formatPrice(p.Price)}</p>
          <p class="text-[11px] ${p.Stock > 0 ? "text-emerald-400" : "text-rose-400"}">${p.Stock > 0 ? `Còn ${p.Stock} SP` : "Hết hàng"}</p>
        </div>
        <div class="flex flex-col gap-1.5 shrink-0">
          <button
            onclick="addToCart(${p.ProductID})"
            ${p.Stock <= 0 ? "disabled" : ""}
            class="cursor-pointer px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 font-bold text-xs transition"
          >
            Thêm giỏ
          </button>
          <button
            onclick="toggleWish(${p.ProductID}); renderWishlist();"
            class="cursor-pointer px-3 py-1 rounded-lg text-rose-400 hover:bg-rose-500/10 text-xs transition"
          >
            Bỏ lưu
          </button>
        </div>
      </div>
    `
    )
    .join("");
}

function closeWishlist() {
  closeModal("wishModal");
}

/* ==================== Checkout ==================== */
function showCheckoutForm() {
  if (!cart.length) return showToast("Giỏ hàng đang trống", "warning");
  showInlineError("checkoutError", "");

  if (currentUser) {
    document.getElementById("customerName").value = currentUser.fullName || "";
    document.getElementById("customerPhone").value = currentUser.phone || "";
    document.getElementById("customerAddress").value = currentUser.address || "";
  }

  let total = 0;
  document.getElementById("checkoutSummaryItems").innerHTML = cart
    .map((item) => {
      const sub = Number(item.price) * item.quantity;
      total += sub;
      return `
        <div class="flex items-center justify-between gap-2 pb-2 border-b border-white/6 last:border-0">
          <div class="min-w-0">
            <p class="text-slate-200 font-medium truncate">${escapeHtml(item.name)}</p>
            <p class="text-slate-400">SL: ${item.quantity}</p>
          </div>
          <span class="text-amber-300 font-semibold tabular-nums shrink-0">${formatPrice(sub)}</span>
        </div>`;
    })
    .join("");
  document.getElementById("checkoutSubtotal").textContent = formatPrice(total);
  document.getElementById("checkoutTotal").textContent = formatPrice(total);

  closeCart();
  openModal("checkoutModal");
}

function closeCheckout() {
  closeModal("checkoutModal");
}

function closeOrderSuccess() {
  closeModal("orderSuccessModal");
}

async function submitOrder(e) {
  e.preventDefault();
  showInlineError("checkoutError", "");
  const btn = document.getElementById("submitOrderBtn");
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = "Đang xử lý...";

  const payload = {
    customerName: document.getElementById("customerName").value.trim(),
    customerPhone: document.getElementById("customerPhone").value.trim(),
    customerAddress: document.getElementById("customerAddress").value.trim(),
    items: cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
  };

  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/orders`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    cart = [];
    saveCart();
    closeCheckout();

    document.getElementById("successOrderId").textContent = `#${json.data.orderId}`;
    document.getElementById("successOrderTotal").textContent = formatPrice(json.data.totalAmount);
    document.getElementById("viewOrdersAfterSuccess").classList.toggle("hidden", !token);
    openModal("orderSuccessModal");

    fetchProducts(document.getElementById("searchInput").value.trim(), currentCategory);
    loadCategories();
  } catch (err) {
    showInlineError("checkoutError", err.message || "Đặt hàng thất bại, vui lòng thử lại");
  } finally {
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

/* ==================== Modal Helpers ==================== */
function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove("hidden");
  m.classList.add("flex");
  document.body.classList.add("overflow-y-hidden");
}

function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add("hidden");
  m.classList.remove("flex");
  const anyOpen = document.querySelector("[data-modal].flex");
  if (!anyOpen) document.body.classList.remove("overflow-y-hidden");
}

function openLoginModal() {
  showInlineError("loginError", "");
  openModal("loginModal");
}
function closeLoginModal() {
  closeModal("loginModal");
}
function openRegisterModal() {
  showInlineError("registerError", "");
  openModal("registerModal");
}
function closeRegisterModal() {
  closeModal("registerModal");
}
function switchToRegister() {
  closeLoginModal();
  openRegisterModal();
}
function switchToLogin() {
  closeRegisterModal();
  openLoginModal();
}

function openProfileModal() {
  if (!currentUser) return openLoginModal();
  showInlineError("profileError", "");
  document.getElementById("profEmail").value = currentUser.email || "";
  document.getElementById("profFullName").value = currentUser.fullName || "";
  document.getElementById("profPhone").value = currentUser.phone || "";
  document.getElementById("profAddress").value = currentUser.address || "";
  openModal("profileModal");
}
function closeProfileModal() {
  closeModal("profileModal");
}

/* ==================== Auth API Actions ==================== */
async function handleLogin(e) {
  e.preventDefault();
  showInlineError("loginError", "");
  const btn = document.getElementById("loginSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Đang đăng nhập...";

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value,
      }),
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    token = json.data.token;
    currentUser = json.data.user;
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(currentUser));
    updateAuthUI();
    closeLoginModal();
    e.target.reset();
    showToast(`Chào mừng ${currentUser.fullName}!`);
  } catch (err) {
    showInlineError("loginError", err.message || "Đăng nhập thất bại");
  } finally {
    btn.disabled = false;
    btn.textContent = "Đăng nhập";
  }
}

async function handleRegister(e) {
  e.preventDefault();
  showInlineError("registerError", "");
  const btn = document.getElementById("registerSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Đang tạo tài khoản...";

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: document.getElementById("regFullName").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
        phone: document.getElementById("regPhone").value.trim(),
        password: document.getElementById("regPassword").value,
        address: document.getElementById("regAddress").value.trim(),
      }),
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    token = json.data.token;
    currentUser = json.data.user;
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(currentUser));
    updateAuthUI();
    closeRegisterModal();
    e.target.reset();
    showToast("Tạo tài khoản thành công!");
  } catch (err) {
    showInlineError("registerError", err.message || "Đăng ký thất bại");
  } finally {
    btn.disabled = false;
    btn.textContent = "Tạo tài khoản";
  }
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  showInlineError("profileError", "");
  const btn = document.getElementById("profileSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Đang lưu...";

  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        fullName: document.getElementById("profFullName").value.trim(),
        phone: document.getElementById("profPhone").value.trim(),
        address: document.getElementById("profAddress").value.trim(),
      }),
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    currentUser = json.data;
    localStorage.setItem("user", JSON.stringify(currentUser));
    updateAuthUI();
    closeProfileModal();
    showToast("Đã cập nhật thông tin cá nhân");
  } catch (err) {
    showInlineError("profileError", err.message || "Cập nhật thất bại");
  } finally {
    btn.disabled = false;
    btn.textContent = "Lưu thay đổi";
  }
}

function logout() {
  token = null;
  currentUser = null;
  myOrders = [];
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  closeUserMenu();
  updateAuthUI();
  showToast("Bạn đã đăng xuất", "info");
  showPage("home");
}

/* ==================== My Orders ==================== */
async function loadMyOrders() {
  const box = document.getElementById("ordersList");
  const tabsWrap = document.getElementById("orderStatusTabs");

  if (!token) {
    tabsWrap.classList.add("hidden");
    box.innerHTML = `
      <div class="rounded-3xl border border-white/10 bg-panel p-10 text-center">
        <p class="text-lg font-bold text-white">Vui lòng đăng nhập để xem đơn hàng</p>
        <p class="text-sm text-slate-400 mt-1 mb-5">Đăng nhập giúp bạn theo dõi trạng thái và lịch sử mua hàng nhanh chóng.</p>
        <button onclick="openLoginModal()" class="cursor-pointer px-6 py-2.5 bg-cyan-400 text-slate-950 font-bold rounded-full hover:bg-cyan-300 transition text-sm">
          Đăng nhập ngay
        </button>
      </div>`;
    return;
  }

  box.innerHTML = `
    <div class="space-y-3">
      <div class="h-28 rounded-2xl skeleton"></div>
      <div class="h-28 rounded-2xl skeleton"></div>
    </div>`;

  try {
    const res = await fetch(`${API_BASE}/orders/my`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    if (res.status === 401) {
      logout();
      return;
    }
    if (!json.success) throw new Error(json.message);

    myOrders = Array.isArray(json.data) ? json.data : [];
    renderOrderTabs();
    renderMyOrders();
  } catch (err) {
    tabsWrap.classList.add("hidden");
    box.innerHTML = `<div class="rounded-2xl border border-rose-400/30 bg-rose-500/10 p-5 text-sm text-rose-200">${escapeHtml(err.message)}</div>`;
  }
}

function renderOrderTabs() {
  const tabsWrap = document.getElementById("orderStatusTabs");
  if (!myOrders.length) {
    tabsWrap.classList.add("hidden");
    return;
  }
  tabsWrap.classList.remove("hidden");
  tabsWrap.classList.add("flex");

  const tabs = [
    { key: "ALL", label: "Tất cả" },
    { key: "Pending", label: "Chờ xác nhận" },
    { key: "Confirmed", label: "Đã xác nhận" },
    { key: "Shipping", label: "Đang giao" },
    { key: "Completed", label: "Hoàn thành" },
    { key: "Cancelled", label: "Đã hủy" },
  ];

  tabsWrap.innerHTML = tabs
    .map((t) => {
      const cnt = t.key === "ALL" ? myOrders.length : myOrders.filter((o) => o.Status === t.key).length;
      const active = orderStatusFilter === t.key;
      return `
        <button
          onclick="orderStatusFilter='${t.key}'; renderOrderTabs(); renderMyOrders();"
          class="cursor-pointer px-3.5 py-1.5 rounded-full text-xs font-semibold transition border ${
            active
              ? "bg-cyan-400 text-slate-950 border-cyan-400"
              : "bg-panel text-slate-300 border-white/12 hover:border-cyan-400/40"
          }"
        >
          ${t.label} (${cnt})
        </button>`;
    })
    .join("");
}

function renderMyOrders() {
  const box = document.getElementById("ordersList");
  const filtered =
    orderStatusFilter === "ALL"
      ? myOrders
      : myOrders.filter((o) => o.Status === orderStatusFilter);

  if (!filtered.length) {
    box.innerHTML = `
      <div class="rounded-3xl border border-dashed border-white/15 bg-panel/40 p-10 text-center">
        <p class="font-semibold text-white">Chưa có đơn hàng nào${orderStatusFilter !== "ALL" ? " ở trạng thái này" : ""}</p>
        <p class="text-xs text-slate-400 mt-1 mb-4">Bắt đầu chọn sản phẩm yêu thích ngay nhé.</p>
        <button onclick="showPage('shop')" class="cursor-pointer px-5 py-2.5 bg-cyan-400 text-slate-950 font-bold rounded-full text-sm">Mua sắm ngay</button>
      </div>`;
    return;
  }

  box.innerHTML = filtered
    .map((o) => {
      const st = STATUS_META[o.Status] || { label: o.Status, cls: "bg-white/10 text-slate-300 border-white/15" };
      const dateStr = o.OrderDate ? new Date(o.OrderDate).toLocaleString("vi-VN") : "";
      return `
        <div class="rounded-2xl border border-white/10 bg-panel overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-slate-950/45 border-b border-white/8">
            <div class="flex items-center gap-3">
              <span class="font-extrabold text-white">Đơn #${o.OrderID}</span>
              <span class="text-xs text-slate-400">${escapeHtml(dateStr)}</span>
            </div>
            <span class="px-3 py-1 rounded-full text-xs font-bold border ${st.cls}">${escapeHtml(st.label)}</span>
          </div>
          <div class="p-5 space-y-3">
            ${(o.items || [])
              .map(
                (i) => `
                <div class="flex items-center gap-3 text-sm">
                  <img
                    src="${escapeHtml(safeImageUrl(i.ImageURL))}"
                    onerror="handleImgError(this)"
                    alt="${escapeHtml(i.ProductName)}"
                    class="w-12 h-12 rounded-xl object-cover bg-slate-900 shrink-0"
                  />
                  <div class="flex-1 min-w-0">
                    <p class="font-medium text-white truncate">${escapeHtml(i.ProductName)}</p>
                    <p class="text-xs text-slate-400">${formatPrice(i.UnitPrice)} × ${i.Quantity}</p>
                  </div>
                  <span class="font-semibold text-slate-200 tabular-nums">${formatPrice(Number(i.UnitPrice) * i.Quantity)}</span>
                </div>`
              )
              .join("")}
            <div class="pt-3 mt-2 border-t border-white/8 flex flex-wrap items-end justify-between gap-2 text-xs text-slate-400">
              <div>
                <p>Người nhận: <span class="text-slate-200">${escapeHtml(o.CustomerName)}</span> • ${escapeHtml(o.CustomerPhone || "")}</p>
                <p class="mt-0.5">Địa chỉ: <span class="text-slate-200">${escapeHtml(o.CustomerAddress || "")}</span></p>
              </div>
              <div class="text-right">
                <p class="text-[11px] uppercase tracking-wider">Tổng tiền</p>
                <p class="text-lg font-black text-amber-400 tabular-nums">${formatPrice(o.TotalAmount)}</p>
              </div>
            </div>
          </div>
        </div>`;
    })
    .join("");
}

/* ==================== Contact & Newsletter ==================== */
function sendContact(e) {
  e.preventDefault();
  showToast("Đã ghi nhận tin nhắn! Chúng tôi sẽ phản hồi sớm nhất.");
  e.target.reset();
}

function subscribeNews(e) {
  e.preventDefault();
  const input = document.getElementById("newsEmail");
  const email = input.value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return showToast("Vui lòng nhập địa chỉ email hợp lệ", "warning");
  }
  showToast("Đăng ký nhận ưu đãi thành công!");
  input.value = "";
}

/* ==================== Global UX Events ==================== */
document.addEventListener("click", (e) => {
  const wrapper = document.getElementById("userDropdownWrapper");
  if (wrapper && !wrapper.contains(e.target)) closeUserMenu();

  // Close modal when clicking backdrop
  if (e.target && e.target.dataset && e.target.dataset.modal) {
    closeModal(e.target.dataset.modal);
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeCart();
    closeUserMenu();
    document.querySelectorAll("[data-modal].flex").forEach((m) => closeModal(m.id));
  }
});

document.addEventListener("DOMContentLoaded", () => {
  updateAuthUI();
  updateBadges();
  setActiveNav("home");
  loadCategories();
  fetchProducts("", "", true);
  verifySession();
});
