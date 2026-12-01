const fs = require('fs');
const path = require('path');

const DB_FILE = path.join(__dirname, 'database.json');

const initialCategories = [
  { id: 'all', name: 'Tất cả món', icon: '🍽️' },
  { id: 'main', name: 'Món chính', icon: '🍲' },
  { id: 'hotpot', name: 'Lẩu', icon: '🥘' },
  { id: 'bbq', name: 'Nướng', icon: '🥩' },
  { id: 'drinks', name: 'Nước uống', icon: '🍹' },
  { id: 'dessert', name: 'Tráng miệng', icon: '🍨' },
  { id: 'extras', name: 'Món thêm', icon: '🍚' }
];

const initialMenu = [
  // Món chính
  {
    id: 'food_1',
    name: 'Bò Lúc Lắc Khoai Tây Chiên',
    category: 'main',
    price: 135000,
    description: 'Thịt bò Mỹ cắt khối xào sốt tiêu đen đậm đà, ăn kèm khoai tây chiên giòn và xà lách.',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_2',
    name: 'Cơm Chiên Hải Sản Hoàng Kim',
    category: 'main',
    price: 95000,
    description: 'Cơm chiên hạt tơi vàng óng ánh với tôm, mực, trứng muối bùi béo và hành phi thơm lừng.',
    image: 'https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_3',
    name: 'Gà Hấp Lá Chanh Nửa Con',
    category: 'main',
    price: 150000,
    description: 'Gà ta thả vườn da giòn thịt ngọt thơm phức hương lá chanh, chấm muối tiêu chanh ớt.',
    image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_4',
    name: 'Sườn Heo Nướng Sốt BBQ',
    category: 'main',
    price: 165000,
    description: 'Sườn non tẩm ướp sốt BBQ đượm vị nướng than hoa mềm róc xương.',
    image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },

  // Lẩu
  {
    id: 'food_5',
    name: 'Lẩu Thái Hải Sản Chua Cay',
    category: 'hotpot',
    price: 289000,
    description: 'Nước dùng Tom Yum chua cay đậm đà, tôm sú tươi, mực lá, nghêu, nấm và rau ăn lẩu tổng hợp.',
    image: 'https://images.unsplash.com/photo-1555126634-323283e090fa?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_6',
    name: 'Lẩu Bò Ba Chỉ Nấm Kim Chi',
    category: 'hotpot',
    price: 279000,
    description: 'Bò Mỹ cuộn nấm kim châm, nước dùng kim chi cay dịu kèm đậu phụ non và mì trứng.',
    image: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_7',
    name: 'Lẩu Gà Lá É Phú Yên',
    category: 'hotpot',
    price: 260000,
    description: 'Đặc sản trứ danh thịt gà chắc ngọt, ớt hiểm cay nồng thơm lừng vị lá é tươi mát.',
    image: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },

  // Nướng
  {
    id: 'food_8',
    name: 'Bò Tảng Nướng Sốt Trứng Muối',
    category: 'bbq',
    price: 199000,
    description: 'Thăn bò ngoại nguyên tảng nướng xèo xèo chấm đẫm sốt trứng muối béo ngậy.',
    image: 'https://images.unsplash.com/photo-1558030006-450675393462?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_9',
    name: 'Tôm Sú Nướng Muối Ớt (8 con)',
    category: 'bbq',
    price: 145000,
    description: 'Tôm sú tươi sống bật tanh tách tẩm ướp muối ớt Tây Ninh nướng than hồng.',
    image: 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_10',
    name: 'Nầm Heo Nướng Sa Tế Giòn Sần Sật',
    category: 'bbq',
    price: 139000,
    description: 'Nầm heo sữa giòn sần sật ướp sa tế cay cay đậm đà khó cưỡng.',
    image: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_11',
    name: 'Hàu Sữa Nướng Mỡ Hành (6 con)',
    category: 'bbq',
    price: 110000,
    description: 'Hàu béo ngậy nướng mỡ hành đậu phộng giòn rụm kèm nước mắm chua ngọt.',
    image: 'https://images.unsplash.com/photo-1532550907401-a500c9a57435?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },

  // Nước uống
  {
    id: 'food_12',
    name: 'Trà Đào Cam Sả Tươi Mát',
    category: 'drinks',
    price: 35000,
    description: 'Hương sả thanh khiết kết hợp vị chua ngọt của cam tươi và miếng đào giòn ngọt.',
    image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_13',
    name: 'Trà Chanh Hoa Đậu Biếc',
    category: 'drinks',
    price: 30000,
    description: 'Sắc tím biếc lung linh mát lạnh, vị chua thanh giải ngấy món lẩu nướng.',
    image: 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_14',
    name: 'Bia Tiger Bạc Lon Lạnh',
    category: 'drinks',
    price: 25000,
    description: 'Tiger Crystal ướp lạnh sảng khoái cực đã.',
    image: 'https://images.unsplash.com/photo-1608270116641-766786a3d6cb?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_15',
    name: 'Nước Suối Lavie / Nước Ngọt',
    category: 'drinks',
    price: 15000,
    description: 'Coca, 7Up, Pepsi hoặc nước khoáng Lavie 500ml.',
    image: 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },

  // Tráng miệng
  {
    id: 'food_16',
    name: 'Panna Cotta Xoài Nhiệt Đới',
    category: 'dessert',
    price: 35000,
    description: 'Kem sữa béo mịn tan trong miệng quyện cùng sốt xoài tươi thơm phức.',
    image: 'https://images.unsplash.com/photo-1488477181946-6428a0291777?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: true
  },
  {
    id: 'food_17',
    name: 'Chè Khúc Bạch Hạnh Nhân',
    category: 'dessert',
    price: 40000,
    description: 'Từng viên khúc bạch thanh mát, nhãn tươi mọng nước và hạnh nhân lát rang giòn.',
    image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_18',
    name: 'Bánh Flan Caramel Cốt Dừa',
    category: 'dessert',
    price: 25000,
    description: 'Flan trứng gà mềm mịn đẫm nước cốt dừa và cà phê đá thơm béo.',
    image: 'https://images.unsplash.com/photo-1528975604071-b4dc52a2d18c?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },

  // Món thêm
  {
    id: 'food_19',
    name: 'Dĩa Bún Tươi / Mì Tôm Ăn Lẩu',
    category: 'extras',
    price: 15000,
    description: 'Dĩa bún sợi nhỏ hoặc 2 gói mì tôm cao cấp.',
    image: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_20',
    name: 'Nấm Kim Châm & Nấm Đùi Gà Thêm',
    category: 'extras',
    price: 30000,
    description: 'Đĩa nấm tươi sạch giòn ngọt ăn kèm lẩu nướng.',
    image: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  },
  {
    id: 'food_21',
    name: 'Đậu Hũ Non / Trứng Gà Ta',
    category: 'extras',
    price: 20000,
    description: '1 hộp đậu hũ non mềm hoặc 2 quả trứng gà ta ăn lẩu.',
    image: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?w=600&auto=format&fit=crop&q=80',
    available: true,
    isPopular: false
  }
];

function initDB() {
  if (!fs.existsSync(DB_FILE)) {
    const defaultData = {
      categories: initialCategories,
      menu: initialMenu,
      // activeOrders maps tableId -> { tableId, tableName, items: [...], note, totalAmount, updatedAt, status }
      activeOrders: {},
      // paymentHistory: array of finished orders
      paymentHistory: [],
      // settings
      settings: {
        restaurantName: 'Nhà Hàng Ẩm Thực Việt',
        address: '123 Đường Ẩm Thực, Quận 1, TP. Hồ Chí Minh',
        hotline: '0901 234 567',
        bankInfo: {
          bankName: 'MBBank',
          accountNumber: '999988889999',
          accountHolder: 'NHA HANG AM THUC VIET'
        }
      }
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(defaultData, null, 2), 'utf-8');
    return defaultData;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading database file, recreating:', err);
    return initDB();
  }
}

function getDB() {
  return initDB();
}

function saveDB(data) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error saving database:', err);
    return false;
  }
}

module.exports = {
  getDB,
  saveDB,
  initialCategories,
  initialMenu
};
