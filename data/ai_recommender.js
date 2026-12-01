const https = require('https');

// Helper to format currency in VND
function formatVND(amount) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
}

const SUPPORTED_GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-pro-preview',
  'gemini-flash-latest'
];

/**
 * Call Gemini generateContent API with model fallback
 */
function callGeminiGenerate({ apiKey, prompt, systemInstruction = '', responseSchemaJson = false }) {
  return new Promise(async (resolve, reject) => {
    let lastError = null;

    for (const model of SUPPORTED_GEMINI_MODELS) {
      try {
        const result = await makeGeminiRequest({
          apiKey,
          model,
          prompt,
          systemInstruction,
          responseSchemaJson
        });
        if (result) return resolve(result);
      } catch (err) {
        lastError = err;
        console.warn(`Model ${model} failed, trying next...:`, err.message);
      }
    }

    reject(lastError || new Error('All Gemini models failed'));
  });
}

function makeGeminiRequest({ apiKey, model, prompt, systemInstruction, responseSchemaJson }) {
  return new Promise((resolve, reject) => {
    const contents = [{ parts: [{ text: prompt }] }];

    const bodyObj = {
      contents,
      generationConfig: {
        temperature: 0.6
      }
    };

    if (systemInstruction) {
      bodyObj.systemInstruction = {
        parts: [{ text: systemInstruction }]
      };
    }

    if (responseSchemaJson) {
      bodyObj.generationConfig.responseMimeType = 'application/json';
    }

    const requestBody = JSON.stringify(bodyObj);

    const options = {
      hostname: 'generativelanguage.googleapis.com',
      path: `/v1beta/models/${model}:generateContent?key=${apiKey}`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(requestBody)
      },
      timeout: 12000
    };

    const req = https.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          if (res.statusCode >= 400) {
            return reject(new Error(`Google API ${res.statusCode}: ${data.substring(0, 150)}`));
          }
          const parsed = JSON.parse(data);
          const rawText = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!rawText) return reject(new Error('No response text'));
          resolve(rawText);
        } catch (e) {
          reject(e);
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
    req.write(requestBody);
    req.end();
  });
}

/**
 * Interactive Conversational Chat with AI
 */
async function chatWithAi({ message, history = [], menu = [], restaurantName = 'Nhà Hàng Ẩm Thực', apiKey = '' }) {
  const availableMenu = menu.filter(m => m.available !== false);
  const geminiKey = apiKey || process.env.GEMINI_API_KEY;

  if (geminiKey) {
    try {
      const menuSlim = availableMenu.map(m => ({
        id: m.id,
        name: m.name,
        category: m.category,
        price: m.price,
        description: m.description || ''
      }));

      const systemPrompt = `Bạn là Trợ Lý Ẩm Thực AI thông minh, nhiệt tình và sành ăn của "${restaurantName}".
Nhiệm vụ: Trò chuyện và tư vấn món ăn ngon, phối combo theo ngân sách, khẩu vị, số người hoặc giải đáp thắc mắc cho thực khách.

Thực đơn hiện có của quán (CHỈ ĐƯỢC CHỌN MÓN TỪ DANH SÁCH NÀY):
${JSON.stringify(menuSlim)}

QUY TẮC PHẢN HỒI:
1. Luôn trả lời bằng tiếng Việt thân thiện, tự nhiên, hiếu khách, xưng "mình" hoặc "em" và gọi khách là "bạn" hoặc "quý khách".
2. Nếu khách hỏi về món ăn, ngân sách, gợi ý combo, hãy chọn các món phù hợp trong thực đơn và gợi ý lý do vì sao nên thử.
3. Nếu khách có ngân sách, tổng tiền combo gợi ý KHÔNG ĐƯỢC VƯỢT QUÁ ngân sách của khách.
4. Bắt buộc trả về đúng định dạng JSON:
{
  "reply": "Nội dung câu trả lời trò chuyện tự nhiên của bạn...",
  "suggestedDishes": [
    { "id": "id_món_trong_thực_đơn", "quantity": 1, "reason": "Lý do ngắn gọn gợi ý món này" }
  ]
}
Nếu khách chỉ chào hỏi xã giao hoặc hỏi không liên quan đến chọn món, suggestedDishes có thể để mảng rỗng [].`;

      // Build conversation history text
      let historyText = '';
      if (Array.isArray(history) && history.length > 0) {
        historyText = 'Lịch sử cuộc trò chuyện trước đó:\n' + history.slice(-4).map(h => `${h.role === 'user' ? 'Khách' : 'AI'}: ${h.text}`).join('\n') + '\n\n';
      }

      const userPrompt = `${historyText}Khách nhắn: "${message}"\nHãy trả lời bằng JSON theo đúng cấu trúc yêu cầu.`;

      const raw = await callGeminiGenerate({
        apiKey: geminiKey,
        prompt: userPrompt,
        systemInstruction: systemPrompt,
        responseSchemaJson: true
      });

      const cleanJson = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
      const parsed = JSON.parse(cleanJson);

      // Match dish details
      const validDishes = [];
      let totalCombo = 0;
      for (const item of (parsed.suggestedDishes || [])) {
        const dishId = typeof item === 'string' ? item : item.id;
        const dish = availableMenu.find(m => m.id === dishId || m.name.toLowerCase() === String(dishId).toLowerCase());
        if (dish) {
          const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
          validDishes.push({
            id: dish.id,
            name: dish.name,
            price: dish.price,
            image: dish.image,
            category: dish.category,
            quantity: qty,
            reason: item.reason || 'Món ngon được AI tuyển chọn'
          });
          totalCombo += dish.price * qty;
        }
      }

      return {
        success: true,
        source: 'gemini',
        reply: parsed.reply || 'Dạ, mình đã tìm thấy những món rất phù hợp với bạn đây ạ!',
        suggestedDishes: validDishes,
        totalCombo
      };

    } catch (err) {
      console.warn('⚠️ Gemini Chat failed, falling back to smart local chatbot:', err.message);
    }
  }

  // Fallback Local Smart Chatbot
  return localSmartChat({ message, menu: availableMenu, restaurantName });
}

