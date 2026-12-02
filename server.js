const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");
const fs = require("fs");
const cors = require("cors");
const QRCode = require("qrcode");
const os = require("os");
const { getDB, saveDB } = require("./data/db");
const { generateAllTableQRs } = require("./scripts/generate_qr");
const { getAiRecommendation, chatWithAi } = require("./data/ai_recommender");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
  },
});

const PORT = process.env.PORT || 3000;

// Helper to get local IP address for easy mobile testing
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  let candidate = null;
  for (const name of Object.keys(interfaces)) {
    const isVirtual = /vmnet|virtual|vbox|wsl|loopback/i.test(name);
    for (const iface of interfaces[name]) {
      if (iface.family === "IPv4" && !iface.internal) {
        if (!isVirtual) {
          return iface.address; // Prioritize real physical Wi-Fi or Ethernet
        }
        if (!candidate) candidate = iface.address;
      }
    }
  }
  return candidate || "localhost";
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// -------------------------------------------------------------
// REST API ROUTES
// -------------------------------------------------------------

// =============================================================
// 0. ADMIN AUTHENTICATION & MULTI-ACCOUNT MANAGEMENT
// =============================================================

function ensureAdminAccounts(db) {
  if (
    !db.adminAccounts ||
    !Array.isArray(db.adminAccounts) ||
    db.adminAccounts.length === 0
  ) {
    db.adminAccounts = [
      {
        username: "admin",
        password: "admin123",
        fullName: "Quản Trị Viên Trưởng",
        storeName: "Cơ sở chính (Trụ sở)",
        role: "super_admin",
        createdAt: new Date().toISOString(),
      },
    ];
    saveDB(db);
  }
}

// 0.1 Login
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res
      .status(400)
      .json({
        success: false,
        error: "Vui lòng nhập tên đăng nhập và mật khẩu.",
      });
  }

  const db = getDB();
  ensureAdminAccounts(db);

  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password.trim();

  const account = db.adminAccounts.find(
    (a) => a.username.toLowerCase() === cleanUser && a.password === cleanPass,
  );
  if (!account) {
    return res
      .status(401)
      .json({
        success: false,
        error: "Tên đăng nhập hoặc mật khẩu không chính xác!",
      });
  }

  res.json({
    success: true,
    message: "Đăng nhập thành công",
    user: {
      username: account.username,
      fullName: account.fullName,
      storeName: account.storeName,
      role: account.role,
    },
  });
});

// 0.2 Get list of admin accounts
app.get("/api/admin/accounts", (req, res) => {
  const db = getDB();
  ensureAdminAccounts(db);

  const accounts = db.adminAccounts.map((a) => ({
    username: a.username,
    fullName: a.fullName,
    storeName: a.storeName,
    role: a.role,
    createdAt: a.createdAt,
  }));

  res.json({ success: true, accounts });
});

// 0.3 Create a new admin account
app.post("/api/admin/accounts", (req, res) => {
  const { username, password, fullName, storeName, role } = req.body;
  if (!username || !password) {
    return res
      .status(400)
      .json({
        success: false,
        error: "Tên đăng nhập và mật khẩu là bắt buộc.",
      });
  }

  const cleanUser = username.trim();
  const cleanPass = password.trim();

  if (cleanUser.length < 3) {
    return res
      .status(400)
      .json({
        success: false,
        error: "Tên đăng nhập phải có ít nhất 3 ký tự.",
      });
  }
  if (cleanPass.length < 4) {
    return res
      .status(400)
      .json({ success: false, error: "Mật khẩu phải có ít nhất 4 ký tự." });
  }

  const db = getDB();
  ensureAdminAccounts(db);

  const exists = db.adminAccounts.some(
    (a) => a.username.toLowerCase() === cleanUser.toLowerCase(),
  );
  if (exists) {
    return res
      .status(400)
      .json({
        success: false,
        error: `Tài khoản "${cleanUser}" đã tồn tại trên hệ thống.`,
      });
  }

  const newAcc = {
    username: cleanUser,
    password: cleanPass,
    fullName: (fullName || cleanUser).trim(),
    storeName: (storeName || "Cơ sở mới").trim(),
    role: role || "admin",
    createdAt: new Date().toISOString(),
  };

  db.adminAccounts.push(newAcc);
  saveDB(db);

  res.json({
    success: true,
    message: `Đã tạo tài khoản quản trị cho "${newAcc.fullName}" (${newAcc.storeName}) thành công!`,
    account: {
      username: newAcc.username,
      fullName: newAcc.fullName,
      storeName: newAcc.storeName,
      role: newAcc.role,
      createdAt: newAcc.createdAt,
    },
  });
});

