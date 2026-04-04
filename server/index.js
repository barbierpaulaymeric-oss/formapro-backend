require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, '..', 'client')));

// ---------------------------------------------------------------------------
// In-memory rate limiting – 3 free generations per email per calendar month
// ---------------------------------------------------------------------------
const usageMap = new Map(); // email -> { month: 'YYYY-MM', count: number }

function checkRateLimit(email) {
  if (!email) return { allowed: true };
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const entry = usageMap.get(email);
  if (!entry || entry.month !== month) {
    usageMap.set(email, { month, count: 1 });
    return { allowed: true, remaining: 2 };
  }
  if (entry.count >= 3) {
    return { allowed: false, remaining: 0 };
  }
  entry.count++;
  return { allowed: true, remaining: 3 - entry.count };
}

// ---------------------------------------------------------------------------
// Gemini prompt builder
// ---------------------------------------------------------------------------
function buildPrompt(data) {
  const {
    titre, domaine, dureeHeures, jours, publicVise, prerequis,
    objectifs, format, maxParticipants, niveau, notes
  } = data;

  return `Tu es un ingénieur pédagogique expert certifié Qualiopi. Génère un programme de formation professionnel complet en français.

INFORMATIONS DE LA FORMATION :
- Titre : ${titre}
- Domaine : ${domaine}
- Durée : ${dureeHeures} heures sur ${jours} jour(s)
- Public visé : ${publicVise}
- Prérequis : ${prerequis || 'Aucun'}
- Objectifs pédagogiques : ${objectifs}
- Format : ${format}
- Nombre maximum de participants : ${maxParticipants || 12}
- Niveau : ${niveau || 'Tous niveaux'}
${notes ? `- Notes complémentaires : ${notes}` : ''}

STRUCTURE JSON ATTENDUE — respecte EXACTEMENT ce schéma :

{
  "programmeFormation": {
    "objectifsOperationnels": ["objectif 1", "objectif 2", "..."],
    "contenuParModule": [
      {
        "titre": "Module 1 : ...",
        "duree": "Xh",
        "contenu": ["point 1", "point 2", "..."]
      }
    ],
    "methodePedagogique": "Description détaillée des méthodes pédagogiques actives utilisées",
    "modalitesEvaluation": "Description des modalités d'évaluation des acquis"
  },
  "fichePedagogique": {
    "approchePedagogique": "Description de l'approche pédagogique globale",
    "prerequis": "Prérequis détaillés",
    "publicVise": "Description détaillée du public cible",
    "moyensTechniques": "Liste des moyens techniques et pédagogiques mobilisés",
    "encadrement": "Profil et qualifications du/des formateur(s)"
  },
  "deroulePedagogique": [
    {
      "jour": "Jour 1",
      "sequences": [
        {
          "horaire": "09h00 - 10h30",
          "activite": "Titre de l'activité",
          "methode": "Méthode pédagogique utilisée",
          "support": "Support utilisé"
        }
      ]
    }
  ],
  "modalitesEvaluation": {
    "evaluationAmont": "Questionnaire de positionnement pré-formation",
    "evaluationFormative": "Description des évaluations en cours de formation",
    "evaluationSommative": "Description de l'évaluation finale",
    "evaluationSatisfaction": "Questionnaire de satisfaction à chaud et à froid"
  },
  "supportsRessources": [
    "Support 1",
    "Support 2"
  ]
}

CONSIGNES :
- Utilise un vocabulaire professionnel conforme au référentiel Qualiopi (indicateurs 1 à 32).
- Les objectifs doivent être formulés avec des verbes d'action (taxonomie de Bloom).
- Le déroulé pédagogique doit couvrir chaque jour complet avec des horaires réalistes (9h-12h30 / 14h-17h30).
- Propose des méthodes pédagogiques variées : exposé interactif, mise en situation, étude de cas, travaux pratiques, jeux de rôle, brainstorming, classe inversée.
- Les supports et ressources doivent être concrets et adaptés au domaine.
- Réponds UNIQUEMENT avec le JSON, sans texte avant ni après.`;
}

