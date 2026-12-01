const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn, execSync } = require('child_process');
const { generateAllTableQRs } = require('./generate_qr');

const PORT = process.env.PORT || 3000;

function getNgrokUrl() {
  return new Promise((resolve) => {
    http.get('http://127.0.0.1:4040/api/tunnels', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.tunnels && json.tunnels.length > 0) {
            resolve(json.tunnels[0].public_url);
            return;
          }
        } catch (e) {}
        resolve(null);
      });
    }).on('error', () => resolve(null));
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function startNgrokTunnel() {
  console.log(`\n===============================================================`);
  console.log(`🌐 ĐANG KHỞI ĐỘNG ĐƯỜNG TRUYỀN ONLINE CỐ ĐỊNH QUA NGROK...`);
  console.log(`===============================================================\n`);

  // Check if ngrok is already running on port 4040
  let ngrokUrl = await getNgrokUrl();

  if (!ngrokUrl) {
    console.log(`🚀 Đang kích hoạt tiến trình ngrok trên cổng ${PORT}...`);
    const ngrokProc = spawn('ngrok', ['http', String(PORT), '--log=stdout'], {
      detached: false,
      stdio: 'ignore',
      shell: true
    });

    ngrokProc.on('error', (err) => {
      console.error('❌ Lỗi khởi động ngrok:', err.message);
    });

    // Wait up to 10 seconds for ngrok to establish tunnel
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      ngrokUrl = await getNgrokUrl();
      if (ngrokUrl) break;
    }
  }

  if (!ngrokUrl) {
    console.error(`❌ Chưa thể lấy được link Ngrok. Vui lòng kiểm tra lại ngrok.`);
    return;
  }

  console.log(`✅ KẾT NỐI ONLINE THÀNH CÔNG!`);
  console.log(`🔗 Link Web Online Cố Định:  ${ngrokUrl}`);
  console.log(`\n(Lưu ý: Lần đầu tiên mở link trên trình duyệt điện thoại, Ngrok sẽ`);
  console.log(`hiện nút màu xanh "Visit Site", bạn chỉ cần chạm vào nút "Visit Site"`);
  console.log(`là vào thẳng thực đơn, không cần gõ bất kỳ mật khẩu nào).\n`);

  // Tự động nhận diện số lượng bàn: từ tham số gõ vào (ví dụ: node scripts/online.js 20) hoặc từ manifest.json hiện có
  let tableCount = parseInt(process.argv[2], 10);
  if (!tableCount) {
    try {
      const manifestPath = path.join(__dirname, '..', 'public', 'qrcodes', 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        if (Array.isArray(manifest) && manifest.length > 0) {
          tableCount = Math.max(10, manifest.length);
        }
      }
    } catch (e) {}
  }
  if (!tableCount) tableCount = 10;

  console.log(`🔄 Đang cập nhật ${tableCount} mã QR theo đường link Ngrok mới nhất...`);
  await generateAllTableQRs(tableCount, null, PORT, ngrokUrl);
  console.log(`🎉 HOÀN TẤT! ${tableCount} mã QR đã được gắn cố định với tên miền:`);
  console.log(`👉 Bàn 01: ${ngrokUrl}/?table=1`);
  console.log(`👉 Bàn 02: ${ngrokUrl}/?table=2`);
  console.log(`👉 ...`);
  console.log(`👉 Bàn ${String(tableCount).padStart(2, '0')}: ${ngrokUrl}/?table=${tableCount}`);
  console.log(`\n🖨️  Mở trang in trọn bộ mã QR để dán bàn: http://localhost:${PORT}/print-qr.html`);
  console.log(`===============================================================`);
  console.log(`⚡ BÂY GIỜ BẠN CÓ THỂ IN MÃ QR NÀY VÀ DÁN LÊN BÀN DÙNG MÃI MÃI!`);
  console.log(`   Khách dùng Wi-Fi, 4G, 5G ở bất kỳ đâu đều quét được.`);
  console.log(`   (Giữ cửa sổ này mở khi nhà hàng mở cửa phục vụ)`);
  console.log(`===============================================================\n`);

  // Keep script alive indefinitely
  setInterval(() => {}, 1000 * 60 * 60);
}

startNgrokTunnel();
