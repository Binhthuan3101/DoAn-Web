const API = "/api";
const FALLBACK_IMG =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='420' viewBox='0 0 600 420'%3E%3Crect width='600' height='420' fill='%23101a2e'/%3E%3Cpath d='M250 175h100v70H250z' fill='none' stroke='%2322d3ee' stroke-width='4' stroke-opacity='0.4' rx='8'/%3E%3Ctext x='300' y='282' fill='%2394a3b8' font-family='sans-serif' font-size='18' text-anchor='middle'%3ENo Image%3C/text%3E%3C/svg%3E";

const STATUS_META = {
  Pending: { label: "Chờ xác nhận", cls: "bg-amber-400/15 text-amber-300 border-amber-400/30", bar: "bg-amber-400" },
  Confirmed: { label: "Đã xác nhận", cls: "bg-sky-400/15 text-sky-300 border-sky-400/30", bar: "bg-sky-400" },
  Shipping: { label: "Đang giao", cls: "bg-indigo-400/15 text-indigo-300 border-indigo-400/30", bar: "bg-indigo-400" },
  Completed: { label: "Hoàn thành", cls: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30", bar: "bg-emerald-400" },
  Cancelled: { label: "Đã hủy", cls: "bg-rose-500/15 text-rose-300 border-rose-400/30", bar: "bg-rose-400" },
};

const TAB_TITLES = {
  dashboard: "Tổng quan hệ thống",
  products: "Quản lý sản phẩm",
  orders: "Quản lý đơn hàng",
  categories: "Quản lý danh mục",
};

let token = localStorage.getItem("token") || "";
let currentUser = null;
let currentTab = "dashboard";
let categories = [];
let products = [];
let orders = [];
let orderStatusFilter = "ALL";
let confirmCallback = null;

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

function formatPrice(n) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
  }).format(Number(n || 0));
}

function authHeaders(isJson = true) {
  const h = { Authorization: `Bearer ${token}` };
  if (isJson) h["Content-Type"] = "application/json";
  return h;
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
  const el = document.createElement("div");
  el.className = `toast-item pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-2xl text-sm font-medium ${styles[type] || styles.info}`;
  el.innerHTML = `
    <svg class="w-5 h-5 shrink-0 ${iconColors[type] || iconColors.info}" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">${icons[type] || icons.info}</svg>
    <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
    <button class="text-slate-400 hover:text-white text-lg leading-none cursor-pointer">×</button>
  `;
  el.querySelector("button").addEventListener("click", () => el.remove());
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transition = "opacity 0.2s ease";
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

function showInlineError(id, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) {
    el.classList.add("hidden");
    el.textContent = "";
    return;
  }
  el.textContent = msg;
  el.classList.remove("hidden");
}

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

function askConfirm(title, message, onConfirm, btnText = "Xác nhận") {
  document.getElementById("confirmTitle").textContent = title;
  document.getElementById("confirmMessage").textContent = message;
  const btn = document.getElementById("confirmActionBtn");
  btn.textContent = btnText;
  confirmCallback = onConfirm;
  openModal("confirmModal");
}

/* ==================== Auth Guard ==================== */
function showAccessDenied(message) {
  const box = document.getElementById("authGuardContent");
  box.innerHTML = `
    <div class="rounded-3xl border border-rose-400/25 bg-panel p-8 shadow-2xl space-y-4">
      <div class="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
        <svg class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
      </div>
      <h2 class="text-xl font-black text-white">Không có quyền truy cập</h2>
      <p class="text-sm text-slate-300 leading-relaxed">${escapeHtml(message)}</p>
      <a href="/" class="inline-block w-full py-3 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm transition">
        ← Quay về cửa hàng
      </a>
    </div>
  `;
}