/**
 * Local Fallback Chat Engine (Regex & Heuristic)
 */
function localSmartChat({ message, menu, restaurantName }) {
  const msgLower = (message || '').toLowerCase();
  
  // Extract budget if mentioned (e.g. 200k, 250000, 300 ngàn, 150.000)
  let budget = null;
  const kMatch = msgLower.match(/(\d+)\s*(k|nghìn|ngàn)/);
  if (kMatch) {
    budget = parseInt(kMatch[1], 10) * 1000;
  } else {
    const numMatch = msgLower.match(/(\d{2,3})[.,]?(\d{3})/);
    if (numMatch) {
      budget = parseInt(numMatch[1] + numMatch[2], 10);
    }
  }

  // Extract people count
  let people = 2;
  const peopleMatch = msgLower.match(/(\d+)\s*(người|bạn|khách|đứa)/);
  if (peopleMatch) {
    people = parseInt(peopleMatch[1], 10);
  }

  // Detect preferences
  const wantsSpicy = msgLower.includes('cay') || msgLower.includes('tiêu') || msgLower.includes('sa tế');
  const wantsHotpot = msgLower.includes('lẩu') || msgLower.includes('nướng') || msgLower.includes('nướng lẩu');
  const wantsMild = msgLower.includes('thanh đạm') || msgLower.includes('ít dầu') || msgLower.includes('hấp') || msgLower.includes('canh');
  const wantsBeer = msgLower.includes('nhậu') || msgLower.includes('bia') || msgLower.includes('lai rai');

  let candidates = [...menu];
  let reply = '';
  const selected = [];

  if (budget) {
    let remaining = budget;
    // Pick main
    const mains = candidates.filter(m => ['main', 'hotpot', 'bbq'].includes(m.category) && m.price <= remaining);
    if (mains.length > 0) {
      let bestMain = mains[0];
      if (wantsSpicy) bestMain = mains.find(m => m.name.includes('Sa Tế') || m.name.includes('Chua Cay')) || bestMain;
      if (wantsHotpot) bestMain = mains.find(m => m.category === 'hotpot' || m.category === 'bbq') || bestMain;
      selected.push({ ...bestMain, quantity: 1, reason: 'Món chính thơm ngon đậm đà' });
      remaining -= bestMain.price;
    }

    // Pick drinks
    const drinks = candidates.filter(m => m.category === 'drinks' && m.price <= remaining);
    if (drinks.length > 0) {
      selected.push({ ...drinks[0], quantity: Math.min(people, 2), reason: 'Đồ uống thanh mát' });
      remaining -= drinks[0].price * Math.min(people, 2);
    }

    const total = selected.reduce((s, d) => s + d.price * d.quantity, 0);
    reply = `Dạ chào bạn! Với ngân sách khoảng ${formatVND(budget)} cho ${people} người, mình gợi ý bạn combo món ngon vừa tròn ${formatVND(total)} này nhé:`;
  } else if (wantsHotpot) {
    const hotpots = candidates.filter(m => m.category === 'hotpot' || m.category === 'bbq');
    selected.push(...hotpots.slice(0, 2).map(m => ({ ...m, quantity: 1, reason: 'Món lẩu/nướng đặc sắc nhất quán' })));
    reply = `Quán có các món lẩu và nướng nóng hổi, rất thích hợp đi theo nhóm bạn hoặc gia đình đây ạ:`;
  } else if (wantsSpicy) {
    const spicies = candidates.filter(m => (m.name + ' ' + (m.description || '')).toLowerCase().includes('cay') || m.name.includes('Sa Tế'));
    selected.push(...spicies.slice(0, 2).map(m => ({ ...m, quantity: 1, reason: 'Hương vị cay nồng đậm vị' })));
    reply = `Nếu bạn thích ăn cay tê đậm đà, quán mình có những món nổi tiếng ăn là mê này nhé:`;
  } else {
    // Default popular
    const populars = candidates.filter(m => m.isPopular);
    selected.push(...(populars.length > 0 ? populars.slice(0, 2) : candidates.slice(0, 2)).map(m => ({ ...m, quantity: 1, reason: 'Món ăn bán chạy được yêu thích nhất' })));
    reply = `Dạ chào bạn! Mình xin gợi ý những món ngon đặc trưng bán chạy nhất của ${restaurantName} để bạn tham khảo nhé:`;
  }

  const totalCombo = selected.reduce((s, d) => s + d.price * d.quantity, 0);

  return {
    success: true,
    source: 'smart_local',
    reply,
    suggestedDishes: selected,
    totalCombo
  };
}

/**
 * Standard Combo Generator (used by legacy /api/ai/recommend if needed)
 */
async function getAiRecommendation(params) {
  const { budget = 200000, people = 2, preferences = [], customNote = '', menu = [], apiKey = '' } = params;
  const userPrompt = `Ngân sách ${budget} VNĐ, ${people} người, sở thích: ${preferences.join(', ')}. Ghi chú: ${customNote}`;
  const res = await chatWithAi({
    message: userPrompt,
    menu,
    apiKey
  });

  return {
    success: res.success,
    source: res.source,
    greeting: res.reply,
    recommendedItems: res.suggestedDishes,
    totalPrice: res.totalCombo,
    budgetRemaining: Math.max(0, budget - res.totalCombo)
  };
}

module.exports = {
  chatWithAi,
  getAiRecommendation
};
