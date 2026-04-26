import { useState, useRef } from "react";

// O'zbek taomlari mahalliy bazasi (tez javob uchun)
const LOCAL_DB = {
  "palov": { carbs_per_100g: 22, portion_g: 300, portion_label: "1 kosa" },
  "osh": { carbs_per_100g: 22, portion_g: 300, portion_label: "1 kosa" },
  "lag'mon": { carbs_per_100g: 16, portion_g: 350, portion_label: "1 kosa" },
  "lagmon": { carbs_per_100g: 16, portion_g: 350, portion_label: "1 kosa" },
  "somsa": { carbs_per_100g: 23, portion_g: 120, portion_label: "1 ta" },
  "samsa": { carbs_per_100g: 23, portion_g: 120, portion_label: "1 ta" },
  "manti": { carbs_per_100g: 18, portion_g: 80, portion_label: "1 ta" },
  "chuchvara": { carbs_per_100g: 20, portion_g: 200, portion_label: "10 ta" },
  "non": { carbs_per_100g: 50, portion_g: 60, portion_label: "1 bo'lak" },
  "shurpa": { carbs_per_100g: 6, portion_g: 350, portion_label: "1 kosa" },
  "dimlama": { carbs_per_100g: 8, portion_g: 280, portion_label: "1 kosa" },
  "mastava": { carbs_per_100g: 12, portion_g: 320, portion_label: "1 kosa" },
  "qozon kabob": { carbs_per_100g: 3, portion_g: 200, portion_label: "1 porsiya" },
  "shashlik": { carbs_per_100g: 0, portion_g: 150, portion_label: "1 porsiya" },
  "guruch": { carbs_per_100g: 28, portion_g: 200, portion_label: "1 kosa" },
  "kartoshka": { carbs_per_100g: 17, portion_g: 150, portion_label: "1 o'rtacha" },
  "qatiq": { carbs_per_100g: 3, portion_g: 200, portion_label: "1 stakan" },
  "non lavash": { carbs_per_100g: 50, portion_g: 80, portion_label: "1 ta" },
};

const API = '/api/analyze';

