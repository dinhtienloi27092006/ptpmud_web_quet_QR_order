// ============================================================
// APP.JS - CLIENT MENU & REALTIME FOOD ORDERING LOGIC
// ============================================================

// State Management
let tableId = null;
let allCategories = [];
let allMenuItems = [];
let activeCategory = 'all';
let searchQuery = '';
let currentSort = 'default';

// Cart State:
// pendingItems: items user is currently choosing (can edit/delete)
// confirmedItems: items already sent to kitchen (has green tick checkmark ✅, does not disappear)
let pendingCart = [];
let confirmedCart = [];

// Socket.io instance
let socket = null;

// Currency Formatter
const formatVND = (amount) => {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
};

// ------------------------------------------------------------
// INITIALIZATION
// ------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initTableSession();
  initSocketConnection();
  loadMenuData();
  setupEventListeners();
  loadSavedCart();
});

// 1. Table Session Detection & Persistence
function initTableSession() {
  const urlParams = new URLSearchParams(window.location.search);
  const paramTable = urlParams.get('table');

  if (paramTable) {
    tableId = paramTable.trim();
    localStorage.setItem('restaurant_table_id', tableId);
  } else {
    const savedTable = localStorage.getItem('restaurant_table_id');
    if (savedTable) {
      tableId = savedTable;
    } else {
      // Prompt user to pick table
      openTableSelectModal();
      tableId = '01'; // Fallback initial
    }
  }

  updateTableDisplay();
}

function updateTableDisplay() {
  const tableText = `Bàn ${tableId}`;
  document.getElementById('displayTableText').textContent = tableText;
  document.getElementById('cartTablePill').textContent = tableText;
}

// Helper to compare table IDs safely (handles "1" vs "01")
function isSameTable(id1, id2) {
  if (!id1 || !id2) return false;
  if (String(id1).trim().toLowerCase() === String(id2).trim().toLowerCase()) return true;
  const n1 = parseInt(id1, 10);
  const n2 = parseInt(id2, 10);
  if (!isNaN(n1) && !isNaN(n2)) return n1 === n2;
  return false;
}

// 2. Socket.io Connection & Realtime Event Listeners
function initSocketConnection() {
  try {
    socket = io();

    socket.on('connect', () => {
      console.log('Connected to server via Socket.io');
      if (tableId) {
        socket.emit('join_table', { tableId });
      }
    });

    // Receive initial active order from server for this table
    socket.on('current_table_order', ({ tableId: sTableId, order }) => {
      if (isSameTable(sTableId, tableId)) {
        if (order && order.items && order.items.length > 0) {
          confirmedCart = order.items;
          saveCartToStorage();
        } else {
          // Table has no active order on server (e.g. was paid or new session)
          confirmedCart = [];
          localStorage.removeItem(`cart_${tableId}`);
          const num = parseInt(tableId, 10);
          if (!isNaN(num)) {
            localStorage.removeItem(`cart_${num}`);
            localStorage.removeItem(`cart_${String(num).padStart(2, '0')}`);
          }
        }
        updateCartUI();
        renderFoodCards();
      }
    });

    // Confirmation when an order is submitted
    socket.on('order_confirmed', ({ tableId: sTableId, order }) => {
      if (isSameTable(sTableId, tableId) && order && order.items) {
        confirmedCart = order.items;
        saveCartToStorage();
        updateCartUI();
        renderFoodCards();
      }
    });

    // CRITICAL REQUIREMENT:
    // "Khi web admin thanh toán thành công ở bàn nào thì web menu tự động reload xóa món ăn khỏi giỏ hàng"
    socket.on('payment_completed', ({ tableId: sTableId, message, bill }) => {
      console.log('Received payment_completed event for table:', sTableId, 'Current table is:', tableId);
      if (isSameTable(sTableId, tableId)) {
        clearCustomerCartAndNotify(bill);
      }
    });

    // Fallback broadcast event for table cleared
    socket.on('table_order_cleared', ({ tableId: sTableId }) => {
      if (isSameTable(sTableId, tableId)) {
        clearCustomerCartAndNotify(null);
      }
    });

    // Realtime menu updates from Admin
    socket.on('menu_updated', () => {
      loadMenuData();
    });

  } catch (err) {
    console.warn('Socket connection error:', err);
  }
}