async function verifyAdmin() {
  if (!token) {
    showAccessDenied("Vui lòng đăng nhập bằng tài khoản Quản trị viên (Admin) từ trang cửa hàng.");
    return false;
  }
  try {
    const res = await fetch(`${API}/auth/me`, { headers: authHeaders(false) });
    const json = await res.json();
    if (!res.ok || !json.success || !json.data) {
      showAccessDenied("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại bằng tài khoản Admin.");
      return false;
    }
    if (json.data.role !== "admin") {
      showAccessDenied("Tài khoản hiện tại không có quyền Quản trị viên (Role = admin).");
      return false;
    }
    currentUser = json.data;
    localStorage.setItem("user", JSON.stringify(currentUser));
    document.getElementById("adminName").textContent = currentUser.fullName;
    document.getElementById("adminEmail").textContent = currentUser.email;
    const lastWord = (currentUser.fullName || "A").trim().split(/\s+/).pop() || "A";
    const initials = lastWord[0].toUpperCase();
    document.getElementById("adminAvatar").textContent = initials;
    document.getElementById("authGuardScreen").classList.add("hidden");
    document.getElementById("adminShell").classList.remove("hidden");
    return true;
  } catch {
    showAccessDenied("Không thể kết nối máy chủ để xác thực quyền quản trị.");
    return false;
  }
}

function adminLogout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "/";
}

/* ==================== Navigation ==================== */
function toggleSidebar(open) {
  const sidebar = document.getElementById("sidebar");
  const overlay = document.getElementById("sidebarOverlay");
  sidebar.classList.toggle("-translate-x-full", !open);
  overlay.classList.toggle("hidden", !open);
}

function switchTab(tab) {
  currentTab = tab;
  document.getElementById("pageTitle").textContent = TAB_TITLES[tab] || "Admin";
  ["dashboard", "products", "orders", "categories"].forEach((t) => {
    document.getElementById(`tab-${t}`).classList.toggle("hidden", t !== tab);
  });
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.className = `tab-btn w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
      active
        ? "bg-cyan-400/15 text-cyan-300 border border-cyan-400/30"
        : "text-slate-300 hover:bg-white/6 hover:text-white border border-transparent"
    }`;
  });
  toggleSidebar(false);
  refreshCurrentTab();
}

async function refreshCurrentTab() {
  if (currentTab === "dashboard") await loadDashboard();
  if (currentTab === "products") {
    await loadCategories();
    await loadProducts();
  }
  if (currentTab === "orders") await loadOrders();
  if (currentTab === "categories") await loadCategories();
}

