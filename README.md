# FormaPro AI 🎓

Générateur de programmes de formation professionnelle par intelligence artificielle, conforme au référentiel **Qualiopi**.

## Fonctionnalités

- **Génération complète** — Programme, fiche pédagogique, déroulé, modalités d'évaluation, supports & ressources
- **Vocabulaire Qualiopi** — Conforme aux indicateurs du référentiel national qualité
- **Export** — Copie section par section ou export complet en texte
- **Rate limiting** — 3 générations gratuites par mois par email

## Stack

- **Backend** : Node.js + Express
- **IA** : Google Gemini 2.5 Flash
- **Frontend** : HTML/CSS/JS vanilla (zéro dépendance)
- **Paiement** : Stripe (stubs prêts à implémenter)

## Démarrage rapide

```bash
# 1. Cloner et configurer
cp .env.example .env
# Éditer .env avec votre clé Gemini API

# 2. Installer et lancer
cd server
npm install
node index.js

# 3. Ouvrir http://localhost:3000
```

## Variables d'environnement

| Variable | Description | Requis |
|----------|-------------|--------|
| `GEMINI_API_KEY` | Clé API Google Gemini | ✅ |
| `PORT` | Port du serveur (défaut: 3000) | ❌ |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe | ❌ |
| `STRIPE_WEBHOOK_SECRET` | Secret webhook Stripe | ❌ |

## Structure

```
formapro/
├── server/
│   ├── index.js          # Backend Express + API Gemini
│   └── package.json
├── client/
│   ├── index.html        # SPA frontend
│   ├── styles.css         # Design EdTech
│   └── app.js            # Logique frontend
├── .env.example
├── .gitignore
└── README.md
```

## Sections générées

1. **Programme de formation** — Objectifs opérationnels, contenu modulaire, méthodes, évaluation
2. **Fiche pédagogique** — Approche, prérequis, public, moyens techniques, encadrement
3. **Déroulé pédagogique** — Planning jour par jour avec horaires, activités, méthodes et supports
4. **Modalités d'évaluation** — Amont, formative, sommative, satisfaction
5. **Supports & ressources** — Matériels et documents suggérés

## Licence

Projet privé.