// Function to reset customer cart and reload menu
function clearCustomerCartAndNotify(bill) {
  console.log('Clearing customer cart for table:', tableId);

  // 1. Clear in-memory cart
  pendingCart = [];
  confirmedCart = [];

  // 2. Remove all variations from localStorage
  localStorage.removeItem(`cart_${tableId}`);
  const num = parseInt(tableId, 10);
  if (!isNaN(num)) {
    localStorage.removeItem(`cart_${num}`);
    localStorage.removeItem(`cart_${String(num).padStart(2, '0')}`);
  }

  // 3. Close any open cart drawer or modal
  closeCartModal();
  const successModal = document.getElementById('paymentSuccessModal');
  if (successModal) {
    successModal.classList.remove('active');
  }

  // 4. Update UI immediately
  updateCartUI();
  renderFoodCards();

  // 5. Automatically reload the page cleanly without showing popup
  window.location.reload();
}

// 3. Load Menu & Categories from Backend API
async function loadMenuData() {
  try {
    const res = await fetch('/api/menu');
    const data = await res.json();
    allCategories = data.categories || [];
    allMenuItems = data.menu || [];

    renderCategoryTabs();
    renderFoodCards();
  } catch (err) {
    console.error('Lỗi khi tải thực đơn:', err);
    document.getElementById('foodGrid').innerHTML = `
      <div class="loading-state">
        <i class="fa-solid fa-triangle-exclamation" style="color: #ef4444;"></i>
        <p>Không thể kết nối đến máy chủ. Vui lòng thử lại sau!</p>
      </div>
    `;
  }
}

// 4. Render Category Navigation Tabs
function renderCategoryTabs() {
  const nav = document.getElementById('categoriesNav');
  if (!nav) return;

  nav.innerHTML = allCategories.map(cat => `
    <button 
      class="cat-tab-btn ${cat.id === activeCategory ? 'active' : ''}" 
      data-id="${cat.id}"
      onclick="handleCategoryClick('${cat.id}')"
    >
      <span class="cat-icon">${cat.icon || '🍽️'}</span>
      <span>${cat.name}</span>
    </button>
  `).join('');
}

function handleCategoryClick(catId) {
  activeCategory = catId;
  renderCategoryTabs();
  
  const foundCat = allCategories.find(c => c.id === catId);
  document.getElementById('currentCategoryTitle').textContent = foundCat ? foundCat.name : 'Tất cả món';
  renderFoodCards();
}