// 0.4 Update an admin account
app.put("/api/admin/accounts/:username", (req, res) => {
  const targetUser = req.params.username;
  const { password, fullName, storeName, role } = req.body;

  const db = getDB();
  ensureAdminAccounts(db);

  const accIndex = db.adminAccounts.findIndex(
    (a) => a.username.toLowerCase() === targetUser.toLowerCase(),
  );
  if (accIndex === -1) {
    return res
      .status(404)
      .json({
        success: false,
        error: "Không tìm thấy tài khoản cần chỉnh sửa.",
      });
  }

  if (fullName) db.adminAccounts[accIndex].fullName = fullName.trim();
  if (storeName) db.adminAccounts[accIndex].storeName = storeName.trim();
  if (role) db.adminAccounts[accIndex].role = role;
  if (password && password.trim().length >= 4) {
    db.adminAccounts[accIndex].password = password.trim();
  }

  saveDB(db);

  res.json({
    success: true,
    message: "Cập nhật tài khoản quản trị thành công!",
    account: {
      username: db.adminAccounts[accIndex].username,
      fullName: db.adminAccounts[accIndex].fullName,
      storeName: db.adminAccounts[accIndex].storeName,
      role: db.adminAccounts[accIndex].role,
      createdAt: db.adminAccounts[accIndex].createdAt,
    },
  });
});

// 0.5 Delete an admin account
app.delete("/api/admin/accounts/:username", (req, res) => {
  const targetUser = req.params.username;

  if (targetUser.toLowerCase() === "admin") {
    return res
      .status(400)
      .json({
        success: false,
        error: "Không thể xóa tài khoản Quản Trị Viên Trưởng (admin).",
      });
  }

  const db = getDB();
  ensureAdminAccounts(db);

  const beforeLen = db.adminAccounts.length;
  db.adminAccounts = db.adminAccounts.filter(
    (a) => a.username.toLowerCase() !== targetUser.toLowerCase(),
  );

  if (db.adminAccounts.length === beforeLen) {
    return res
      .status(404)
      .json({ success: false, error: "Không tìm thấy tài khoản cần xóa." });
  }

  saveDB(db);

  res.json({
    success: true,
    message: `Đã xóa tài khoản "${targetUser}" thành công!`,
  });
});

// 1. System Info (IP, Port, Restaurant Info)
app.get("/api/info", (req, res) => {
  const db = getDB();
  const localIp = getLocalIp();
  res.json({
    restaurantName: db.settings.restaurantName,
    address: db.settings.address,
    hotline: db.settings.hotline,
    bankInfo: db.settings.bankInfo,
    localIp,
    port: PORT,
    baseUrl: `http://${localIp}:${PORT}`,
  });
});

// 1.1 Settings (Admin)
app.get("/api/settings", (req, res) => {
  const db = getDB();
  res.json(db.settings || {});
});

app.post("/api/settings", (req, res) => {
  const db = getDB();
  const { restaurantName, address, hotline, bankInfo, geminiApiKey } = req.body;
  if (!db.settings) db.settings = {};
  if (restaurantName) db.settings.restaurantName = restaurantName;
  if (address) db.settings.address = address;
  if (hotline) db.settings.hotline = hotline;
  if (bankInfo) db.settings.bankInfo = bankInfo;
  if (geminiApiKey !== undefined)
    db.settings.geminiApiKey = geminiApiKey.trim();
  saveDB(db);
  res.json({ success: true, settings: db.settings });
});

// 1.2 AI Food Recommendation (Khách hàng)
app.post("/api/ai/recommend", async (req, res) => {
  try {
    const { budget, people, preferences, customNote } = req.body;
    const db = getDB();
    const apiKey =
      (db.settings && db.settings.geminiApiKey) ||
      process.env.GEMINI_API_KEY ||
      "";

    const result = await getAiRecommendation({
      budget,
      people,
      preferences: preferences || [],
      customNote: customNote || "",
      menu: db.menu || [],
      apiKey,
    });

    res.json(result);
  } catch (err) {
    console.error("Error in /api/ai/recommend:", err);
    res.status(500).json({ success: false, message: "Lỗi khi xử lý gợi ý AI" });
  }
});

// 1.3 AI Chatbot Conversation (Khách hàng chat tự do với AI)
app.post("/api/ai/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || !message.trim()) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Nội dung tin nhắn không được để trống",
        });
    }

    const db = getDB();
    const apiKey =
      (db.settings && db.settings.geminiApiKey) ||
      process.env.GEMINI_API_KEY ||
      "";
    const restaurantName =
      (db.settings && db.settings.restaurantName) || "Nhà Hàng Ẩm Thực";

    const result = await chatWithAi({
      message: message.trim(),
      history: history || [],
      menu: db.menu || [],
      restaurantName,
      apiKey,
    });

    res.json(result);
  } catch (err) {
    console.error("Error in /api/ai/chat:", err);
    res
      .status(500)
      .json({ success: false, message: "Lỗi khi trò chuyện với AI" });
  }
});