export default function App() {
  const [screen, setScreen] = useState(() => {
    const s = localStorage.getItem('hamdam_settings');
    return s ? 'calc' : 'setup';
  });
  const [settings, setSettings] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hamdam_settings')) || { icr: '', target: '', isf: '2.5' }; }
    catch { return { icr: '', target: '', isf: '2.5' }; }
  });
  const [image, setImage] = useState(null);
  const [imageB64, setImageB64] = useState(null);
  const [imageType, setImageType] = useState('image/jpeg');
  const [loading, setLoading] = useState(false);
  const [foods, setFoods] = useState([]);
  const [totalCarbs, setTotalCarbs] = useState(0);
  const [shakar, setShakar] = useState('');
  const [result, setResult] = useState(null);
  const [manualText, setManualText] = useState('');
  const [history, setHistory] = useState([]);
  const [tab, setTab] = useState('calc');
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const fileRef = useRef();

  const S = typeof settings.icr === 'number' ? settings : (() => {
    try { return JSON.parse(localStorage.getItem('hamdam_settings')) || {}; } catch { return {}; }
  })();

  // Setup
  const startCalc = () => {
    const icr = parseFloat(settings.icr);
    const target = parseFloat(settings.target);
    const isf = parseFloat(settings.isf) || 2.5;
    if (!icr || icr < 1) { setError("ICR ni kiriting (masalan: 10)"); return; }
    if (!target) { setError("Maqsad shakar ni kiriting (masalan: 5.5)"); return; }
    const s = { icr, target, isf };
    localStorage.setItem('hamdam_settings', JSON.stringify(s));
    setSettings(s);
    setError('');
    setScreen('calc');
  };

  // File
  const handleFile = (e) => {
    const file = e.target.files[0]; if (!file) return;
    setImageType(file.type || 'image/jpeg');
    const reader = new FileReader();
    reader.onload = ev => {
      setImage(ev.target.result);
      setImageB64(ev.target.result.split(',')[1]);
    };
    reader.readAsDataURL(file);
  };

  // Analyze image
  const analyzeImage = async () => {
    if (!imageB64) return;
    setLoading(true); setFoods([]); setResult(null); setError(''); setNote('');
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'image', image: imageB64, mediaType: imageType })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      applyFoods(data.foods || [], data.note || '', data.total_carbs);
    } catch (err) {
      setError('Xatolik: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Manual search
  const manualSearch = async () => {
    const q = manualText.trim().toLowerCase();
    if (!q) return;

    // Mahalliy bazadan qidirish
    const key = Object.keys(LOCAL_DB).find(k => q.includes(k) || k.includes(q));
    if (key) {
      const f = LOCAL_DB[key];
      const carbs_total = Math.round(f.carbs_per_100g * f.portion_g / 100);
      applyFoods([{
        name: key,
        portion_g: f.portion_g,
        portion_label: f.portion_label,
        carbs_per_100g: f.carbs_per_100g,
        carbs_total
      }], '✓ Mahalliy baza', carbs_total);
      return;
    }

    // AI dan so'rash
    setLoading(true); setFoods([]); setResult(null); setError(''); setNote('');
    try {
      const res = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'text', text: q })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      applyFoods(data.foods || [], data.note || '', data.total_carbs);
    } catch (err) {
      setError('Xatolik: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const applyFoods = (foodList, n, total) => {
    setFoods(foodList);
    setNote(n);
    setTotalCarbs(total || foodList.reduce((s, f) => s + (f.carbs_total || 0), 0));
  };

  // Calc dose
  const calcDose = () => {
    const sh = parseFloat(shakar);
    if (!sh) { setError("Hozirgi shakar darajasini kiriting"); return; }
    if (!totalCarbs) { setError("Avval taomni kiriting"); return; }
    setError('');
    const { icr, target, isf } = S;
    const foodDose = totalCarbs / icr;
    const corrDose = (sh - target) / isf;
    const total = Math.max(0, foodDose + corrDose);
    const rounded = Math.round(total * 2) / 2;
    const r = { foodDose, corrDose, total: rounded, carbs: totalCarbs, shakar: sh };
    setResult(r);
    setHistory(h => [{
      ...r,
      time: new Date().toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })
    }, ...h]);
  };

  const reset = () => {
    setImage(null); setImageB64(null); setFoods([]);
    setTotalCarbs(0); setShakar(''); setResult(null);
    setManualText(''); setError(''); setNote('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const saveSettings = () => {
    const icr = parseFloat(settings.icr);
    const target = parseFloat(settings.target);
    const isf = parseFloat(settings.isf) || 2.5;
    if (!icr || !target) { setError('ICR va shakarni kiriting'); return; }
    const s = { icr, target, isf };
    localStorage.setItem('hamdam_settings', JSON.stringify(s));
    setSettings(s);
    setShowSettings(false);
    setError('');
  };

  // ── SETUP SCREEN ──
  if (screen === 'setup') return (
    <div style={s.wrap}>
      <header style={s.header}>
        <Logo />
      </header>
      <div style={s.main}>
        <h1 style={s.setupTitle}>Salom!<br />Men sizning <em style={{ color: '#00e5a0' }}>insulin yordamchingiz</em></h1>
        <p style={s.desc}>Shifokoringiz bergan raqamlarni kiriting. Bir marta — keyin har safar avtomatik.</p>
        {error && <Err>{error}</Err>}
        <F label="ICR" hint="1 birlik insulin nechta gramm uglevodni yopadi">
          <input style={s.input} type="number" placeholder="masalan: 10" value={settings.icr}
            onChange={e => setSettings(p => ({ ...p, icr: e.target.value }))} />
        </F>
        <F label="Maqsad qon shakari (mmol/L)">
          <input style={s.input} type="number" placeholder="masalan: 5.5" step="0.1" value={settings.target}
            onChange={e => setSettings(p => ({ ...p, target: e.target.value }))} />
        </F>
        <F label="ISF" hint="1 birlik insulin shakarni qancha tushiradi. Bilmasangiz: 2.5">
          <input style={s.input} type="number" placeholder="2.5" step="0.1" value={settings.isf}
            onChange={e => setSettings(p => ({ ...p, isf: e.target.value }))} />
        </F>
        <button style={s.btnPrimary} onClick={startCalc}>Boshlash →</button>
        <p style={{ fontSize: 11, color: 'rgba(232,237,242,0.25)', textAlign: 'center', lineHeight: 1.6 }}>
          Bu ilova tibbiy maslahat emas. Shifokoringiz bilan maslahatlashing.
        </p>
      </div>
    </div>
  );

  // ── MAIN APP ──
  return (
    <div style={s.wrap}>
      <header style={s.header}>
        <Logo />
        <button style={s.icrBtn} onClick={() => { setShowSettings(true); }}>
          ICR: {S.icr} ⚙
        </button>
      </header>

      {/* CALC TAB */}
      {tab === 'calc' && (
        <div style={s.main}>
          {error && <Err>{error}</Err>}

          {/* Upload */}
          {!image ? (
            <div style={s.uploadZone} onClick={() => fileRef.current.click()}>
              <input ref={fileRef} type="file" accept="image/*" capture="environment"
                style={{ display: 'none' }} onChange={handleFile} />
              <div style={{ fontSize: 40, marginBottom: 8 }}>📷</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 4 }}>Taomni rasmga oling</div>
              <div style={{ fontFamily: 'monospace', fontSize: 11, color: 'rgba(232,237,242,0.35)' }}>
                AI taomni taniydi va uglevodni hisoblaydi
              </div>
            </div>
          ) : (
            <div style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.07)', position: 'relative' }}>
              <img src={image} style={{ width: '100%', maxHeight: 240, objectFit: 'cover', display: 'block' }} alt="" />
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(7,8,10,.85) 0%, transparent 50%)', pointerEvents: 'none' }} />
              <div style={{ position: 'absolute', bottom: 10, right: 10, display: 'flex', gap: 8 }}>
                <button style={s.btnSm} onClick={reset}>🔄 O'zgartirish</button>
                <button style={{ ...s.btnSm, background: '#00e5a0', color: '#000', fontWeight: 700 }} onClick={analyzeImage}>
                  ✦ Tahlil qilish
                </button>
              </div>
            </div>
          )}

          {/* OR */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
            <span style={{ fontFamily: 'monospace', fontSize: 10, color: 'rgba(232,237,242,0.3)' }}>yoki qo'lda kiriting</span>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.07)' }} />
          </div>

          {/* Manual */}
          <div style={{ display: 'flex', gap: 8 }}>
            <input style={{ ...s.input, flex: 1, fontSize: 14, padding: '11px 14px' }}
              placeholder="palov, somsa, lag'mon..."
              value={manualText}
              onChange={e => setManualText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && manualSearch()} />
            <button style={{ ...s.btnPrimary, width: 'auto', padding: '0 18px', fontSize: 13 }}
              onClick={manualSearch}>
              Hisoblash
            </button>
          </div>

          {/* Loading */}
          {loading && (
            <div style={s.loadBox}>
              <div style={s.spin} />
              <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'rgba(232,237,242,0.4)' }}>
                Tahlil qilinmoqda...
              </span>
            </div>
          )}

          {/* Foods */}
          {foods.length > 0 && (
            <div style={{ ...s.card, animation: 'fadeIn .3s ease' }}>
              <div style={s.cardLbl}>✦ Taom tarkibi</div>
              {foods.map((f, i) => (
                <div key={i} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                  padding: '9px 0', borderBottom: i < foods.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none'
                }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{f.name}</div>
                    <div style={{ fontSize: 11, color: 'rgba(232,237,242,0.38)', marginTop: 2 }}>{f.portion_label} ({f.portion_g}g)</div>
                    <div style={{ fontSize: 10, fontFamily: 'monospace', color: 'rgba(0,229,160,0.45)', marginTop: 1 }}>
                      {f.carbs_per_100g}g uglevod / 100g
                    </div>
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: 18, fontWeight: 500, color: '#00e5a0' }}>
                    {f.carbs_total}g
                  </div>
                </div>
              ))}
              {note && <div style={{ fontSize: 10, fontFamily: 'monospace', color: 'rgba(232,237,242,0.25)', marginTop: 8 }}>{note}</div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: 10, marginTop: 6, borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <span style={{ fontFamily: 'monospace', fontSize: 10, color: 'rgba(232,237,242,0.35)', textTransform: 'uppercase', letterSpacing: '.08em' }}>Jami uglevod</span>
                <span style={{ fontFamily: 'monospace', fontSize: 26, fontWeight: 500, color: '#00e5a0' }}>{totalCarbs}g</span>
              </div>
            </div>
          )}

          {/* Shakar input */}
          {foods.length > 0 && (
            <F label="Hozirgi qon shakari (mmol/L)">
              <div style={{ display: 'flex', gap: 8 }}>
                <input style={{ ...s.input, flex: 1, fontSize: 24, textAlign: 'center' }}
                  type="number" step="0.1" min="1" max="30"
                  placeholder="masalan: 7.2"
                  value={shakar}
                  onChange={e => setShakar(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && calcDose()} />
                <button style={{ ...s.btnPrimary, width: 'auto', padding: '0 22px', fontSize: 18 }}
                  onClick={calcDose}>→</button>
              </div>
            </F>
          )}

          {/* Result */}
          {result && (
            <div style={{ ...s.card, border: '1px solid rgba(0,229,160,0.2)', animation: 'fadeIn .3s ease' }}>
              <div style={s.cardLbl}>Insulin dozasi</div>
              <div style={{ fontFamily: 'monospace', fontSize: 56, fontWeight: 500, lineHeight: 1, color: '#00e5a0', marginBottom: 16 }}>
                {result.total}
                <span style={{ fontSize: 16, color: 'rgba(232,237,242,0.35)', marginLeft: 6 }}>birlik</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <RRow label={`Taom dozasi  (${result.carbs}g ÷ ${S.icr})`}
                  val={result.foodDose.toFixed(1) + ' birlik'} col="#00e5a0" />
                <RRow label={`Tuzatish  (${result.shakar} → ${S.target})`}
                  val={(result.corrDose >= 0 ? '+' : '') + result.corrDose.toFixed(1) + ' birlik'}
                  col={result.corrDose >= 0 ? '#ffaa30' : '#00b4ff'} />
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', paddingTop: 8, marginTop: 2 }}>
                  <RRow label="Jami" val={result.total + ' birlik'} col="#00e5a0" bold />
                </div>
              </div>
              <div style={s.warn}>
                ⚠️ Bu taxminiy hisob. Shifokoringiz belgilagan dozadan foydalaning.
              </div>
            </div>
          )}
        </div>
      )}

      {/* HISTORY TAB */}
      {tab === 'history' && (
        <div style={s.main}>
          <div style={{ fontFamily: 'monospace', fontSize: 10, color: 'rgba(232,237,242,0.35)', textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 12 }}>
            Bugungi kirishlar
          </div>
          {history.length === 0 ? (
            <div style={{ textAlign: 'center', color: 'rgba(232,237,242,0.25)', fontSize: 14, padding: '3rem 0' }}>
              Hali kirish yo'q
            </div>
          ) : history.map((h, i) => (
            <div key={i} style={{ ...s.card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{h.carbs}g uglevod</div>
                <div style={{ fontFamily: 'monospace', fontSize: 10, color: 'rgba(232,237,242,0.35)', marginTop: 3 }}>
                  {h.time} · shakar {h.shakar}
                </div>
              </div>
              <div style={{ fontFamily: 'monospace', fontSize: 22, fontWeight: 500, color: '#00e5a0' }}>
                {h.total} birlik
              </div>
            </div>
          ))}
        </div>
      )}

      {/* BOTTOM NAV */}
      <nav style={s.nav}>
        {[['🍽️', 'Hisoblash', 'calc'], ['📋', 'Tarix', 'history']].map(([icon, label, t]) => (
          <button key={t} style={{ ...s.navBtn, color: tab === t ? '#00e5a0' : 'rgba(232,237,242,0.3)' }}
            onClick={() => setTab(t)}>
            <span style={{ fontSize: 22 }}>{icon}</span>
            {label}
          </button>
        ))}
      </nav>

      {/* SETTINGS MODAL */}
      {showSettings && (
        <div style={s.modalBg} onClick={e => e.target === e.currentTarget && setShowSettings(false)}>
          <div style={s.modal}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ fontFamily: "'DM Serif Display', serif", fontSize: 20 }}>Sozlamalar</h2>
              <button style={{ background: 'none', border: 'none', color: 'rgba(232,237,242,0.4)', fontSize: 20, cursor: 'pointer' }}
                onClick={() => setShowSettings(false)}>✕</button>
            </div>
            {error && <Err>{error}</Err>}
            <F label="ICR"><input style={s.input} type="number" value={settings.icr} onChange={e => setSettings(p => ({ ...p, icr: e.target.value }))} /></F>
            <F label="Maqsad shakar (mmol/L)"><input style={s.input} type="number" step="0.1" value={settings.target} onChange={e => setSettings(p => ({ ...p, target: e.target.value }))} /></F>
            <F label="ISF"><input style={s.input} type="number" step="0.1" value={settings.isf} onChange={e => setSettings(p => ({ ...p, isf: e.target.value }))} /></F>
            <button style={{ ...s.btnPrimary, marginTop: 8 }} onClick={saveSettings}>Saqlash</button>
          </div>
        </div>
      )}
    </div>
  );
}