// 5. Render Food Grid with Filters & Sort
function renderFoodCards() {
  const container = document.getElementById('foodGrid');
  if (!container) return;

  let filtered = [...allMenuItems];

  // Category filter
  if (activeCategory !== 'all') {
    filtered = filtered.filter(item => item.category === activeCategory);
  }

  // Search query filter
  if (searchQuery.trim() !== '') {
    const query = searchQuery.toLowerCase().trim();
    filtered = filtered.filter(item => 
      item.name.toLowerCase().includes(query) ||
      (item.description && item.description.toLowerCase().includes(query))
    );
  }

  // Sorting
  if (currentSort === 'price-asc') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (currentSort === 'price-desc') {
    filtered.sort((a, b) => b.price - a.price);
  }

  document.getElementById('menuCountBadge').textContent = `${filtered.length} món`;

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-search-state">
        <i class="fa-solid fa-utensils"></i>
        <h3>Không tìm thấy món ăn phù hợp</h3>
        <p>Thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục khác xem sao nhé!</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(item => {
    // Check pending quantity in cart for this item
    const pendingItem = pendingCart.find(p => p.id === item.id);
    const pendingQty = pendingItem ? pendingItem.quantity : 0;

    // Check confirmed quantity
    const confirmedItem = confirmedCart.find(c => c.id === item.id);
    const confirmedQty = confirmedItem ? confirmedItem.quantity : 0;

    const isAvailable = item.available !== false;

    return `
      <div class="food-card ${!isAvailable ? 'unavailable' : ''}">
        <div class="food-thumb-wrap">
          <img 
            src="${item.image}" 
            alt="${item.name}" 
            class="food-img" 
            loading="lazy"
            onerror="this.src='https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80'"
          >
          <div class="badge-overlay-top">
            ${item.isPopular ? '<span class="tag-badge tag-popular">🔥 Bán chạy</span>' : ''}
            ${!isAvailable ? '<span class="tag-badge tag-soldout">Tạm hết món</span>' : ''}
          </div>
        </div>

        <div class="food-body">
          <span class="food-category-label">${getCategoryName(item.category)}</span>
          <h3 class="food-title">${item.name}</h3>
          <p class="food-desc">${item.description || 'Hương vị thơm ngon tuyệt hảo được các đầu bếp chế biến công phu.'}</p>

          <div class="food-footer">
            <span class="food-price">${formatVND(item.price)}</span>
            
            <div class="action-area">
              ${!isAvailable ? `
                <button class="btn-add-initial" disabled style="opacity: 0.6; cursor: not-allowed;">Hết món</button>
              ` : (pendingQty > 0 ? `
                <div class="qty-counter-box">
                  <button class="qty-btn ${pendingQty === 1 ? 'btn-trash' : ''}" onclick="decrementPending('${item.id}')">
                    <i class="fa-solid ${pendingQty === 1 ? 'fa-trash' : 'fa-minus'}"></i>
                  </button>
                  <span class="qty-display-val">${pendingQty}</span>
                  <button class="qty-btn" onclick="incrementPending('${item.id}')">
                    <i class="fa-solid fa-plus"></i>
                  </button>
                </div>
              ` : `
                <button class="btn-add-initial" onclick="addToPending('${item.id}')">
                  <i class="fa-solid fa-plus"></i> Thêm
                </button>
              `)}
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function getCategoryName(catId) {
  const cat = allCategories.find(c => c.id === catId);
  return cat ? cat.name : '';
}

// ------------------------------------------------------------
// CART MANAGEMENT (PENDING vs CONFIRMED)
// ------------------------------------------------------------

function addToPending(foodId) {
  const food = allMenuItems.find(m => m.id === foodId);
  if (!food) return;

  const existing = pendingCart.find(p => p.id === foodId);
  if (existing) {
    existing.quantity += 1;
  } else {
    pendingCart.push({
      id: food.id,
      name: food.name,
      price: food.price,
      image: food.image,
      quantity: 1
    });
  }

  saveCartToStorage();
  updateCartUI();
  renderFoodCards();
  showToast(`Đã thêm "${food.name}" vào giỏ`, 'success');
}

function incrementPending(foodId) {
  const existing = pendingCart.find(p => p.id === foodId);
  if (existing) {
    existing.quantity += 1;
    saveCartToStorage();
    updateCartUI();
    renderFoodCards();
  }
}

function decrementPending(foodId) {
  const index = pendingCart.findIndex(p => p.id === foodId);
  if (index > -1) {
    if (pendingCart[index].quantity > 1) {
      pendingCart[index].quantity -= 1;
    } else {
      pendingCart.splice(index, 1);
    }
    saveCartToStorage();
    updateCartUI();
    renderFoodCards();
  }
}

function removePending(foodId) {
  pendingCart = pendingCart.filter(p => p.id !== foodId);
  saveCartToStorage();
  updateCartUI();
  renderFoodCards();
}

function saveCartToStorage() {
  if (!tableId) return;
  const data = {
    pending: pendingCart,
    confirmed: confirmedCart
  };
  localStorage.setItem(`cart_${tableId}`, JSON.stringify(data));
}

function loadSavedCart() {
  if (!tableId) return;
  const saved = localStorage.getItem(`cart_${tableId}`);
  if (saved) {
    try {
      const data = JSON.parse(saved);
      pendingCart = data.pending || [];
      confirmedCart = data.confirmed || [];
    } catch (e) {}
  }
  updateCartUI();
}

// Update Cart Drawer & Floating Bar
function updateCartUI() {
  const totalPendingQty = pendingCart.reduce((sum, item) => sum + item.quantity, 0);
  const totalConfirmedQty = confirmedCart.reduce((sum, item) => sum + item.quantity, 0);
  const totalQty = totalPendingQty + totalConfirmedQty;

  const pendingSubtotal = pendingCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const confirmedSubtotal = confirmedCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const grandTotal = pendingSubtotal + confirmedSubtotal;

  // Floating bottom bar update
  const bottomBar = document.getElementById('bottomCartBar');
  const cartTotalCountEl = document.getElementById('cartTotalCount');
  if (cartTotalCountEl) cartTotalCountEl.textContent = totalQty;
  
  const cartBarTotalEl = document.getElementById('cartBarTotal');
  if (cartBarTotalEl) cartBarTotalEl.textContent = formatVND(grandTotal);

  if (bottomBar) {
    if (totalQty > 0) {
      bottomBar.classList.add('visible');
      const cartStatusEl = document.getElementById('cartStatusSummary');
      if (cartStatusEl) {
        if (totalPendingQty > 0 && totalConfirmedQty > 0) {
          cartStatusEl.textContent = `${totalConfirmedQty} đã đặt • ${totalPendingQty} món mới`;
        } else if (totalPendingQty > 0) {
          cartStatusEl.textContent = `${totalPendingQty} món mới chọn`;
        } else {
          cartStatusEl.textContent = `${totalConfirmedQty} món đã gửi bếp`;
        }
      }
    } else {
      bottomBar.classList.remove('visible');
    }
  }

  // Drawer Group 1: Pending Items (Món chưa đặt, có thể sửa/xóa)
  const pendingGroup = document.getElementById('pendingGroup');
  const pendingList = document.getElementById('pendingItemsList');
  const pendingCountTag = document.getElementById('pendingCountTag');
  if (pendingCountTag) pendingCountTag.textContent = `${totalPendingQty} món`;

  if (pendingCart.length > 0) {
    if (pendingGroup) pendingGroup.style.display = 'block';
    if (pendingList) {
      pendingList.innerHTML = pendingCart.map(item => `
        <div class="cart-item-row">
          <div class="cart-item-info">
            <div class="cart-item-name">${item.name}</div>
            <div class="cart-item-price-unit">${formatVND(item.price)}</div>
          </div>
          <div class="cart-item-right">
            <div class="qty-counter-box">
              <button class="qty-btn ${item.quantity === 1 ? 'btn-trash' : ''}" onclick="decrementPending('${item.id}')">
                <i class="fa-solid ${item.quantity === 1 ? 'fa-trash' : 'fa-minus'}"></i>
              </button>
              <span class="qty-display-val">${item.quantity}</span>
              <button class="qty-btn" onclick="incrementPending('${item.id}')">
                <i class="fa-solid fa-plus"></i>
              </button>
            </div>
            <div class="cart-item-total">${formatVND(item.price * item.quantity)}</div>
          </div>
        </div>
      `).join('');
    }
  } else {
    if (pendingGroup) pendingGroup.style.display = 'none';
  }

  // Drawer Group 2: Confirmed Items (Món đã đặt, có DẤU TÍCH XANH ✅ và KHÔNG BIẾN MẤT)
  const confirmedGroup = document.getElementById('confirmedGroup');
  const confirmedList = document.getElementById('confirmedItemsList');
  const confirmedCountTag = document.getElementById('confirmedCountTag');
  if (confirmedCountTag) confirmedCountTag.textContent = `${totalConfirmedQty} món`;

  if (confirmedCart.length > 0) {
    if (confirmedGroup) confirmedGroup.style.display = 'block';
    if (confirmedList) {
      confirmedList.innerHTML = confirmedCart.map(item => `
        <div class="cart-item-row">
          <div class="cart-item-info">
            <div class="cart-item-name">${item.name}</div>
            <div class="confirmed-tag-badge">
              <i class="fa-solid fa-circle-check"></i> Đã gửi bếp
            </div>
          </div>
          <div class="cart-item-right">
            <span class="confirmed-qty-badge">x${item.quantity}</span>
            <div class="cart-item-total">${formatVND(item.price * item.quantity)}</div>
          </div>
        </div>
      `).join('');
    }
  } else {
    if (confirmedGroup) confirmedGroup.style.display = 'none';
  }

  // Empty state handling
  const emptyState = document.getElementById('cartEmptyState');
  const noteWrapper = document.getElementById('customerNoteWrapper');
  if (emptyState) emptyState.style.display = totalQty === 0 ? 'block' : 'none';
  if (noteWrapper) noteWrapper.style.display = totalPendingQty > 0 ? 'block' : 'none';

  // Bill calculations
  const pendingSubEl = document.getElementById('pendingSubtotal');
  if (pendingSubEl) pendingSubEl.textContent = formatVND(pendingSubtotal);
  
  const confirmedSubEl = document.getElementById('confirmedSubtotal');
  if (confirmedSubEl) confirmedSubEl.textContent = formatVND(confirmedSubtotal);
  
  const drawerGrandEl = document.getElementById('drawerGrandTotal');
  if (drawerGrandEl) drawerGrandEl.textContent = formatVND(grandTotal);

  const pendingSummaryRow = document.getElementById('pendingSummaryRow');
  if (pendingSummaryRow) pendingSummaryRow.style.display = pendingCart.length > 0 ? 'flex' : 'none';
  
  const confirmedSummaryRow = document.getElementById('confirmedSummaryRow');
  if (confirmedSummaryRow) confirmedSummaryRow.style.display = confirmedCart.length > 0 ? 'flex' : 'none';

  // Submit Order Button state (rebuilds innerHTML safely)
  const submitBtn = document.getElementById('submitOrderBtn');
  if (submitBtn) {
    if (totalPendingQty > 0) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> <span id="submitOrderBtnText">Gửi Đặt Món Ngay (${totalPendingQty} món)</span>`;
    } else if (totalConfirmedQty > 0) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i class="fa-solid fa-circle-check"></i> <span id="submitOrderBtnText">Đã gửi hết món cho bếp</span>`;
    } else {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<i class="fa-solid fa-paper-plane"></i> <span id="submitOrderBtnText">Chưa chọn món nào</span>`;
    }
  }
}

