const mongoose = require('mongoose');
const express = require ('express');
const path = require('path');


const app = express();
const bcrypt= require('bcrypt');

app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended :true}));
app.use(express.static(path.join(__dirname,'public')));
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'formInscri.html'));
});
//base de donnee

const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/EcoSignal';
const User = mongoose.model('User', new mongoose.Schema({
    nom: { type: String, required: true, trim: true },
    prenom: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    tele: { type: String, required: true, trim: true },
    pass: { type: String, required: true }
}));

const Signalement = mongoose.models.Signalement || mongoose.model('Signalement', new mongoose.Schema({
    location: { type: String, required: true, trim: true, maxlength: 250 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    type: { type: String, required: true, trim: true },
    photo: { data: { type: Buffer, required: true }, contentType: { type: String, required: true } },
    status: { type: String, enum: ['En cours', 'Résolu'], default: 'En cours' },
    createdAt: { type: Date, default: Date.now }
}));

app.post('/api/signalements', async (req, res) => {
    try {
        const { location, description = '', type, photo } = req.body || {};
        const allowedTypes = ["Dépôt sauvage d'ordures", 'Déchets encombrants', 'Déchets dangereux', 'Caniveau ou cours d\'eau obstrué', 'Autre problème de propreté'];
        if (typeof location !== 'string' || !location.trim() || location.length > 250 || !allowedTypes.includes(type) || typeof description !== 'string' || description.length > 500) {
            return res.status(400).json({ message: 'Vérifiez le lieu, le type de problème et la description.' });
        }
        const match = typeof photo === 'string' && photo.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return res.status(400).json({ message: 'Une photo JPG, PNG ou WEBP est obligatoire.' });
        const imageBuffer = Buffer.from(match[2], 'base64');
        if (!imageBuffer.length || imageBuffer.length > 8 * 1024 * 1024) return res.status(400).json({ message: 'La photo doit peser au maximum 8 Mo.' });
        const saved = await Signalement.create({ location: location.trim(), description: description.trim(), type, photo: { data: imageBuffer, contentType: match[1] } });
        return res.status(201).json({ message: 'Signalement enregistré.', id: saved.id });
    } catch (err) {
        console.error('Erreur signalement:', err);
        return res.status(500).json({ message: 'Impossible d’enregistrer le signalement. Vérifiez que MongoDB est disponible.' });
    }
});

function validateRegistration(body) {
    const nom = typeof body.nom === 'string' ? body.nom.trim() : '';
    const prenom = typeof body.prenom === 'string' ? body.prenom.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const tele = typeof body.tele === 'string' ? body.tele.trim() : '';
    const pass = typeof body.pass === 'string' ? body.pass : '';
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (!nom || !prenom || !emailValid || !tele || pass.length < 8) {
        return { error: 'Tous les champs sont requis et le mot de passe doit contenir au moins 8 caractères.' };
    }
    return { value: { nom, prenom, email, tele, pass } };
}

//inscription
app.post('/inscription', async (req , res) => {
    try {
        const validation = validateRegistration(req.body);
        if (validation.error) {
            return res.status(400).json({ message: validation.error });
        }
        const { nom, prenom, email, tele, pass } = validation.value;
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({ message: 'Cette adresse email est déjà utilisée.' });
        }
        const hash = await bcrypt.hash(pass, 10);
        await User.create({ nom, prenom, email, tele, pass: hash });
        return res.status(201).json({ message: 'Inscription réussie' });
    }catch (err) {
        console.error('Erreur inscription:', err);
        return res.status(500).json({ message: 'Une erreur est survenue lors de l’inscription.' });
    }
});
//connexion
app.post('/connexion', async (req , res) => {
    try {
        const email = typeof req.body.email === 'string'
            ? req.body.email.trim().toLowerCase()
            : '';
        const pass = typeof req.body.pass === 'string' ? req.body.pass : '';
        if (!email || !pass) {
            return res.status(400).json({ message: 'Email et mot de passe requis.' });
        }
        const user = await User.findOne({email});
        if (!user) return res.status(401).json({message: 'Email ou mot de passe Incorrect'});

        const ok = await bcrypt.compare(pass, user.pass);
        if (!ok) return res.status(401).json({ message: 'Email ou mot de passe Incorrect'});
        return res.json({message : 'Connexion réussie', prenom: user.prenom});
    }catch (err){
        console.error('Erreur connexion:', err);
        return res.status(500).json({ message : 'Une erreur est survenue lors de la connexion.' });
    }
});

async function startServer() {
    try {
        await mongoose.connect(mongoUri);
        console.log('MongoDB connecté');
        const port = process.env.PORT || 4000;
        app.listen(port, () => {
            console.log(`Serveur lancé sur http://localhost:${port}`);
        });
    } catch (err) {
        console.error('Impossible de démarrer le serveur :', err.message);
        process.exit(1);
    }
}

startServer();
