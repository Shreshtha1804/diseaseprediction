// frontend/script.js (final)
// Teal/Green themed Symptomate frontend with category grid, dark mode, PDF export (vector), animations, and slide-in chatbot.

const DATASET_FILE = "/mnt/data/Expanded_Dataset_with_common.csv"; // uploaded dataset path (toolchain may convert to url)
const BACK_SYMPTOMS = "http://127.0.0.1:5001/symptoms";
const BACK_PREDICT = "http://127.0.0.1:5001/predict";

let allSymptoms = [];
let categories = {};   // { categoryName: [sym1, sym2, ...] }
let selected = new Set();
window._lastPredictions = []; // store last predictions for PDF export

const CATEGORY_KEYWORDS = {
  "Respiratory": ["cough","sneezing","nasal","throat","wheezing","shortness","breathing","hoarse","coryza"],
  "Digestive": ["abdominal","stomach","nausea","vomit","diarr","regurgitation","heartburn","flatulence"],
  "Skin & Allergy": ["skin","rash","itch","acne","dermatitis","allergy","itching","hives"],
  "Neurological": ["headache","migraine","dizziness","seizures","memory","slurring","paresthesia"],
  "Pain & Musculoskeletal": ["pain","ache","cramps","stiffness","weakness","joint","muscle","back","shoulder","knee","hip"],
  "Ear/Nose/Throat": ["ear","eye","nasal","throat","tonsil","sinus","hearing","conjunctivitis"],
  "Urinary & Reproductive": ["urination","urinary","vaginal","penis","scrotum","breast","menstruation","uterine","prostate","urine"],
  "General": ["fever","fatigue","chills","weight","loss","tired","appetite","sweating","malaise"]
};

// DOM helpers
const categoryGrid = () => document.getElementById("categoryGrid");
const loadingEl = () => document.getElementById("loading");
const resultsSection = () => document.getElementById("results");
const resultsList = () => document.getElementById("resultsList");

// theme toggle controls
const body = document.body;
const themeToggle = document.getElementById("themeToggle");
const themeVisual = document.getElementById("themeVisual");

function setTheme(isDark){
  if(isDark) body.classList.add("dark"); else body.classList.remove("dark");
  if(themeVisual) themeVisual.style.justifyContent = isDark ? "flex-end" : "flex-start";
}
if(themeToggle) themeToggle.addEventListener("change", ()=> setTheme(themeToggle.checked));
setTheme(false); // default light

// pretty helper
const pretty = s => s.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());

// load symptoms endpoint (fallback to CSV header)
async function loadSymptoms(){
  try{
    const res = await fetch(BACK_SYMPTOMS);
    const data = await res.json();
    allSymptoms = data.symptoms || data;
  } catch(e){
    console.warn("Failed /symptoms; attempting dataset header fallback", e);
    try {
      const res2 = await fetch(DATASET_FILE);
      const text = await res2.text();
      const header = text.split("\n")[0] || "";
      allSymptoms = header.split(",").map(c => c.trim()).filter(c => c && c.toLowerCase() !== "diseases");
    } catch(err){
      console.error("Dataset fallback failed", err);
      allSymptoms = [];
    }
  }
  categorizeSymptoms();
  renderCategoryGrid();
}

// categorize symptoms using keywords; leftover -> Other
function categorizeSymptoms(){
  categories = {};
  Object.keys(CATEGORY_KEYWORDS).forEach(cat => categories[cat] = []);
  categories["Other"] = [];

  for(const s of allSymptoms){
    const lower = s.toLowerCase();
    let placed = false;
    for(const [cat, kws] of Object.entries(CATEGORY_KEYWORDS)){
      for(const kw of kws){
        if(lower.includes(kw)){
          categories[cat].push(s);
          placed = true;
          break;
        }
      }
      if(placed) break;
    }
    if(!placed) categories["Other"].push(s);
  }
}

// render each category card and chips
function renderCategoryGrid(){
  const grid = categoryGrid();
  grid.innerHTML = "";
  for(const [cat, syms] of Object.entries(categories)){
    const card = document.createElement("div");
    card.className = "category glass";
    const h = document.createElement("h4");
    h.textContent = `${cat} (${syms.length})`;
    h.style.fontWeight = 600;
    h.style.marginBottom = "8px";
    card.appendChild(h);

    const wrap = document.createElement("div");
    wrap.style.display = "flex";
    wrap.style.flexWrap = "wrap";
    wrap.style.gap = "8px";

    syms.sort((a,b)=>a.localeCompare(b));
    syms.forEach(sym => {
      const chip = document.createElement("div");
      chip.className = "chip";
      chip.textContent = pretty(sym);
      if(selected.has(sym)) chip.classList.add("selected");
      chip.onclick = ()=> {
        if(selected.has(sym)) selected.delete(sym); else selected.add(sym);
        renderCategoryGrid();
      };
      wrap.appendChild(chip);
    });

    card.appendChild(wrap);
    grid.appendChild(card);
  }
}