// ------------------------------------------------------------
// SUBMIT ORDER TO BACKEND / ADMIN
// ------------------------------------------------------------
async function submitOrder() {
  if (pendingCart.length === 0) {
    showToast('Vui lòng chọn món trước khi đặt', 'warning');
    return;
  }

  const submitBtn = document.getElementById('submitOrderBtn');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang gửi món tới bếp...';
  }

  const noteInput = document.getElementById('orderNote');
  const customerNote = noteInput ? noteInput.value.trim() : '';

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tableId: tableId,
        items: pendingCart,
        customerNote: customerNote
      })
    });

    let result;
    try {
      result = await res.json();
    } catch (parseErr) {
      throw new Error(`Máy chủ phản hồi mã lỗi ${res.status}`);
    }

    if (res.ok && result.success) {
      // REQUIREMENT:
      // "Sau khi khách hàng đặt món thì những món đó trong giỏ hàng không biến mất mà chỉ có dấu tích xanh để biết món đã đặt và món chưa được đặt."
      confirmedCart = result.order.items;
      pendingCart = [];
      if (noteInput) noteInput.value = '';

      saveCartToStorage();
      updateCartUI();
      renderFoodCards();

      showToast('🎉 Đã gửi đơn thành công! Bếp đang chuẩn bị món.', 'success');
    } else {
      showToast(result.error || 'Có lỗi xảy ra khi gửi đơn', 'danger');
    }
  } catch (err) {
    console.error('Submit order error:', err);
    showToast(err.message || 'Lỗi khi gửi đơn', 'danger');
  } finally {
    updateCartUI();
  }
}