// 2. Get Categories & Menu
app.get("/api/menu", (req, res) => {
  const db = getDB();
  res.json({
    categories: db.categories,
    menu: db.menu,
  });
});

// 3. Add new Menu item (Admin)
app.post("/api/menu", (req, res) => {
  const { name, category, price, description, image, available, isPopular } =
    req.body;
  if (!name || !price || !category) {
    return res
      .status(400)
      .json({ error: "Vui lòng điền đầy đủ tên, danh mục và giá món ăn." });
  }

  const db = getDB();
  const newItem = {
    id: "food_" + Date.now(),
    name: name.trim(),
    category,
    price: Number(price),
    description: description ? description.trim() : "",
    image:
      image && image.trim() !== ""
        ? image.trim()
        : "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=600&auto=format&fit=crop&q=80",
    available: available !== undefined ? available : true,
    isPopular: !!isPopular,
  };

  db.menu.unshift(newItem);
  saveDB(db);

  // Notify all connected clients to reload/update menu
  io.emit("menu_updated", { type: "add", item: newItem });

  res.status(201).json({ success: true, item: newItem });
});

// 4. Update Menu item (Admin)
app.put("/api/menu/:id", (req, res) => {
  const { id } = req.params;
  const { name, category, price, description, image, available, isPopular } =
    req.body;

  const db = getDB();
  const index = db.menu.findIndex((m) => m.id === id);
  if (index === -1) {
    return res.status(404).json({ error: "Không tìm thấy món ăn." });
  }

  db.menu[index] = {
    ...db.menu[index],
    name: name ? name.trim() : db.menu[index].name,
    category: category || db.menu[index].category,
    price: price !== undefined ? Number(price) : db.menu[index].price,
    description:
      description !== undefined
        ? description.trim()
        : db.menu[index].description,
    image: image ? image.trim() : db.menu[index].image,
    available: available !== undefined ? available : db.menu[index].available,
    isPopular: isPopular !== undefined ? !!isPopular : db.menu[index].isPopular,
  };

  saveDB(db);

  io.emit("menu_updated", { type: "update", item: db.menu[index] });

  res.json({ success: true, item: db.menu[index] });
});

// 5. Toggle Dish Availability (Admin)
app.patch("/api/menu/:id/toggle", (req, res) => {
  const { id } = req.params;
  const db = getDB();
  const item = db.menu.find((m) => m.id === id);
  if (!item) {
    return res.status(404).json({ error: "Không tìm thấy món ăn." });
  }

  item.available = !item.available;
  saveDB(db);

  io.emit("menu_updated", { type: "toggle", item });
  res.json({ success: true, item });
});

// 6. Delete Menu item (Admin)
app.delete("/api/menu/:id", (req, res) => {
  const { id } = req.params;
  const db = getDB();
  const index = db.menu.findIndex((m) => m.id === id);
  if (index === -1) {
    return res.status(404).json({ error: "Không tìm thấy món ăn." });
  }

  const deletedItem = db.menu.splice(index, 1)[0];
  saveDB(db);

  io.emit("menu_updated", { type: "delete", id });
  res.json({ success: true, deletedItem });
});

// 7. Get Active Orders for all tables (Admin)
app.get("/api/tables", (req, res) => {
  const db = getDB();
  res.json({
    activeOrders: db.activeOrders || {},
  });
});

// 8. Get Active Order for a specific table (Client / Admin)
app.get("/api/tables/:tableId/order", (req, res) => {
  const { tableId } = req.params;
  const db = getDB();
  const order = (db.activeOrders && db.activeOrders[tableId]) || null;
  res.json({ tableId, order });
});

