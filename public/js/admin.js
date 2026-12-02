// ============================================================
// ADMIN.JS - RESTAURANT ADMIN MANAGEMENT PORTAL LOGIC
// ============================================================

// State
let isAuthenticated = false;
let activeTab = 'tab-tables';
let allCategories = [];
let allMenuItems = [];
let activeOrders = {};
let tableFilter = 'all';
let currentEditingFoodId = null;
let currentCheckoutTableId = null;
let isAudioEnabled = true;
let currentSettings = null;

// Socket.io instance
let socket = null;

// Currency Formatter
const formatVND = (amount) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
};

// Map bank names to VietQR short codes
function normalizeBankId(bankName) {
  if (!bankName) return 'MB';
  const clean = bankName.toString().trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  const mapping = {
    'MB': 'MB',
    'MBBANK': 'MB',
    'QUANDOIBANK': 'MB',
    'QUANDOI': 'MB',
    'VCB': 'VCB',
    'VIETCOMBANK': 'VCB',
    'TCB': 'TCB',
    'TECHCOMBANK': 'TCB',
    'CTG': 'ICB',
    'ICB': 'ICB',
    'VIETINBANK': 'ICB',
    'VIETIN': 'ICB',
    'BIDV': 'BIDV',
    'ACB': 'ACB',
    'VPB': 'VPB',
    'VPBANK': 'VPB',
    'TPB': 'TPB',
    'TPBANK': 'TPB',
    'TIENPHONG': 'TPB',
    'STB': 'STB',
    'SACOMBANK': 'STB',
    'HDB': 'HDB',
    'HDBANK': 'HDB',
    'VIB': 'VIB',
    'SHB': 'SHB',
    'MSB': 'MSB',
    'OCB': 'OCB',
    'SEABANK': 'SEAB',
    'LPBANK': 'LPB',
    'LIENVIETPOSTBANK': 'LPB',
    'AGRIBANK': 'VBA',
    'VBA': 'VBA'
  };

  if (mapping[clean]) return mapping[clean];
  for (const [key, val] of Object.entries(mapping)) {
    if (clean.includes(key)) return val;
  }
  return clean || 'MB';
}

async function fetchSettings() {
  try {
    const res = await fetch('/api/settings');
    currentSettings = await res.json();
    return currentSettings;
  } catch (err) {
    console.error('Lỗi nạp cấu hình hệ thống:', err);
    return null;
  }
}

// ------------------------------------------------------------
// INITIALIZATION
// ------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
  setupNavTabs();
  setupLoginForm();
  setupAudioToggle();
  setupModalBackdrops();
});

function setupModalBackdrops() {
  const modalHandlers = [
    { id: 'checkoutModal', close: closeCheckoutModal },
    { id: 'menuItemModal', close: closeMenuModal },
    { id: 'billDetailModal', close: closeBillDetailModal },
    { id: 'openShiftModal', close: closeStartShiftModal },
    { id: 'closeShiftModal', close: closeCloseShiftModal },
    { id: 'shiftHistoryModal', close: closeShiftHistoryModal },
    { id: 'shiftDetailModal', close: closeShiftDetailModal },
    { id: 'accountModal', close: closeAccountModal }
  ];

  modalHandlers.forEach(({ id, close }) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('click', (e) => {
        if (e.target === el) close();
      });
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      modalHandlers.forEach(({ close }) => close());
    }
  });
}

// 1. Authentication Handlers
let currentAdminUser = null;

function checkAuth() {
  const logged = localStorage.getItem('admin_authenticated');
  const storedUser = localStorage.getItem('admin_user');
  if (logged === 'true') {
    isAuthenticated = true;
    if (storedUser) {
      try {
        currentAdminUser = JSON.parse(storedUser);
      } catch (e) {
        currentAdminUser = { username: 'admin', fullName: 'Quản Trị Viên', storeName: 'Cơ sở chính' };
      }
    } else {
      currentAdminUser = { username: 'admin', fullName: 'Quản Trị Viên', storeName: 'Cơ sở chính' };
    }
    updateAdminProfileUI();
    showDashboard();
  } else {
    isAuthenticated = false;
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('adminDashboard').style.display = 'none';
  }
}

function updateAdminProfileUI() {
  if (currentAdminUser) {
    const nameEl = document.getElementById('adminUserName');
    if (nameEl) nameEl.textContent = currentAdminUser.fullName || currentAdminUser.username;
    const storeEl = document.getElementById('adminStoreName');
    if (storeEl) storeEl.textContent = currentAdminUser.storeName || 'Cơ sở chính';
  }
}

function setupLoginForm() {
  const form = document.getElementById('loginForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginSubmitBtn');
    const user = document.getElementById('username').value.trim();
    const pass = document.getElementById('password').value.trim();

    if (btn) btn.disabled = true;

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password: pass })
      });
      const data = await res.json();

      if (data.success && data.user) {
        currentAdminUser = data.user;
        localStorage.setItem('admin_authenticated', 'true');
        localStorage.setItem('admin_user', JSON.stringify(data.user));
        isAuthenticated = true;
        updateAdminProfileUI();
        showToast(`Xin chào ${data.user.fullName} (${data.user.storeName})!`, 'success');
        showDashboard();
      } else {
        showToast(data.error || 'Tài khoản hoặc mật khẩu không chính xác!', 'danger');
      }
    } catch (err) {
      showToast('Lỗi kết nối máy chủ: ' + err.message, 'danger');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('admin_authenticated');
    localStorage.removeItem('admin_user');
    currentAdminUser = null;
    isAuthenticated = false;
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('adminDashboard').style.display = 'none';
    showToast('Đã đăng xuất', 'warning');
  });
}

function showDashboard() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('adminDashboard').style.display = 'flex';

  initAdminSocket();
  loadInitialData();
  populateQrTableSelect();
}

// 2. Navigation Tabs
function setupNavTabs() {
  const navBtns = document.querySelectorAll('.sidebar-nav .nav-item');
  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      switchTab(tabId);
    });
  });
}

function switchTab(tabId) {
  activeTab = tabId;

  // Update nav buttons
  document.querySelectorAll('.sidebar-nav .nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === tabId);
  });

  // Update panels
  document.querySelectorAll('.tab-panel').forEach(panel => {
    panel.classList.toggle('active', panel.id === tabId);
  });

  // Update page title
  const titles = {
    'tab-tables': 'Quản Lý Bàn & Đơn Gọi Món',
    'tab-menu': 'Chỉnh Sửa Thực Đơn Nhà Hàng',
    'tab-shifts': 'Quản Lý Ca Làm Việc & Két Tiền',
    'tab-revenue': 'Báo Cáo Doanh Thu & Lịch Sử',
    'tab-qr': 'Tạo & In Mã QR Cho Bàn',
    'tab-accounts': 'Quản Lý Tài Khoản Admin & Cửa Hàng',
    'tab-settings': 'Cài Đặt Hệ Thống & Trợ Lý AI'
  };
  document.getElementById('adminPageTitle').textContent = titles[tabId] || 'Quản Trị Nhà Hàng';

  // Load specific data when switching
  if (tabId === 'tab-tables') loadActiveOrders();
  if (tabId === 'tab-menu') loadMenuData();
  if (tabId === 'tab-shifts') loadShiftTabData();
  if (tabId === 'tab-revenue') loadRevenueHistory();
  if (tabId === 'tab-qr') generateQrForSelectedTable();
  if (tabId === 'tab-accounts') loadAdminAccounts();
  if (tabId === 'tab-settings') loadAdminSettings();
}

// ------------------------------------------------------------
// SOCKET.IO REALTIME HANDLER
// ------------------------------------------------------------
function initAdminSocket() {
  try {
    socket = io();

    socket.on('connect', () => {
      console.log('Admin socket connected');
      socket.emit('join_admin');
    });

    // REQUIREMENT:
    // "Khi khách hàng đặt món ở web menu thì web admin tự động reload để hiện danh sách món ăn mà khách hàng đặt"
    socket.on('new_order_placed', (data) => {
      console.log('Realtime new order received:', data);
      
      // Play alert chime
      playOrderChime();

      // Show toast alert
      const tableName = data.order.tableName || `Bàn ${data.tableId}`;
      showToast(`🔔 ${tableName} vừa gọi món mới!`, 'warning');

      // Auto update active orders without manual refresh
      loadActiveOrders();
    });

    // Table payment cleared by another cashier or session
    socket.on('table_paid_success', (data) => {
      console.log('Table paid:', data);
      loadActiveOrders();
      if (activeTab === 'tab-revenue') loadRevenueHistory();
    });

    // Shift updated (open or close)
    socket.on('shift_updated', (data) => {
      console.log('Realtime shift updated:', data);
      if (activeTab === 'tab-shifts') loadShiftTabData();
      if (activeTab === 'tab-revenue') loadRevenueHistory();
    });

    // Menu updated
    socket.on('menu_updated', () => {
      if (activeTab === 'tab-menu') loadMenuData();
    });

  } catch (err) {
    console.warn('Socket error:', err);
  }
}

// Web Audio API chime generator (Reliable sound without external files)
function playOrderChime() {
  if (!isAudioEnabled) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc1.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.15);
    osc2.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.35); // D6

    gainNode.gain.setValueAtTime(0.3, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);

    osc1.connect(gainNode);
    osc2.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc1.start(ctx.currentTime);
    osc1.stop(ctx.currentTime + 0.2);

    osc2.start(ctx.currentTime + 0.15);
    osc2.stop(ctx.currentTime + 0.5);
  } catch (e) {
    console.log('Audio chime not supported or allowed yet');
  }
}

function setupAudioToggle() {
  const btn = document.getElementById('audioToggleBtn');
  btn.addEventListener('click', () => {
    isAudioEnabled = !isAudioEnabled;
    btn.classList.toggle('muted', !isAudioEnabled);
    document.getElementById('audioStatusText').textContent = isAudioEnabled ? 'Chuông: Bật' : 'Chuông: Tắt';
    showToast(isAudioEnabled ? 'Đã bật âm thanh báo đơn' : 'Đã tắt âm thanh', 'default');
  });
}

// ------------------------------------------------------------
// LOAD INITIAL DATA
// ------------------------------------------------------------
async function loadInitialData() {
  await Promise.all([
    loadActiveOrders(),
    loadMenuData(),
    loadShiftTabData(),
    loadRevenueHistory(),
    fetchSettings()
  ]);
}

// ------------------------------------------------------------
// TAB 1: LIVE TABLES & ORDERS
// ------------------------------------------------------------
async function loadActiveOrders() {
  try {
    const res = await fetch('/api/tables');
    const data = await res.json();
    activeOrders = data.activeOrders || {};

    updateTableStats();
    renderTablesGrid();
  } catch (err) {
    console.error('Error loading tables:', err);
  }
}

// Helper to find order for a table regardless of '1' or '01' format
function getActiveOrderForTable(tId) {
  if (!tId || !activeOrders) return null;
  if (activeOrders[tId] && activeOrders[tId].items && activeOrders[tId].items.length > 0) {
    return activeOrders[tId];
  }
  const num = parseInt(tId, 10);
  if (!isNaN(num)) {
    const alt1 = String(num);
    const alt2 = String(num).padStart(2, '0');
    if (activeOrders[alt1] && activeOrders[alt1].items && activeOrders[alt1].items.length > 0) {
      return activeOrders[alt1];
    }
    if (activeOrders[alt2] && activeOrders[alt2].items && activeOrders[alt2].items.length > 0) {
      return activeOrders[alt2];
    }
  }
  return null;
}

// Get unified list of tables without duplicates
function getUnifiedTableList() {
  const tableSet = new Set();
  // Standard 20 tables
  for (let i = 1; i <= 20; i++) {
    tableSet.add(String(i).padStart(2, '0'));
  }
  // Any custom or active table numbers
  Object.keys(activeOrders || {}).forEach(k => {
    const num = parseInt(k, 10);
    if (!isNaN(num)) {
      tableSet.add(String(num).padStart(2, '0'));
    } else {
      tableSet.add(k);
    }
  });

  return Array.from(tableSet).sort((a, b) => {
    const numA = parseInt(a, 10);
    const numB = parseInt(b, 10);
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
    return a.localeCompare(b);
  });
}

function updateTableStats() {
  const unifiedTables = getUnifiedTableList();
  const occupiedTables = unifiedTables.filter(id => {
    const order = getActiveOrderForTable(id);
    return order !== null;
  });
  const occupiedCount = occupiedTables.length;

  document.getElementById('statOccupiedTables').textContent = `${occupiedCount} bàn`;
  document.getElementById('activeTablesCountBadge').textContent = occupiedCount;

  // Active revenue
  let activeRev = 0;
  occupiedTables.forEach(id => {
    const o = getActiveOrderForTable(id);
    if (o) activeRev += (o.totalAmount || 0);
  });
  document.getElementById('statActiveRevenue').textContent = formatVND(activeRev);
}

function filterTables(filter) {
  tableFilter = filter;
  document.querySelectorAll('.filter-pills .pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-filter') === filter);
  });
  renderTablesGrid();
}

