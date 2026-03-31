// ============================================================
// FormaPro AI — Frontend Logic
// ============================================================

const API_BASE = window.location.origin;

// Cached DOM refs
const form = document.getElementById('generateForm');
const submitBtn = document.getElementById('submitBtn');
const btnText = submitBtn.querySelector('.btn-text');
const btnLoading = submitBtn.querySelector('.btn-loading');
const errorBanner = document.getElementById('errorBanner');
const errorMessage = document.getElementById('errorMessage');
const formSection = document.getElementById('formSection');
const resultsSection = document.getElementById('resultsSection');

// Current result data for export
let currentProgramme = null;

// ---------------------------------------------------------------------------
// Form submission
// ---------------------------------------------------------------------------
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  hideError();

  const data = Object.fromEntries(new FormData(form));

  // Validation
  if (!data.titre?.trim()) return showError('Veuillez saisir un titre de formation.');
  if (!data.objectifs?.trim()) return showError('Veuillez saisir les objectifs pédagogiques.');

  setLoading(true);

  try {
    const res = await fetch(`${API_BASE}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();

    if (!res.ok) {
      throw new Error(result.error || `Erreur serveur (${res.status})`);
    }

    currentProgramme = result.programme;
    renderResults(result.programme);
    resultsSection.style.display = 'block';
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (result.remaining != null) {
      console.log(`Générations restantes ce mois : ${result.remaining}`);
    }
  } catch (err) {
    showError(err.message);
  } finally {
    setLoading(false);
  }
});

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function renderResults(prog) {
  renderProgramme(prog.programmeFormation);
  renderFiche(prog.fichePedagogique);
  renderDeroule(prog.deroulePedagogique);
  renderEvaluation(prog.modalitesEvaluation);
  renderSupports(prog.supportsRessources);
}

function renderProgramme(p) {
  if (!p) return;
  let html = '';

  if (p.objectifsOperationnels?.length) {
    html += '<h4>🎯 Objectifs opérationnels</h4><ul>';
    p.objectifsOperationnels.forEach(o => html += `<li>${esc(o)}</li>`);
    html += '</ul>';
  }

  if (p.contenuParModule?.length) {
    html += '<h4>📖 Contenu par module</h4>';
    p.contenuParModule.forEach(m => {
      html += `<h4>${esc(m.titre)} <span class="tag">${esc(m.duree)}</span></h4><ul>`;
      (m.contenu || []).forEach(c => html += `<li>${esc(c)}</li>`);
      html += '</ul>';
    });
  }

  if (p.methodePedagogique) {
    html += `<h4>🧩 Méthode pédagogique</h4><p>${esc(p.methodePedagogique)}</p>`;
  }
  if (p.modalitesEvaluation) {
    html += `<h4>📊 Modalités d'évaluation</h4><p>${esc(p.modalitesEvaluation)}</p>`;
  }

  document.getElementById('content-programme').innerHTML = html;
}

function renderFiche(f) {
  if (!f) return;
  let html = '';
  const fields = [
    ['approchePedagogique', '🎓 Approche pédagogique'],
    ['prerequis', '📋 Prérequis'],
    ['publicVise', '👥 Public visé'],
    ['moyensTechniques', '🖥️ Moyens techniques'],
    ['encadrement', '👨‍🏫 Encadrement']
  ];
  fields.forEach(([key, label]) => {
    if (f[key]) html += `<h4>${label}</h4><p>${esc(f[key])}</p>`;
  });
  document.getElementById('content-fiche').innerHTML = html;
}

function renderDeroule(d) {
  if (!d?.length) return;
  let html = '';
  d.forEach(day => {
    html += `<div class="day-block">`;
    html += `<div class="day-title">${esc(day.jour)}</div>`;
    html += `<div class="sequence-header">
      <span>Horaire</span><span>Activité</span><span>Méthode</span><span>Support</span>
    </div>`;
    (day.sequences || []).forEach(s => {
      html += `<div class="sequence-row">
        <span class="sequence-label">${esc(s.horaire)}</span>
        <span>${esc(s.activite)}</span>
        <span>${esc(s.methode)}</span>
        <span>${esc(s.support)}</span>
      </div>`;
    });
    html += '</div>';
  });
  document.getElementById('content-deroule').innerHTML = html;
}

function renderEvaluation(ev) {
  if (!ev) return;
  let html = '';
  const fields = [
    ['evaluationAmont', '📝 Évaluation amont'],
    ['evaluationFormative', '🔄 Évaluation formative'],
    ['evaluationSommative', '🏆 Évaluation sommative'],
    ['evaluationSatisfaction', '😊 Évaluation de satisfaction']
  ];
  fields.forEach(([key, label]) => {
    if (ev[key]) html += `<h4>${label}</h4><p>${esc(ev[key])}</p>`;
  });
  document.getElementById('content-evaluation').innerHTML = html;
}

function renderSupports(s) {
  if (!s?.length) return;
  let html = '<ul>';
  s.forEach(item => html += `<li>${esc(item)}</li>`);
  html += '</ul>';
  document.getElementById('content-supports').innerHTML = html;
}

// ---------------------------------------------------------------------------
// Copy & Export
// ---------------------------------------------------------------------------
function copySection(section) {
  const contentEl = document.getElementById(`content-${section}`);
  if (!contentEl) return;

  const text = contentEl.innerText;
  navigator.clipboard.writeText(text).then(() => {
    const btn = contentEl.closest('.result-card').querySelector('.btn-copy');
    btn.classList.add('copied');
    btn.textContent = '✓ Copié !';
    setTimeout(() => {
      btn.classList.remove('copied');
      btn.textContent = '📋 Copier';
    }, 2000);
  });
}

function exportAllAsText() {
  if (!currentProgramme) return;
  const sections = document.querySelectorAll('.result-card');
  let text = '═══════════════════════════════════════\n';
  text += '  PROGRAMME DE FORMATION — FormaPro AI\n';
  text += '═══════════════════════════════════════\n\n';

  sections.forEach(card => {
    const title = card.querySelector('h3')?.innerText || '';
    const body = card.querySelector('.card-body')?.innerText || '';
    text += `${'─'.repeat(40)}\n${title}\n${'─'.repeat(40)}\n\n${body}\n\n`;
  });

  text += '═══════════════════════════════════════\n';
  text += `Généré par FormaPro AI — ${new Date().toLocaleDateString('fr-FR')}\n`;

  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `programme-formation-${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function generateNew() {
  resultsSection.style.display = 'none';
  formSection.scrollIntoView({ behavior: 'smooth' });
  currentProgramme = null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function setLoading(loading) {
  submitBtn.disabled = loading;
  btnText.style.display = loading ? 'none' : '';
  btnLoading.style.display = loading ? 'inline-flex' : 'none';
}

function showError(msg) {
  errorMessage.textContent = msg;
  errorBanner.style.display = 'flex';
  errorBanner.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function hideError() {
  errorBanner.style.display = 'none';
}

function esc(str) {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = String(str);
  return d.innerHTML;
}