// 9. Place or Append Order for a table (Client)
app.post("/api/orders", (req, res) => {
  try {
    const { tableId, items, customerNote } = req.body;
    if (!tableId || !items || !Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ error: "Thông tin bàn hoặc danh sách món không hợp lệ." });
    }

    const db = getDB();
    if (!db.activeOrders) db.activeOrders = {};

    const orderTime = new Date().toISOString();

    // Normalize tableId: match both '1' and '01'
    const normId = String(tableId);
    let targetKey = normId;
    const num = parseInt(normId, 10);
    if (!isNaN(num)) {
      const alt1 = String(num);
      const alt2 = String(num).padStart(2, "0");
      if (db.activeOrders[alt1]) targetKey = alt1;
      else if (db.activeOrders[alt2]) targetKey = alt2;
    }

    let existing = db.activeOrders[targetKey];

    // Map incoming items with confirmed status and timestamp
    const newConfirmedItems = items.map((item) => ({
      id: item.id,
      name: item.name,
      price: Number(item.price),
      quantity: Number(item.quantity),
      image: item.image || "",
      note: item.note || "",
      orderedAt: orderTime,
      status: "confirmed", // Dấu tích xanh đã đặt
    }));

    if (!existing) {
      // New table session
      existing = {
        orderId: "ORD_" + Date.now(),
        tableId: String(targetKey),
        tableName: `Bàn ${targetKey}`,
        createdAt: orderTime,
        updatedAt: orderTime,
        customerNote: customerNote || "",
        items: newConfirmedItems,
        totalAmount: 0,
      };
    } else {
      // Append or merge new items
      if (!Array.isArray(existing.items)) existing.items = [];
      for (const newItem of newConfirmedItems) {
        const foundIdx = existing.items.findIndex(
          (it) => it.id === newItem.id && it.note === newItem.note,
        );
        if (foundIdx > -1) {
          existing.items[foundIdx].quantity += newItem.quantity;
          existing.items[foundIdx].orderedAt = orderTime;
        } else {
          existing.items.push(newItem);
        }
      }
      existing.updatedAt = orderTime;
      if (customerNote) {
        existing.customerNote = existing.customerNote
          ? `${existing.customerNote}; ${customerNote}`
          : customerNote;
      }
    }

    // Calculate total amount
    existing.totalAmount = existing.items.reduce(
      (sum, it) => sum + it.price * it.quantity,
      0,
    );
    db.activeOrders[targetKey] = existing;
    saveDB(db);

    // Realtime Broadcast:
    // 1. Notify Admin room immediately (triggering auto-reload / refresh)
    io.to("admin_room").emit("new_order_placed", {
      tableId: String(targetKey),
      order: existing,
      newItems: newConfirmedItems,
    });

    // 2. Notify clients in this table room (both 'table_1' and 'table_01')
    const tableRooms = new Set([`table_${targetKey}`, `table_${tableId}`]);
    if (!isNaN(num)) {
      tableRooms.add(`table_${num}`);
      tableRooms.add(`table_${String(num).padStart(2, "0")}`);
    }
    tableRooms.forEach((room) => {
      io.to(room).emit("order_confirmed", {
        tableId: String(targetKey),
        order: existing,
      });
    });

    res.status(200).json({
      success: true,
      order: existing,
    });
  } catch (err) {
    console.error("Error in /api/orders:", err);
    res
      .status(500)
      .json({ error: "Lỗi máy chủ khi xử lý đơn hàng: " + err.message });
  }
});