/* ==================== Dashboard ==================== */
async function loadDashboard() {
  try {
    const res = await fetch(`${API}/admin/stats`, { headers: authHeaders(false) });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);

    const { summary, ordersByStatus, lowStockProducts, recentOrders } = json.data;
    const pendingRow = ordersByStatus.find((r) => r.Status === "Pending");
    const pendingCount = pendingRow ? pendingRow.count : 0;
    const badge = document.getElementById("sidebarPendingBadge");
    badge.textContent = pendingCount;
    badge.classList.toggle("hidden", pendingCount === 0);

    document.getElementById("kpiGrid").innerHTML = `
      <div class="rounded-2xl border border-white/10 bg-panel p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Doanh thu (trừ hủy)</p>
          <span class="w-9 h-9 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </span>
        </div>
        <p class="text-2xl font-black text-amber-400 tabular-nums mt-3">${formatPrice(summary.totalRevenue)}</p>
        <p class="text-xs text-slate-400 mt-1">Tổng từ ${summary.totalOrders} đơn hàng</p>
      </div>
      <div class="rounded-2xl border border-white/10 bg-panel p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Đơn hàng</p>
          <span class="w-9 h-9 rounded-xl bg-cyan-400/15 text-cyan-300 flex items-center justify-center">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
          </span>
        </div>
        <p class="text-2xl font-black text-white tabular-nums mt-3">${summary.totalOrders}</p>
        <p class="text-xs text-amber-300 mt-1">${pendingCount} đơn chờ xác nhận</p>
      </div>
      <div class="rounded-2xl border border-white/10 bg-panel p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Sản phẩm</p>
          <span class="w-9 h-9 rounded-xl bg-indigo-400/15 text-indigo-300 flex items-center justify-center">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
          </span>
        </div>
        <p class="text-2xl font-black text-white tabular-nums mt-3">${summary.totalProducts}</p>
        <p class="text-xs text-slate-400 mt-1">${summary.totalCategories} danh mục • ${summary.lowStockCount} sắp hết</p>
      </div>
      <div class="rounded-2xl border border-white/10 bg-panel p-5">
        <div class="flex items-center justify-between">
          <p class="text-xs font-semibold uppercase tracking-wider text-slate-400">Người dùng</p>
          <span class="w-9 h-9 rounded-xl bg-emerald-400/15 text-emerald-300 flex items-center justify-center">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          </span>
        </div>
        <p class="text-2xl font-black text-white tabular-nums mt-3">${summary.totalUsers}</p>
        <p class="text-xs text-slate-400 mt-1">Tài khoản đã đăng ký</p>
      </div>
    `;

    // Status breakdown bars
    const totalOrders = Math.max(1, Number(summary.totalOrders || 0));
    const statuses = ["Pending", "Confirmed", "Shipping", "Completed", "Cancelled"];
    document.getElementById("statusBreakdown").innerHTML = statuses
      .map((s) => {
        const meta = STATUS_META[s];
        const row = ordersByStatus.find((r) => r.Status === s);
        const cnt = row ? row.count : 0;
        const pct = Math.round((cnt / totalOrders) * 100);
        return `
          <div>
            <div class="flex justify-between text-xs mb-1.5">
              <span class="font-medium text-slate-200">${meta.label}</span>
              <span class="text-slate-400 tabular-nums"><strong class="text-white">${cnt}</strong> đơn (${pct}%)</span>
            </div>
            <div class="h-2 rounded-full bg-white/8 overflow-hidden">
              <div class="h-full rounded-full ${meta.bar} transition-all duration-500" style="width:${pct}%"></div>
            </div>
          </div>`;
      })
      .join("");

    // Recent orders
    document.getElementById("recentOrdersTable").innerHTML = recentOrders.length
      ? `
      <table class="w-full text-sm">
        <thead class="bg-slate-950/50 text-slate-400 text-[11px] uppercase tracking-wider">
          <tr>
            <th class="text-left p-3.5">Mã</th>
            <th class="text-left p-3.5">Khách hàng</th>
            <th class="text-right p-3.5">Tổng</th>
            <th class="text-center p-3.5">Trạng thái</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/8">
          ${recentOrders
            .map((o) => {
              const st = STATUS_META[o.Status] || { label: o.Status, cls: "bg-white/10 text-slate-300 border-white/15" };
              return `
                <tr class="hover:bg-white/4">
                  <td class="p-3.5 font-bold text-cyan-300">#${o.OrderID}</td>
                  <td class="p-3.5">
                    <p class="font-medium text-white">${escapeHtml(o.CustomerName)}</p>
                    <p class="text-[11px] text-slate-400">${escapeHtml(o.CustomerPhone || "")}</p>
                  </td>
                  <td class="p-3.5 text-right font-semibold text-amber-400 tabular-nums">${formatPrice(o.TotalAmount)}</td>
                  <td class="p-3.5 text-center"><span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.cls}">${escapeHtml(st.label)}</span></td>
                </tr>`;
            })
            .join("")}
        </tbody>
      </table>`
      : `<p class="p-6 text-center text-sm text-slate-400">Chưa có đơn hàng nào.</p>`;

    // Stock list
    document.getElementById("lowStockList").innerHTML = lowStockProducts.length
      ? lowStockProducts
          .map((p) => {
            const cls =
              p.Stock <= 0
                ? "text-rose-300 bg-rose-500/15 border-rose-400/30"
                : p.Stock <= 5
                ? "text-amber-300 bg-amber-400/15 border-amber-400/30"
                : "text-emerald-300 bg-emerald-400/12 border-emerald-400/25";
            return `
              <div class="flex items-center gap-3 p-3 rounded-xl border border-white/8 bg-slate-950/45">
                <img src="${escapeHtml(safeImageUrl(p.ImageURL))}" onerror="handleImgError(this)" alt="${escapeHtml(p.ProductName)}" class="w-12 h-12 rounded-xl object-cover shrink-0 bg-slate-900" />
                <div class="flex-1 min-w-0">
                  <p class="text-sm font-semibold text-white truncate">${escapeHtml(p.ProductName)}</p>
                  <p class="text-[11px] text-slate-400">${escapeHtml(p.CategoryName)}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums shrink-0 ${cls}">${p.Stock} SP</span>
              </div>`;
          })
          .join("")
      : `<p class="col-span-full text-center py-6 text-sm text-slate-400">Chưa có dữ liệu tồn kho.</p>`;
  } catch (err) {
    showToast(err.message || "Lỗi tải thống kê", "error");
  }
}