// ---------------------------------------------------------------------------
// JSON parse with fallbacks
// ---------------------------------------------------------------------------
function robustJsonParse(raw) {
  // 1. Direct parse
  try {
    return JSON.parse(raw);
  } catch (_) { /* fall through */ }

  // 2. Strip markdown fences
  let cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();

  // 3. Fix common issues: control chars, trailing commas
  cleaned = cleaned
    .replace(/[\x00-\x1F\x7F]/g, ' ')          // control chars → space
    .replace(/,\s*([\]}])/g, '$1');               // trailing commas

  try {
    return JSON.parse(cleaned);
  } catch (_) { /* fall through */ }

  // 4. Brace-match extraction
  const start = cleaned.indexOf('{');
  if (start === -1) throw new Error('Aucun JSON trouvé dans la réponse');
  let depth = 0;
  let end = -1;
  for (let i = start; i < cleaned.length; i++) {
    if (cleaned[i] === '{') depth++;
    else if (cleaned[i] === '}') { depth--; if (depth === 0) { end = i; break; } }
  }
  if (end === -1) throw new Error('JSON incomplet dans la réponse');
  return JSON.parse(cleaned.slice(start, end + 1));
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Generate training program
app.post('/api/generate', async (req, res) => {
  try {
    const { email, ...trainingData } = req.body;

    // Validate required fields
    if (!trainingData.titre || !trainingData.objectifs) {
      return res.status(400).json({ error: 'Le titre et les objectifs sont obligatoires.' });
    }

    // Rate limit check
    const limit = checkRateLimit(email);
    if (!limit.allowed) {
      return res.status(429).json({
        error: 'Limite mensuelle atteinte (3 générations gratuites par mois). Passez en formule Pro pour un accès illimité.',
        remaining: 0
      });
    }

    if (!GEMINI_API_KEY) {
      return res.status(500).json({ error: 'Clé API Gemini non configurée sur le serveur.' });
    }

    const prompt = buildPrompt(trainingData);

    const geminiResponse = await fetch(GEMINI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          maxOutputTokens: 8192,
          temperature: 0.7
        }
      })
    });

    if (!geminiResponse.ok) {
      const errBody = await geminiResponse.text();
      console.error('Gemini API error:', geminiResponse.status, errBody);
      return res.status(502).json({ error: 'Erreur lors de la communication avec l\'IA. Réessayez.' });
    }

    const geminiData = await geminiResponse.json();
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      console.error('Empty Gemini response:', JSON.stringify(geminiData).slice(0, 500));
      return res.status(502).json({ error: 'Réponse vide de l\'IA. Réessayez.' });
    }

    const program = robustJsonParse(rawText);

    res.json({
      success: true,
      programme: program,
      remaining: limit.remaining ?? null
    });
  } catch (err) {
    console.error('Generate error:', err);
    res.status(500).json({ error: 'Erreur interne du serveur. Veuillez réessayer.' });
  }
});

// ---------------------------------------------------------------------------
// Stripe stubs
// ---------------------------------------------------------------------------
app.post('/api/stripe/checkout', (_req, res) => {
  res.json({
    message: 'Stripe checkout — à implémenter',
    url: null
  });
});

app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), (_req, res) => {
  // Stripe webhook handler stub
  res.json({ received: true });
});

app.get('/api/stripe/verify', (_req, res) => {
  res.json({ premium: false, message: 'Vérification Stripe — à implémenter' });
});

// ---------------------------------------------------------------------------
// SPA fallback
// ---------------------------------------------------------------------------
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'client', 'index.html'));
});

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 FormaPro AI démarré sur http://0.0.0.0:${PORT}`);
  if (!GEMINI_API_KEY) {
    console.warn('⚠️  GEMINI_API_KEY non définie — les générations échoueront.');
  }
});

// Keep-alive ping (prevent Render free tier sleep)
if (process.env.RENDER_EXTERNAL_URL || process.env.RENDER) {
  setInterval(() => {
    const url = process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT || 3000}`;
    fetch(`${url}/api/health`).catch(() => {});
  }, 14 * 60 * 1000);
}