// 10. Process Payment for a table (Admin)
app.post("/api/payment", (req, res) => {
  const { tableId, paymentMethod, amountReceived, discount, notes, cashier } =
    req.body;
  if (!tableId) {
    return res.status(400).json({ error: "Thiếu số bàn cần thanh toán." });
  }

  const db = getDB();
  if (!db.activeOrders) db.activeOrders = {};

  let targetKey = String(tableId);
  let activeOrder = db.activeOrders[targetKey];

  // If not found directly, check alternative formats (e.g. '1' vs '01')
  if (!activeOrder) {
    const num = parseInt(tableId, 10);
    if (!isNaN(num)) {
      const alt1 = String(num);
      const alt2 = String(num).padStart(2, "0");
      if (db.activeOrders[alt1]) {
        activeOrder = db.activeOrders[alt1];
        targetKey = alt1;
      } else if (db.activeOrders[alt2]) {
        activeOrder = db.activeOrders[alt2];
        targetKey = alt2;
      }
    }
  }

  if (!activeOrder || !activeOrder.items || activeOrder.items.length === 0) {
    return res
      .status(400)
      .json({
        error: `Bàn ${tableId} hiện không có món ăn nào để thanh toán.`,
      });
  }

  const totalAmount = activeOrder.totalAmount;
  const finalDiscount = Number(discount || 0);
  const finalAmount = Math.max(0, totalAmount - finalDiscount);
  const receivedVal = Number(
    amountReceived !== undefined && amountReceived !== ""
      ? amountReceived
      : finalAmount,
  );

  const paymentRecord = {
    paymentId: "BILL_" + Date.now(),
    tableId: String(targetKey),
    tableName: activeOrder.tableName || `Bàn ${targetKey}`,
    items: activeOrder.items,
    originalAmount: totalAmount,
    discount: finalDiscount,
    finalAmount: finalAmount,
    paymentMethod: paymentMethod || "cash", // 'cash' | 'transfer'
    amountReceived: receivedVal,
    changeDue: Math.max(0, receivedVal - finalAmount),
    paidAt: new Date().toISOString(),
    customerNote: activeOrder.customerNote || "",
    notes: notes || "",
    cashier:
      cashier ||
      (db.currentShift && db.currentShift.cashierName
        ? db.currentShift.cashierName
        : "Quản lý"),
    shiftId:
      db.currentShift && db.currentShift.status === "open"
        ? db.currentShift.shiftId
        : null,
  };

  if (!db.paymentHistory) db.paymentHistory = [];
  db.paymentHistory.unshift(paymentRecord);

  // Clear active order for this table (clean all format variations)
  delete db.activeOrders[targetKey];
  delete db.activeOrders[String(tableId)];
  const num = parseInt(tableId, 10);
  if (!isNaN(num)) {
    delete db.activeOrders[String(num)];
    delete db.activeOrders[String(num).padStart(2, "0")];
  }
  saveDB(db);

  // Realtime broadcast:
  // Notify customer web for this table room (both 'table_1' and 'table_01' to guarantee arrival)
  const roomsToNotify = new Set([`table_${targetKey}`, `table_${tableId}`]);
  if (!isNaN(num)) {
    roomsToNotify.add(`table_${num}`);
    roomsToNotify.add(`table_${String(num).padStart(2, "0")}`);
  }

  roomsToNotify.forEach((room) => {
    io.to(room).emit("payment_completed", {
      tableId: String(targetKey),
      message: `Bàn ${targetKey} đã thanh toán thành công! Cảm ơn quý khách đã dùng bữa.`,
      bill: paymentRecord,
    });
  });

  // Also broadcast general cleared event to ensure all client sockets for this table reset
  io.emit("table_order_cleared", {
    tableId: String(targetKey),
  });

  // Notify Admin room that table is cleared and revenue updated
  io.to("admin_room").emit("table_paid_success", {
    tableId: String(targetKey),
    bill: paymentRecord,
    paymentHistoryLength: db.paymentHistory.length,
  });

  res.json({
    success: true,
    message: `Đã thanh toán thành công cho Bàn ${targetKey}`,
    bill: paymentRecord,
  });
});

// Helper: Compute live summary for a shift
function getShiftLiveSummary(shift, history) {
  if (!shift) return null;
  const startTs = new Date(shift.startTime).getTime();
  const endTs = shift.endTime ? new Date(shift.endTime).getTime() : Infinity;

  const shiftBills = (history || []).filter((b) => {
    if (b.shiftId && b.shiftId === shift.shiftId) return true;
    if (!b.paidAt) return false;
    const t = new Date(b.paidAt).getTime();
    return t >= startTs && t <= endTs;
  });

  const totalRevenue = shiftBills.reduce(
    (sum, b) => sum + (b.finalAmount || 0),
    0,
  );
  const cashBills = shiftBills.filter((b) => b.paymentMethod === "cash");
  const transferBills = shiftBills.filter(
    (b) => b.paymentMethod === "transfer",
  );
  const cashRevenue = cashBills.reduce(
    (sum, b) => sum + (b.finalAmount || 0),
    0,
  );
  const transferRevenue = transferBills.reduce(
    (sum, b) => sum + (b.finalAmount || 0),
    0,
  );
  const initialCash = Number(shift.initialCash || 0);
  const expectedCashInDrawer = initialCash + cashRevenue;

  const itemCounts = {};
  shiftBills.forEach((b) => {
    (b.items || []).forEach((it) => {
      if (!itemCounts[it.name]) {
        itemCounts[it.name] = {
          name: it.name,
          price: it.price || 0,
          count: 0,
          revenue: 0,
        };
      }
      itemCounts[it.name].count += it.quantity || 1;
      itemCounts[it.name].revenue += (it.price || 0) * (it.quantity || 1);
    });
  });

  const soldItems = Object.values(itemCounts).sort((a, b) => b.count - a.count);

  return {
    totalRevenue,
    cashRevenue,
    cashBillsCount: cashBills.length,
    transferRevenue,
    transferBillsCount: transferBills.length,
    totalBills: shiftBills.length,
    initialCash,
    expectedCashInDrawer,
    soldItems,
    bills: shiftBills,
  };
}

