export default async function handler(req, res) {
res.setHeader(‘Access-Control-Allow-Origin’, ‘*’);
res.setHeader(‘Access-Control-Allow-Methods’, ‘POST, OPTIONS’);
res.setHeader(‘Access-Control-Allow-Headers’, ‘Content-Type’);
if (req.method === ‘OPTIONS’) return res.status(200).end();
if (req.method !== ‘POST’) return res.status(405).json({ error: ‘Method not allowed’ });

const { type, text, image, mediaType } = req.body;

if (!process.env.OPENAI_API_KEY) {
return res.status(500).json({ error: ‘OPENAI_API_KEY sozlanmagan’ });
}

try {
const systemPrompt = Sen o'zbek taomlari bo'yicha dietolog ekspertsan. Har bir taom uchun 100 grammdagi ANIQ uglevod miqdorini bering. Manba: USDA FoodData Central va ilmiy tadqiqotlar. Faqat JSON qaytaring.;
let messages;

if (type === 'image') {
  // iOS HEIC va boshqa formatlarni jpeg ga normalize qilish
  const safeMediaType = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(mediaType)
    ? mediaType
    : 'image/jpeg';

  messages = [{
    role: 'user',
    content: [
      {
        type: 'image_url',
        image_url: {
          url: `data:${safeMediaType};base64,${image}`,
          detail: 'high'
        }
      },
      {
        type: 'text',
        text: `Bu rasmda qanday taomlar bor? Har birining aniq uglevod miqdorini bering.
Mashhur o’zbek taomlari uchun taxminiy uglevod:

- Palov (guruch+go’sht): 22g/100g
- Lag’mon: 16g/100g
- Somsa: 23g/100g
- Manti: 18g/100g
- Shashlik: 0g/100g
- Non: 50g/100g
- Shurpa: 6g/100g

JSON formatda qaytaring:
{
“foods”: [
{
“name”: “taom nomi o’zbek tilida”,
“portion_g”: 200,
“portion_label”: “1 porsiya”,
“carbs_per_100g”: 22,
“carbs_total”: 44
}
],
“total_carbs”: 44,
“note”: “izoh”
}`} ] }]; } else { messages = [{ role: 'user', content:`”${text}” taomining aniq uglevod miqdorini bering. O’zbek porsiyasi hajmida.

JSON:
{
“foods”: [
{
“name”: “${text}”,
“portion_g”: 250,
“portion_label”: “1 kosa”,
“carbs_per_100g”: 22,
“carbs_total”: 55
}
],
“total_carbs”: 55,
“note”: “manba”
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
  console.error('OpenAI error:', data.error);
  return res.status(400).json({ error: data.error.message });
}

const content = data.choices?.[0]?.message?.content;
if (!content) return res.status(500).json({ error: 'Javob kelmadi' });

const parsed = JSON.parse(content);
return res.status(200).json(parsed);
} catch (err) {
console.error(‘Handler error:’, err);
return res.status(500).json({ error: err.message });
}
}
