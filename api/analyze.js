export default async function handler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { type, text, image, mediaType } = req.body;

  if (!process.env.OPENAI_API_KEY) {
    return res.status(500).json({ error: 'API key sozlanmagan' });
  }

  try {
    let messages;

    const systemPrompt = `Sen o'zbek taomlari bo'yicha ekspertsan. 
Har bir taom uchun 100 grammdagi aniq uglevod miqdorini bering.
Manba: USDA FoodData Central, O'zbekiston milliy oziq-ovqat tarkibi ma'lumotlari.
Faqat JSON qaytaring, boshqa hech narsa yo'q.`;

    if (type === 'image') {
      // Rasm tahlili
      messages = [{
        role: 'user',
        content: [
          {
            type: 'image_url',
            image_url: { url: `data:${mediaType};base64,${image}` }
          },
          {
            type: 'text',
            text: `Bu rasmda qanday taomlar bor? Har bir taom uchun aniq uglevod miqdorini bering.

O'zbek taomlari: palov (52g/100g), lag'mon (16g/100g), somsa (23g/100g), manti (18g/100g), non (50g/100g), shurpa (6g/100g), dimlama (8g/100g).

FAQAT JSON:
{
  "foods": [
    {
      "name": "taom nomi",
      "portion_g": 250,
      "portion_label": "1 kosa",
      "carbs_per_100g": 52,
      "carbs_total": 130
    }
  ],
  "total_carbs": 130,
  "note": "izoh"
}`
          }
        ]
      }];
    } else {
      // Matn orqali qidirish
      messages = [{
        role: 'user',
        content: `"${text}" taomi uchun aniq uglevod miqdorini bering. 
O'zbek porsiyasi hajmida hisoblang.

FAQAT JSON:
{
  "foods": [
    {
      "name": "${text}",
      "portion_g": 250,
      "portion_label": "1 kosa",
      "carbs_per_100g": 52,
      "carbs_total": 130
    }
  ],
  "total_carbs": 130,
  "note": "manba va izoh"
}`
      }];
    }

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: type === 'image' ? 'gpt-4o' : 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages
        ],
        max_tokens: 800,
        response_format: { type: 'json_object' }
      })
    });

    const data = await response.json();

    if (data.error) {
      return res.status(400).json({ error: data.error.message });
    }

    const content = data.choices?.[0]?.message?.content;
    if (!content) return res.status(500).json({ error: 'Javob kelmadi' });

    const parsed = JSON.parse(content);
    return res.status(200).json(parsed);

  } catch (err) {
    console.error('Analyze error:', err);
    return res.status(500).json({ error: err.message });
  }
}
