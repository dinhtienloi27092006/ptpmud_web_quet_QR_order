-- ============================================================
-- DATABASE SCRIPT: HE THONG QUET MA QR GOI MON AN NHA HANG
-- Tuong thich: MySQL 5.7+ / MySQL 8.0+ / MariaDB
-- ============================================================

CREATE DATABASE IF NOT EXISTS `qr_restaurant` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `qr_restaurant`;

-- 1. BANG DANH MUC MON AN (CATEGORIES)
DROP TABLE IF EXISTS `order_items`;
DROP TABLE IF EXISTS `payments`;
DROP TABLE IF EXISTS `orders`;
DROP TABLE IF EXISTS `menu_items`;
DROP TABLE IF EXISTS `categories`;
DROP TABLE IF EXISTS `restaurant_tables`;

CREATE TABLE `categories` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `icon` VARCHAR(10) DEFAULT '🍽️',
  `sort_order` INT DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. BANG THUC DON MON AN (MENU_ITEMS)
CREATE TABLE `menu_items` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `name` VARCHAR(255) NOT NULL,
  `category_id` VARCHAR(50) NOT NULL,
  `price` DECIMAL(12, 0) NOT NULL DEFAULT 0,
  `description` TEXT,
  `image` VARCHAR(500) DEFAULT NULL,
  `available` TINYINT(1) DEFAULT 1,
  `is_popular` TINYINT(1) DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. BANG BAN AN (RESTAURANT_TABLES)
CREATE TABLE `restaurant_tables` (
  `table_id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `table_name` VARCHAR(50) NOT NULL,
  `status` ENUM('empty', 'occupied', 'reserved') DEFAULT 'empty',
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. BANG DON GOI MON THEO BAN (ORDERS)
CREATE TABLE `orders` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `table_id` VARCHAR(50) NOT NULL,
  `customer_note` TEXT,
  `status` ENUM('active', 'completed', 'cancelled') DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables`(`table_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. BANG CHI TIET TUNG MON TRONG DON (ORDER_ITEMS)
CREATE TABLE `order_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `order_id` VARCHAR(50) NOT NULL,
  `food_id` VARCHAR(50) NOT NULL,
  `food_name` VARCHAR(255) NOT NULL,
  `price` DECIMAL(12, 0) NOT NULL,
  `quantity` INT NOT NULL DEFAULT 1,
  `note` VARCHAR(255) DEFAULT '',
  `status` ENUM('pending', 'confirmed', 'served') DEFAULT 'confirmed',
  `ordered_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`food_id`) REFERENCES `menu_items`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. BANG LICH SU THANH TOAN VA HOA DON (PAYMENTS)
CREATE TABLE `payments` (
  `id` VARCHAR(50) NOT NULL PRIMARY KEY,
  `order_id` VARCHAR(50) DEFAULT NULL,
  `table_id` VARCHAR(50) NOT NULL,
  `table_name` VARCHAR(50) NOT NULL,
  `original_amount` DECIMAL(12, 0) NOT NULL,
  `discount` DECIMAL(12, 0) DEFAULT 0,
  `final_amount` DECIMAL(12, 0) NOT NULL,
  `payment_method` ENUM('cash', 'transfer') DEFAULT 'cash',
  `amount_received` DECIMAL(12, 0) DEFAULT 0,
  `change_due` DECIMAL(12, 0) DEFAULT 0,
  `items_summary` TEXT,
  `cashier` VARCHAR(100) DEFAULT 'Quản lý',
  `paid_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- CHEN DU LIEU MAU BAN DAU
-- ============================================================

-- Danh muc
INSERT INTO `categories` (`id`, `name`, `icon`, `sort_order`) VALUES
('all', 'Tất cả món', '🍽️', 0),
('main', 'Món chính', '🍲', 1),
('hotpot', 'Lẩu', '🥘', 2),
('bbq', 'Nướng', '🥩', 3),
('drinks', 'Nước uống', '🍹', 4),
('dessert', 'Tráng miệng', '🍨', 5),
('extras', 'Món thêm', '🍚', 6);

-- Thuc don mau
INSERT INTO `menu_items` (`id`, `name`, `category_id`, `price`, `description`, `image`, `available`, `is_popular`) VALUES
('food_1', 'Bò Lúc Lắc Khoai Tây Chiên', 'main', 135000, 'Thịt bò Mỹ cắt khối xào sốt tiêu đen đậm đà, ăn kèm khoai tây chiên giòn và xà lách.', 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_2', 'Cơm Chiên Hải Sản Hoàng Kim', 'main', 95000, 'Cơm chiên hạt tơi vàng óng ánh với tôm, mực, trứng muối bùi béo và hành phi thơm lừng.', 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_3', 'Gà Hấp Lá Chanh Nửa Con', 'main', 150000, 'Gà ta thả vườn da giòn thịt ngọt thơm phức hương lá chanh, chấm muối tiêu chanh ớt.', 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=600&auto=format&fit=crop&q=80', 1, 0),
('food_5', 'Lẩu Thái Hải Sản Chua Cay', 'hotpot', 289000, 'Nước dùng Tom Yum chua cay đậm đà, tôm sú tươi, mực lá, nghêu, nấm và rau ăn lẩu tổng hợp.', 'https://images.unsplash.com/photo-1555126634-323283e090fa?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_6', 'Lẩu Bò Ba Chỉ Nấm Kim Chi', 'hotpot', 279000, 'Bò Mỹ cuộn nấm kim châm, nước dùng kim chi cay dịu kèm đậu phụ non và mì trứng.', 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_8', 'Bò Tảng Nướng Sốt Trứng Muối', 'bbq', 199000, 'Thăn bò ngoại nguyên tảng nướng xèo xèo chấm đẫm sốt trứng muối béo ngậy.', 'https://images.unsplash.com/photo-1558030006-450675393462?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_9', 'Tôm Sú Nướng Muối Ớt (8 con)', 'bbq', 145000, 'Tôm sú tươi sống bật tanh tách tẩm ướp muối ớt Tây Ninh nướng than hồng.', 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_12', 'Trà Đào Cam Sả Tươi Mát', 'drinks', 35000, 'Hương sả thanh khiết kết hợp vị chua ngọt của cam tươi và miếng đào giòn ngọt.', 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_14', 'Bia Tiger Bạc Lon Lạnh', 'drinks', 25000, 'Tiger Crystal ướp lạnh sảng khoái cực đã.', 'https://images.unsplash.com/photo-1608270116641-766786a3d6cb?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_16', 'Panna Cotta Xoài Nhiệt Đới', 'dessert', 35000, 'Kem sữa béo mịn tan trong miệng quyện cùng sốt xoài tươi thơm phức.', 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=600&auto=format&fit=crop&q=80', 1, 1),
('food_19', 'Dĩa Bún Tươi / Mì Tôm Ăn Lẩu', 'extras', 15000, 'Dĩa bún sợi nhỏ hoặc 2 gói mì tôm cao cấp.', 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=600&auto=format&fit=crop&q=80', 1, 0);

-- Danh sach 10 ban an
INSERT INTO `restaurant_tables` (`table_id`, `table_name`, `status`) VALUES
('1', 'Bàn 01', 'empty'),
('2', 'Bàn 02', 'empty'),
('3', 'Bàn 03', 'empty'),
('4', 'Bàn 04', 'empty'),
('5', 'Bàn 05', 'empty'),
('6', 'Bàn 06', 'empty'),
('7', 'Bàn 07', 'empty'),
('8', 'Bàn 08', 'empty'),
('9', 'Bàn 09', 'empty'),
('10', 'Bàn 10', 'empty');