// search filter across categories
function filterSymptoms(){
  const q = document.getElementById("searchBox").value.trim().toLowerCase();
  if(!q){ categorizeSymptoms(); renderCategoryGrid(); return; }
  const newCats = {};
  for(const [cat, syms] of Object.entries(categories)){
    newCats[cat] = syms.filter(s => s.toLowerCase().includes(q));
  }
  const oldCats = categories;
  categories = newCats;
  renderCategoryGrid();
  categories = oldCats;
}

// clear selection
function clearAll(){ selected.clear(); renderCategoryGrid(); }

// smooth scroll
function scrollToSection(id){
  const el = document.getElementById(id);
  if(el) el.scrollIntoView({behavior:"smooth", block:"start"});
}

// predict: call backend
async function predict(){
  if(selected.size === 0){ alert("Please select some symptoms."); return; }
  loadingEl().classList.remove("hidden");
  resultsSection().classList.add("hidden");

  const payload = {
    symptoms: Array.from(selected),
    age: document.getElementById("age").value || "",
    gender: document.getElementById("gender").value || "",
    conditions: document.getElementById("conditions").value || ""
  };

  try{
    const res = await fetch(BACK_PREDICT, {
      method: "POST",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify(payload)
    });
    const json = await res.json();
    const preds = json.predictions || json.top3 || json;
    // normalize: ensure array of {name, prob}
    const normalized = (preds || []).slice(0,3).map(p => ({ name: p.name || p.disease || p, prob: (p.prob !== undefined) ? p.prob : (p.score || 0) }));
    window._lastPredictions = normalized;
    showResults(normalized);
  } catch(err){
    console.error("Predict error", err);
    alert("Prediction failed — check backend.");
  } finally {
    loadingEl().classList.add("hidden");
  }
}