// ------------------------------------------------------------
// PAYMENT SUCCESS MODAL (WHEN ADMIN COMPLETES PAYMENT)
// ------------------------------------------------------------
function showPaymentSuccessModal(bill) {
  closeCartModal();

  const preview = document.getElementById('paymentReceiptPreview');
  if (bill && bill.items) {
    preview.innerHTML = `
      <div style="font-weight: 700; margin-bottom: 8px; color: #0f172a;">
        <i class="fa-solid fa-file-invoice-dollar"></i> Hóa đơn thanh toán - ${bill.tableName || 'Bàn ' + tableId}
      </div>
      <div style="margin-bottom: 8px; color: #64748b; font-size: 0.8rem;">
        Thời gian: ${new Date(bill.paidAt).toLocaleTimeString('vi-VN')} ngày ${new Date(bill.paidAt).toLocaleDateString('vi-VN')}
      </div>
      <div style="max-height: 120px; overflow-y: auto; margin-bottom: 8px;">
        ${bill.items.map(it => `
          <div style="display:flex; justify-content:space-between; margin-bottom: 4px;">
            <span>${it.name} x${it.quantity}</span>
            <strong>${formatVND(it.price * it.quantity)}</strong>
          </div>
        `).join('')}
      </div>
      <div style="border-top: 1px dashed #cbd5e1; padding-top: 8px; display:flex; justify-content:space-between; font-weight:800; color: #16a34a; font-size: 1rem;">
        <span>Tổng thanh toán:</span>
        <span>${formatVND(bill.finalAmount)}</span>
      </div>
    `;
  } else {
    preview.innerHTML = `<p>Bàn đã được thanh toán thành công.</p>`;
  }

  document.getElementById('paymentSuccessModal').classList.add('active');
}