// 11. Payment History and Revenue Analytics (Admin)
app.get("/api/history", (req, res) => {
  const db = getDB();
  const history = db.paymentHistory || [];

  // Calculate statistics
  const totalRevenue = history.reduce(
    (sum, h) => sum + (h.finalAmount || 0),
    0,
  );

  const today = new Date().toISOString().slice(0, 10);
  const todayOrders = history.filter(
    (h) => h.paidAt && h.paidAt.startsWith(today),
  );
  const todayRevenue = todayOrders.reduce(
    (sum, h) => sum + (h.finalAmount || 0),
    0,
  );
  const todayCashRevenue = todayOrders
    .filter((h) => h.paymentMethod === "cash")
    .reduce((sum, h) => sum + (h.finalAmount || 0), 0);
  const todayTransferRevenue = todayOrders
    .filter((h) => h.paymentMethod === "transfer")
    .reduce((sum, h) => sum + (h.finalAmount || 0), 0);

  // Item sales popularity (all time)
  const itemCounts = {};
  history.forEach((h) => {
    (h.items || []).forEach((it) => {
      if (!itemCounts[it.name]) {
        itemCounts[it.name] = {
          name: it.name,
          price: it.price || 0,
          count: 0,
          revenue: 0,
        };
      }
      itemCounts[it.name].count += it.quantity || 1;
      itemCounts[it.name].revenue += (it.price || 0) * (it.quantity || 1);
    });
  });

  const topItems = Object.values(itemCounts)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // Current Shift & Summary
  const currentShift = db.currentShift || null;
  const currentShiftSummary = currentShift
    ? getShiftLiveSummary(currentShift, history)
    : null;

  res.json({
    totalRevenue,
    todayRevenue,
    todayCashRevenue,
    todayTransferRevenue,
    totalBills: history.length,
    todayBills: todayOrders.length,
    activeTablesCount: Object.keys(db.activeOrders || {}).length,
    topItems,
    history,
    currentShift,
    currentShiftSummary,
    shiftsHistory: db.shiftsHistory || [],
  });
});

// 11.1 Shift Management APIs
// GET current active shift
app.get("/api/shifts/current", (req, res) => {
  const db = getDB();
  const currentShift = db.currentShift || null;
  const history = db.paymentHistory || [];
  const summary = currentShift
    ? getShiftLiveSummary(currentShift, history)
    : null;

  res.json({
    success: true,
    currentShift,
    summary,
    hasActiveShift: !!(currentShift && currentShift.status === "open"),
  });
});

// POST open a new shift
app.post("/api/shifts/open", (req, res) => {
  const { cashierName, initialCash, startNote } = req.body;
  const db = getDB();

  if (db.currentShift && db.currentShift.status === "open") {
    return res.status(400).json({
      success: false,
      error:
        "Hiện đang có một ca làm việc đang mở. Vui lòng chốt ca trước khi mở ca mới.",
    });
  }

  const shiftId = "SHIFT_" + Date.now();
  const newShift = {
    shiftId,
    cashierName: (cashierName || "Quản Lý Thu Ngân").trim(),
    startTime: new Date().toISOString(),
    initialCash: Math.max(0, Number(initialCash || 0)),
    startNote: (startNote || "").trim(),
    status: "open",
  };

  db.currentShift = newShift;
  saveDB(db);

  io.to("admin_room").emit("shift_updated", {
    type: "open",
    shift: newShift,
  });

  res.json({
    success: true,
    message: "Mở ca làm việc thành công",
    shift: newShift,
  });
});

// POST close current shift
app.post("/api/shifts/close", (req, res) => {
  const { cashDenominations, actualCashCount, closeNote } = req.body;
  const db = getDB();

  if (!db.currentShift || db.currentShift.status !== "open") {
    return res.status(400).json({
      success: false,
      error: "Hiện không có ca làm việc nào đang mở để chốt.",
    });
  }

  const shift = db.currentShift;
  const history = db.paymentHistory || [];
  const summary = getShiftLiveSummary(shift, history);

  const initialCash = Number(shift.initialCash || 0);
  const cashRevenue = summary.cashRevenue;
  const expectedCashInDrawer = initialCash + cashRevenue;

  // Actual cash physically counted
  const actualCash = Number(
    actualCashCount !== undefined && actualCashCount !== ""
      ? actualCashCount
      : expectedCashInDrawer,
  );
  // Actual cash generated during this shift (Actual in drawer - initial cash)
  const actualCashGenerated = actualCash - initialCash;
  // Difference (hao hut/thua thieu)
  const cashDifference = actualCash - expectedCashInDrawer;

  const endTime = new Date().toISOString();
  const closedShift = {
    shiftId: shift.shiftId,
    cashierName: shift.cashierName,
    startTime: shift.startTime,
    endTime,
    status: "closed",
    initialCash,
    startNote: shift.startNote || "",
    totalRevenue: summary.totalRevenue,
    cashRevenue: summary.cashRevenue,
    transferRevenue: summary.transferRevenue,
    totalBills: summary.totalBills,
    expectedCashInDrawer,
    actualCashCount: actualCash,
    actualCashGenerated,
    cashDifference,
    cashDenominations: cashDenominations || {},
    soldItems: summary.soldItems || [],
    billIds: (summary.bills || []).map((b) => b.paymentId),
    closeNote: (closeNote || "").trim(),
    closedAt: endTime,
  };

  if (!db.shiftsHistory) db.shiftsHistory = [];
  db.shiftsHistory.unshift(closedShift);
  db.currentShift = null;

  saveDB(db);

  io.to("admin_room").emit("shift_updated", {
    type: "close",
    shift: closedShift,
  });

  res.json({
    success: true,
    message: "Chốt ca làm việc thành công",
    shift: closedShift,
  });
});