// render results top3
function showResults(preds){
  resultsSection().classList.remove("hidden");
  const list = resultsList();
  list.innerHTML = "";
  if(!preds || preds.length === 0){
    list.innerHTML = "<div class='small'>No predictions returned.</div>";
    return;
  }
  preds.forEach((p, i) => {
    const row = document.createElement("div");
    row.className = "p-3 rounded-lg";
    row.style.background = "linear-gradient(90deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01))";
    row.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <div>
          <div style="font-weight:700">${i+1}. ${pretty(p.name)}</div>
          <div style="color:var(--muted-light);font-size:13px;margin-top:6px">Confidence: ${Math.round(p.prob*100)}%</div>
        </div>
        <div style="min-width:180px">
          <div style="height:10px;background:rgba(0,0,0,0.06);border-radius:8px;overflow:hidden;">
            <div style="height:10px;border-radius:8px;background:linear-gradient(90deg,var(--accent1),var(--accent2));width:${Math.round(p.prob*100)}%"></div>
          </div>
        </div>
      </div>
    `;
    list.appendChild(row);
  });
  // scroll to results
  scrollToSection('results');
}

// PDF Export (vector) — professional layout, includes top3 predictions
async function exportPDF(){
  if(!window._lastPredictions || window._lastPredictions.length === 0){
    alert("Please run prediction first to include results in the PDF.");
    return;
  }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({unit:"pt", format:"a4"});
  const width = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 60;

  // Title
  doc.setFontSize(20);
  doc.setTextColor(6,40,40);
  doc.text("Symptomate — Disease Prediction Report", margin, y);
  y += 20;
  doc.setFontSize(10);
  doc.setTextColor(110,110,110);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, y);
  y += 28;

  // Profile block
  doc.setFillColor(244, 255, 252);
  doc.roundedRect(margin, y, width - margin*2, 60, 6, 6, "F");
  doc.setFontSize(11);
  doc.setTextColor(10,40,40);
  const age = document.getElementById("age").value || "—";
  const gender = document.getElementById("gender").value || "—";
  const cond = document.getElementById("conditions").value || "—";
  doc.text(`Age: ${age}`, margin + 8, y + 22);
  doc.text(`Gender: ${gender}`, margin + 120, y + 22);
  doc.text(`Existing Conditions: ${cond}`, margin + 220, y + 22);
  y += 90;

  // Selected symptoms by category (two-column layout)
  doc.setFontSize(12);
  doc.setTextColor(10,40,40);
  doc.text("Selected Symptoms (by category):", margin, y);
  y += 16;

  const cols = 2;
  const colWidth = (width - margin*2) / cols - 12;
  let colIndex = 0;
  let startY = y;
  doc.setFontSize(10);
  for(const [cat, syms] of Object.entries(categories)){
    const sel = (syms || []).filter(s => selected.has(s));
    if(sel.length === 0) continue;
    const x = margin + colIndex*(colWidth + 12);
    doc.setFontSize(11);
    doc.setTextColor(20,90,85);
    doc.text(cat + ":", x, y);
    doc.setFontSize(10);
    let yy = y + 14;
    sel.forEach(s => {
      // wrap long names
      const text = "• " + pretty(s);
      doc.text(text, x + 6, yy);
      yy += 12;
      if(yy > doc.internal.pageSize.getHeight() - 120){
        doc.addPage();
        yy = 60;
      }
    });
    startY = Math.max(startY, yy);
    colIndex = (colIndex + 1) % cols;
    if(colIndex === 0) y = startY + 8;
  }
  y = Math.max(y, startY) + 8;

  // Top 3 predictions
  doc.setFontSize(13);
  doc.setTextColor(10,40,40);
  doc.text("Top Predictions:", margin, y);
  y += 18;
  doc.setFontSize(11);
  const preds = window._lastPredictions;
  preds.forEach((p, i) => {
    const name = pretty(p.name);
    const conf = Math.round(p.prob * 100);
    doc.text(`${i+1}. ${name}`, margin + 6, y);
    // draw bar
    const barX = margin + 260;
    const barW = 180;
    doc.setDrawColor(200);
    doc.rect(barX, y - 9, barW, 8, "S");
    doc.setFillColor(14,165,160);
    doc.rect(barX, y - 9, (conf/100) * barW, 8, "F");
    doc.text(`${conf}%`, barX + barW + 8, y);
    y += 22;
    if(y > doc.internal.pageSize.getHeight() - 80){
      doc.addPage();
      y = 60;
    }
  });

  doc.setFontSize(9);
  doc.setTextColor(120,120,120);
  doc.text("Generated by Symptomate — Confidential", margin, doc.internal.pageSize.getHeight() - 30);

  doc.save(`Symptomate_Report_${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.pdf`);
}

// Chatbot slide-in (Panel D)
const chatButton = document.getElementById("chatButton");
const chatPanel = document.getElementById("chatPanel");
const chatBody = document.getElementById("chatBody");
const chatInput = document.getElementById("chatInput");
const chatSend = document.getElementById("chatSend");

function openChat(){ chatPanel.classList.add("open"); chatPanel.setAttribute("aria-hidden","false"); }
function closeChat(){ chatPanel.classList.remove("open"); chatPanel.setAttribute("aria-hidden","true"); }

chatButton.addEventListener("click", ()=> {
  if(chatPanel.classList.contains("open")) closeChat(); else openChat();
});

chatSend.addEventListener("click", sendChatMessage);
chatInput.addEventListener("keydown", (e)=> { if(e.key === "Enter") sendChatMessage(); });

function appendBotMessage(text){
  const m = document.createElement("div");
  m.className = "chat-msg chat-bot";
  m.textContent = text;
  chatBody.appendChild(m);
  chatBody.scrollTop = chatBody.scrollHeight;
}
function appendUserMessage(text){
  const m = document.createElement("div");
  m.className = "chat-msg chat-user";
  m.textContent = text;
  chatBody.appendChild(m);
  chatBody.scrollTop = chatBody.scrollHeight;
}

function sendChatMessage(){
  const text = chatInput.value.trim();
  if(!text) return;
  appendUserMessage(text);
  chatInput.value = "";
  // very simple demo replies — you can later hook to real AI
  appendBotMessage("Let me analyze that...");

  setTimeout(()=> {
    // demo logic: if message contains 'cold' or symptoms, suggest Common Cold
    const l = text.toLowerCase();
    if(l.includes("cough") || l.includes("sneeze") || l.includes("sore") || l.includes("cold")){
      appendBotMessage("Common Cold or Allergic Rhinitis could match those symptoms. Run the predictor with selected symptoms for a data-driven result.");
    } else if(l.includes("fever") || l.includes("flu")){
      appendBotMessage("You might be experiencing a viral infection like Influenza. Please use the predictor and consult a clinician if symptoms are severe.");
    } else {
      appendBotMessage("I can help categorize symptoms, run predictions, or provide general guidance. Try: 'I have cough and sore throat'.");
    }
  }, 900);
}

// wire UI actions
document.getElementById("predictBtn").addEventListener("click", predict);
document.getElementById("downloadBtn").addEventListener("click", exportPDF);
document.getElementById("searchBox").addEventListener("input", filterSymptoms);

// initialization
loadSymptoms();