// ------------------------------------------------------------
// MODAL CONTROLS & EVENT LISTENERS
// ------------------------------------------------------------
function setupEventListeners() {
  // Search input
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');

  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    clearSearchBtn.style.display = searchQuery ? 'block' : 'none';
    renderFoodCards();
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    renderFoodCards();
  });

  // Sort dropdown
  document.getElementById('sortSelect').addEventListener('change', (e) => {
    currentSort = e.target.value;
    renderFoodCards();
  });

  // Cart Drawer open/close
  document.getElementById('openCartBtn').addEventListener('click', openCartModal);
  document.getElementById('closeCartBtn').addEventListener('click', closeCartModal);
  document.getElementById('cartModalBackdrop').addEventListener('click', (e) => {
    if (e.target.id === 'cartModalBackdrop') closeCartModal();
  });

  // Submit order button
  document.getElementById('submitOrderBtn').addEventListener('click', submitOrder);

  // Browse menu button when cart is empty
  document.getElementById('browseMenuBtn').addEventListener('click', closeCartModal);

  // Table selection modal
  document.getElementById('tableBadgeBtn').addEventListener('click', openTableSelectModal);
  document.getElementById('saveCustomTableBtn').addEventListener('click', () => {
    const customVal = document.getElementById('customTableInput').value.trim();
    if (customVal) {
      setNewTable(customVal);
    }
  });

  // Close payment success modal
  document.getElementById('closePaymentSuccessBtn').addEventListener('click', () => {
    document.getElementById('paymentSuccessModal').classList.remove('active');
    window.location.reload();
  });

  // Setup AI Food Assistant
  setupAiAssistant();
}