// Helper components
const Logo = () => (
  <div style={{ fontFamily: "'DM Serif Display', serif", fontSize: 22 }}>
    Ham<em style={{ color: '#00e5a0', fontStyle: 'italic' }}>dam</em>
  </div>
);
const F = ({ label, hint, children }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
    <label style={{ fontFamily: 'monospace', fontSize: 10, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(0,229,160,0.65)' }}>{label}</label>
    {children}
    {hint && <span style={{ fontSize: 11, color: 'rgba(232,237,242,0.3)', lineHeight: 1.5 }}>{hint}</span>}
  </div>
);
const Err = ({ children }) => (
  <div style={{ padding: '10px 14px', background: 'rgba(255,80,80,0.07)', border: '1px solid rgba(255,80,80,0.2)', borderRadius: 4, fontSize: 13, color: 'rgba(255,120,120,0.9)', marginBottom: 4 }}>
    {children}
  </div>
);
const RRow = ({ label, val, col, bold }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
    <span style={{ color: 'rgba(232,237,242,0.4)' }}>{label}</span>
    <span style={{ fontFamily: 'monospace', color: col, fontWeight: bold ? 700 : 400, fontSize: bold ? 16 : 13 }}>{val}</span>
  </div>
);

const s = {
  wrap: { background: '#07080a', minHeight: '100vh', color: '#e8edf2', fontFamily: "'Syne', sans-serif", maxWidth: 480, margin: '0 auto' },
  header: { padding: '1rem 1.25rem', borderBottom: '1px solid rgba(255,255,255,0.07)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, background: '#07080a', zIndex: 50 },
  icrBtn: { fontFamily: 'monospace', fontSize: 11, color: 'rgba(232,237,242,0.45)', cursor: 'pointer', border: '1px solid rgba(255,255,255,0.09)', padding: '5px 12px', borderRadius: 20, background: 'transparent' },
  main: { padding: '1.25rem 1.25rem 90px', display: 'flex', flexDirection: 'column', gap: 12 },
  setupTitle: { fontFamily: "'DM Serif Display', serif", fontSize: 26, lineHeight: 1.3, marginBottom: 10 },
  desc: { fontSize: 14, color: 'rgba(232,237,242,0.45)', lineHeight: 1.7, marginBottom: 8 },
  input: { background: '#0f1114', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 4, padding: '12px 14px', color: '#e8edf2', fontFamily: "'Syne', sans-serif", fontSize: 18, width: '100%' },
  btnPrimary: { background: '#00e5a0', color: '#000', border: 'none', borderRadius: 4, padding: 14, fontFamily: "'Syne', sans-serif", fontSize: 14, fontWeight: 700, cursor: 'pointer', width: '100%' },
  btnSm: { fontFamily: 'monospace', fontSize: 10, padding: '7px 12px', borderRadius: 3, border: 'none', cursor: 'pointer', background: 'rgba(255,255,255,0.1)', color: '#e8edf2' },
  uploadZone: { border: '1.5px dashed rgba(0,229,160,0.18)', borderRadius: 6, padding: '2.5rem 1rem', textAlign: 'center', cursor: 'pointer', background: 'rgba(0,229,160,0.02)' },
  card: { background: '#0f1114', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 6, padding: '14px 16px' },
  cardLbl: { fontFamily: 'monospace', fontSize: 9, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(0,229,160,0.45)', marginBottom: 10 },
  loadBox: { display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', background: '#0f1114', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 6 },
  spin: { width: 16, height: 16, border: '2px solid rgba(255,255,255,0.08)', borderTopColor: '#00e5a0', borderRadius: '50%', animation: 'spin .8s linear infinite', flexShrink: 0 },
  warn: { marginTop: 12, padding: '10px 12px', background: 'rgba(255,170,48,0.05)', border: '1px solid rgba(255,170,48,0.18)', borderRadius: 3, fontSize: 11, color: 'rgba(255,170,48,0.75)', lineHeight: 1.5 },
  nav: { display: 'flex', borderTop: '1px solid rgba(255,255,255,0.07)', position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '100%', maxWidth: 480, background: '#07080a' },
  navBtn: { flex: 1, padding: '12px', border: 'none', background: 'transparent', fontFamily: 'monospace', fontSize: 10, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, letterSpacing: '.06em', transition: 'color .2s' },
  modalBg: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 100, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' },
  modal: { background: '#0f1114', borderRadius: '12px 12px 0 0', padding: '1.5rem', width: '100%', maxWidth: 480, borderTop: '1px solid rgba(255,255,255,0.09)' },
};