/* ==================== Categories ==================== */
async function loadCategories() {
  try {
    const res = await fetch(`${API}/categories`);
    const json = await res.json();
    categories = json.data || [];

    // Populate product form select & filter select
    const formSel = document.getElementById("CategoryID");
    const filterSel = document.getElementById("prodCatFilter");
    const prevFilter = filterSel.value;

    formSel.innerHTML =
      '<option value="">-- Chọn danh mục --</option>' +
      categories
        .map((c) => `<option value="${c.CategoryID}">${escapeHtml(c.CategoryName)}</option>`)
        .join("");

    filterSel.innerHTML =
      '<option value="">Tất cả danh mục</option>' +
      categories
        .map((c) => `<option value="${c.CategoryID}">${escapeHtml(c.CategoryName)}</option>`)
        .join("");
    filterSel.value = prevFilter;

    renderCategoriesGrid();
  } catch {
    showToast("Lỗi tải danh mục", "error");
  }
}

function renderCategoriesGrid() {
  const grid = document.getElementById("categoryGrid");
  if (!grid) return;
  if (!categories.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-slate-400 rounded-2xl border border-dashed border-white/15">Chưa có danh mục nào.</div>`;
    return;
  }
  grid.innerHTML = categories
    .map(
      (c) => `
      <div class="rounded-2xl border border-white/10 bg-panel p-5 flex flex-col justify-between gap-4">
        <div>
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="text-[11px] font-semibold text-slate-400">#${c.CategoryID}</span>
              <h3 class="text-lg font-bold text-white">${escapeHtml(c.CategoryName)}</h3>
            </div>
            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-cyan-400/12 text-cyan-300 border border-cyan-400/25 shrink-0">
              ${Number(c.ProductCount || 0)} SP
            </span>
          </div>
          <p class="text-sm text-slate-400 mt-2 leading-relaxed">${escapeHtml(c.Description || "Chưa có mô tả cho danh mục này.")}</p>
        </div>
        <div class="flex gap-2 pt-3 border-t border-white/8">
          <button onclick="editCategory(${c.CategoryID})" class="cursor-pointer flex-1 py-2 rounded-xl bg-white/5 hover:bg-cyan-400/15 text-cyan-300 text-xs font-semibold transition">Chỉnh sửa</button>
          <button onclick="confirmDeleteCategory(${c.CategoryID})" class="cursor-pointer flex-1 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-xs font-semibold transition">Xóa</button>
        </div>
      </div>`
    )
    .join("");
}

function openCategoryForm() {
  showInlineError("categoryFormError", "");
  document.getElementById("categoryFormTitle").textContent = "Thêm danh mục mới";
  document.getElementById("catEditId").value = "";
  document.getElementById("CategoryName").value = "";
  document.getElementById("CategoryDescription").value = "";
  openModal("categoryModal");
}

function editCategory(id) {
  const c = categories.find((x) => x.CategoryID === id);
  if (!c) return;
  showInlineError("categoryFormError", "");
  document.getElementById("categoryFormTitle").textContent = `Sửa danh mục #${c.CategoryID}`;
  document.getElementById("catEditId").value = c.CategoryID;
  document.getElementById("CategoryName").value = c.CategoryName;
  document.getElementById("CategoryDescription").value = c.Description || "";
  openModal("categoryModal");
}