// GET shifts history
app.get("/api/shifts/history", (req, res) => {
  const db = getDB();
  res.json({
    success: true,
    shifts: db.shiftsHistory || [],
  });
});

// GET specific shift details
app.get("/api/shifts/:shiftId", (req, res) => {
  const { shiftId } = req.params;
  const db = getDB();
  const allShifts = [
    ...(db.currentShift ? [db.currentShift] : []),
    ...(db.shiftsHistory || []),
  ];
  const shift = allShifts.find((s) => s.shiftId === shiftId);

  if (!shift) {
    return res
      .status(404)
      .json({ success: false, error: "Không tìm thấy ca làm việc." });
  }

  const history = db.paymentHistory || [];
  const summary = getShiftLiveSummary(shift, history);

  res.json({
    success: true,
    shift,
    summary,
  });
});

// 12. Generate QR code for a table
app.get("/api/qr/:tableId", async (req, res) => {
  const { tableId } = req.params;
  const num = parseInt(tableId, 10);
  const localIp = getLocalIp();

  let targetUrl = null;
  let manifest = [];
  const manifestPath = path.join(
    __dirname,
    "public",
    "qrcodes",
    "manifest.json",
  );

  // Kiểm tra nếu đã có link trong manifest.json
  try {
    if (fs.existsSync(manifestPath)) {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) || [];
      const found = manifest.find(
        (m) => m.tableId === num || String(m.tableId) === String(tableId),
      );
      if (found && found.targetUrl) {
        targetUrl = found.targetUrl;
      }
    }
  } catch (e) {}

  // Nếu bàn này chưa có trong manifest:
  // TỰ ĐỘNG kiểm tra xem hệ thống có đang dùng Ngrok / Online domain không để kế thừa link cho bàn mới
  if (!targetUrl) {
    let onlineBaseUrl = null;
    if (process.env.BASE_URL) {
      onlineBaseUrl = process.env.BASE_URL.replace(/\/+$/, "");
    } else if (manifest && manifest.length > 0) {
      // Tìm link online đã có từ các bàn trước (như bàn 1 đến bàn 10)
      const sample = manifest.find(
        (m) =>
          m.targetUrl &&
          (m.targetUrl.startsWith("https://") ||
            m.targetUrl.includes("ngrok") ||
            m.targetUrl.includes("loca.lt")),
      );
      if (sample && sample.targetUrl) {
        onlineBaseUrl = sample.targetUrl.split("/?")[0];
      }
    }

    if (onlineBaseUrl) {
      targetUrl = `${onlineBaseUrl}/?table=${num || tableId}`;
    } else {
      const host = req.get("host") || `${localIp}:${PORT}`;
      const protocol = req.protocol || "http";
      targetUrl = `${protocol}://${host}/?table=${encodeURIComponent(tableId)}`;
    }

    // Tự động tạo ảnh độ nét cao và lưu vào manifest.json để in được trọn bộ
    if (!isNaN(num) && num > 0) {
      const padNum = String(num).padStart(2, "0");
      const fileName = `ban_${padNum}.png`;
      const qrDir = path.join(__dirname, "public", "qrcodes");
      const filePath = path.join(qrDir, fileName);

      try {
        if (!fs.existsSync(qrDir)) fs.mkdirSync(qrDir, { recursive: true });
        await QRCode.toFile(filePath, targetUrl, {
          width: 600,
          margin: 2,
          errorCorrectionLevel: "H",
          color: { dark: "#0f172a", light: "#ffffff" },
        });

        const existingIdx = manifest.findIndex((m) => m.tableId === num);
        const itemData = {
          tableId: num,
          tableName: `Bàn ${padNum}`,
          fileName: fileName,
          fileUrl: `/qrcodes/${fileName}?t=${Date.now()}`,
          targetUrl: targetUrl,
        };
        if (existingIdx >= 0) {
          manifest[existingIdx] = itemData;
        } else {
          manifest.push(itemData);
        }
        manifest.sort((a, b) => a.tableId - b.tableId);
        fs.writeFileSync(
          manifestPath,
          JSON.stringify(manifest, null, 2),
          "utf-8",
        );
      } catch (saveErr) {
        console.warn("Lỗi tự động lưu file QR bàn mới:", saveErr.message);
      }
    }
  }

  try {
    const qrDataUrl = await QRCode.toDataURL(targetUrl, {
      width: 400,
      margin: 2,
      color: {
        dark: "#1e293b",
        light: "#ffffff",
      },
    });

    res.json({
      tableId,
      url: targetUrl,
      qrDataUrl,
    });
  } catch (err) {
    res.status(500).json({ error: "Không thể tạo mã QR" });
  }
});