function renderTablesGrid() {
  const grid = document.getElementById('tablesGrid');
  if (!grid) return;

  const allTableIds = getUnifiedTableList();

  let filteredTables = allTableIds;
  if (tableFilter === 'active') {
    filteredTables = allTableIds.filter(id => getActiveOrderForTable(id) !== null);
  } else if (tableFilter === 'empty') {
    filteredTables = allTableIds.filter(id => getActiveOrderForTable(id) === null);
  }

  if (filteredTables.length === 0) {
    grid.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: #94a3b8;">
        <i class="fa-solid fa-chair" style="font-size: 2.5rem; margin-bottom: 10px;"></i>
        <p>Không có bàn nào phù hợp với bộ lọc</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filteredTables.map(id => {
    const order = getActiveOrderForTable(id);
    const isOccupied = order !== null;
    const totalQty = isOccupied ? order.items.reduce((sum, it) => sum + it.quantity, 0) : 0;
    const totalAmount = isOccupied ? order.totalAmount : 0;

    return `
      <div class="table-card ${isOccupied ? 'occupied' : ''}">
        <div class="table-card-header">
          <span class="table-name">Bàn ${id}</span>
          <span class="table-status-tag ${isOccupied ? 'tag-occupied' : 'tag-empty'}">
            ${isOccupied ? `<i class="fa-solid fa-fire"></i> Có khách (${totalQty} món)` : 'Bàn trống'}
          </span>
        </div>

        <div class="table-card-body">
          ${isOccupied ? `
            ${order.customerNote ? `
              <div class="customer-note-alert">
                <i class="fa-regular fa-comment-dots"></i> <strong>Ghi chú:</strong> ${order.customerNote}
              </div>
            ` : ''}

            <div class="order-items-scroll">
              ${order.items.map(it => `
                <div class="order-mini-row">
                  <span class="order-mini-name">
                    <i class="fa-solid fa-circle-check"></i>
                    ${it.name} <strong style="color: #ea580c;">x${it.quantity}</strong>
                  </span>
                  <span class="order-mini-price">${formatVND(it.price * it.quantity)}</span>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="empty-table-placeholder">
              <i class="fa-solid fa-utensils"></i>
              <p>Chưa có món nào được gọi</p>
              <a href="/?table=${id}" target="_blank" style="font-size: 0.8rem; color: #ea580c; text-decoration: none; font-weight: 600;">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> Mở menu bàn này
              </a>
            </div>
          `}
        </div>

        ${isOccupied ? `
          <div class="table-card-footer">
            <div>
              <span style="font-size: 0.75rem; color: #64748b; display: block;">Tổng tạm tính:</span>
              <strong class="table-card-total">${formatVND(totalAmount)}</strong>
            </div>
            <button class="btn-checkout" onclick="openCheckoutModal('${id}')">
              <i class="fa-solid fa-cash-register"></i> Thanh Toán
            </button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

// ------------------------------------------------------------
// CHECKOUT & PAYMENT MODAL
// ------------------------------------------------------------
let currentOrderToPay = null;
let currentPayMethod = 'cash';
let currentFinalAmount = 0;

function openCheckoutModal(tId) {
  currentCheckoutTableId = tId;
  currentOrderToPay = getActiveOrderForTable(tId);

  if (!currentOrderToPay) {
    showToast(`Không tìm thấy đơn gọi món của Bàn ${tId}!`, 'warning');
    return;
  }

  // Ensure tableId matches the order's actual tableId
  if (currentOrderToPay.tableId) {
    currentCheckoutTableId = currentOrderToPay.tableId;
  }

  document.getElementById('checkoutModalTitle').textContent = `Thanh Toán - Bàn ${tId}`;
  document.getElementById('checkoutCreatedAt').textContent = `Thời gian gọi món: ${new Date(currentOrderToPay.createdAt).toLocaleTimeString('vi-VN')}`;

  // Render items
  const itemsContainer = document.getElementById('checkoutItemsList');
  itemsContainer.innerHTML = currentOrderToPay.items.map(it => `
    <div style="display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px dashed #e2e8f0; font-size: 0.88rem;">
      <div>
        <strong>${it.name}</strong> x${it.quantity}
      </div>
      <div style="font-weight: 700; color: #1e293b;">
        ${formatVND(it.price * it.quantity)}
      </div>
    </div>
  `).join('');

  // Reset calculations
  document.getElementById('checkoutDiscountInput').value = 0;
  document.getElementById('cashReceivedInput').value = '';
  document.getElementById('cashChangeDisplay').value = '0 ₫';

  updateFinalPaymentAmount();

  // Reset method
  handlePaymentMethodChange('cash');
  const cashRadio = document.querySelector('input[name="payMethod"][value="cash"]');
  if (cashRadio) cashRadio.checked = true;

  document.getElementById('checkoutModal').classList.add('active');
}

function closeCheckoutModal() {
  document.getElementById('checkoutModal').classList.remove('active');
  currentCheckoutTableId = null;
  currentOrderToPay = null;
}

function handlePaymentMethodChange(method) {
  currentPayMethod = method;
  const cashBox = document.getElementById('cashPaymentBox');
  const transferBox = document.getElementById('transferPaymentBox');

  if (method === 'cash') {
    cashBox.style.display = 'block';
    transferBox.style.display = 'none';
  } else {
    cashBox.style.display = 'none';
    transferBox.style.display = 'block';
    renderVietQrCode();
  }
}

function updateFinalPaymentAmount() {
  if (!currentOrderToPay) return;
  const subtotal = currentOrderToPay.totalAmount || 0;
  const discount = Number(document.getElementById('checkoutDiscountInput').value || 0);
  currentFinalAmount = Math.max(0, subtotal - discount);

  document.getElementById('checkoutSubtotal').textContent = formatVND(subtotal);
  document.getElementById('checkoutFinalAmount').textContent = formatVND(currentFinalAmount);

  // Recalculate cash change if filled
  calculateCashChange();

  // Update VietQR if transfer mode
  if (currentPayMethod === 'transfer') {
    renderVietQrCode();
  }
}

function calculateCashChange() {
  const received = Number(document.getElementById('cashReceivedInput').value || 0);
  const change = Math.max(0, received - currentFinalAmount);
  document.getElementById('cashChangeDisplay').value = formatVND(change);
}

async function renderVietQrCode() {
  if (!currentSettings) {
    await fetchSettings();
  }

  const bankInfo = (currentSettings && currentSettings.bankInfo) || {};
  const rawBankName = bankInfo.bankName || 'MBBank';
  const bankId = normalizeBankId(rawBankName);
  const accountNo = (bankInfo.accountNumber || '0865944975').trim();
  const accountHolder = (bankInfo.accountHolder || 'DINH TIEN LOI').trim();
  const template = 'compact2';
  const amount = currentFinalAmount;
  const desc = encodeURIComponent(`THANH TOAN BAN ${currentCheckoutTableId || '01'}`);
  const holderEncoded = encodeURIComponent(accountHolder);

  // VietQR Dynamic Image API
  const vietQrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-${template}.png?amount=${amount}&addInfo=${desc}&accountName=${holderEncoded}`;

  const qrImg = document.getElementById('vietqrImage');
  if (qrImg) qrImg.src = vietQrUrl;

  const bankEl = document.getElementById('vietqrBankName');
  if (bankEl) bankEl.textContent = rawBankName;

  const accNoEl = document.getElementById('vietqrAccountNo');
  if (accNoEl) accNoEl.textContent = accountNo;

  const holderEl = document.getElementById('vietqrAccountHolder');
  if (holderEl) holderEl.textContent = accountHolder;

  const amtEl = document.getElementById('vietqrAmount');
  if (amtEl) amtEl.textContent = formatVND(amount);

  const contentEl = document.getElementById('vietqrContent');
  if (contentEl) contentEl.textContent = `THANH TOAN BAN ${currentCheckoutTableId || '01'}`;
}

async function submitTablePayment() {
  if (!currentCheckoutTableId || !currentOrderToPay) return;

  const btn = document.getElementById('confirmPaymentBtn');
  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang hoàn tất thanh toán...';

  const discount = Number(document.getElementById('checkoutDiscountInput').value || 0);
  const amountReceived = currentPayMethod === 'cash' 
    ? Number(document.getElementById('cashReceivedInput').value || currentFinalAmount)
    : currentFinalAmount;

  try {
    const res = await fetch('/api/payment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableId: currentCheckoutTableId,
        paymentMethod: currentPayMethod,
        discount: discount,
        amountReceived: amountReceived,
        cashier: 'Quản Lý Thu Ngân'
      })
    });

    const result = await res.json();

    if (res.ok && result.success) {
      showToast(`✅ Đã thanh toán thành công cho Bàn ${currentCheckoutTableId}!`, 'success');
      closeCheckoutModal();
      loadActiveOrders();
      loadRevenueHistory();
    } else {
      showToast(result.error || 'Có lỗi xảy ra khi thanh toán', 'danger');
    }
  } catch (err) {
    console.error('Payment error:', err);
    showToast('Lỗi kết nối khi thực hiện thanh toán', 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  }
}

// ------------------------------------------------------------
// TAB 2: MENU MANAGEMENT (CRUD)
// ------------------------------------------------------------
async function loadMenuData() {
  try {
    const res = await fetch('/api/menu');
    const data = await res.json();
    allCategories = data.categories || [];
    allMenuItems = data.menu || [];

    renderAdminCategoryFilters();
    renderMenuTable();
    populateCategoryDropdown();
  } catch (err) {
    console.error('Error loading menu:', err);
  }
}

let adminSelectedCat = 'all';

function renderAdminCategoryFilters() {
  const container = document.getElementById('adminMenuCatFilters');
  if (!container) return;

  container.innerHTML = allCategories.map(cat => `
    <button 
      class="pill-btn ${cat.id === adminSelectedCat ? 'active' : ''}" 
      onclick="filterAdminMenu('${cat.id}')"
    >
      ${cat.icon || '🍽️'} ${cat.name}
    </button>
  `).join('');
}

function filterAdminMenu(catId) {
  adminSelectedCat = catId;
  renderAdminCategoryFilters();
  renderMenuTable();
}

function renderMenuTable() {
  const tbody = document.getElementById('menuTableBody');
  if (!tbody) return;

  let items = [...allMenuItems];
  if (adminSelectedCat !== 'all') {
    items = items.filter(i => i.category === adminSelectedCat);
  }

  tbody.innerHTML = items.map(item => {
    const cat = allCategories.find(c => c.id === item.category);
    const catName = cat ? cat.name : item.category;

    return `
      <tr>
        <td>
          <img 
            src="${item.image}" 
            alt="${item.name}" 
            class="thumb-preview"
            onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80'"
          >
        </td>
        <td>
          <strong style="color: #0f172a;">${item.name}</strong>
          ${item.isPopular ? '<span style="font-size: 0.72rem; background: #fff7ed; color: #ea580c; padding: 2px 6px; border-radius: 4px; margin-left: 6px; font-weight: 700;">🔥 Hot</span>' : ''}
          <div style="font-size: 0.78rem; color: #64748b; max-width: 320px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">
            ${item.description || ''}
          </div>
        </td>
        <td>
          <span style="font-size: 0.82rem; background: #f1f5f9; padding: 4px 8px; border-radius: 6px; font-weight: 600;">
            ${catName}
          </span>
        </td>
        <td>
          <strong style="color: #ea580c; font-size: 0.95rem;">${formatVND(item.price)}</strong>
        </td>
        <td>
          <button 
            onclick="toggleItemAvailability('${item.id}')" 
            style="border: none; background: none; cursor: pointer; font-size: 0.82rem; font-weight: 700; padding: 4px 8px; border-radius: 999px; ${item.available !== false ? 'background: #f0fdf4; color: #16a34a;' : 'background: #fef2f2; color: #ef4444;'}"
          >
            ${item.available !== false ? '🟢 Còn món' : '🔴 Hết món'}
          </button>
        </td>
        <td style="text-align: right;">
          <div class="action-btn-group">
            <button class="btn-tbl-action" onclick="openEditFoodModal('${item.id}')" title="Chỉnh sửa">
              <i class="fa-solid fa-pen-to-square"></i>
            </button>
            <button class="btn-tbl-action btn-del" onclick="deleteFoodItem('${item.id}', '${item.name}')" title="Xóa món">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function populateCategoryDropdown() {
  const select = document.getElementById('foodCategorySelect');
  if (!select) return;

  const validCats = allCategories.filter(c => c.id !== 'all');
  select.innerHTML = validCats.map(c => `
    <option value="${c.id}">${c.name}</option>
  `).join('');
}

// Add / Edit Modal
document.getElementById('openAddFoodModalBtn').addEventListener('click', () => {
  currentEditingFoodId = null;
  document.getElementById('menuModalTitle').textContent = 'Thêm Món Ăn Mới';
  document.getElementById('menuItemForm').reset();
  document.getElementById('editFoodId').value = '';
  document.getElementById('foodAvailableInput').checked = true;
  document.getElementById('foodPopularInput').checked = false;
  document.getElementById('menuItemModal').classList.add('active');
});

function openEditFoodModal(id) {
  const item = allMenuItems.find(i => i.id === id);
  if (!item) return;

  currentEditingFoodId = id;
  document.getElementById('menuModalTitle').textContent = 'Chỉnh Sửa Món Ăn';
  document.getElementById('editFoodId').value = item.id;
  document.getElementById('foodNameInput').value = item.name;
  document.getElementById('foodCategorySelect').value = item.category;
  document.getElementById('foodPriceInput').value = item.price;
  document.getElementById('foodImageInput').value = item.image || '';
  document.getElementById('foodDescInput').value = item.description || '';
  document.getElementById('foodAvailableInput').checked = item.available !== false;
  document.getElementById('foodPopularInput').checked = !!item.isPopular;

  document.getElementById('menuItemModal').classList.add('active');
}

function closeMenuModal() {
  document.getElementById('menuItemModal').classList.remove('active');
  currentEditingFoodId = null;
}

// Submit Form Add/Edit
document.getElementById('menuItemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = document.getElementById('foodNameInput').value.trim();
  const category = document.getElementById('foodCategorySelect').value;
  const price = Number(document.getElementById('foodPriceInput').value);
  const image = document.getElementById('foodImageInput').value.trim();
  const description = document.getElementById('foodDescInput').value.trim();
  const available = document.getElementById('foodAvailableInput').checked;
  const isPopular = document.getElementById('foodPopularInput').checked;

  const payload = { name, category, price, image, description, available, isPopular };

  try {
    let res;
    if (currentEditingFoodId) {
      // Edit
      res = await fetch(`/api/menu/${currentEditingFoodId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } else {
      // Add
      res = await fetch('/api/menu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }

    const data = await res.json();
    if (res.ok && data.success) {
      showToast(currentEditingFoodId ? 'Đã cập nhật món ăn!' : 'Đã thêm món ăn mới!', 'success');
      closeMenuModal();
      loadMenuData();
    } else {
      showToast(data.error || 'Có lỗi xảy ra', 'danger');
    }
  } catch (err) {
    showToast('Lỗi kết nối khi lưu món ăn', 'danger');
  }
});

// Toggle Availability
async function toggleItemAvailability(id) {
  try {
    const res = await fetch(`/api/menu/${id}/toggle`, { method: 'PATCH' });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast('Đã đổi trạng thái món ăn', 'success');
      loadMenuData();
    }
  } catch (e) {
    showToast('Lỗi khi đổi trạng thái', 'danger');
  }
}

// Delete item
async function deleteFoodItem(id, name) {
  if (!confirm(`Bạn có chắc chắn muốn xóa món "${name}" khỏi thực đơn không?`)) return;

  try {
    const res = await fetch(`/api/menu/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok && data.success) {
      showToast(`Đã xóa món "${name}"`, 'success');
      loadMenuData();
    }
  } catch (e) {
    showToast('Lỗi khi xóa món ăn', 'danger');
  }
}

// ------------------------------------------------------------
// TAB 3: REVENUE, SHIFTS & PAYMENT HISTORY
// ------------------------------------------------------------
let paymentHistoryData = [];
let currentShiftData = null;
let currentShiftSummary = null;
let shiftsHistoryList = [];
let revenueFilterMode = 'day'; // 'day' | 'shift' | 'all'
let selectedRevenueDate = toLocalDateKey(new Date());
let selectedRevenueShiftId = 'current';
let currentBillViewing = null;
let currentShiftViewing = null;
let isSoldItemsCollapsed = false;

const DENOMINATIONS = [500000, 200000, 100000, 50000, 20000, 10000, 5000, 2000, 1000];

function formatMoneyWords(num) {
  num = Number(num || 0);
  if (num <= 0) return 'Bằng chữ: Không đồng';
  if (num === 500000) return 'Bằng chữ: Năm trăm nghìn đồng';
  if (num === 1000000) return 'Bằng chữ: Một triệu đồng';
  if (num === 1500000) return 'Bằng chữ: Một triệu năm trăm nghìn đồng';
  if (num === 2000000) return 'Bằng chữ: Hai triệu đồng';
  if (num === 3000000) return 'Bằng chữ: Ba triệu đồng';
  if (num === 5000000) return 'Bằng chữ: Năm triệu đồng';
  return `Bằng chữ: ${formatVND(num)}`;
}

async function loadRevenueHistory() {
  try {
    const res = await fetch('/api/history');
    const data = await res.json();

    paymentHistoryData = data.history || [];
    currentShiftData = data.currentShift || null;
    currentShiftSummary = data.currentShiftSummary || null;
    shiftsHistoryList = data.shiftsHistory || [];

    // Ensure date picker has a value
    const dateInput = document.getElementById('revenueDateInput');
    if (dateInput && !dateInput.value) {
      dateInput.value = selectedRevenueDate;
    }

    if (document.getElementById('statTodayRevenue')) {
      document.getElementById('statTodayRevenue').textContent = formatVND(data.todayRevenue);
    }

    renderShiftWidget();
    populateShiftFilterDropdown();
    applyRevenueFilters();
    renderRevenueLineChart();
  } catch (err) {
    console.error('Error loading history:', err);
  }
}

// 1. RENDER SHIFT BANNER WIDGET
function renderShiftWidget() {
  const container = document.getElementById('shiftControlCard');
  if (!container) return;

  if (currentShiftData && currentShiftData.status === 'open') {
    const startObj = new Date(currentShiftData.startTime);
    const startStr = `${startObj.toLocaleTimeString('vi-VN')} - ${startObj.toLocaleDateString('vi-VN')}`;

    // Calculate duration elapsed
    const elapsedMs = Math.max(0, Date.now() - startObj.getTime());
    const hours = Math.floor(elapsedMs / (1000 * 60 * 60));
    const mins = Math.floor((elapsedMs % (1000 * 60 * 60)) / (1000 * 60));
    const durationStr = `${hours > 0 ? hours + ' giờ ' : ''}${mins} phút`;

    const summary = currentShiftSummary || {
      totalRevenue: 0,
      cashRevenue: 0,
      transferRevenue: 0,
      totalBills: 0,
      expectedCashInDrawer: currentShiftData.initialCash || 0
    };

    container.innerHTML = `
      <div class="shift-banner-open">
        <div class="shift-open-header">
          <div style="display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <span class="shift-badge-active"><span class="pulse-dot"></span> CA ĐANG MỞ</span>
            <strong style="color: #0f172a; font-size: 1.05rem;">Mã Ca: #${currentShiftData.shiftId.replace('SHIFT_', '')}</strong>
            <span style="font-size: 0.85rem; color: #475569;">
              <i class="fa-solid fa-user-tie"></i> Thu ngân: <strong>${currentShiftData.cashierName}</strong>
            </span>
            <span style="font-size: 0.82rem; color: #64748b;">
              <i class="fa-regular fa-clock"></i> Bắt đầu: ${startStr} (Đã chạy: <strong>${durationStr}</strong>)
            </span>
          </div>

          <div style="display: flex; gap: 8px;">
            <button class="btn-danger" style="padding: 7px 16px; font-weight: 700;" onclick="openCloseShiftModal()">
              <i class="fa-solid fa-flag-checkered"></i> Chốt Ca Làm Việc
            </button>
          </div>
        </div>

        <div class="shift-live-grid">
          <div class="shift-live-item">
            <span>Tiền ban đầu trong két:</span>
            <strong>${formatVND(currentShiftData.initialCash)}</strong>
          </div>
          <div class="shift-live-item">
            <span>Doanh thu tạm tính ca:</span>
            <strong style="color: #ea580c;">${formatVND(summary.totalRevenue)}</strong>
          </div>
          <div class="shift-live-item">
            <span>Tiền mặt thu từ khách:</span>
            <strong style="color: #16a34a;">${formatVND(summary.cashRevenue)}</strong>
          </div>
          <div class="shift-live-item">
            <span>Thu chuyển khoản (VietQR):</span>
            <strong style="color: #2563eb;">${formatVND(summary.transferRevenue)}</strong>
          </div>
          <div class="shift-live-item">
            <span>Lý thuyết tiền mặt két:</span>
            <strong style="color: #0f172a;">${formatVND(summary.expectedCashInDrawer)}</strong>
          </div>
        </div>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="shift-banner-closed">
        <div style="display: flex; align-items: center; gap: 14px;">
          <div style="width: 44px; height: 44px; border-radius: 10px; background: #e2e8f0; display: flex; align-items: center; justify-content: center; font-size: 1.3rem; color: #64748b;">
            <i class="fa-solid fa-cash-register"></i>
          </div>
          <div>
            <h4 style="font-size: 1rem; font-weight: 800; color: #0f172a; margin-bottom: 2px;">
              Chưa Có Ca Làm Việc Nào Đang Mở
            </h4>
            <p style="font-size: 0.82rem; color: #64748b; margin: 0;">
              Hiện tại chưa có ca làm việc nào được mở. Bấm nút <strong>"Mở Ca Làm Việc Mới"</strong> ở góc trên bên phải để bắt đầu ca bán hàng.
            </p>
          </div>
        </div>
        <div>
          <span style="display: inline-flex; align-items: center; gap: 6px; background: #f1f5f9; color: #64748b; padding: 6px 14px; border-radius: 20px; font-weight: 700; font-size: 0.82rem; border: 1px solid #cbd5e1;">
            <i class="fa-solid fa-lock"></i> Két Đang Đóng
          </span>
        </div>
      </div>
    `;
  }
}

// 2. SHIFT FILTER DROPDOWN
function populateShiftFilterDropdown() {
  const select = document.getElementById('revenueShiftSelect');
  if (!select) return;

  let optionsHtml = '';
  let defaultVal = '';
  if (currentShiftData && currentShiftData.status === 'open') {
    const startStr = new Date(currentShiftData.startTime).toLocaleTimeString('vi-VN');
    optionsHtml += `<option value="current">🟢 Ca hiện tại (Bắt đầu lúc ${startStr}) - ${currentShiftData.cashierName}</option>`;
    defaultVal = 'current';
  }

  if (shiftsHistoryList && shiftsHistoryList.length > 0) {
    shiftsHistoryList.forEach((s, idx) => {
      const dateStr = new Date(s.startTime).toLocaleDateString('vi-VN');
      const timeStart = new Date(s.startTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const timeEnd = s.endTime ? new Date(s.endTime).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
      optionsHtml += `<option value="${s.shiftId}">Ca #${s.shiftId.replace('SHIFT_', '')} [${dateStr} (${timeStart} - ${timeEnd})] - ${s.cashierName}</option>`;
      if (!defaultVal && idx === 0) defaultVal = s.shiftId;
    });
  }

  if (!optionsHtml) {
    optionsHtml = '<option value="">Chưa có dữ liệu ca làm việc</option>';
  }

  select.innerHTML = optionsHtml;

  // Auto pick valid shift if current not available
  if (selectedRevenueShiftId === 'current' && (!currentShiftData || currentShiftData.status !== 'open') && defaultVal) {
    selectedRevenueShiftId = defaultVal;
  }
  if (selectedRevenueShiftId) {
    select.value = selectedRevenueShiftId;
  }
}

// 3. FILTER MODE SWITCHING
function setRevenueFilterMode(mode) {
  revenueFilterMode = mode;

  const btnDay = document.getElementById('btnFilterDay');
  const btnShift = document.getElementById('btnFilterShift');
  const btnAll = document.getElementById('btnFilterAll');

  if (btnDay) btnDay.classList.toggle('active', mode === 'day');
  if (btnShift) btnShift.classList.toggle('active', mode === 'shift');
  if (btnAll) btnAll.classList.toggle('active', mode === 'all');

  const dayControls = document.getElementById('dayFilterControls');
  const shiftControls = document.getElementById('shiftFilterControls');
  if (dayControls) dayControls.style.display = mode === 'day' ? 'flex' : 'none';
  if (shiftControls) shiftControls.style.display = mode === 'shift' ? 'flex' : 'none';

  if (mode === 'shift') {
    populateShiftFilterDropdown();
    const select = document.getElementById('revenueShiftSelect');
    if (select && select.value) {
      selectedRevenueShiftId = select.value;
    }
  }

  applyRevenueFilters();
}

function setQuickDate(type) {
  const now = new Date();
  const dateInput = document.getElementById('revenueDateInput');

  document.getElementById('pillToday').classList.toggle('active', type === 'today');
  document.getElementById('pillYesterday').classList.toggle('active', type === 'yesterday');
  document.getElementById('pill7Days').classList.toggle('active', type === 'last7days');

  if (type === 'today') {
    selectedRevenueDate = toLocalDateKey(now);
  } else if (type === 'yesterday') {
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    selectedRevenueDate = toLocalDateKey(yest);
  } else if (type === 'last7days') {
    selectedRevenueDate = 'last7days';
  }

  if (type !== 'last7days' && dateInput) {
    dateInput.value = selectedRevenueDate;
  }

  applyRevenueFilters();
}

function onRevenueDateChange() {
  const dateInput = document.getElementById('revenueDateInput');
  if (dateInput && dateInput.value) {
    selectedRevenueDate = dateInput.value;
    document.querySelectorAll('.quick-date-pills .btn-pill').forEach(btn => btn.classList.remove('active'));
    applyRevenueFilters();
  }
}

function onRevenueShiftChange() {
  const select = document.getElementById('revenueShiftSelect');
  if (select) {
    selectedRevenueShiftId = select.value;
    applyRevenueFilters();
  }
}

function toggleSoldItemsTable() {
  const wrap = document.getElementById('soldItemsTableWrap');
  const btn = document.getElementById('toggleSoldItemsBtn');
  if (!wrap || !btn) return;

  isSoldItemsCollapsed = !isSoldItemsCollapsed;
  wrap.style.display = isSoldItemsCollapsed ? 'none' : 'block';
  btn.innerHTML = isSoldItemsCollapsed 
    ? '<i class="fa-solid fa-chevron-down"></i> Mở rộng' 
    : '<i class="fa-solid fa-chevron-up"></i> Thu gọn';
}

// 4. APPLY REVENUE FILTERS & COMPUTE METRICS
function applyRevenueFilters() {
  let filteredBills = [];
  let statusText = '';

  if (revenueFilterMode === 'day') {
    if (selectedRevenueDate === 'last7days') {
      const now = Date.now();
      const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
      filteredBills = paymentHistoryData.filter(b => b.paidAt && new Date(b.paidAt).getTime() >= sevenDaysAgo);
      statusText = '7 ngày qua gần nhất';
    } else {
      filteredBills = paymentHistoryData.filter(b => b.paidAt && toLocalDateKey(b.paidAt) === selectedRevenueDate);
      const parts = selectedRevenueDate.split('-');
      const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : selectedRevenueDate;
      const todayStr = toLocalDateKey(new Date());
      statusText = (selectedRevenueDate === todayStr) ? `Hôm nay (${formattedDate})` : `Ngày ${formattedDate}`;
    }
  } else if (revenueFilterMode === 'shift') {
    if (selectedRevenueShiftId === 'current') {
      if (currentShiftData && currentShiftData.status === 'open') {
        const startTs = new Date(currentShiftData.startTime).getTime();
        filteredBills = paymentHistoryData.filter(b => b.shiftId === currentShiftData.shiftId || (b.paidAt && new Date(b.paidAt).getTime() >= startTs));
        statusText = `Ca đang mở #${currentShiftData.shiftId.replace('SHIFT_', '')} (${currentShiftData.cashierName})`;
      } else {
        filteredBills = [];
        statusText = 'Chưa có ca làm việc nào đang mở';
      }
    } else {
      const targetShift = shiftsHistoryList.find(s => s.shiftId === selectedRevenueShiftId);
      if (targetShift) {
        const startTs = new Date(targetShift.startTime).getTime();
        const endTs = targetShift.endTime ? new Date(targetShift.endTime).getTime() : Infinity;
        filteredBills = paymentHistoryData.filter(b => b.shiftId === targetShift.shiftId || (b.paidAt && new Date(b.paidAt).getTime() >= startTs && new Date(b.paidAt).getTime() <= endTs));
        statusText = `Ca #${targetShift.shiftId.replace('SHIFT_', '')} (${targetShift.cashierName})`;
      } else {
        filteredBills = [];
        statusText = 'Không tìm thấy ca làm việc';
      }
    }
  } else {
    filteredBills = [...paymentHistoryData];
    statusText = `Toàn bộ lịch sử (${filteredBills.length} hóa đơn)`;
  }

  // Update status label
  const statusEl = document.getElementById('filterStatusText');
  if (statusEl) statusEl.textContent = statusText;

  // Calculate metrics
  const totalRevenue = filteredBills.reduce((sum, b) => sum + (b.finalAmount || 0), 0);
  const cashBills = filteredBills.filter(b => b.paymentMethod === 'cash');
  const transferBills = filteredBills.filter(b => b.paymentMethod === 'transfer');
  const cashRevenue = cashBills.reduce((sum, b) => sum + (b.finalAmount || 0), 0);
  const transferRevenue = transferBills.reduce((sum, b) => sum + (b.finalAmount || 0), 0);
  const totalBills = filteredBills.length;
  const avgBill = totalBills > 0 ? Math.round(totalRevenue / totalBills) : 0;

  // Update KPI Cards
  document.getElementById('kpiTotalRevenue').textContent = formatVND(totalRevenue);
  document.getElementById('kpiTotalSubtitle').textContent = `${totalBills} hóa đơn hoàn tất`;
  document.getElementById('kpiCashRevenue').textContent = formatVND(cashRevenue);
  document.getElementById('kpiCashCount').textContent = `${cashBills.length} hóa đơn tiền mặt`;
  document.getElementById('kpiTransferRevenue').textContent = formatVND(transferRevenue);
  document.getElementById('kpiTransferCount').textContent = `${transferBills.length} hóa đơn chuyển khoản`;
  document.getElementById('kpiTotalBills').textContent = `${totalBills} đơn`;
  document.getElementById('kpiAvgBill').textContent = `TB: ${formatVND(avgBill)} / đơn`;

  // Aggregate items sold
  const itemMap = {};
  filteredBills.forEach(b => {
    (b.items || []).forEach(it => {
      if (!itemMap[it.name]) {
        itemMap[it.name] = {
          name: it.name,
          price: it.price || 0,
          quantity: 0,
          totalPrice: 0
        };
      }
      itemMap[it.name].quantity += (it.quantity || 1);
      itemMap[it.name].totalPrice += ((it.price || 0) * (it.quantity || 1));
    });
  });

  const soldItems = Object.values(itemMap).sort((a, b) => b.quantity - a.quantity);
  const totalDishRevenue = soldItems.reduce((sum, it) => sum + it.totalPrice, 0);

  renderSoldItemsTable(soldItems, totalDishRevenue);
  renderHistoryTable(filteredBills);
}

// 5. RENDER SOLD ITEMS TABLE
function renderSoldItemsTable(soldItems, totalDishRevenue) {
  const tbody = document.getElementById('soldItemsTableBody');
  const badge = document.getElementById('soldItemsCountBadge');
  if (!tbody) return;

  if (badge) badge.textContent = `${soldItems.length} món`;

  if (soldItems.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" style="text-align: center; padding: 24px; color: #94a3b8;">
          <i class="fa-solid fa-inbox" style="font-size: 1.5rem; display: block; margin-bottom: 6px;"></i>
          Chưa có món ăn nào được bán trong khoảng thời gian đã chọn
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = soldItems.map((item, index) => {
    const percent = totalDishRevenue > 0 ? ((item.totalPrice / totalDishRevenue) * 100).toFixed(1) : 0;
    return `
      <tr>
        <td style="text-align: center; font-weight: 700; color: #94a3b8;">${index + 1}</td>
        <td><strong style="color: #0f172a;">${item.name}</strong></td>
        <td style="color: #64748b;">${formatVND(item.price)}</td>
        <td>
          <span style="font-weight: 800; color: #ea580c; background: #fff7ed; padding: 3px 10px; border-radius: 6px; font-size: 0.9rem;">
            ${item.quantity} phần
          </span>
        </td>
        <td><strong style="color: #16a34a; font-size: 0.95rem;">${formatVND(item.totalPrice)}</strong></td>
        <td>
          <div style="display: flex; align-items: center; gap: 8px;">
            <div style="flex: 1; height: 6px; background: #f1f5f9; border-radius: 3px; overflow: hidden;">
              <div style="width: ${percent}%; height: 100%; background: #ea580c; border-radius: 3px;"></div>
            </div>
            <span style="font-size: 0.78rem; font-weight: 700; color: #64748b; width: 42px; text-align: right;">${percent}%</span>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

// 6. RENDER PAYMENT HISTORY TABLE
function renderHistoryTable(history) {
  const tbody = document.getElementById('historyTableBody');
  if (!tbody) return;

  if (history.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; padding: 32px; color: #94a3b8;">
          <i class="fa-regular fa-clipboard" style="font-size: 1.8rem; display: block; margin-bottom: 8px;"></i>
          Không tìm thấy hóa đơn thanh toán nào trong kỳ đã chọn
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = history.map(bill => {
    const isCash = bill.paymentMethod === 'cash';
    const itemsSummary = (bill.items || []).map(it => `${it.name} (x${it.quantity})`).join(', ');

    return `
      <tr>
        <td>
          <strong style="color: #0f172a; font-size: 0.85rem; font-family: monospace;">#${bill.paymentId.replace('BILL_', '')}</strong>
        </td>
        <td><strong style="color: #ea580c;">${bill.tableName}</strong></td>
        <td style="font-size: 0.82rem; color: #64748b; white-space: nowrap;">
          ${new Date(bill.paidAt).toLocaleTimeString('vi-VN')} - ${new Date(bill.paidAt).toLocaleDateString('vi-VN')}
        </td>
        <td style="max-width: 260px; font-size: 0.82rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${itemsSummary}">
          ${itemsSummary}
        </td>
        <td>
          <span style="font-size: 0.8rem; font-weight: 700; padding: 4px 10px; border-radius: 6px; ${isCash ? 'background: #f0fdf4; color: #16a34a; border: 1px solid #bbf7d0;' : 'background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe;'}">
            ${isCash ? '💵 Tiền mặt' : '💳 Chuyển khoản'}
          </span>
        </td>
        <td><strong style="color: #16a34a; font-size: 0.95rem;">${formatVND(bill.finalAmount)}</strong></td>
        <td style="text-align: right; white-space: nowrap;">
          <button class="btn-tbl-action" title="Xem chi tiết hóa đơn" onclick="viewBillDetail('${bill.paymentId}')">
            <i class="fa-solid fa-eye" style="color: #ea580c;"></i>
          </button>
          <button class="btn-tbl-action" title="In phiếu thanh toán" onclick="printBillDirect('${bill.paymentId}')">
            <i class="fa-solid fa-print" style="color: #475569;"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// 6.5 DAILY REVENUE LINE CHART (WEEKLY / MONTHLY)
let revenueChartMode = 'week'; // 'week' | 'month'
let chartWeekOffset = 0; // 0 = tuần hiện tại
let chartSelectedMonth = (() => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
})();

function toLocalDateKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCompactVND(amount) {
  const val = Number(amount || 0);
  if (val === 0) return '0';
  if (val >= 1000000) {
    const tr = val / 1000000;
    return (Number.isInteger(tr) ? tr : tr.toFixed(1).replace(/\.0$/, '')) + 'tr';
  }
  if (val >= 1000) {
    const k = val / 1000;
    return (Number.isInteger(k) ? k : k.toFixed(1).replace(/\.0$/, '')) + 'k';
  }
  return String(val);
}

function syncMonthPickerSelects() {
  if (!/^\d{4}-\d{2}$/.test(chartSelectedMonth)) {
    const now = new Date();
    chartSelectedMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  const [yStr, mStr] = chartSelectedMonth.split('-');
  const monthSelect = document.getElementById('chartMonthSelect');
  const yearSelect = document.getElementById('chartYearSelect');

  if (yearSelect) {
    const curYear = new Date().getFullYear();
    const minY = Math.min(curYear - 3, Number(yStr));
    const maxY = Math.max(curYear + 1, Number(yStr));
    if (yearSelect.options.length === 0 || !Array.from(yearSelect.options).some(o => o.value === yStr)) {
      let opts = '';
      for (let y = maxY; y >= minY; y--) {
        opts += `<option value="${y}">${y}</option>`;
      }
      yearSelect.innerHTML = opts;
    }
    yearSelect.value = yStr;
  }

  if (monthSelect) {
    monthSelect.value = mStr;
  }
}

function setRevenueChartMode(mode) {
  revenueChartMode = mode;
  const btnW = document.getElementById('btnChartWeek');
  const btnM = document.getElementById('btnChartMonth');
  const weekCtrl = document.getElementById('chartWeekControls');
  const monthCtrl = document.getElementById('chartMonthControls');

  if (btnW) btnW.classList.toggle('active', mode === 'week');
  if (btnM) btnM.classList.toggle('active', mode === 'month');
  if (weekCtrl) weekCtrl.style.display = mode === 'week' ? 'inline-flex' : 'none';
  if (monthCtrl) monthCtrl.style.display = mode === 'month' ? 'inline-flex' : 'none';

  syncMonthPickerSelects();
  renderRevenueLineChart();
}

function shiftChartWeek(delta) {
  chartWeekOffset += delta;
  renderRevenueLineChart();
}

function shiftChartMonth(delta) {
  const [yStr, mStr] = chartSelectedMonth.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  chartSelectedMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  syncMonthPickerSelects();
  renderRevenueLineChart();
}

function onChartMonthChange() {
  const monthSelect = document.getElementById('chartMonthSelect');
  const yearSelect = document.getElementById('chartYearSelect');
  if (monthSelect && yearSelect && monthSelect.value && yearSelect.value) {
    chartSelectedMonth = `${yearSelect.value}-${monthSelect.value}`;
    renderRevenueLineChart();
  }
}

function resetChartToCurrent() {
  if (revenueChartMode === 'week') {
    chartWeekOffset = 0;
  } else {
    const now = new Date();
    chartSelectedMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    syncMonthPickerSelects();
  }
  renderRevenueLineChart();
}

function buildChartDaysList() {
  const todayKey = toLocalDateKey(new Date());
  const weekdayShort = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const weekdayFull = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

  if (revenueChartMode === 'week') {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0 (CN) .. 6 (T7)
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday + chartWeekOffset * 7);

    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = toLocalDateKey(d);
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      days.push({
        key,
        axisLabel: `${weekdayShort[d.getDay()]} (${dd}/${mm})`,
        shortDate: `${dd}/${mm}`,
        fullDateLabel: `${weekdayFull[d.getDay()]}, ${dd}/${mm}/${yyyy}`,
        isToday: key === todayKey
      });
    }
    const rangeLabel = `Tuần từ ${days[0].shortDate} đến ${days[6].shortDate}/${monday.getFullYear()}${chartWeekOffset === 0 ? ' (Tuần này)' : ''}`;
    return { days, rangeLabel };
  }

  // Month mode
  syncMonthPickerSelects();
  const [yStr, mStr] = chartSelectedMonth.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

  const days = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIdx, day);
    const key = toLocalDateKey(d);
    const dd = String(day).padStart(2, '0');
    const mm = String(monthIdx + 1).padStart(2, '0');
    days.push({
      key,
      axisLabel: dd,
      shortDate: `${dd}/${mm}`,
      fullDateLabel: `${weekdayFull[d.getDay()]}, ${dd}/${mm}/${year}`,
      isToday: key === todayKey
    });
  }
  const rangeLabel = `Tháng ${String(monthIdx + 1).padStart(2, '0')}/${year} (${daysInMonth} ngày)`;
  return { days, rangeLabel };
}

function computeNiceMaxY(rawMax) {
  if (!rawMax || rawMax <= 0) return 1000000;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  const steps = [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 4.8, 6, 8, 10];
  const step = steps.find(s => normalized <= s) || 10;
  return Math.round(step * magnitude);
}

let currentChartPoints = [];

function renderRevenueLineChart() {
  const container = document.getElementById('revenueLineChartContainer');
  if (!container) return;

  const { days, rangeLabel } = buildChartDaysList();
  const rangeEl = document.getElementById('revenueChartRangeLabel');
  if (rangeEl) rangeEl.textContent = rangeLabel;

  // Aggregate daily revenue from paymentHistoryData (local calendar date)
  const dailyMap = {};
  (paymentHistoryData || []).forEach(bill => {
    if (!bill.paidAt) return;
    const key = toLocalDateKey(bill.paidAt);
    if (!key) return;
    if (!dailyMap[key]) dailyMap[key] = { revenue: 0, count: 0 };
    dailyMap[key].revenue += Number(bill.finalAmount || 0);
    dailyMap[key].count += 1;
  });

  const series = days.map(d => ({
    ...d,
    revenue: dailyMap[d.key] ? dailyMap[d.key].revenue : 0,
    count: dailyMap[d.key] ? dailyMap[d.key].count : 0
  }));

  // Summary metrics
  const totalPeriodRev = series.reduce((sum, s) => sum + s.revenue, 0);
  const avgPerDay = series.length > 0 ? Math.round(totalPeriodRev / series.length) : 0;
  let peakDay = series[0];
  series.forEach(s => {
    if (s.revenue > peakDay.revenue) peakDay = s;
  });

  const totalEl = document.getElementById('chartPeriodTotal');
  const avgEl = document.getElementById('chartPeriodAvg');
  const peakEl = document.getElementById('chartPeriodPeak');
  if (totalEl) totalEl.textContent = formatVND(totalPeriodRev);
  if (avgEl) avgEl.textContent = formatVND(avgPerDay);
  if (peakEl) {
    peakEl.textContent = peakDay && peakDay.revenue > 0
      ? `${peakDay.shortDate} (${formatVND(peakDay.revenue)})`
      : 'Chưa có doanh thu';
  }

  // SVG dimensions & padding
  const W = 880;
  const H = 280;
  const padL = 62;
  const padR = 26;
  const padT = 28;
  const padB = 40;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(...series.map(s => s.revenue), 0);
  const maxY = computeNiceMaxY(rawMax);
  const gridSteps = 4;

  // Compute point coordinates
  const n = series.length;
  const stepX = n > 1 ? plotW / (n - 1) : plotW;
  const points = series.map((item, idx) => {
    const x = n > 1 ? padL + idx * stepX : padL + plotW / 2;
    const y = padT + plotH - (item.revenue / maxY) * plotH;
    return { ...item, idx, x, y };
  });
  currentChartPoints = points;

  // Gridlines & Y labels
  let gridHtml = '';
  for (let i = 0; i <= gridSteps; i++) {
    const val = (maxY / gridSteps) * i;
    const y = padT + plotH - (val / maxY) * plotH;
    gridHtml += `
      <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="${i === 0 ? 'chart-axis-line' : 'chart-grid-line'}" />
      <text x="${padL - 10}" y="${y + 4}" class="chart-y-label">${formatCompactVND(val)}</text>
    `;
  }

  // Line & Area SVG paths
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const baseY = padT + plotH;
  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${baseY} L ${points[0].x.toFixed(1)} ${baseY} Z`
    : '';

  // X-axis labels, value tags, and dots
  let xLabelsHtml = '';
  let dotsHtml = '';
  let valLabelsHtml = '';
  let lastValTagX = -Infinity;

  points.forEach((p, idx) => {
    const showXLabel = revenueChartMode === 'week' || n <= 15 || idx === 0 || idx === n - 1 || (idx + 1) % 2 === 1 || p.isToday;
    if (showXLabel) {
      xLabelsHtml += `<text x="${p.x.toFixed(1)}" y="${H - 12}" class="chart-x-label ${p.isToday ? 'is-today' : ''}">${p.axisLabel}</text>`;
    }

    const canPlaceTag = p.revenue > 0 && (revenueChartMode === 'week' || (p.x - lastValTagX >= 42) || (peakDay && p.key === peakDay.key));
    if (canPlaceTag) {
      const labelY = Math.max(14, p.y - 11);
      valLabelsHtml += `<text x="${p.x.toFixed(1)}" y="${labelY.toFixed(1)}" class="chart-point-val-label">${formatCompactVND(p.revenue)}</text>`;
      lastValTagX = p.x;
    }

    const r = p.revenue > 0 ? 5 : 3;
    const dotClass = `chart-dot ${p.revenue > 0 ? 'has-revenue' : ''} ${p.isToday ? 'is-today' : ''}`;
    dotsHtml += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r}" class="${dotClass}" id="chartDot_${idx}" />`;
  });

  container.innerHTML = `
    <svg
      viewBox="0 0 ${W} ${H}"
      class="revenue-svg-chart"
      id="revenueSvgChart"
      onmousemove="handleRevenueChartPointer(event)"
      onclick="handleRevenueChartPointer(event)"
      ontouchstart="handleRevenueChartPointer(event)"
      ontouchmove="handleRevenueChartPointer(event)"
      onmouseleave="hideRevenueChartTooltip()"
    >
      <defs>
        <linearGradient id="revAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ea580c" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#ea580c" stop-opacity="0.01" />
        </linearGradient>
      </defs>

      ${gridHtml}

      <line x1="0" y1="${padT}" x2="0" y2="${baseY}" class="chart-hover-guide" id="chartHoverGuide" />

      ${areaPath ? `<path d="${areaPath}" fill="url(#revAreaGrad)" />` : ''}
      ${linePath ? `<path d="${linePath}" class="chart-line-path" />` : ''}

      ${xLabelsHtml}
      ${valLabelsHtml}
      ${dotsHtml}

      <!-- Transparent overlay covering the entire plot area so pointer/touch tracks seamlessly across every day -->
      <rect x="${padL - 14}" y="0" width="${plotW + 28}" height="${H}" fill="transparent" />
    </svg>
  `;

  hideRevenueChartTooltip();
}

function handleRevenueChartPointer(e) {
  const svg = document.getElementById('revenueSvgChart');
  if (!svg || !currentChartPoints || currentChartPoints.length === 0) return;

  let clientX = null;
  if (e.touches && e.touches.length > 0) {
    clientX = e.touches[0].clientX;
  } else if (e.changedTouches && e.changedTouches.length > 0) {
    clientX = e.changedTouches[0].clientX;
  } else if (typeof e.clientX === 'number') {
    clientX = e.clientX;
  }
  if (clientX === null) return;

  const svgRect = svg.getBoundingClientRect();
  if (!svgRect.width) return;

  const svgX = ((clientX - svgRect.left) / svgRect.width) * 880;
  if (svgX < 42) {
    hideRevenueChartTooltip();
    return;
  }

  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < currentChartPoints.length; i++) {
    const dist = Math.abs(currentChartPoints[i].x - svgX);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  showRevenueChartTooltip(bestIdx);
}

function showRevenueChartTooltip(idx) {
  const p = currentChartPoints[idx];
  const svg = document.getElementById('revenueSvgChart');
  const card = document.querySelector('.revenue-chart-card');
  const tooltip = document.getElementById('revenueChartTooltip');
  const guide = document.getElementById('chartHoverGuide');
  if (!p || !svg || !card || !tooltip) return;

  // Highlight active dot
  document.querySelectorAll('.chart-dot').forEach((dot, i) => {
    const pt = currentChartPoints[i];
    if (!pt) return;
    dot.setAttribute('r', i === idx ? '7' : (pt.revenue > 0 ? '5' : '3'));
  });

  if (guide) {
    guide.setAttribute('x1', p.x.toFixed(1));
    guide.setAttribute('x2', p.x.toFixed(1));
    guide.style.opacity = '1';
  }

  const svgRect = svg.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const scaleX = svgRect.width / 880;
  const scaleY = svgRect.height / 280;

  let leftPx = (svgRect.left - cardRect.left) + p.x * scaleX;
  const topPx = (svgRect.top - cardRect.top) + p.y * scaleY;

  // Clamp horizontally inside chart card so edge days never clip
  const minLeft = 95;
  const maxLeft = Math.max(minLeft, card.clientWidth - 95);
  leftPx = Math.max(minLeft, Math.min(maxLeft, leftPx));

  // Flip tooltip below the dot when near the top of the chart (prevents vertical clipping)
  const relativeSvgY = p.y * scaleY;
  tooltip.classList.toggle('tooltip-below', relativeSvgY < 85);

  tooltip.innerHTML = `
    <div class="chart-tooltip-date">${p.fullDateLabel}${p.isToday ? ' (Hôm nay)' : ''}</div>
    <div class="chart-tooltip-val">${formatVND(p.revenue)}</div>
    <div class="chart-tooltip-bills">${p.count} hóa đơn hoàn tất</div>
  `;
  tooltip.style.left = `${leftPx}px`;
  tooltip.style.top = `${topPx}px`;
  tooltip.style.display = 'block';
}

function hideRevenueChartTooltip() {
  const tooltip = document.getElementById('revenueChartTooltip');
  const guide = document.getElementById('chartHoverGuide');
  if (tooltip) tooltip.style.display = 'none';
  if (guide) guide.style.opacity = '0';

  document.querySelectorAll('.chart-dot').forEach((dot, i) => {
    const pt = currentChartPoints[i];
    if (pt) {
      dot.setAttribute('r', pt.revenue > 0 ? '5' : '3');
    }
  });
}

// Close chart tooltip when tapping outside the chart on POS touchscreens
document.addEventListener('click', (e) => {
  const wrapper = document.getElementById('revenueLineChartWrapper');
  if (wrapper && !wrapper.contains(e.target)) {
    hideRevenueChartTooltip();
  }
});

// 7. BILL DETAIL MODAL
function viewBillDetail(paymentId) {
  const bill = paymentHistoryData.find(b => b.paymentId === paymentId);
  if (!bill) {
    showToast('Không tìm thấy thông tin hóa đơn!', 'danger');
    return;
  }

  currentBillViewing = bill;

  // Header restaurant info
  if (currentSettings) {
    if (document.getElementById('receiptRestaurantName')) {
      document.getElementById('receiptRestaurantName').textContent = (currentSettings.restaurantName || 'NHÀ HÀNG KỸ THUẬT MẬT MÃ').toUpperCase();
    }
    if (document.getElementById('receiptAddress')) {
      document.getElementById('receiptAddress').textContent = currentSettings.address || '141 Chiến Thắng, Thanh Xuân, Hà Nội';
    }
    if (document.getElementById('receiptHotline')) {
      document.getElementById('receiptHotline').textContent = 'Hotline: ' + (currentSettings.hotline || '0865944975');
    }
  }

  document.getElementById('billModalTitle').textContent = `Chi Tiết Hóa Đơn #${bill.paymentId.replace('BILL_', '')}`;
  document.getElementById('billMetaId').textContent = `#${bill.paymentId.replace('BILL_', '')}`;
  document.getElementById('billMetaTable').textContent = bill.tableName || `Bàn ${bill.tableId}`;
  document.getElementById('billMetaTime').textContent = `${new Date(bill.paidAt).toLocaleTimeString('vi-VN')} - ${new Date(bill.paidAt).toLocaleDateString('vi-VN')}`;
  document.getElementById('billMetaCashier').textContent = bill.cashier || 'Quản Lý Thu Ngân';

  const isCash = bill.paymentMethod === 'cash';
  document.getElementById('billMetaMethodBadge').innerHTML = isCash 
    ? '<span style="color: #16a34a; font-weight: 700;">💵 Tiền mặt</span>' 
    : '<span style="color: #2563eb; font-weight: 700;">💳 Chuyển khoản VietQR</span>';

  // Items table
  const tbody = document.getElementById('billItemsTableBody');
  tbody.innerHTML = (bill.items || []).map((it, idx) => `
    <tr>
      <td style="text-align: center; color: #94a3b8;">${idx + 1}</td>
      <td>
        <strong style="color: #0f172a;">${it.name}</strong>
        ${it.note ? `<div style="font-size: 0.75rem; color: #64748b; font-style: italic;">* ${it.note}</div>` : ''}
      </td>
      <td style="text-align: right;">${formatVND(it.price)}</td>
      <td style="text-align: center; font-weight: 700;">${it.quantity}</td>
      <td style="text-align: right; font-weight: 700; color: #0f172a;">${formatVND(it.price * it.quantity)}</td>
    </tr>
  `).join('');

  // Financial calculations
  const original = bill.originalAmount || bill.finalAmount;
  const discount = bill.discount || 0;
  document.getElementById('billOriginalAmount').textContent = formatVND(original);

  const discountRow = document.getElementById('billDiscountRow');
  if (discount > 0) {
    discountRow.style.display = 'flex';
    document.getElementById('billDiscountAmount').textContent = `- ${formatVND(discount)}`;
  } else {
    discountRow.style.display = 'none';
  }

  document.getElementById('billFinalAmount').textContent = formatVND(bill.finalAmount);

  const cashRow = document.getElementById('billCashDetailsRow');
  if (isCash) {
    cashRow.style.display = 'flex';
    document.getElementById('billReceivedAmount').textContent = formatVND(bill.amountReceived || bill.finalAmount);
    document.getElementById('billChangeDue').textContent = formatVND(bill.changeDue || 0);
  } else {
    cashRow.style.display = 'none';
  }

  // Customer Note
  const noteBox = document.getElementById('billCustomerNoteBox');
  if (bill.customerNote || bill.notes) {
    noteBox.style.display = 'block';
    document.getElementById('billCustomerNoteText').textContent = [bill.customerNote, bill.notes].filter(Boolean).join(' | ');
  } else {
    noteBox.style.display = 'none';
  }

  document.getElementById('billDetailModal').classList.add('active');
}

function closeBillDetailModal() {
  document.getElementById('billDetailModal').classList.remove('active');
  currentBillViewing = null;
}

function printCurrentBill() {
  if (!currentBillViewing) return;
  printBillDirect(currentBillViewing.paymentId);
}

function printBillDirect(paymentId) {
  const bill = paymentHistoryData.find(b => b.paymentId === paymentId);
  if (!bill) return;

  const restName = (currentSettings && currentSettings.restaurantName) || 'NHÀ HÀNG KỸ THUẬT MẬT MÃ';
  const restAddr = (currentSettings && currentSettings.address) || '141 Chiến Thắng, Thanh Xuân, Hà Nội';
  const restPhone = (currentSettings && currentSettings.hotline) || '0865944975';

  const isCash = bill.paymentMethod === 'cash';
  const itemsRows = (bill.items || []).map((it, idx) => `
    <tr>
      <td style="text-align: center;">${idx + 1}</td>
      <td><strong>${it.name}</strong>${it.note ? `<br><small style="color: #666;">(${it.note})</small>` : ''}</td>
      <td style="text-align: right;">${formatVND(it.price)}</td>
      <td style="text-align: center;">${it.quantity}</td>
      <td style="text-align: right; font-weight: bold;">${formatVND(it.price * it.quantity)}</td>
    </tr>
  `).join('');

  const printWindow = window.open('', '_blank', 'width=650,height=750');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Hóa Đơn - ${bill.paymentId}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; color: #111; font-size: 13px; }
        .text-center { text-align: center; }
        .divider { border-top: 1px dashed #888; margin: 12px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; }
        th, td { padding: 6px; border-bottom: 1px dashed #ddd; font-size: 13px; }
        th { border-bottom: 1px solid #111; font-weight: bold; background: #f9f9f9; }
        .summary-row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 14px; }
        .total-row { font-size: 16px; font-weight: bold; border-top: 1px dashed #111; border-bottom: 1px dashed #111; padding: 8px 0; margin: 8px 0; }
        @media print {
          body { margin: 0; padding: 10px; }
        }
      </style>
    </head>
    <body>
      <div class="text-center">
        <h2 style="margin: 0; font-size: 18px; text-transform: uppercase;">${restName}</h2>
        <div style="font-size: 12px; margin-top: 4px;">${restAddr}</div>
        <div style="font-size: 12px;">Hotline: ${restPhone}</div>
        <div class="divider"></div>
        <h3 style="margin: 6px 0; font-size: 16px;">PHIẾU THANH TOÁN</h3>
      </div>

      <div style="margin: 10px 0; line-height: 1.6;">
        <div><strong>Hóa đơn:</strong> #${bill.paymentId.replace('BILL_', '')}</div>
        <div><strong>Bàn ăn:</strong> ${bill.tableName || 'Bàn ' + bill.tableId}</div>
        <div><strong>Thời gian:</strong> ${new Date(bill.paidAt).toLocaleTimeString('vi-VN')} - ${new Date(bill.paidAt).toLocaleDateString('vi-VN')}</div>
        <div><strong>Thu ngân:</strong> ${bill.cashier || 'Quản lý'}</div>
        <div><strong>Hình thức:</strong> ${isCash ? 'Tiền mặt' : 'Chuyển khoản (VietQR)'}</div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width: 30px;">#</th>
            <th>Tên món</th>
            <th style="text-align: right; width: 75px;">Đơn giá</th>
            <th style="text-align: center; width: 40px;">SL</th>
            <th style="text-align: right; width: 90px;">T.Tiền</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      <div style="margin-top: 15px;">
        <div class="summary-row">
          <span>Tiền món ăn:</span>
          <span>${formatVND(bill.originalAmount || bill.finalAmount)}</span>
        </div>
        ${(bill.discount > 0) ? `
          <div class="summary-row" style="color: #c00;">
            <span>Giảm giá:</span>
            <span>- ${formatVND(bill.discount)}</span>
          </div>
        ` : ''}
        <div class="summary-row total-row">
          <span>TỔNG THANH TOÁN:</span>
          <span>${formatVND(bill.finalAmount)}</span>
        </div>
        ${isCash ? `
          <div class="summary-row">
            <span>Tiền khách đưa:</span>
            <span>${formatVND(bill.amountReceived || bill.finalAmount)}</span>
          </div>
          <div class="summary-row">
            <span>Tiền thối lại:</span>
            <span>${formatVND(bill.changeDue || 0)}</span>
          </div>
        ` : ''}
      </div>

      <div class="divider"></div>
      <div class="text-center" style="font-style: italic; font-size: 12px; margin-top: 15px;">
        Cảm ơn quý khách và hẹn gặp lại!
      </div>

      <script>
        window.onload = function() {
          window.print();
          setTimeout(() => window.close(), 600);
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

// 8. OPEN SHIFT MODAL LOGIC
function openStartShiftModal() {
  document.getElementById('openShiftStartTimeDisplay').textContent = new Date().toLocaleString('vi-VN');
  document.getElementById('openShiftInitialCashInput').value = 1000000;
  onInitialCashInput(1000000);
  document.getElementById('openShiftNoteInput').value = '';
  document.getElementById('openShiftModal').classList.add('active');
}

function closeStartShiftModal() {
  document.getElementById('openShiftModal').classList.remove('active');
}

function setInitialCashPreset(amount) {
  document.getElementById('openShiftInitialCashInput').value = amount;
  document.querySelectorAll('.cash-preset-buttons .btn-preset').forEach(b => b.classList.remove('active'));
  onInitialCashInput(amount);
}

function onInitialCashInput(val) {
  const textEl = document.getElementById('initialCashTextWords');
  if (textEl) {
    textEl.textContent = formatMoneyWords(val);
  }
}

async function submitOpenShift(e) {
  e.preventDefault();
  const btn = document.getElementById('confirmOpenShiftBtn');
  btn.disabled = true;

  try {
    const cashierName = document.getElementById('openShiftCashierInput').value.trim();
    const initialCash = Number(document.getElementById('openShiftInitialCashInput').value || 0);
    const startNote = document.getElementById('openShiftNoteInput').value.trim();

    const res = await fetch('/api/shifts/open', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cashierName, initialCash, startNote })
    });

    const data = await res.json();
    if (data.success) {
      showToast('Đã mở ca làm việc thành công!', 'success');
      closeStartShiftModal();
      loadShiftTabData();
      loadRevenueHistory();
    } else {
      showToast(data.error || 'Lỗi khi mở ca', 'danger');
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
  }
}

// 9. CLOSE SHIFT MODAL LOGIC
async function openCloseShiftModal() {
  try {
    const res = await fetch('/api/shifts/current');
    const data = await res.json();

    if (!data.hasActiveShift || !data.currentShift) {
      showToast('Hiện không có ca làm việc nào đang mở!', 'warning');
      return;
    }

    currentShiftData = data.currentShift;
    currentShiftSummary = data.summary;

    const startObj = new Date(currentShiftData.startTime);
    const endObj = new Date();
    const timeRangeStr = `Từ ${startObj.toLocaleTimeString('vi-VN')} (${startObj.toLocaleDateString('vi-VN')}) đến ${endObj.toLocaleTimeString('vi-VN')} (${endObj.toLocaleDateString('vi-VN')})`;

    document.getElementById('csCashierName').textContent = currentShiftData.cashierName;
    document.getElementById('csTimeRange').textContent = timeRangeStr;

    const initialCash = Number(currentShiftData.initialCash || 0);
    const totalRev = currentShiftSummary.totalRevenue || 0;
    const transferRev = currentShiftSummary.transferRevenue || 0;
    const cashRev = currentShiftSummary.cashRevenue || 0;
    const expectedInDrawer = initialCash + cashRev;

    document.getElementById('csInitialCashDisplay').textContent = formatVND(initialCash);
    document.getElementById('csTotalRevDisplay').textContent = formatVND(totalRev);
    document.getElementById('csTransferRevDisplay').textContent = formatVND(transferRev);
    document.getElementById('csCashRevDisplay').textContent = formatVND(cashRev);
    document.getElementById('csExpectedCashDisplay').textContent = formatVND(expectedInDrawer);

    // Reset denominations counters
    resetDenomCounters();
    document.getElementById('closeShiftNoteInput').value = '';

    document.getElementById('closeShiftModal').classList.add('active');
  } catch (err) {
    showToast('Lỗi khi tải thông tin ca: ' + err.message, 'danger');
  }
}

function closeCloseShiftModal() {
  document.getElementById('closeShiftModal').classList.remove('active');
}

function resetDenomCounters() {
  DENOMINATIONS.forEach(denom => {
    const input = document.getElementById(`denom_${denom}`);
    const subtotalEl = document.getElementById(`subtotal_${denom}`);
    if (input) input.value = 0;
    if (subtotalEl) subtotalEl.textContent = '0 ₫';
  });

  const manualInput = document.getElementById('manualActualCashInput');
  if (manualInput) manualInput.value = '';

  calculateActualCashCount();
}

function calculateActualCashCount() {
  let totalCount = 0;
  DENOMINATIONS.forEach(denom => {
    const input = document.getElementById(`denom_${denom}`);
    const subtotalEl = document.getElementById(`subtotal_${denom}`);
    const qty = Math.max(0, parseInt(input ? input.value : 0, 10) || 0);
    const subtotal = qty * denom;
    totalCount += subtotal;
    if (subtotalEl) subtotalEl.textContent = formatVND(subtotal);
  });

  // Check if manual input was used
  const manualInput = document.getElementById('manualActualCashInput');
  if (manualInput && manualInput.value !== '' && Number(manualInput.value) > 0) {
    totalCount = Number(manualInput.value);
  }

  updateReconciliationDisplays(totalCount);
}

function onManualActualCashInput(val) {
  const num = Number(val || 0);
  if (num > 0) {
    // clear individual inputs
    DENOMINATIONS.forEach(denom => {
      const input = document.getElementById(`denom_${denom}`);
      const subtotalEl = document.getElementById(`subtotal_${denom}`);
      if (input) input.value = 0;
      if (subtotalEl) subtotalEl.textContent = '0 ₫';
    });
  }
  updateReconciliationDisplays(num);
}

function updateReconciliationDisplays(actualCashCount) {
  const initialCash = Number(currentShiftData ? currentShiftData.initialCash : 0);
  const cashRevenue = Number(currentShiftSummary ? currentShiftSummary.cashRevenue : 0);
  const expectedInDrawer = initialCash + cashRevenue;

  // Actual cash generated during shift = Actual count in drawer - initial cash
  const actualCashGenerated = actualCashCount - initialCash;
  // Difference = Actual count in drawer - Expected in drawer
  const diff = actualCashCount - expectedInDrawer;

  document.getElementById('csActualCashDisplay').textContent = formatVND(actualCashCount);
  document.getElementById('csActualGeneratedDisplay').textContent = formatVND(actualCashGenerated);

  const statusBox = document.getElementById('csDifferenceStatusBox');
  if (!statusBox) return;

  statusBox.className = 'recon-status-box';
  if (diff === 0) {
    statusBox.classList.add('recon-matched');
    statusBox.innerHTML = `
      <i class="fa-solid fa-circle-check" style="font-size: 1.4rem;"></i>
      <div>
        <div style="font-size: 1rem; font-weight: 800;">KÉT TIỀN KHỚP 100%</div>
        <div style="font-size: 0.8rem; font-weight: 500;">Tiền thực tế trong két bằng đúng tiền ban đầu + tiền mặt hóa đơn. Không có hao hụt (0 ₫).</div>
      </div>
    `;
  } else if (diff < 0) {
    statusBox.classList.add('recon-deficit');
    statusBox.innerHTML = `
      <i class="fa-solid fa-triangle-exclamation" style="font-size: 1.4rem;"></i>
      <div>
        <div style="font-size: 1rem; font-weight: 800;">KÉT TIỀN BỊ THIẾU / HAO HỤT: - ${formatVND(Math.abs(diff))}</div>
        <div style="font-size: 0.8rem; font-weight: 500;">Tiền thực tế kiểm đếm ít hơn so với hóa đơn bán ra. Vui lòng kiểm tra lại tiền thối hoặc ghi rõ lý do vào ô ghi chú.</div>
      </div>
    `;
  } else {
    statusBox.classList.add('recon-surplus');
    statusBox.innerHTML = `
      <i class="fa-solid fa-circle-exclamation" style="font-size: 1.4rem;"></i>
      <div>
        <div style="font-size: 1rem; font-weight: 800;">KÉT TIỀN BỊ THỪA: + ${formatVND(diff)}</div>
        <div style="font-size: 0.8rem; font-weight: 500;">Tiền thực tế nhiều hơn tiền hóa đơn ghi nhận.</div>
      </div>
    `;
  }
}

async function submitCloseShift(e) {
  e.preventDefault();
  const btn = document.getElementById('confirmCloseShiftBtn');
  btn.disabled = true;

  try {
    const cashDenominations = {};
    DENOMINATIONS.forEach(denom => {
      const input = document.getElementById(`denom_${denom}`);
      cashDenominations[denom] = Math.max(0, parseInt(input ? input.value : 0, 10) || 0);
    });

    const manualInput = document.getElementById('manualActualCashInput');
    let actualCashCount = 0;
    if (manualInput && manualInput.value !== '' && Number(manualInput.value) > 0) {
      actualCashCount = Number(manualInput.value);
    } else {
      DENOMINATIONS.forEach(denom => {
        actualCashCount += (cashDenominations[denom] * denom);
      });
    }

    const closeNote = document.getElementById('closeShiftNoteInput').value.trim();

    const res = await fetch('/api/shifts/close', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cashDenominations,
        actualCashCount,
        closeNote
      })
    });

    const data = await res.json();
    if (data.success) {
      showToast('Đã hoàn tất chốt ca làm việc thành công!', 'success');
      closeCloseShiftModal();
      loadShiftTabData();
      loadRevenueHistory();
    } else {
      showToast(data.error || 'Lỗi khi chốt ca', 'danger');
    }
  } catch (err) {
    showToast('Lỗi kết nối khi chốt ca: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
  }
}

function printShiftDraft() {
  if (!currentShiftData) return;
  const initialCash = Number(currentShiftData.initialCash || 0);
  const totalRev = Number(currentShiftSummary ? currentShiftSummary.totalRevenue : 0);
  const cashRev = Number(currentShiftSummary ? currentShiftSummary.cashRevenue : 0);
  const transferRev = Number(currentShiftSummary ? currentShiftSummary.transferRevenue : 0);
  const expectedInDrawer = initialCash + cashRev;

  let actualCount = 0;
  DENOMINATIONS.forEach(denom => {
    const input = document.getElementById(`denom_${denom}`);
    const qty = Math.max(0, parseInt(input ? input.value : 0, 10) || 0);
    actualCount += (qty * denom);
  });
  const manualInput = document.getElementById('manualActualCashInput');
  if (manualInput && manualInput.value !== '' && Number(manualInput.value) > 0) {
    actualCount = Number(manualInput.value);
  }
  const diff = actualCount - expectedInDrawer;

  const printWindow = window.open('', '_blank', 'width=650,height=750');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Phiếu Chốt Ca - #${currentShiftData.shiftId}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; font-size: 13px; color: #111; }
        .text-center { text-align: center; }
        .divider { border-top: 1px dashed #888; margin: 12px 0; }
        .row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
        .highlight { font-weight: bold; font-size: 15px; border-top: 1px dashed #222; border-bottom: 1px dashed #222; padding: 8px 0; margin: 6px 0; }
      </style>
    </head>
    <body>
      <div class="text-center">
        <h2 style="margin: 0; font-size: 18px;">PHIẾU BÁO CÁO CHỐT CA</h2>
        <div style="font-size: 12px; margin-top: 4px;">Mã ca: #${currentShiftData.shiftId.replace('SHIFT_', '')}</div>
        <div class="divider"></div>
      </div>

      <div style="line-height: 1.6;">
        <div class="row"><span>Thu ngân trực ca:</span><strong>${currentShiftData.cashierName}</strong></div>
        <div class="row"><span>Bắt đầu:</span><span>${new Date(currentShiftData.startTime).toLocaleString('vi-VN')}</span></div>
        <div class="row"><span>Kết thúc:</span><span>${new Date().toLocaleString('vi-VN')}</span></div>
      </div>

      <div class="divider"></div>
      <div style="line-height: 1.6;">
        <div class="row"><span>Tiền ban đầu trong két:</span><strong>${formatVND(initialCash)}</strong></div>
        <div class="row highlight"><span>TỔNG THU NHẬP CỦA CA:</span><span style="color: #ea580c;">${formatVND(totalRev)}</span></div>
        <div class="row"><span>Thu chuyển khoản (VietQR):</span><span>${formatVND(transferRev)}</span></div>
        <div class="row"><span>Tiền mặt thu từ hóa đơn:</span><span>${formatVND(cashRev)}</span></div>
        <div class="row"><span>Tiền mặt lý thuyết phải có:</span><strong>${formatVND(expectedInDrawer)}</strong></div>
        <div class="divider"></div>
        <div class="row" style="font-size: 15px; font-weight: bold;">
          <span>Tiền mặt thực tế kiểm đếm:</span>
          <span>${formatVND(actualCount)}</span>
        </div>
        <div class="row">
          <span>Tiền mặt phát sinh ca (Thực két - Đầu ca):</span>
          <strong>${formatVND(actualCount - initialCash)}</strong>
        </div>
        <div class="row" style="font-weight: bold; color: ${diff === 0 ? '#16a34a' : (diff < 0 ? '#dc2626' : '#d97706')};">
          <span>Chênh lệch / Hao hụt:</span>
          <span>${diff === 0 ? 'Khớp két 100% (0 ₫)' : (diff < 0 ? 'Thiếu: -' + formatVND(Math.abs(diff)) : 'Thừa: +' + formatVND(diff))}</span>
        </div>
      </div>

      <div class="divider"></div>
      <div style="display: flex; justify-content: space-between; margin-top: 30px; text-align: center;">
        <div>
          <strong>Người Nộp Ca</strong><br><br><br>
          <span>${currentShiftData.cashierName}</span>
        </div>
        <div>
          <strong>Người Nhận Bàn Giao</strong><br><br><br>
          <span>....................................</span>
        </div>
      </div>

      <script>
        window.onload = function() {
          window.print();
          setTimeout(() => window.close(), 600);
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

// 10. SHIFT HISTORY LIST & DETAILS
async function openShiftHistoryModal() {
  try {
    const res = await fetch('/api/shifts/history');
    const data = await res.json();
    const shifts = data.shifts || [];

    const tbody = document.getElementById('shiftHistoryTableBody');
    if (!tbody) return;

    if (shifts.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 30px; color: #94a3b8;">
            Chưa có ca làm việc nào được chốt trong lịch sử
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = shifts.map(s => {
        const startStr = `${new Date(s.startTime).toLocaleTimeString('vi-VN')} - ${new Date(s.startTime).toLocaleDateString('vi-VN')}`;
        const endStr = s.endTime ? `${new Date(s.endTime).toLocaleTimeString('vi-VN')} - ${new Date(s.endTime).toLocaleDateString('vi-VN')}` : '';
        const diff = s.cashDifference || 0;
        let diffBadge = '<span style="color: #16a34a; font-weight: 700;">Khớp (0 ₫)</span>';
        if (diff < 0) {
          diffBadge = `<span style="color: #dc2626; font-weight: 700;">Thiếu -${formatVND(Math.abs(diff))}</span>`;
        } else if (diff > 0) {
          diffBadge = `<span style="color: #d97706; font-weight: 700;">Thừa +${formatVND(diff)}</span>`;
        }

        return `
          <tr>
            <td><strong style="color: #0f172a; font-family: monospace;">#${s.shiftId.replace('SHIFT_', '')}</strong></td>
            <td><strong>${s.cashierName}</strong></td>
            <td style="font-size: 0.8rem; color: #64748b;">
              <div>Từ: ${startStr}</div>
              <div>Đến: ${endStr}</div>
            </td>
            <td>${formatVND(s.initialCash)}</td>
            <td><strong style="color: #ea580c;">${formatVND(s.totalRevenue)}</strong></td>
            <td><strong>${formatVND(s.actualCashCount)}</strong></td>
            <td>${diffBadge}</td>
            <td style="text-align: right;">
              <button class="btn-tbl-action" title="Xem chi tiết phiếu chốt ca" onclick="viewShiftDetails('${s.shiftId}')">
                <i class="fa-solid fa-eye" style="color: #ea580c;"></i>
              </button>
            </td>
          </tr>
        `;
      }).join('');
    }

    document.getElementById('shiftHistoryModal').classList.add('active');
  } catch (err) {
    showToast('Lỗi khi nạp lịch sử ca: ' + err.message, 'danger');
  }
}

function closeShiftHistoryModal() {
  document.getElementById('shiftHistoryModal').classList.remove('active');
}

async function viewShiftDetails(shiftId) {
  try {
    const res = await fetch(`/api/shifts/${shiftId}`);
    const data = await res.json();
    if (!data.success || !data.shift) {
      showToast('Không tìm thấy thông tin ca làm việc!', 'danger');
      return;
    }

    const s = data.shift;
    const summary = data.summary || {};
    currentShiftViewing = s;

    document.getElementById('shiftDetailModalTitle').textContent = `Chi Tiết Ca Làm Việc #${s.shiftId.replace('SHIFT_', '')}`;

    const diff = s.cashDifference || 0;
    let diffText = 'Khớp chuẩn xác 100% (0 ₫)';
    let diffColor = '#16a34a';
    if (diff < 0) {
      diffText = `Bị THIẾU / HAO HỤT: - ${formatVND(Math.abs(diff))}`;
      diffColor = '#dc2626';
    } else if (diff > 0) {
      diffText = `Bị THỪA: + ${formatVND(diff)}`;
      diffColor = '#d97706';
    }

    const soldRows = (s.soldItems || summary.soldItems || []).map((it, idx) => `
      <tr>
        <td style="text-align: center; color: #94a3b8;">${idx + 1}</td>
        <td><strong>${it.name}</strong></td>
        <td style="text-align: right;">${formatVND(it.price)}</td>
        <td style="text-align: center; font-weight: 700; color: #ea580c;">${it.count || it.quantity}</td>
        <td style="text-align: right; font-weight: 700; color: #16a34a;">${formatVND(it.revenue || (it.price * (it.count || it.quantity)))}</td>
      </tr>
    `).join('');

    const area = document.getElementById('shiftDetailPrintArea');
    area.innerHTML = `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px;">
        <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 0.88rem;">
          <div><strong>Mã Ca:</strong> #${s.shiftId.replace('SHIFT_', '')}</div>
          <div><strong>Thu ngân phụ trách:</strong> ${s.cashierName}</div>
          <div><strong>Bắt đầu:</strong> ${new Date(s.startTime).toLocaleString('vi-VN')}</div>
          <div><strong>Kết thúc:</strong> ${s.endTime ? new Date(s.endTime).toLocaleString('vi-VN') : 'Đang mở'}</div>
        </div>
      </div>

      <div class="cs-metrics-grid" style="margin-bottom: 16px;">
        <div class="cs-metric-card">
          <span class="cs-label">Tiền ban đầu trong két:</span>
          <strong class="cs-val">${formatVND(s.initialCash)}</strong>
        </div>
        <div class="cs-metric-card highlight-metric">
          <span class="cs-label">Tổng thu nhập của ca:</span>
          <strong class="cs-val text-orange">${formatVND(s.totalRevenue)}</strong>
        </div>
        <div class="cs-metric-card">
          <span class="cs-label">Thu chuyển khoản (VietQR):</span>
          <strong class="cs-val text-blue">${formatVND(s.transferRevenue)}</strong>
        </div>
        <div class="cs-metric-card">
          <span class="cs-label">Tiền mặt từ hóa đơn:</span>
          <strong class="cs-val text-green">${formatVND(s.cashRevenue)}</strong>
        </div>
      </div>

      <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px; font-size: 0.9rem; line-height: 1.8;">
        <div style="display: flex; justify-content: space-between;">
          <span>Tiền mặt lý thuyết phải có (Tiền đầu ca + Hóa đơn tiền mặt):</span>
          <strong>${formatVND(s.expectedCashInDrawer)}</strong>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Tiền mặt thực tế kiểm đếm trong két:</span>
          <strong style="color: #0f172a; font-size: 1rem;">${formatVND(s.actualCashCount)}</strong>
        </div>
        <div style="display: flex; justify-content: space-between;">
          <span>Tiền mặt thực tế phát sinh của ca (Thực két - Đầu ca):</span>
          <strong style="color: #ea580c;">${formatVND(s.actualCashGenerated)}</strong>
        </div>
        <div style="display: flex; justify-content: space-between; border-top: 1px dashed #cbd5e1; padding-top: 6px; margin-top: 6px; font-weight: 800; color: ${diffColor};">
          <span>Kết quả đối soát / Hao hụt:</span>
          <span>${diffText}</span>
        </div>
      </div>

      ${s.closeNote ? `
        <div style="background: #fffbeb; border: 1px solid #fef3c7; border-radius: 6px; padding: 10px 14px; font-size: 0.85rem; margin-bottom: 16px; color: #92400e;">
          <strong>Ghi chú bàn giao ca:</strong> ${s.closeNote}
        </div>
      ` : ''}

      <div style="margin-top: 10px;">
        <h4 style="font-size: 0.95rem; font-weight: 800; color: #0f172a; margin-bottom: 8px;">
          <i class="fa-solid fa-utensils" style="color: #ea580c;"></i> Danh Sách Món Bán Trong Ca
        </h4>
        <table class="receipt-items-table" style="background: #fff; border: 1px solid #e2e8f0; border-radius: 6px;">
          <thead>
            <tr>
              <th style="width: 35px; text-align: center;">#</th>
              <th>Tên món</th>
              <th style="text-align: right; width: 85px;">Đơn giá</th>
              <th style="text-align: center; width: 50px;">SL</th>
              <th style="text-align: right; width: 105px;">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            ${soldRows || '<tr><td colspan="5" style="text-align:center; padding: 16px; color: #94a3b8;">Không có món nào</td></tr>'}
          </tbody>
        </table>
      </div>
    `;

    document.getElementById('shiftDetailModal').classList.add('active');
  } catch (err) {
    showToast('Lỗi khi xem chi tiết ca: ' + err.message, 'danger');
  }
}

function closeShiftDetailModal() {
  document.getElementById('shiftDetailModal').classList.remove('active');
  currentShiftViewing = null;
}

function printShiftDetailReport() {
  if (!currentShiftViewing) return;
  const s = currentShiftViewing;
  const diff = s.cashDifference || 0;

  const soldRows = (s.soldItems || []).map((it, idx) => `
    <tr>
      <td style="text-align: center;">${idx + 1}</td>
      <td><strong>${it.name}</strong></td>
      <td style="text-align: right;">${formatVND(it.price)}</td>
      <td style="text-align: center;">${it.count || it.quantity}</td>
      <td style="text-align: right; font-weight: bold;">${formatVND(it.revenue || (it.price * (it.count || it.quantity)))}</td>
    </tr>
  `).join('');

  const printWindow = window.open('', '_blank', 'width=650,height=800');
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Phiếu Chốt Ca - #${s.shiftId}</title>
      <style>
        body { font-family: 'Segoe UI', Arial, sans-serif; margin: 20px; font-size: 13px; color: #111; }
        .text-center { text-align: center; }
        .divider { border-top: 1px dashed #888; margin: 12px 0; }
        .row { display: flex; justify-content: space-between; padding: 4px 0; font-size: 13px; }
        .highlight { font-weight: bold; font-size: 15px; border-top: 1px dashed #222; border-bottom: 1px dashed #222; padding: 8px 0; margin: 6px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 12px; }
        th, td { padding: 6px; border-bottom: 1px dashed #ddd; }
        th { border-bottom: 1px solid #111; background: #f9f9f9; }
      </style>
    </head>
    <body>
      <div class="text-center">
        <h2 style="margin: 0; font-size: 18px;">BÁO CÁO CHỐT CA LÀM VIỆC</h2>
        <div style="font-size: 12px; margin-top: 4px;">Mã ca: #${s.shiftId.replace('SHIFT_', '')}</div>
        <div class="divider"></div>
      </div>

      <div style="line-height: 1.6;">
        <div class="row"><span>Thu ngân:</span><strong>${s.cashierName}</strong></div>
        <div class="row"><span>Bắt đầu:</span><span>${new Date(s.startTime).toLocaleString('vi-VN')}</span></div>
        <div class="row"><span>Kết thúc:</span><span>${s.endTime ? new Date(s.endTime).toLocaleString('vi-VN') : 'Đang mở'}</span></div>
      </div>

      <div class="divider"></div>
      <div>
        <div class="row"><span>Tiền ban đầu trong két:</span><strong>${formatVND(s.initialCash)}</strong></div>
        <div class="row highlight"><span>TỔNG THU NHẬP CỦA CA:</span><span style="color: #ea580c;">${formatVND(s.totalRevenue)}</span></div>
        <div class="row"><span>Thu chuyển khoản (VietQR):</span><span>${formatVND(s.transferRevenue)}</span></div>
        <div class="row"><span>Tiền mặt thu từ khách:</span><span>${formatVND(s.cashRevenue)}</span></div>
        <div class="row"><span>Tiền mặt lý thuyết phải có:</span><strong>${formatVND(s.expectedCashInDrawer)}</strong></div>
        <div class="divider"></div>
        <div class="row" style="font-size: 15px; font-weight: bold;">
          <span>Tiền mặt thực tế kiểm đếm:</span>
          <span>${formatVND(s.actualCashCount)}</span>
        </div>
        <div class="row">
          <span>Tiền mặt phát sinh ca (Thực két - Đầu ca):</span>
          <strong>${formatVND(s.actualCashGenerated)}</strong>
        </div>
        <div class="row" style="font-weight: bold; color: ${diff === 0 ? '#16a34a' : (diff < 0 ? '#dc2626' : '#d97706')};">
          <span>Kết quả đối soát / Hao hụt:</span>
          <span>${diff === 0 ? 'Khớp két 100% (0 ₫)' : (diff < 0 ? 'Thiếu: -' + formatVND(Math.abs(diff)) : 'Thừa: +' + formatVND(diff))}</span>
        </div>
      </div>

      ${s.closeNote ? `
        <div style="margin: 12px 0; padding: 6px; background: #f5f5f5; font-size: 12px;">
          <strong>Ghi chú bàn giao:</strong> ${s.closeNote}
        </div>
      ` : ''}

      <div class="divider"></div>
      <h4 style="margin: 8px 0;">Món Bán Trong Ca</h4>
      <table>
        <thead>
          <tr>
            <th style="width: 30px;">#</th>
            <th>Tên món</th>
            <th style="text-align: right;">Đơn giá</th>
            <th style="text-align: center; width: 40px;">SL</th>
            <th style="text-align: right;">Thành tiền</th>
          </tr>
        </thead>
        <tbody>
          ${soldRows}
        </tbody>
      </table>

      <div style="display: flex; justify-content: space-between; margin-top: 30px; text-align: center;">
        <div>
          <strong>Người Nộp Ca</strong><br><br><br>
          <span>${s.cashierName}</span>
        </div>
        <div>
          <strong>Người Bàn Giao</strong><br><br><br>
          <span>....................................</span>
        </div>
      </div>

      <script>
        window.onload = function() {
          window.print();
          setTimeout(() => window.close(), 600);
        };
      </script>
    </body>
    </html>
  `);
  printWindow.document.close();
}

// ------------------------------------------------------------
// TAB 4: QR CODE GENERATOR FOR TABLES
// ------------------------------------------------------------
function populateQrTableSelect() {
  const select = document.getElementById('qrTableSelect');
  if (!select) return;

  select.innerHTML = Array.from({ length: 30 }, (_, i) => {
    const num = String(i + 1).padStart(2, '0');
    return `<option value="${num}">Bàn ${num}</option>`;
  }).join('');

  generateQrForSelectedTable();
}

async function generateQrForSelectedTable() {
  const tableVal = document.getElementById('qrTableSelect').value || '01';
  try {
    const res = await fetch(`/api/qr/${tableVal}`);
    const data = await res.json();

    document.getElementById('qrImageElement').src = data.qrDataUrl;
    document.getElementById('qrTableLabel').textContent = `BÀN ${tableVal}`;
    document.getElementById('qrUrlDisplay').textContent = data.url;

    // Update test link
    const testBtn = document.getElementById('testTableUrlBtn');
    testBtn.href = data.url;
  } catch (err) {
    console.error('Error generating QR:', err);
  }
}

function printCurrentQr() {
  const printArea = document.getElementById('qrPrintArea');
  const win = window.open('', '_blank');
  win.document.write(`
    <html>
      <head>
        <title>In Mã QR Bàn</title>
        <style>
          body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
          .print-card { border: 2px solid #000; border-radius: 16px; padding: 24px; text-align: center; width: 300px; }
          h2 { margin: 10px 0; color: #ea580c; }
          img { width: 220px; height: 220px; }
        </style>
      </head>
      <body>
        <div class="print-card">
          ${printArea.innerHTML}
        </div>
        <script>
          window.onload = function() { window.print(); window.close(); }
        </script>
      </body>
    </html>
  `);
  win.document.close();
}

// Toast helper
function showToast(message, type = 'default') {
  const container = document.getElementById('adminToastContainer');
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let icon = 'fa-circle-info';
  if (type === 'success') icon = 'fa-circle-check';
  if (type === 'warning') icon = 'fa-triangle-exclamation';
  if (type === 'danger') icon = 'fa-circle-xmark';

  toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${message}</span>`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ------------------------------------------------------------
// TAB 5: SYSTEM SETTINGS & AI CONFIG
// ------------------------------------------------------------
async function loadAdminSettings() {
  try {
    const settings = await fetchSettings();

    if (settings) {
      if (document.getElementById('settingGeminiKey')) {
        document.getElementById('settingGeminiKey').value = settings.geminiApiKey || '';
      }
      if (document.getElementById('settingRestaurantName')) {
        document.getElementById('settingRestaurantName').value = settings.restaurantName || '';
      }
      if (document.getElementById('settingHotline')) {
        document.getElementById('settingHotline').value = settings.hotline || '';
      }
      if (document.getElementById('settingAddress')) {
        document.getElementById('settingAddress').value = settings.address || '';
      }
      if (settings.bankInfo) {
        if (document.getElementById('settingBankName')) document.getElementById('settingBankName').value = settings.bankInfo.bankName || '';
        if (document.getElementById('settingBankAcc')) document.getElementById('settingBankAcc').value = settings.bankInfo.accountNumber || '';
        if (document.getElementById('settingBankHolder')) document.getElementById('settingBankHolder').value = settings.bankInfo.accountHolder || '';
      }
    }
  } catch (err) {
    console.error('Error loading settings:', err);
  }
}

async function saveAdminSettings() {
  try {
    const geminiApiKey = document.getElementById('settingGeminiKey').value.trim();
    const restaurantName = document.getElementById('settingRestaurantName').value.trim();
    const hotline = document.getElementById('settingHotline').value.trim();
    const address = document.getElementById('settingAddress').value.trim();
    const bankName = document.getElementById('settingBankName').value.trim();
    const accountNumber = document.getElementById('settingBankAcc').value.trim();
    const accountHolder = document.getElementById('settingBankHolder').value.trim();

    const res = await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        geminiApiKey,
        restaurantName,
        hotline,
        address,
        bankInfo: {
          bankName,
          accountNumber,
          accountHolder
        }
      })
    });

    const data = await res.json();
    if (data.success) {
      if (data.settings) {
        currentSettings = data.settings;
      } else {
        await fetchSettings();
      }
      showToast('Đã lưu cấu hình cài đặt & AI thành công!', 'success');
    } else {
      showToast('Lỗi khi lưu cấu hình', 'danger');
    }
  } catch (err) {
    showToast('Lỗi kết nối khi lưu: ' + err.message, 'danger');
  }
}

// ------------------------------------------------------------
// TAB: SHIFT MANAGEMENT & CASH DRAWER (PHẦN RIÊNG BIỆT)
// ------------------------------------------------------------
async function loadShiftTabData() {
  try {
    const res = await fetch('/api/history');
    const data = await res.json();

    currentShiftData = data.currentShift || null;
    currentShiftSummary = data.currentShiftSummary || null;
    shiftsHistoryList = data.shiftsHistory || [];

    // Update Nav Badge
    const badge = document.getElementById('shiftNavBadge');
    if (badge) {
      if (currentShiftData && currentShiftData.status === 'open') {
        badge.style.display = 'inline-block';
      } else {
        badge.style.display = 'none';
      }
    }

    // Update Top Action button on Tab Shifts
    const topBtn = document.getElementById('tabShiftTopActionBtn');
    if (topBtn) {
      if (currentShiftData && currentShiftData.status === 'open') {
        topBtn.className = 'btn-danger';
        topBtn.innerHTML = '<i class="fa-solid fa-flag-checkered"></i> Chốt Ca Làm Việc';
      } else {
        topBtn.className = 'btn-success';
        topBtn.innerHTML = '<i class="fa-solid fa-door-open"></i> Mở Ca Làm Việc Mới';
      }
    }

    renderShiftWidget();
    renderTabShiftsHistoryTable();
  } catch (err) {
    console.error('Error loading shift tab data:', err);
  }
}

function onShiftTopActionClick() {
  if (currentShiftData && currentShiftData.status === 'open') {
    openCloseShiftModal();
  } else {
    openStartShiftModal();
  }
}

function renderTabShiftsHistoryTable() {
  const tbody = document.getElementById('tabShiftsHistoryTableBody');
  if (!tbody) return;

  if (!shiftsHistoryList || shiftsHistoryList.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; padding: 32px; color: #94a3b8;">
          <i class="fa-solid fa-inbox" style="font-size: 1.8rem; display: block; margin-bottom: 8px;"></i>
          Chưa có ca làm việc nào được chốt trong lịch sử
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = shiftsHistoryList.map(s => {
    const startStr = `${new Date(s.startTime).toLocaleTimeString('vi-VN')} - ${new Date(s.startTime).toLocaleDateString('vi-VN')}`;
    const endStr = s.endTime ? `${new Date(s.endTime).toLocaleTimeString('vi-VN')} - ${new Date(s.endTime).toLocaleDateString('vi-VN')}` : '';
    const diff = s.cashDifference || 0;
    let diffBadge = '<span style="color: #16a34a; font-weight: 700; background: #f0fdf4; padding: 3px 8px; border-radius: 4px; border: 1px solid #bbf7d0;">Khớp (0 ₫)</span>';
    if (diff < 0) {
      diffBadge = `<span style="color: #dc2626; font-weight: 700; background: #fef2f2; padding: 3px 8px; border-radius: 4px; border: 1px solid #fca5a5;">Thiếu -${formatVND(Math.abs(diff))}</span>`;
    } else if (diff > 0) {
      diffBadge = `<span style="color: #d97706; font-weight: 700; background: #fffbeb; padding: 3px 8px; border-radius: 4px; border: 1px solid #fde68a;">Thừa +${formatVND(diff)}</span>`;
    }

    return `
      <tr>
        <td><strong style="color: #0f172a; font-family: monospace;">#${s.shiftId.replace('SHIFT_', '')}</strong></td>
        <td><strong>${s.cashierName}</strong></td>
        <td style="font-size: 0.8rem; color: #64748b;">
          <div>Từ: ${startStr}</div>
          <div>Đến: ${endStr}</div>
        </td>
        <td>${formatVND(s.initialCash)}</td>
        <td><strong style="color: #ea580c;">${formatVND(s.totalRevenue)}</strong></td>
        <td><strong>${formatVND(s.actualCashCount)}</strong></td>
        <td>${diffBadge}</td>
        <td style="text-align: right; white-space: nowrap;">
          <button class="btn-tbl-action" title="Xem chi tiết phiếu chốt ca" onclick="viewShiftDetails('${s.shiftId}')">
            <i class="fa-solid fa-eye" style="color: #ea580c;"></i>
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

// ------------------------------------------------------------
// TAB: MULTI-ADMIN ACCOUNTS & STORE MANAGEMENT
// ------------------------------------------------------------
let allAdminAccounts = [];
let editingAccountUsername = null;

async function loadAdminAccounts() {
  try {
    const res = await fetch('/api/admin/accounts');
    const data = await res.json();
    allAdminAccounts = data.accounts || [];

    const tbody = document.getElementById('adminAccountsTableBody');
    if (!tbody) return;

    if (allAdminAccounts.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 30px; color: #94a3b8;">
            Chưa có tài khoản admin nào
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = allAdminAccounts.map((acc, idx) => {
      const isMaster = acc.username.toLowerCase() === 'admin';
      const roleLabel = acc.role === 'super_admin' ? 'Quản Trị Trưởng' : (acc.role === 'cashier' ? 'Thu Ngân' : 'Admin Cửa Hàng');
      const roleBadge = acc.role === 'super_admin' 
        ? 'background: #fdf2f8; color: #db2777; border: 1px solid #fbcfe8;' 
        : 'background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe;';
      const createdStr = acc.createdAt ? new Date(acc.createdAt).toLocaleDateString('vi-VN') : 'Mặc định';

      return `
        <tr>
          <td style="color: #94a3b8; font-weight: 700; text-align: center;">${idx + 1}</td>
          <td>
            <strong style="color: #0f172a; font-family: monospace; font-size: 0.95rem;">${acc.username}</strong>
            ${isMaster ? '<span style="font-size: 0.72rem; color: #dc2626; font-weight: 700; margin-left: 6px;">(Mặc định)</span>' : ''}
          </td>
          <td><strong>${acc.fullName}</strong></td>
          <td>
            <span style="display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: #ea580c;">
              <i class="fa-solid fa-store"></i> ${acc.storeName || 'Cơ sở chính'}
            </span>
          </td>
          <td>
            <span style="font-size: 0.78rem; font-weight: 700; padding: 3px 8px; border-radius: 4px; ${roleBadge}">
              ${roleLabel}
            </span>
          </td>
          <td style="font-size: 0.82rem; color: #64748b;">${createdStr}</td>
          <td style="text-align: right; white-space: nowrap;">
            <button class="btn-tbl-action" title="Sửa thông tin / Đổi mật khẩu" onclick="openEditAccountModal('${acc.username}')">
              <i class="fa-solid fa-pen" style="color: #2563eb;"></i>
            </button>
            ${!isMaster ? `
              <button class="btn-tbl-action" title="Xóa tài khoản" onclick="deleteAccount('${acc.username}')">
                <i class="fa-solid fa-trash" style="color: #dc2626;"></i>
              </button>
            ` : ''}
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    showToast('Lỗi khi nạp danh sách tài khoản: ' + err.message, 'danger');
  }
}

function openAddAccountModal() {
  editingAccountUsername = null;
  document.getElementById('accountFormMode').value = 'add';
  document.getElementById('accountModalTitle').textContent = 'Thêm Tài Khoản Admin Cửa Hàng';

  const userIn = document.getElementById('accUsernameInput');
  userIn.value = '';
  userIn.disabled = false;

  const passIn = document.getElementById('accPasswordInput');
  passIn.value = '';
  passIn.required = true;
  document.getElementById('accPasswordHint').style.display = 'none';

  document.getElementById('accFullNameInput').value = '';
  document.getElementById('accStoreNameInput').value = '';
  document.getElementById('accRoleSelect').value = 'admin';

  document.getElementById('accountModal').classList.add('active');
}

function openEditAccountModal(username) {
  const acc = allAdminAccounts.find(a => a.username === username);
  if (!acc) return;

  editingAccountUsername = username;
  document.getElementById('accountFormMode').value = 'edit';
  document.getElementById('accountModalTitle').textContent = `Chỉnh Sửa Tài Khoản "${username}"`;

  const userIn = document.getElementById('accUsernameInput');
  userIn.value = acc.username;
  userIn.disabled = true;

  const passIn = document.getElementById('accPasswordInput');
  passIn.value = '';
  passIn.required = false;
  document.getElementById('accPasswordHint').style.display = 'block';

  document.getElementById('accFullNameInput').value = acc.fullName || '';
  document.getElementById('accStoreNameInput').value = acc.storeName || '';
  document.getElementById('accRoleSelect').value = acc.role || 'admin';

  document.getElementById('accountModal').classList.add('active');
}

function closeAccountModal() {
  document.getElementById('accountModal').classList.remove('active');
  editingAccountUsername = null;
}

async function submitAccountForm(e) {
  e.preventDefault();
  const mode = document.getElementById('accountFormMode').value;
  const username = document.getElementById('accUsernameInput').value.trim();
  const password = document.getElementById('accPasswordInput').value.trim();
  const fullName = document.getElementById('accFullNameInput').value.trim();
  const storeName = document.getElementById('accStoreNameInput').value.trim();
  const role = document.getElementById('accRoleSelect').value;

  const btn = document.getElementById('saveAccountBtn');
  btn.disabled = true;

  try {
    if (mode === 'add') {
      const res = await fetch('/api/admin/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, fullName, storeName, role })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Tạo tài khoản admin thành công!', 'success');
        closeAccountModal();
        loadAdminAccounts();
      } else {
        showToast(data.error || 'Lỗi khi tạo tài khoản', 'danger');
      }
    } else {
      const res = await fetch(`/api/admin/accounts/${editingAccountUsername}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, fullName, storeName, role })
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Cập nhật tài khoản thành công!', 'success');
        if (currentAdminUser && currentAdminUser.username.toLowerCase() === editingAccountUsername.toLowerCase()) {
          currentAdminUser.fullName = fullName;
          currentAdminUser.storeName = storeName;
          currentAdminUser.role = role;
          localStorage.setItem('admin_user', JSON.stringify(currentAdminUser));
          updateAdminProfileUI();
        }
        closeAccountModal();
        loadAdminAccounts();
      } else {
        showToast(data.error || 'Lỗi khi cập nhật tài khoản', 'danger');
      }
    }
  } catch (err) {
    showToast('Lỗi kết nối: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
  }
}

async function deleteAccount(username) {
  if (confirm(`Bạn có chắc chắn muốn xóa tài khoản admin "${username}"?`)) {
    try {
      const res = await fetch(`/api/admin/accounts/${username}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        showToast(data.message, 'success');
        loadAdminAccounts();
      } else {
        showToast(data.error || 'Lỗi khi xóa tài khoản', 'danger');
      }
    } catch (err) {
      showToast('Lỗi kết nối: ' + err.message, 'danger');
    }
  }
}
