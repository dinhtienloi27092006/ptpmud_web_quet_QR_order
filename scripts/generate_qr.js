const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const os = require('os');

// Detect Wi-Fi / Physical LAN IP
function getLocalIp() {
  const interfaces = os.networkInterfaces();
  let candidate = null;
  for (const name of Object.keys(interfaces)) {
    const isVirtual = /vmnet|virtual|vbox|wsl|loopback/i.test(name);
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        if (!isVirtual) {
          return iface.address;
        }
        if (!candidate) candidate = iface.address;
      }
    }
  }
  return candidate || 'localhost';
}

const PORT = process.env.PORT || 3000;
const localIp = getLocalIp();
const QR_DIR = path.join(__dirname, '..', 'public', 'qrcodes');

if (!fs.existsSync(QR_DIR)) {
  fs.mkdirSync(QR_DIR, { recursive: true });
}

async function generateAllTableQRs(totalTables = 10, currentIp = null, port = null, customBaseUrl = null) {
  const ip = currentIp || getLocalIp();
  const p = port || PORT;
  const baseUrl = customBaseUrl ? customBaseUrl.replace(/\/+$/, '') : `http://${ip}:${p}`;

  const manifest = [];

  for (let i = 1; i <= totalTables; i++) {
    const tableNum = String(i).padStart(2, '0');
    const fileName = `ban_${tableNum}.png`;
    const filePath = path.join(QR_DIR, fileName);

    // Target URL for scanning with phone on Wi-Fi or Online Tunnel
    const targetUrl = `${baseUrl}/?table=${i}`;

    // Generate high resolution PNG
    await QRCode.toFile(filePath, targetUrl, {
      width: 600,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });

    manifest.push({
      tableId: i,
      tableName: `Bàn ${tableNum}`,
      fileName: fileName,
      fileUrl: `/qrcodes/${fileName}?t=${Date.now()}`,
      targetUrl: targetUrl
    });
  }

  // Save manifest.json so web admin / print page can load it easily
  fs.writeFileSync(path.join(QR_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf-8');
  return manifest;
}

if (require.main === module) {
  let tableCount = parseInt(process.argv[2], 10);
  let customBaseUrl = process.argv[3] || null;

  // Tự động kiểm tra manifest cũ xem có link ngrok/online không
  if (!customBaseUrl) {
    try {
      const manifestPath = path.join(QR_DIR, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
        if (Array.isArray(manifest) && manifest.length > 0) {
          if (!tableCount) tableCount = Math.max(10, manifest.length);
          const sample = manifest.find(m => m.targetUrl && (m.targetUrl.startsWith('https://') || m.targetUrl.includes('ngrok') || m.targetUrl.includes('loca.lt')));
          if (sample && sample.targetUrl) {
            customBaseUrl = sample.targetUrl.split('/?')[0];
          }
        }
      }
    } catch (e) {}
  }
  if (!tableCount) tableCount = 10;

  console.log(`\n======================================================`);
  console.log(`🚀 BẮT ĐẦU TẠO MÃ QR CHO ${tableCount} BÀN ĂN`);
  console.log(`🌐 Đường dẫn gốc: ${customBaseUrl || `http://${localIp}:${PORT}`}`);
  console.log(`📁 Thư mục lưu ảnh: ${QR_DIR}`);
  console.log(`======================================================\n`);

  generateAllTableQRs(tableCount, null, null, customBaseUrl).then(() => {
    console.log(`🎉 HOÀN TẤT! Đã cập nhật ${tableCount} ảnh mã QR mới nhất trong public/qrcodes/\n`);
  }).catch(err => {
    console.error('Lỗi khi tạo mã QR:', err);
    process.exit(1);
  });
}

module.exports = { generateAllTableQRs, getLocalIp };