// -------------------------------------------------------------
// SOCKET.IO REALTIME EVENTS
// -------------------------------------------------------------
io.on("connection", (socket) => {
  // Join Table Room (Customer Web)
  socket.on("join_table", ({ tableId }) => {
    if (!tableId) return;
    const strId = String(tableId);
    socket.join(`table_${strId}`);

    const num = parseInt(strId, 10);
    if (!isNaN(num)) {
      socket.join(`table_${num}`);
      socket.join(`table_${String(num).padStart(2, "0")}`);
    }

    socket.tableId = strId;

    // Send current active table order if any
    const db = getDB();
    let activeOrder = db.activeOrders ? db.activeOrders[strId] : null;
    if (!activeOrder && !isNaN(num)) {
      activeOrder =
        db.activeOrders[String(num)] ||
        db.activeOrders[String(num).padStart(2, "0")] ||
        null;
    }

    socket.emit("current_table_order", { tableId: strId, order: activeOrder });
  });

  // Join Admin Room (Admin Web)
  socket.on("join_admin", () => {
    socket.join("admin_room");
  });

  socket.on("disconnect", () => {
    // Handle socket disconnect if needed
  });
});

// Xử lý lỗi khởi động máy chủ (ví dụ trùng cổng 3000)
server.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\n❌ LỖI: Cổng ${PORT} hiện đang bị chiếm dụng bởi một tiến trình node khác đang chạy ngầm!`,
    );
    console.error(`👉 Cách khắc phục nhanh:`);
    console.error(
      `   1. Trong PowerShell: Get-Process node | Stop-Process -Force`,
    );
    console.error(`      (hoặc trong CMD:   taskkill /F /IM node.exe)`);
    console.error(`   2. Chạy lại: npm start\n`);
    process.exit(1);
  } else {
    console.error("Lỗi server:", err);
    process.exit(1);
  }
});

// Start Server
server.listen(PORT, "0.0.0.0", async () => {
  const localIp = getLocalIp();

  // Tự động kiểm tra: nếu mã QR hiện tại đang dùng link Online cố định thì giữ nguyên, không ghi đè lại bằng IP LAN
  try {
    const manifestPath = path.join(
      __dirname,
      "public",
      "qrcodes",
      "manifest.json",
    );
    let hasOnlineUrl = false;
    let currentOnlineUrl = null;
    if (fs.existsSync(manifestPath)) {
      try {
        const currentManifest = JSON.parse(
          fs.readFileSync(manifestPath, "utf-8"),
        );
        if (
          currentManifest &&
          currentManifest[0] &&
          currentManifest[0].targetUrl
        ) {
          const url = currentManifest[0].targetUrl;
          if (
            url.startsWith("https://") ||
            url.includes("ngrok") ||
            url.includes("loca.lt")
          ) {
            hasOnlineUrl = true;
            currentOnlineUrl = url.split("/?")[0];
          }
        }
      } catch (e) {}
    }

    if (process.env.BASE_URL) {
      await generateAllTableQRs(10, null, PORT, process.env.BASE_URL);
    } else if (hasOnlineUrl && currentOnlineUrl) {
      console.log(`📌 Giữ nguyên mã QR Online cố định: ${currentOnlineUrl}`);
    } else {
      await generateAllTableQRs(10, localIp, PORT);
    }
  } catch (err) {
    console.warn("Lỗi khi tự động cập nhật mã QR:", err.message);
  }

  console.log(`====================================================`);
  console.log(`🚀 HỆ THỐNG GỌI MÓN BẰNG MÃ QR ĐÃ KHỞI CHẠY`);
  console.log(`📱 Trang khách hàng (Menu): http://localhost:${PORT}/?table=1`);
  // console.log(`📱 Quét bằng điện thoại:    http://${localIp}:${PORT}/?table=1`);
  console.log(
    `💻 Trang quản trị (Admin):  http://localhost:${PORT}/admin.html`,
  );
  console.log(
    `🖨️  Trang in mã QR 10 bàn:   http://localhost:${PORT}/print-qr.html`,
  );
  console.log(`====================================================`);
});
