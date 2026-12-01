// ============================================================
// DATA/DB_MYSQL.JS - KẾT NỐI VÀ TRUY VẤN CƠ SỞ DỮ LIỆU MYSQL
// Cần cài đặt: npm install mysql2
// ============================================================

const mysql = require("mysql2/promise");

// Cấu hình kết nối MySQL (Có thể lấy từ biến môi trường .env)
const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "Loi270920062k6@",
  database: process.env.DB_NAME || "qr_restaurant",
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// 1. Kiểm tra kết nối MySQL
async function testConnection() {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Kết nối MySQL thành công tới CSDL "qr_restaurant"!');
    connection.release();
    return true;
  } catch (err) {
    console.error("❌ Lỗi kết nối MySQL:", err.message);
    return false;
  }
}

// 2. Lấy danh mục món ăn
async function getCategories() {
  const [rows] = await pool.query(
    "SELECT * FROM categories ORDER BY sort_order ASC",
  );
  return rows;
}

// 3. Lấy toàn bộ thực đơn
async function getMenu() {
  const [rows] = await pool.query(
    "SELECT * FROM menu_items ORDER BY created_at DESC",
  );
  return rows.map((item) => ({
    ...item,
    available: !!item.available,
    isPopular: !!item.is_popular,
  }));
}

// 4. Thêm món ăn mới vào MySQL
async function addMenuItem(food) {
  const query = `
    INSERT INTO menu_items (id, name, category_id, price, description, image, available, is_popular)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `;
  await pool.query(query, [
    food.id,
    food.name,
    food.category,
    food.price,
    food.description,
    food.image,
    food.available ? 1 : 0,
    food.isPopular ? 1 : 0,
  ]);
  return food;
}

// 5. Cập nhật món ăn
async function updateMenuItem(id, food) {
  const query = `
    UPDATE menu_items 
    SET name = ?, category_id = ?, price = ?, description = ?, image = ?, available = ?, is_popular = ?
    WHERE id = ?
  `;
  await pool.query(query, [
    food.name,
    food.category,
    food.price,
    food.description,
    food.image,
    food.available ? 1 : 0,
    food.isPopular ? 1 : 0,
    id,
  ]);
  return food;
}

// 6. Xoá món ăn
async function deleteMenuItem(id) {
  await pool.query("DELETE FROM menu_items WHERE id = ?", [id]);
  return true;
}

// 7. Lấy đơn hàng đang hoạt động của các bàn
async function getActiveOrders() {
  const query = `
    SELECT 
      o.id AS orderId,
      o.table_id AS tableId,
      t.table_name AS tableName,
      o.customer_note AS customerNote,
      o.created_at AS createdAt,
      oi.id AS itemId,
      oi.food_id AS foodId,
      oi.food_name AS foodName,
      oi.price,
      oi.quantity,
      oi.ordered_at AS orderedAt,
      oi.status
    FROM orders o
    JOIN restaurant_tables t ON o.table_id = t.table_id
    LEFT JOIN order_items oi ON o.id = oi.order_id
    WHERE o.status = 'active'
    ORDER BY oi.ordered_at ASC
  `;

  const [rows] = await pool.query(query);
  const activeOrders = {};

  for (const row of rows) {
    if (!activeOrders[row.tableId]) {
      activeOrders[row.tableId] = {
        orderId: row.orderId,
        tableId: String(row.tableId),
        tableName: row.tableName,
        customerNote: row.customerNote,
        createdAt: row.createdAt,
        items: [],
        totalAmount: 0,
      };
    }

    if (row.itemId) {
      activeOrders[row.tableId].items.push({
        id: row.foodId,
        name: row.foodName,
        price: Number(row.price),
        quantity: row.quantity,
        orderedAt: row.orderedAt,
        status: row.status,
      });
      activeOrders[row.tableId].totalAmount += Number(row.price) * row.quantity;
    }
  }

  return activeOrders;
}