function openCartModal() {
  document.getElementById('cartModalBackdrop').classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeCartModal() {
  document.getElementById('cartModalBackdrop').classList.remove('active');
  document.body.style.overflow = '';
}

function openTableSelectModal() {
  const modal = document.getElementById('tableSelectModal');
  const grid = document.getElementById('quickTableGrid');

  // Render quick table buttons from 1 to 20
  grid.innerHTML = Array.from({ length: 20 }, (_, i) => {
    const num = String(i + 1).padStart(2, '0');
    return `
      <button 
        class="table-btn-item ${tableId === num || tableId === String(i+1) ? 'selected' : ''}" 
        onclick="setNewTable('${num}')"
      >
        Bàn ${num}
      </button>
    `;
  }).join('');

  modal.classList.add('active');
}

function setNewTable(newTable) {
  tableId = String(newTable);
  localStorage.setItem('restaurant_table_id', tableId);
  updateTableDisplay();

  // Update URL without page reload
  const url = new URL(window.location);
  url.searchParams.set('table', tableId);
  window.history.pushState({}, '', url);

  document.getElementById('tableSelectModal').classList.remove('active');

  // Switch socket room
  if (socket) {
    socket.emit('join_table', { tableId });
  }

  // Load cart for this table
  loadSavedCart();
  renderFoodCards();
  showToast(`Đã chọn Bàn ${tableId}`, 'success');
}

// Toast helper
function showToast(message, type = 'default') {
  const container = document.getElementById('toastContainer');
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
  }, 3000);
}

// ------------------------------------------------------------
// AI INTERACTIVE CHATBOT LOGIC
// ------------------------------------------------------------
let chatHistory = [];