async function saveCategory(e) {
  e.preventDefault();
  showInlineError("categoryFormError", "");
  const id = document.getElementById("catEditId").value;
  const body = {
    CategoryName: document.getElementById("CategoryName").value.trim(),
    Description: document.getElementById("CategoryDescription").value.trim(),
  };
  try {
    const res = await fetch(id ? `${API}/categories/${id}` : `${API}/categories`, {
      method: id ? "PUT" : "POST",
      headers: authHeaders(true),
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!json.success) return showInlineError("categoryFormError", json.message);
    closeModal("categoryModal");
    showToast(json.message);
    await loadCategories();
  } catch {
    showInlineError("categoryFormError", "Lỗi kết nối máy chủ");
  }
}

function confirmDeleteCategory(id) {
  const c = categories.find((x) => x.CategoryID === id);
  if (!c) return;
  askConfirm(
    "Xóa danh mục?",
    `Bạn có chắc chắn muốn xóa danh mục "${c.CategoryName}"?`,
    async () => {
      try {
        const res = await fetch(`${API}/categories/${id}`, {
          method: "DELETE",
          headers: authHeaders(false),
        });
        const json = await res.json();
        showToast(json.message, json.success ? "success" : "error");
        if (json.success) await loadCategories();
      } catch {
        showToast("Lỗi kết nối máy chủ", "error");
      }
    },
    "Xóa"
  );
}

/* ==================== Products ==================== */
async function loadProducts() {
  try {
    const res = await fetch(`${API}/products`);
    const json = await res.json();
    products = json.data || [];
    renderProductsTable();
  } catch {
    showToast("Lỗi tải sản phẩm", "error");
  }
}

function renderProductsTable() {
  const keyword = (document.getElementById("prodSearch")?.value || "").trim().toLowerCase();
  const catId = document.getElementById("prodCatFilter")?.value || "";
  const stockMode = document.getElementById("prodStockFilter")?.value || "all";

  let list = [...products];
  if (keyword) {
    list = list.filter(
      (p) =>
        p.ProductName.toLowerCase().includes(keyword) ||
        String(p.ProductID).includes(keyword)
    );
  }
  if (catId) list = list.filter((p) => String(p.CategoryID) === String(catId));
  if (stockMode === "low") list = list.filter((p) => p.Stock > 0 && p.Stock <= 5);
  if (stockMode === "out") list = list.filter((p) => p.Stock <= 0);

  const tbody = document.getElementById("productTable");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="p-10 text-center text-slate-400">Không có sản phẩm phù hợp.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((p) => {
      const stockCls =
        p.Stock <= 0
          ? "bg-rose-500/15 text-rose-300 border-rose-400/30"
          : p.Stock <= 5
          ? "bg-amber-400/15 text-amber-300 border-amber-400/30"
          : "bg-emerald-400/15 text-emerald-300 border-emerald-400/25";
      return `
        <tr class="hover:bg-white/4 transition">
          <td class="p-4">
            <div class="flex items-center gap-3.5 min-w-[220px]">
              <img
                src="${escapeHtml(safeImageUrl(p.ImageURL))}"
                onerror="handleImgError(this)"
                alt="${escapeHtml(p.ProductName)}"
                class="w-12 h-12 rounded-xl object-cover bg-slate-900 shrink-0 border border-white/10"
              />
              <div class="min-w-0">
                <p class="font-semibold text-white truncate max-w-[260px]">${escapeHtml(p.ProductName)}</p>
                <p class="text-[11px] text-slate-400">Mã #${p.ProductID}</p>
              </div>
            </div>
          </td>
          <td class="p-4">
            <span class="px-2.5 py-1 rounded-full text-xs font-medium bg-white/6 text-slate-200 border border-white/10 whitespace-nowrap">
              ${escapeHtml(p.CategoryName || "—")}
            </span>
          </td>
          <td class="p-4 text-right font-bold text-amber-400 tabular-nums whitespace-nowrap">${formatPrice(p.Price)}</td>
          <td class="p-4 text-center">
            <span class="px-2.5 py-1 rounded-full text-xs font-bold border tabular-nums ${stockCls}">${p.Stock}</span>
          </td>
          <td class="p-4 text-right whitespace-nowrap">
            <button onclick="editProduct(${p.ProductID})" class="cursor-pointer px-3 py-1.5 rounded-lg bg-cyan-400/12 hover:bg-cyan-400/22 text-cyan-300 text-xs font-semibold mr-1.5 transition">Sửa</button>
            <button onclick="confirmDeleteProduct(${p.ProductID})" class="cursor-pointer px-3 py-1.5 rounded-lg bg-rose-500/12 hover:bg-rose-500/22 text-rose-300 text-xs font-semibold transition">Xóa</button>
          </td>
        </tr>`;
    })
    .join("");
}

function updateImagePreview(url) {
  const img = document.getElementById("imagePreview");
  img.onerror = () => {
    img.onerror = null;
    img.src = FALLBACK_IMG;
  };
  img.src = safeImageUrl(url);
}

function openProductForm() {
  showInlineError("productFormError", "");
  document.getElementById("productFormTitle").textContent = "Thêm sản phẩm mới";
  document.getElementById("productId").value = "";
  document.getElementById("ProductName").value = "";
  document.getElementById("Description").value = "";
  document.getElementById("Price").value = "";
  document.getElementById("Stock").value = "10";
  document.getElementById("ImageURL").value = "";
  document.getElementById("CategoryID").value = "";
  updateImagePreview("");
  openModal("productModal");
}

function editProduct(id) {
  const p = products.find((x) => x.ProductID === id);
  if (!p) return;
  showInlineError("productFormError", "");
  document.getElementById("productFormTitle").textContent = `Sửa sản phẩm #${p.ProductID}`;
  document.getElementById("productId").value = p.ProductID;
  document.getElementById("ProductName").value = p.ProductName;
  document.getElementById("Description").value = p.Description || "";
  document.getElementById("Price").value = p.Price;
  document.getElementById("Stock").value = p.Stock;
  document.getElementById("ImageURL").value = p.ImageURL || "";
  document.getElementById("CategoryID").value = p.CategoryID;
  updateImagePreview(p.ImageURL || "");
  openModal("productModal");
}

async function saveProduct(e) {
  e.preventDefault();
  showInlineError("productFormError", "");
  const btn = document.getElementById("saveProductBtn");
  btn.disabled = true;
  btn.textContent = "Đang lưu...";

  const id = document.getElementById("productId").value;
  const body = {
    ProductName: document.getElementById("ProductName").value.trim(),
    Description: document.getElementById("Description").value.trim(),
    Price: Number(document.getElementById("Price").value),
    Stock: Number(document.getElementById("Stock").value),
    ImageURL: document.getElementById("ImageURL").value.trim(),
    CategoryID: Number(document.getElementById("CategoryID").value),
  };

  try {
    const res = await fetch(id ? `${API}/products/${id}` : `${API}/products`, {
      method: id ? "PUT" : "POST",
      headers: authHeaders(true),
      body: JSON.stringify(body),
    });
    const json = await res.json();
    if (!json.success) return showInlineError("productFormError", json.message);

    closeModal("productModal");
    showToast(json.message);
    await loadProducts();
  } catch {
    showInlineError("productFormError", "Lỗi kết nối máy chủ");
  } finally {
    btn.disabled = false;
    btn.textContent = "Lưu sản phẩm";
  }
}

function confirmDeleteProduct(id) {
  const p = products.find((x) => x.ProductID === id);
  if (!p) return;
  askConfirm(
    `Xóa sản phẩm #${id}?`,
    `Bạn có chắc muốn xóa "${p.ProductName}"? (Lưu ý: không thể xóa sản phẩm đã có trong đơn hàng.)`,
    async () => {
      try {
        const res = await fetch(`${API}/products/${id}`, {
          method: "DELETE",
          headers: authHeaders(false),
        });
        const json = await res.json();
        showToast(json.message, json.success ? "success" : "error");
        if (json.success) await loadProducts();
      } catch {
        showToast("Lỗi kết nối máy chủ", "error");
      }
    },
    "Xóa"
  );
}

/* ==================== Orders ==================== */
async function loadOrders() {
  try {
    const res = await fetch(`${API}/orders`, { headers: authHeaders(false) });
    const json = await res.json();
    if (!json.success) throw new Error(json.message);
    orders = json.data || [];

    const pendingCount = orders.filter((o) => o.Status === "Pending").length;
    const badge = document.getElementById("sidebarPendingBadge");
    badge.textContent = pendingCount;
    badge.classList.toggle("hidden", pendingCount === 0);

    renderOrderFilterTabs();
    renderOrdersTable();
  } catch (err) {
    showToast(err.message || "Lỗi tải đơn hàng", "error");
  }
}

function renderOrderFilterTabs() {
  const wrap = document.getElementById("orderFilterTabs");
  const tabs = [
    { key: "ALL", label: "Tất cả" },
    { key: "Pending", label: "Chờ XN" },
    { key: "Confirmed", label: "Đã XN" },
    { key: "Shipping", label: "Đang giao" },
    { key: "Completed", label: "Hoàn thành" },
    { key: "Cancelled", label: "Đã hủy" },
  ];
  wrap.innerHTML = tabs
    .map((t) => {
      const cnt = t.key === "ALL" ? orders.length : orders.filter((o) => o.Status === t.key).length;
      const active = orderStatusFilter === t.key;
      return `
        <button
          onclick="orderStatusFilter='${t.key}'; renderOrderFilterTabs(); renderOrdersTable();"
          class="cursor-pointer px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
            active
              ? "bg-cyan-400 text-slate-950 border-cyan-400"
              : "bg-panel text-slate-300 border-white/12 hover:border-cyan-400/40"
          }"
        >${t.label} (${cnt})</button>`;
    })
    .join("");
}

function renderOrdersTable() {
  const keyword = (document.getElementById("orderSearch")?.value || "").trim().toLowerCase();
  let list = [...orders];
  if (orderStatusFilter !== "ALL") list = list.filter((o) => o.Status === orderStatusFilter);
  if (keyword) {
    list = list.filter(
      (o) =>
        String(o.OrderID).includes(keyword) ||
        (o.CustomerName || "").toLowerCase().includes(keyword) ||
        (o.CustomerPhone || "").toLowerCase().includes(keyword)
    );
  }

  const tbody = document.getElementById("ordersTable");
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="p-10 text-center text-slate-400">Không có đơn hàng phù hợp.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map((o) => {
      const st = STATUS_META[o.Status] || { label: o.Status, cls: "bg-white/10 text-slate-300 border-white/15" };
      const dateStr = o.OrderDate ? new Date(o.OrderDate).toLocaleString("vi-VN") : "";
      return `
        <tr class="hover:bg-white/4 transition">
          <td class="p-4 font-extrabold text-cyan-300 whitespace-nowrap">#${o.OrderID}</td>
          <td class="p-4">
            <p class="font-semibold text-white">${escapeHtml(o.CustomerName)}</p>
            <p class="text-xs text-slate-400">${escapeHtml(o.CustomerPhone || "")}${o.UserEmail ? ` • ${escapeHtml(o.UserEmail)}` : " • Khách vãng lai"}</p>
          </td>
          <td class="p-4 text-xs text-slate-300 whitespace-nowrap">${escapeHtml(dateStr)}</td>
          <td class="p-4 text-right font-bold text-amber-400 tabular-nums whitespace-nowrap">${formatPrice(o.TotalAmount)}</td>
          <td class="p-4 text-center">
            <select
              onchange="changeOrderStatus(${o.OrderID}, this.value)"
              class="cursor-pointer rounded-full text-xs font-bold border px-3 py-1 bg-slate-950 ${st.cls}"
            >
              ${Object.entries(STATUS_META)
                .map(
                  ([key, meta]) =>
                    `<option value="${key}" class="bg-slate-900 text-slate-100" ${o.Status === key ? "selected" : ""}>${meta.label}</option>`
                )
                .join("")}
            </select>
          </td>
          <td class="p-4 text-right whitespace-nowrap">
            <button onclick="openOrderDetail(${o.OrderID})" class="cursor-pointer px-3 py-1.5 rounded-lg bg-white/6 hover:bg-cyan-400/20 text-cyan-300 text-xs font-semibold transition">Chi tiết</button>
          </td>
        </tr>`;
    })
    .join("");
}

async function changeOrderStatus(orderId, status) {
  try {
    const res = await fetch(`${API}/orders/${orderId}/status`, {
      method: "PUT",
      headers: authHeaders(true),
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    showToast(json.message, json.success ? "success" : "error");
    await loadOrders();
  } catch {
    showToast("Lỗi cập nhật trạng thái đơn hàng", "error");
  }
}

function openOrderDetail(id) {
  const o = orders.find((x) => x.OrderID === id);
  if (!o) return;
  const st = STATUS_META[o.Status] || { label: o.Status, cls: "bg-white/10 text-slate-300 border-white/15" };
  document.getElementById("orderModalTitle").textContent = `Chi tiết đơn hàng #${o.OrderID}`;
  document.getElementById("orderModalBody").innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
      <span class="text-xs text-slate-400">Ngày đặt: <strong class="text-slate-200">${escapeHtml(new Date(o.OrderDate).toLocaleString("vi-VN"))}</strong></span>
      <span class="px-3 py-1 rounded-full text-xs font-bold border ${st.cls}">${escapeHtml(st.label)}</span>
    </div>

    <div class="rounded-2xl bg-slate-950/60 border border-white/10 p-4 text-sm space-y-1.5">
      <p><span class="text-slate-400">Người nhận:</span> <strong class="text-white">${escapeHtml(o.CustomerName)}</strong></p>
      <p><span class="text-slate-400">Số điện thoại:</span> <span class="text-slate-200">${escapeHtml(o.CustomerPhone || "")}</span></p>
      <p><span class="text-slate-400">Địa chỉ:</span> <span class="text-slate-200">${escapeHtml(o.CustomerAddress || "")}</span></p>
      <p><span class="text-slate-400">Tài khoản:</span> <span class="text-cyan-300">${escapeHtml(o.UserEmail || "Đặt hàng không đăng nhập")}</span></p>
    </div>

    <div class="space-y-2.5">
      <p class="text-xs font-bold uppercase tracking-wider text-slate-400">Sản phẩm đã đặt</p>
      ${(o.items || [])
        .map(
          (i) => `
          <div class="flex items-center gap-3 p-3 rounded-xl bg-slate-950/45 border border-white/8 text-sm">
            <img src="${escapeHtml(safeImageUrl(i.ImageURL))}" onerror="handleImgError(this)" class="w-12 h-12 rounded-xl object-cover shrink-0" />
            <div class="flex-1 min-w-0">
              <p class="font-medium text-white truncate">${escapeHtml(i.ProductName)}</p>
              <p class="text-xs text-slate-400">${formatPrice(i.UnitPrice)} × ${i.Quantity}</p>
            </div>
            <span class="font-bold text-amber-300 tabular-nums">${formatPrice(Number(i.UnitPrice) * i.Quantity)}</span>
          </div>`
        )
        .join("")}
    </div>

    <div class="pt-3 border-t border-white/10 flex items-center justify-between">
      <span class="text-sm text-slate-300 font-semibold">Tổng thanh toán</span>
      <span class="text-2xl font-black text-amber-400 tabular-nums">${formatPrice(o.TotalAmount)}</span>
    </div>
  `;
  openModal("orderDetailModal");
}

/* ==================== Global Events ==================== */
document.getElementById("confirmActionBtn").addEventListener("click", async () => {
  closeModal("confirmModal");
  if (confirmCallback) {
    const fn = confirmCallback;
    confirmCallback = null;
    await fn();
  }
});

document.addEventListener("click", (e) => {
  if (e.target && e.target.dataset && e.target.dataset.modal) {
    closeModal(e.target.dataset.modal);
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.querySelectorAll("[data-modal].flex").forEach((m) => closeModal(m.id));
    toggleSidebar(false);
  }
});

document.addEventListener("DOMContentLoaded", async () => {
  const ok = await verifyAdmin();
  if (ok) {
    switchTab("dashboard");
  }
});