// 8. Đặt món (Tạo mới hoặc thêm món vào đơn bàn)
async function placeOrder(tableId, items, customerNote = "") {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Kiểm tra xem bàn có đơn active nào chưa
    const [existingOrders] = await connection.query(
      'SELECT id FROM orders WHERE table_id = ? AND status = "active" LIMIT 1',
      [tableId],
    );

    let orderId;
    if (existingOrders.length > 0) {
      orderId = existingOrders[0].id;
      if (customerNote) {
        await connection.query(
          'UPDATE orders SET customer_note = CONCAT(IFNULL(customer_note,""), "; ", ?) WHERE id = ?',
          [customerNote, orderId],
        );
      }
    } else {
      orderId = "ORD_" + Date.now();
      await connection.query(
        'INSERT INTO orders (id, table_id, customer_note, status) VALUES (?, ?, ?, "active")',
        [orderId, tableId, customerNote],
      );
      // Đổi trạng thái bàn thành occupied (có khách)
      await connection.query(
        'UPDATE restaurant_tables SET status = "occupied" WHERE table_id = ?',
        [tableId],
      );
    }

    // Chèn danh sách món mới vào bảng order_items
    for (const it of items) {
      await connection.query(
        `INSERT INTO order_items (order_id, food_id, food_name, price, quantity, status)
         VALUES (?, ?, ?, ?, ?, "confirmed")`,
        [orderId, it.id, it.name, it.price, it.quantity],
      );
    }

    await connection.commit();
    return orderId;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

// 9. Thanh toán đơn hàng cho bàn
async function processPayment({
  tableId,
  paymentMethod,
  discount = 0,
  amountReceived = 0,
  cashier = "Quản lý",
}) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // Lấy thông tin đơn hàng hiện tại của bàn
    const [orders] = await connection.query(
      'SELECT id FROM orders WHERE table_id = ? AND status = "active" LIMIT 1',
      [tableId],
    );

    if (orders.length === 0) {
      throw new Error("Bàn không có đơn hàng đang hoạt động.");
    }

    const orderId = orders[0].id;

    // Lấy danh sách món để tính tổng tiền
    const [items] = await connection.query(
      "SELECT food_name, price, quantity FROM order_items WHERE order_id = ?",
      [orderId],
    );

    const originalAmount = items.reduce(
      (sum, it) => sum + Number(it.price) * it.quantity,
      0,
    );
    const finalAmount = Math.max(0, originalAmount - Number(discount));
    const changeDue = Math.max(0, Number(amountReceived) - finalAmount);
    const itemsSummary = items
      .map((it) => `${it.food_name} (x${it.quantity})`)
      .join(", ");

    const paymentId = "BILL_" + Date.now();

    // 1. Lưu hóa đơn vào bảng payments
    await connection.query(
      `INSERT INTO payments 
       (id, order_id, table_id, table_name, original_amount, discount, final_amount, payment_method, amount_received, change_due, items_summary, cashier)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        orderId,
        tableId,
        `Bàn ${tableId}`,
        originalAmount,
        discount,
        finalAmount,
        paymentMethod,
        amountReceived,
        changeDue,
        itemsSummary,
        cashier,
      ],
    );

    // 2. Chuyển trạng thái đơn sang completed
    await connection.query(
      'UPDATE orders SET status = "completed" WHERE id = ?',
      [orderId],
    );

    // 3. Trả trạng thái bàn về empty (trống)
    await connection.query(
      'UPDATE restaurant_tables SET status = "empty" WHERE table_id = ?',
      [tableId],
    );

    await connection.commit();

    return {
      paymentId,
      tableId,
      finalAmount,
      paymentMethod,
      itemsSummary,
    };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

// 10. Lấy thống kê doanh thu & lịch sử thanh toán
async function getRevenueStats() {
  const [history] = await pool.query(
    "SELECT * FROM payments ORDER BY paid_at DESC",
  );

  const totalRevenue = history.reduce(
    (sum, h) => sum + Number(h.final_amount),
    0,
  );

  const today = new Date().toISOString().slice(0, 10);
  const todayBills = history.filter(
    (h) => h.paid_at && new Date(h.paid_at).toISOString().startsWith(today),
  );
  const todayRevenue = todayBills.reduce(
    (sum, h) => sum + Number(h.final_amount),
    0,
  );

  return {
    totalRevenue,
    todayRevenue,
    totalBills: history.length,
    todayBills: todayBills.length,
    history,
  };
}

module.exports = {
  pool,
  testConnection,
  getCategories,
  getMenu,
  addMenuItem,
  updateMenuItem,
  deleteMenuItem,
  getActiveOrders,
  placeOrder,
  processPayment,
  getRevenueStats,
};