function setupAiAssistant() {
  const openBtn = document.getElementById('openAiModalBtn');
  const closeBtn = document.getElementById('closeAiModalBtn');
  const modal = document.getElementById('aiAssistantModal');
  const chatForm = document.getElementById('aiChatForm');
  const chatInput = document.getElementById('aiChatInput');
  const sendBtn = document.getElementById('aiChatSendBtn');
  const messagesList = document.getElementById('aiMessagesList');
  const typingIndicator = document.getElementById('aiTypingIndicator');
  const chatBody = document.getElementById('aiChatBody');
  const promptChips = document.querySelectorAll('.quick-prompt-chip');

  if (!openBtn || !modal) return;

  // Open modal
  openBtn.addEventListener('click', () => {
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    setTimeout(() => {
      if (chatInput) chatInput.focus();
    }, 300);
  });

  // Close modal
  closeBtn.addEventListener('click', closeAiModal);
  modal.addEventListener('click', (e) => {
    if (e.target.id === 'aiAssistantModal') closeAiModal();
  });

  function closeAiModal() {
    modal.classList.remove('active');
    document.body.style.overflow = '';
  }

  // Quick Prompt Chips
  promptChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt');
      if (prompt) {
        chatInput.value = prompt;
        sendMessage();
      }
    });
  });

  // Send message on Enter or Button Click
  sendBtn.addEventListener('click', sendMessage);
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      sendMessage();
    }
  });

  async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;

    chatInput.value = '';

    // 1. Append User Message
    appendMessage('user', text);
    chatHistory.push({ role: 'user', text });

    // Show typing indicator
    typingIndicator.style.display = 'flex';
    scrollToBottom();

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: chatHistory
        })
      });

      const data = await res.json();
      typingIndicator.style.display = 'none';

      if (!data.success) {
        appendMessage('ai', data.message || 'Xin lỗi bạn, mình gặp sự cố khi xử lý câu hỏi này. Bạn thử lại nhé!');
        return;
      }

      // 2. Append AI Message with rich dish cards if any
      appendAiMessage(data);
      chatHistory.push({ role: 'model', text: data.reply });

    } catch (err) {
      console.error('Chat error:', err);
      typingIndicator.style.display = 'none';
      appendMessage('ai', 'Dạ có chút trục trặc kết nối, bạn hãy thử gửi lại câu hỏi nhé!');
    }

    scrollToBottom();
  }

  function appendMessage(role, text) {
    const msgEl = document.createElement('div');
    msgEl.className = `chat-msg ${role}-msg`;
    msgEl.innerHTML = `
      <div class="msg-avatar">
        <i class="fa-solid ${role === 'user' ? 'fa-user' : 'fa-robot'}"></i>
      </div>
      <div class="msg-bubble">
        <p>${escapeHtml(text)}</p>
      </div>
    `;
    messagesList.appendChild(msgEl);
    scrollToBottom();
  }

  function appendAiMessage(data) {
    const msgEl = document.createElement('div');
    msgEl.className = 'chat-msg ai-msg';

    let dishesHtml = '';
    if (Array.isArray(data.suggestedDishes) && data.suggestedDishes.length > 0) {
      const cardsHtml = data.suggestedDishes.map(dish => `
        <div class="chat-dish-card">
          <img src="${dish.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600'}" alt="${dish.name}" class="chat-dish-img">
          <div class="chat-dish-details">
            <div class="chat-dish-name">${dish.name}</div>
            <div class="chat-dish-reason">${dish.reason || 'Món ngon hợp khẩu vị'}</div>
            <div class="chat-dish-price">${formatVND(dish.price)}${dish.quantity > 1 ? ` x${dish.quantity}` : ''}</div>
          </div>
          <button type="button" class="btn-add-single-dish" onclick="addSingleDishToCart('${dish.id}', ${dish.quantity || 1})">
            <i class="fa-solid fa-plus"></i> Thêm
          </button>
        </div>
      `).join('');

      let addAllBtnHtml = '';
      if (data.suggestedDishes.length >= 2) {
        const dishDataEncoded = encodeURIComponent(JSON.stringify(data.suggestedDishes));
        addAllBtnHtml = `
          <button type="button" class="btn-add-all-chat-combo" onclick="addAllChatComboToCart('${dishDataEncoded}')">
            <i class="fa-solid fa-cart-plus"></i> Thêm Cả Combo Vào Giỏ Hàng (${formatVND(data.totalCombo)})
          </button>
        `;
      }

      dishesHtml = `
        <div class="chat-dish-list">
          ${cardsHtml}
          ${addAllBtnHtml}
        </div>
      `;
    }

    msgEl.innerHTML = `
      <div class="msg-avatar">
        <i class="fa-solid fa-robot"></i>
      </div>
      <div class="msg-bubble">
        <p>${(data.reply || '').replace(/\n/g, '<br>')}</p>
        ${dishesHtml}
      </div>
    `;
    messagesList.appendChild(msgEl);
    scrollToBottom();
  }

  function scrollToBottom() {
    setTimeout(() => {
      chatBody.scrollTop = chatBody.scrollHeight;
    }, 60);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// Global helpers called from onclick in chat bubbles
window.addSingleDishToCart = function(dishId, qty = 1) {
  const dish = allMenuItems.find(m => m.id === dishId);
  if (!dish) return;

  const existing = pendingCart.find(p => p.id === dishId);
  if (existing) {
    existing.quantity += qty;
  } else {
    pendingCart.push({
      id: dish.id,
      name: dish.name,
      price: dish.price,
      image: dish.image,
      quantity: qty,
      note: ''
    });
  }

  saveCartToStorage();
  updateCartUI();
  renderFoodCards();
  showToast(`Đã thêm ${dish.name} vào giỏ hàng!`, 'success');
};

window.addAllChatComboToCart = function(encodedData) {
  try {
    const dishes = JSON.parse(decodeURIComponent(encodedData));
    let totalAdded = 0;

    dishes.forEach(item => {
      const dish = allMenuItems.find(m => m.id === item.id);
      if (dish) {
        const existing = pendingCart.find(p => p.id === item.id);
        const qty = item.quantity || 1;
        if (existing) {
          existing.quantity += qty;
        } else {
          pendingCart.push({
            id: dish.id,
            name: dish.name,
            price: dish.price,
            image: dish.image,
            quantity: qty,
            note: item.reason ? `(AI: ${item.reason})` : ''
          });
        }
        totalAdded += qty;
      }
    });

    saveCartToStorage();
    updateCartUI();
    renderFoodCards();

    // Close AI modal and open Cart drawer
    const modal = document.getElementById('aiAssistantModal');
    if (modal) modal.classList.remove('active');
    document.body.style.overflow = '';

    showToast(`🎉 Đã thêm trọn bộ ${totalAdded} món vào giỏ hàng!`, 'success');
    setTimeout(() => openCartModal(), 350);

  } catch (e) {
    console.error('Error adding all chat dishes:', e);
  }
};
