const fs = require('fs');
const path = require('path');
const { downloadMediaMessage } = require('@whiskeysockets/baileys');
const mentionsController = require('../../controllers/mentionsController');
const features = require('../../config/features');
const { PREFIX } = require('../../config/prefix');

const USERS_LEVELS_PATH = path.resolve(__dirname, '..', '..', '..', 'levels_info', 'users.json');

const MISSION_IDS = ['messages_500', 'reactions_500', 'duel_win', 'survive_attack', 'send_media', 'help_someone'];
const MISSION_CONFIG = {
    messages_500:   { target: 50, reward: 1000, label: '50 msgs' },
    reactions_500:  { target: 20, reward: 2000, label: '20 reações 💀/☠️' },
    duel_win:       { target: 1,   reward: 1000, label: 'Vença 1 duelo' },
    survive_attack: { target: 1,   reward: 2000, label: 'Sobreviva 1 mognow' },
    send_media:     { target: 1,   reward: 200,  label: 'Envie mídia' },
    help_someone:   { target: 1,   reward: 100,  label: 'Ajude alguém' }
};

const AURA_TIERS = [
    { minPoints: 50000, name: 'Supremacia do Ego' },
    { minPoints: 10000, name: 'Moggador de Beta' },
    { minPoints: 5000,  name: 'Entusiasta do Ego' },
    { minPoints: 2000,  name: 'Betinha com Ego' },
    { minPoints: 500,   name: 'Entusiasta Beta' },
    { minPoints: 0,     name: 'Beta Skibidi' },
    { minPoints: -999999999,   name: '-Ego -Aura' }
];

function getAuraTier(auraPoints) {
    const points = Number(auraPoints) || 0;
    for (const tier of AURA_TIERS) {
        if (points >= tier.minPoints) return tier;
    }
    return AURA_TIERS[AURA_TIERS.length - 1];
}

function formatNameWithTitle(displayName, auraPoints, isGroup = true) {
    const tier = getAuraTier(auraPoints);
    const suffix = isGroup ? 'do Grupo' : 'do Chat';
    return `🔥 ${displayName} — ${tier.name} ${suffix}`;
}

const activeMogDuel = new Map();
const mognowActive = new Map();

const MOG_DURATION_MS = 15000;
const MOGNOW_COUNTDOWN_SEC = 5;
const MOGNOW_WINDOW_MS = 15000;

const EVENT_COOLDOWN_MS = 2 * 60 * 1000;
const EVENT_SPAWN_CHANCE = 0.012;
const EVENT_CHANCE_MAX = 0.30;
const activeRandomEvents = new Map();
const lastRandomEventAt = new Map();

const RANDOM_EVENTS = [
    { id: 'energia_rara', chance: 0.30, message: `💠 *+200 ego:* primeiro *${PREFIX}absorver*`, command: `${PREFIX}absorver`, type: 'first', durationMs: 60000, effect: { type: 'aura', amount: 200 } },
    { id: 'fenda', chance: 0.14, message: `⚡ *+50 ego:* todos *${PREFIX}entrar* (45s)`, command: `${PREFIX}entrar`, type: 'all', durationMs: 45000, effect: { type: 'aura', amount: 50 } },
    { id: 'cristal', chance: 0.11, message: `💎 *+150 ego:* primeiro *${PREFIX}pegar*`, command: `${PREFIX}pegar`, type: 'first', durationMs: 50000, effect: { type: 'aura', amount: 150 } },
    { id: 'vento', chance: 0.10, message: `🌬️ *+100 ego:* primeiro *${PREFIX}aproveitar*`, command: `${PREFIX}aproveitar`, type: 'first', durationMs: 55000, effect: { type: 'aura', amount: 100 } },
    { id: 'oferenda', chance: 0.08, message: `👑 *+300 ego:* primeiro *${PREFIX}aceitar*`, command: `${PREFIX}aceitar`, type: 'first', durationMs: 60000, effect: { type: 'aura', amount: 300 } },
    { id: 'pocao', chance: 0.06, message: `🧪 *+80 ego:* primeiro *${PREFIX}beber*`, command: `${PREFIX}beber`, type: 'first', durationMs: 40000, effect: { type: 'aura', amount: 80 } },
    { id: 'espirito', chance: 0.05, message: `👻 *+30 ego:* todos *${PREFIX}invocar* (1min)`, command: `${PREFIX}invocar`, type: 'all', durationMs: 60000, effect: { type: 'aura', amount: 30 } },
    { id: 'armadilha', chance: 0.04, message: `🕳️ *${PREFIX}tocar* = consequências.`, command: `${PREFIX}tocar`, type: 'first', durationMs: 50000, effect: { type: 'aura', amount: -100 } },
    { id: 'fenda_maldita', chance: 0.03, message: `💀 *-150 ego:* primeiro *${PREFIX}entrar*`, command: `${PREFIX}entrar`, type: 'first', durationMs: 45000, effect: { type: 'aura', amount: -150 } },
    { id: 'caixa', chance: 0.03, message: `📦 *${PREFIX}abrir* = sorte ou azar.`, command: `${PREFIX}abrir`, type: 'first', durationMs: 50000, effect: { type: 'aura_random', options: [100, 100, -80, -80, 200] } },
    { id: 'ruina', chance: 0.02, message: `🏛️ *${PREFIX}explorar* = +200 ou -100 ego.`, command: `${PREFIX}explorar`, type: 'first', durationMs: 55000, effect: { type: 'aura_random', options: [200, -100] } },
    { id: 'nuvem', chance: 0.02, message: `☁️ *+40 ego:* todos *${PREFIX}respirar* (40s)`, command: `${PREFIX}respirar`, type: 'all', durationMs: 40000, effect: { type: 'aura', amount: 40 } },
    { id: 'meteoro', chance: 0.01, message: `☄️ *+250 ego:* primeiro *${PREFIX}pegar*`, command: `${PREFIX}pegar`, type: 'first', durationMs: 45000, effect: { type: 'aura', amount: 250 } },
    { id: 'ilusao', chance: 0.01, message: `🪞 *-50 ego:* primeiro *${PREFIX}tocar*`, command: `${PREFIX}tocar`, type: 'first', durationMs: 40000, effect: { type: 'aura', amount: -50 } },
    { id: 'emanar', chance: 0.01, message: `🌟 *+180 ego:* primeiro *${PREFIX}emanar*`, command: `${PREFIX}emanar`, type: 'first', durationMs: 55000, effect: { type: 'aura', amount: 180 } },
    { id: 'manifestar', chance: 0.01, message: `👁️ *+60 ego:* todos *${PREFIX}manifestar* (50s)`, command: `${PREFIX}manifestar`, type: 'all', durationMs: 50000, effect: { type: 'aura', amount: 60 } },
];

function getRandomEvent() {
    const totalChance = RANDOM_EVENTS.reduce((s, e) => s + (e.chance ?? 0), 0);
    if (totalChance <= 0) return RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
    let r = Math.random() * totalChance;
    for (const event of RANDOM_EVENTS) {
        const p = event.chance ?? 0;
        if (r < p) return event;
        r -= p;
    }
    return RANDOM_EVENTS[RANDOM_EVENTS.length - 1];
}

function clearEventTimer(chatId) {
    const state = activeRandomEvents.get(chatId);
    if (state && state.timeoutId) clearTimeout(state.timeoutId);
    activeRandomEvents.delete(chatId);
}

async function trySpawnRandomEvent(sock, chatId) {
    if (!chatId.endsWith('@g.us')) return;
    const now = Date.now();
    if (activeRandomEvents.has(chatId)) return;
    const last = lastRandomEventAt.get(chatId) || 0;
    if (now - last < EVENT_COOLDOWN_MS) return;
    if (Math.random() >= EVENT_SPAWN_CHANCE) return;
    const event = getRandomEvent();
    lastRandomEventAt.set(chatId, now);
    const state = {
        ...event,
        endsAt: now + event.durationMs,
        winnerKey: null,
        participants: event.type === 'all' ? new Set() : null,
        timeoutId: setTimeout(() => {
            clearEventTimer(chatId);
        }, event.durationMs + 500)
    };
    activeRandomEvents.set(chatId, state);
    await sock.sendMessage(chatId, { text: event.message });
}

function applyEventEffect(effect, senderAuraKey) {
    if (effect.type === 'aura') {
        return { type: 'aura', amount: effect.amount, newTotal: auraSystem.addAuraPoints(senderAuraKey, effect.amount) };
    }
    if (effect.type === 'aura_random') {
        const amount = effect.options[Math.floor(Math.random() * effect.options.length)];
        return { type: 'aura', amount, newTotal: auraSystem.addAuraPoints(senderAuraKey, amount) };
    }
    return null;
}

function getUserIdNumber(jid) {
    if (!jid) return null;
    return jid.split('@')[0].split(':')[0];
}

function getJidFromNumber(number) {
    if (!number) return null;
    return `${number}@s.whatsapp.net`;
}

function getLevelUserData(number) {
    try {
        const jid = getJidFromNumber(number);
        if (!jid || !fs.existsSync(USERS_LEVELS_PATH)) return null;
        const data = JSON.parse(fs.readFileSync(USERS_LEVELS_PATH, 'utf8'));
        return data[jid] || null;
    } catch (e) {
        return null;
    }
}

function getCanonicalUserKey(jid) {
    if (!jid || !fs.existsSync(USERS_LEVELS_PATH)) return null;
    try {
        const usersData = JSON.parse(fs.readFileSync(USERS_LEVELS_PATH, 'utf8'));
        if (usersData[jid]) {
            // Se já é uma chave @s.whatsapp.net, ela É a canônica — retorna direto
            if (jid.endsWith('@s.whatsapp.net')) return jid;
            // Se é um LID, procura a chave @s.whatsapp.net correspondente
            for (const [savedJid, userData] of Object.entries(usersData)) {
                if (savedJid === jid) continue;
                if (savedJid.endsWith('@s.whatsapp.net') && userData && userData.jid === jid)
                    return savedJid;
            }
            return jid;
        }
        // Se não existe como chave, procura pelo campo .jid, preferindo chaves @s.whatsapp.net
        let fallback = null;
        for (const [savedJid, userData] of Object.entries(usersData)) {
            if (userData.jid === jid) {
                if (savedJid.endsWith('@s.whatsapp.net')) return savedJid;
                if (!fallback) fallback = savedJid;
            }
        }
        if (fallback) return fallback;
        const phoneNumber = jid.split('@')[0].split(':')[0];
        const possibleJid = `${phoneNumber}@s.whatsapp.net`;
        if (usersData[possibleJid]) return possibleJid;
        return null;
    } catch (e) {
        return null;
    }
}

function getJidForMention(jid) {
    const canonical = getCanonicalUserKey(jid) || jid;
    try {
        if (!fs.existsSync(USERS_LEVELS_PATH)) return canonical;
        const usersData = JSON.parse(fs.readFileSync(USERS_LEVELS_PATH, 'utf8'));
        const user = usersData[canonical];
        return (user && user.jid) ? user.jid : canonical;
    } catch (e) {
        return canonical;
    }
}

function getAuraKey(jidOrNumber) {
    if (!jidOrNumber) return null;
    const jid = typeof jidOrNumber === 'string' && jidOrNumber.includes('@') ? jidOrNumber : getJidFromNumber(jidOrNumber);
    const canonical = getCanonicalUserKey(jid);
    if (canonical) return canonical;
    const num = getUserIdNumber(jid);
    return num ? getJidFromNumber(num) : jid;
}

const AURA_GLOBAL_KEY = '__auraGlobal';

function readUsersDataForAura() {
    try {
        if (fs.existsSync(USERS_LEVELS_PATH)) {
            return JSON.parse(fs.readFileSync(USERS_LEVELS_PATH, 'utf8'));
        }
    } catch (error) {
        console.error('[AURA] Erro ao ler users.json:', error);
    }
    return {};
}

function writeUsersDataForAura(usersData) {
    try {
        fs.writeFileSync(USERS_LEVELS_PATH, JSON.stringify(usersData, null, 2));
    } catch (error) {
        console.error('[AURA] Erro ao salvar users.json:', error);
        throw error;
    }
}

function defaultAuraData() {
    return {
        auraPoints: 0,
        stickerHash: null,
        stickerDataUrl: null,
        character: null,
        dailyMissions: {
            lastResetDate: null,
            drawnMissions: [],
            completedMissionIds: [],
            progress: { messages: 0, reactions: 0, duelWin: 0, surviveAttack: 0, media: 0, helpSomeone: 0 }
        },
        lastRitualDate: null,
        lastTreinarAt: null,
        lastDominarAt: null,
        negativeFarmPunished: false
    };
}

class AuraSystem {
    constructor() {}

    getTodayDateString() {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }

    drawDailyMissions() {
        const shuffled = [...MISSION_IDS].sort(() => Math.random() - 0.5);
        return shuffled.slice(0, 3);
    }

    maybeResetDailyMissions(auraObj) {
        const today = this.getTodayDateString();
        const dm = auraObj.dailyMissions;
        const needsReset = !dm || dm.lastResetDate !== today || !Array.isArray(dm.drawnMissions) || dm.drawnMissions.length !== 3;
        if (needsReset) {
            auraObj.dailyMissions = {
                lastResetDate: today,
                drawnMissions: this.drawDailyMissions(),
                completedMissionIds: [],
                progress: { messages: 0, reactions: 0, duelWin: 0, surviveAttack: 0, media: 0, helpSomeone: 0 }
            };
        }
        return auraObj;
    }

    initUser(usersData, number) {
        if (number === AURA_GLOBAL_KEY || !number || !number.includes('@')) return null;
        if (!usersData[number]) {
            usersData[number] = {
                xp: 0,
                level: 1,
                prestige: 0,
                prestigeAvailable: 0,
                totalMessages: 0,
                lastMessageTime: null,
                badges: [],
                lastPrestigeLevel: 0,
                levelHistory: [],
                dailyBonusMultiplier: 0,
                dailyBonusExpiry: null,
                allowMentions: false,
                pushName: null,
                customName: null,
                customNameEnabled: false,
                jid: number,
                profilePicture: null,
                profilePictureUpdatedAt: null,
                aura: defaultAuraData()
            };
            const today = this.getTodayDateString();
            usersData[number].aura.dailyMissions.lastResetDate = today;
            usersData[number].aura.dailyMissions.drawnMissions = this.drawDailyMissions();
        } else if (!usersData[number].aura) {
            usersData[number].aura = defaultAuraData();
            usersData[number].aura.dailyMissions.lastResetDate = this.getTodayDateString();
            usersData[number].aura.dailyMissions.drawnMissions = this.drawDailyMissions();
        }
        const aura = usersData[number].aura;
        if (aura.negativeFarmPunished === undefined) aura.negativeFarmPunished = false;
        if (aura.stickerDataUrl === undefined) aura.stickerDataUrl = null;
        this.maybeResetDailyMissions(aura);
        return aura;
    }

    getUserAura(number) {
        const usersData = readUsersDataForAura();
        const before = usersData[number]?.aura?.dailyMissions?.lastResetDate;
        const aura = this.initUser(usersData, number);
        if (!aura) return null;
        const after = aura.dailyMissions.lastResetDate;
        if (before !== after) writeUsersDataForAura(usersData);
        return aura;
    }

    hasMission(number, missionId) {
        const user = this.getUserAura(number);
        if (!user) return false;
        const drawn = user.dailyMissions?.drawnMissions || [];
        const completed = user.dailyMissions?.completedMissionIds || [];
        return drawn.includes(missionId) && !completed.includes(missionId);
    }

    getProgress(number, missionId) {
        const user = this.getUserAura(number);
        if (!user) return 0;
        const progKey = missionId === 'messages_500' ? 'messages' : missionId === 'reactions_500' ? 'reactions' : missionId === 'duel_win' ? 'duelWin' : missionId === 'survive_attack' ? 'surviveAttack' : missionId === 'send_media' ? 'media' : 'helpSomeone';
        return (user.dailyMissions?.progress?.[progKey] ?? 0);
    }

    incrementProgress(number, missionId, amount = 1) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        const aura = usersData[number]?.aura;
        if (!aura) return null;
        const progKey = missionId === 'messages_500' ? 'messages' : missionId === 'reactions_500' ? 'reactions' : missionId === 'duel_win' ? 'duelWin' : missionId === 'survive_attack' ? 'surviveAttack' : missionId === 'send_media' ? 'media' : 'helpSomeone';
        const progress = aura.dailyMissions.progress;
        progress[progKey] = (progress[progKey] || 0) + amount;
        const target = MISSION_CONFIG[missionId]?.target ?? 1;
        let completed = null;
        if (progress[progKey] >= target) {
            completed = missionId;
            this.completeMissionInData(usersData, number, missionId);
        }
        writeUsersDataForAura(usersData);
        return completed ? { completed: missionId, reward: MISSION_CONFIG[missionId]?.reward ?? 0 } : null;
    }

    completeMissionInData(usersData, number, missionId) {
        this.initUser(usersData, number);
        const aura = usersData[number]?.aura;
        if (!aura) return;
        const completed = aura.dailyMissions.completedMissionIds || [];
        if (completed.includes(missionId)) return;
        completed.push(missionId);
        aura.dailyMissions.completedMissionIds = completed;
        const reward = MISSION_CONFIG[missionId]?.reward ?? 0;
        aura.auraPoints = (aura.auraPoints || 0) + reward;
    }

    completeMission(number, missionId) {
        const usersData = readUsersDataForAura();
        this.completeMissionInData(usersData, number, missionId);
        writeUsersDataForAura(usersData);
        return MISSION_CONFIG[missionId]?.reward ?? 0;
    }

    setStickerHash(number, hash) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        if (usersData[number]?.aura) usersData[number].aura.stickerHash = hash;
        writeUsersDataForAura(usersData);
    }

    setStickerData(number, hash, dataUrl) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        if (usersData[number]?.aura) {
            usersData[number].aura.stickerHash = hash;
            usersData[number].aura.stickerDataUrl = dataUrl || null;
        }
        writeUsersDataForAura(usersData);
    }

    setCharacter(number, character) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        if (usersData[number]?.aura) usersData[number].aura.character = character;
        writeUsersDataForAura(usersData);
    }

    addAuraPoints(number, amount) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        const aura = usersData[number]?.aura;
        if (!aura) return 0;
        aura.auraPoints = (aura.auraPoints || 0) + amount;
        writeUsersDataForAura(usersData);
        return aura.auraPoints;
    }

    transferAura(fromNumber, toNumber, amount) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, fromNumber);
        this.initUser(usersData, toNumber);
        const fromPoints = usersData[fromNumber]?.aura?.auraPoints || 0;
        if (fromPoints < amount) return { ok: false, reason: 'insufficient' };
        usersData[fromNumber].aura.auraPoints = fromPoints - amount;
        usersData[toNumber].aura.auraPoints = (usersData[toNumber].aura.auraPoints || 0) + amount;
        writeUsersDataForAura(usersData);
        return { ok: true, fromRemaining: usersData[fromNumber].aura.auraPoints, toNew: usersData[toNumber].aura.auraPoints };
    }

    getStickerHashFromMessage(msg) {
        const sticker = msg?.message?.stickerMessage || msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage;
        if (!sticker) return null;
        const buf = sticker.fileSha256 || sticker.fileEncSha256;
        if (!buf) return null;
        const bytes = Buffer.isBuffer(buf) ? buf : (buf instanceof Uint8Array ? Buffer.from(buf) : null);
        if (!bytes) return null;
        return bytes.toString('base64');
    }

    getStickerFromMessage(msg) {
        return msg?.message?.stickerMessage || msg?.message?.extendedTextMessage?.contextInfo?.quotedMessage?.stickerMessage;
    }

    isMediaMessage(msg) {
        if (!msg?.message) return false;
        const k = Object.keys(msg.message)[0];
        return ['stickerMessage', 'imageMessage', 'videoMessage', 'documentMessage'].includes(k);
    }

    getCooldown(number, cooldownKey) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        return usersData[number]?.aura?.[cooldownKey];
    }

    setCooldown(number, cooldownKey, value) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        if (usersData[number]?.aura) usersData[number].aura[cooldownKey] = value;
        writeUsersDataForAura(usersData);
    }

    setNegativeFarmPunished(number, value) {
        const usersData = readUsersDataForAura();
        this.initUser(usersData, number);
        if (usersData[number]?.aura) usersData[number].aura.negativeFarmPunished = value;
        writeUsersDataForAura(usersData);
    }

    getPendingMogByChat() {
        const usersData = readUsersDataForAura();
        const global = usersData[AURA_GLOBAL_KEY];
        return (global && global.pendingMogByChat) ? global.pendingMogByChat : {};
    }

    setPendingMogByChat(byChat) {
        const usersData = readUsersDataForAura();
        if (!usersData[AURA_GLOBAL_KEY]) usersData[AURA_GLOBAL_KEY] = {};
        usersData[AURA_GLOBAL_KEY].pendingMogByChat = byChat;
        writeUsersDataForAura(usersData);
    }

    getPendingMogList(chatId) {
        const byChat = this.getPendingMogByChat();
        return byChat[chatId] || [];
    }

    addPendingMog(chatId, entry) {
        const byChat = this.getPendingMogByChat();
        const list = byChat[chatId] || [];
        list.push(entry);
        byChat[chatId] = list;
        this.setPendingMogByChat(byChat);
    }

    clearPendingMogForChat(chatId) {
        const byChat = this.getPendingMogByChat();
        delete byChat[chatId];
        this.setPendingMogByChat(byChat);
    }

    getAuraRanking(limit = 10) {
        const usersData = readUsersDataForAura();
        const entries = [];
        for (const [userId, userData] of Object.entries(usersData)) {
            if (typeof userId !== 'string' || !userId.includes('@') || !userData?.aura) continue;
            const auraPoints = userData.aura.auraPoints ?? 0;
            entries.push({
                userId,
                auraPoints,
                tierName: getAuraTier(auraPoints).name
            });
        }
        entries.sort((a, b) => b.auraPoints - a.auraPoints);
        return entries.slice(0, limit);
    }
}

const auraSystem = new AuraSystem();

const PRAISED_PATH = path.resolve(__dirname, '..', '..', '..', 'data', 'praised.json');

function readPraised() {
    try {
        if (fs.existsSync(PRAISED_PATH)) {
            return JSON.parse(fs.readFileSync(PRAISED_PATH, 'utf8'));
        }
    } catch (e) {
        console.error('[AURA] Erro ao ler praised.json:', e);
    }
    return {};
}

function writePraised(data) {
    try {
        const dir = path.dirname(PRAISED_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(PRAISED_PATH, JSON.stringify(data, null, 2));
    } catch (e) {
        console.error('[AURA] Erro ao salvar praised.json:', e);
    }
}

function addPraise(fromAuraKey, toAuraKey) {
    const data = readPraised();
    if (!data[toAuraKey]) data[toAuraKey] = [];
    data[toAuraKey].push(fromAuraKey);
    writePraised(data);
}

function getWhoPraised(targetAuraKey) {
    const data = readPraised();
    return data[targetAuraKey] || [];
}

function getMentionedJid(msg) {
    const mentioned = msg?.message?.extendedTextMessage?.contextInfo?.mentionedJid;
    if (Array.isArray(mentioned) && mentioned.length > 0) return mentioned[0];
    return null;
}

async function checkAuraNegativeAndPunish(sock, chatId, number, contactsCache) {
    const user = auraSystem.getUserAura(number);
    if (!user) return;
    const aura = user.auraPoints ?? 0;
    if (aura >= 0) return;
    // Só pode perder aura por farm negativo uma vez
    if (user.negativeFarmPunished) return;
    const jid = number.includes('@') ? number : getJidFromNumber(number);
    const mentionInfo = mentionsController.processSingleMention(getJidForMention(jid), contactsCache);
    await sock.sendMessage(chatId, {
        text: `${mentionInfo.mentionText} ego negativo → *-1000* 💀`,
        mentions: (mentionInfo.mentions && mentionInfo.mentions.length > 0) ? mentionInfo.mentions : undefined
    });
    auraSystem.addAuraPoints(number, -1000);
    // Marca que já foi punido por farm negativo — não pode acontecer de novo
    auraSystem.setNegativeFarmPunished(number, true);
}

async function endMogDuel(sock, chatId, duel, contactsCache = {}) {
    activeMogDuel.delete(chatId);
    const fromKey = duel.fromKey;
    const toKey = duel.toKey;
    const countFrom = duel.countFrom || 0;
    const countTo = duel.countTo || 0;
    const winnerKey = countFrom > countTo ? fromKey : countTo > countFrom ? toKey : null;
    if (!winnerKey) {
        await sock.sendMessage(chatId, { text: `⏱ Empate (${countFrom} x ${countTo}). Ninguém ganha ego.` });
        return;
    }
    const winnerAuraKey = getAuraKey(winnerKey);
    const winnerCount = winnerKey === fromKey ? countFrom : countTo;
    const loserCount = winnerKey === fromKey ? countTo : countFrom;
    auraSystem.addAuraPoints(winnerAuraKey, 500);
    const missionReward = auraSystem.hasMission(winnerAuraKey, 'duel_win') ? auraSystem.completeMission(winnerAuraKey, 'duel_win') : 0;
    const totalGain = 500 + missionReward;
    const winnerMention = mentionsController.processSingleMention(getJidForMention(winnerAuraKey), contactsCache);
    await sock.sendMessage(chatId, {
        text: `🏆 ${winnerMention.mentionText} venceu (${winnerCount} x ${loserCount}). *+${totalGain}* ego.`,
        mentions: winnerMention.mentions?.length ? winnerMention.mentions : undefined
    });
}

async function auraCommandBot(sock, { messages }, contactsCache = {}) {
    const msg = messages[0];
    if (!msg?.message || !msg.key?.remoteJid) return;

    if (!features.aura?.enabled) {
        return;
    }

    const chatId = msg.key.remoteJid;
    const isGroup = chatId.endsWith('@g.us');
    const sender = isGroup ? (msg.key.participantAlt || msg.key.participant || chatId) : chatId;
    const number = getUserIdNumber(sender);
    if (!number) return;
    if (msg.key.fromMe) return;
    const senderAuraKey = getAuraKey(sender);

    const messageType = Object.keys(msg.message)[0];
    const textMessage = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();

    const activeEvent = activeRandomEvents.get(chatId);
    if (activeEvent && textMessage) {
        const cmd = textMessage.trim().toLowerCase();
        const eventCmd = activeEvent.command.trim().toLowerCase();
        if (cmd === eventCmd && Date.now() <= activeEvent.endsAt) {
            const senderKey = getCanonicalUserKey(sender) || sender;
            if (activeEvent.type === 'first') {
                if (activeEvent.winnerKey) {
                    await sock.sendMessage(chatId, { text: '⏳ Já levou.' }, { quoted: msg });
                    return;
                }
                const result = applyEventEffect(activeEvent.effect, senderAuraKey);
                activeEvent.winnerKey = senderKey;
                clearEventTimer(chatId);
                const winnerMention = mentionsController.processSingleMention(getJidForMention(senderAuraKey), contactsCache);
                const emoji = result.amount >= 0 ? '✨' : '💀';
                await sock.sendMessage(chatId, {
                    text: `${emoji} ${winnerMention.mentionText} *${result.amount >= 0 ? '+' : ''}${result.amount}* ego. Total: *${result.newTotal}*`,
                    mentions: winnerMention.mentions?.length ? winnerMention.mentions : undefined
                }, { quoted: msg });
                return;
            }
            if (activeEvent.type === 'all') {
                if (activeEvent.participants.has(senderKey)) {
                    await sock.sendMessage(chatId, { text: '✅ Já entrou.' }, { quoted: msg });
                    return;
                }
                activeEvent.participants.add(senderKey);
                const result = applyEventEffect(activeEvent.effect, senderAuraKey);
                const participantMention = mentionsController.processSingleMention(getJidForMention(senderAuraKey), contactsCache);
                await sock.sendMessage(chatId, {
                    text: `✨ ${participantMention.mentionText} *+${result.amount}* ego. Total: *${result.newTotal}*`,
                    mentions: participantMention.mentions?.length ? participantMention.mentions : undefined
                }, { quoted: msg });
                return;
            }
        }
    }

    trySpawnRandomEvent(sock, chatId).catch(() => {});

    const mognowState = mognowActive.get(chatId);
    if (mognowState) {
        const now = Date.now();
        const gameStarted = now >= mognowState.gameStartsAt;
        const gameEnded = now > mognowState.gameEndsAt;
        if (gameStarted && !gameEnded) {
            const senderKey = getCanonicalUserKey(sender) || sender;
            const isAttacker = mognowState.attackerKey && (senderKey === mognowState.attackerKey || getUserIdNumber(sender) === getUserIdNumber(mognowState.attackerKey));
            const isTarget = mognowState.targetKey && (senderKey === mognowState.targetKey || getUserIdNumber(sender) === getUserIdNumber(mognowState.targetKey));
            if (isAttacker) mognowState.countAttacker = (mognowState.countAttacker || 0) + 1;
            else if (isTarget) mognowState.countTarget = (mognowState.countTarget || 0) + 1;
        }
    }

    const mogCommand = `${PREFIX}mog`;
    const mognowCommand = `${PREFIX}mognow`;
    const meditarCommand = `${PREFIX}meditar`;
    const treinarCommand = `${PREFIX}treinar`;
    const dominarCommand = `${PREFIX}dominar`;
    const ritualCommand = `${PREFIX}ritual`;
    const respeitoCommand = `${PREFIX}respeito`;
    const elogiarCommand = `${PREFIX}elogiar`;
    const provocarCommand = `${PREFIX}provocar`;
    const elogiadosCommand = `${PREFIX}elogiados`;
    const egoCommandLower = `${PREFIX}ego`.toLowerCase();

    if (textMessage.toLowerCase().trim() === `${mogCommand} aceitar`) {
        const list = auraSystem.getPendingMogList(chatId);
        const senderKey = getCanonicalUserKey(sender) || sender;
        const senderNum = getUserIdNumber(sender);
        const idx = list.findIndex(p => p.toKey === senderKey || getUserIdNumber(p.toKey) === senderNum || getUserIdNumber(p.toJid) === senderNum);
        if (idx === -1) {
            await sock.sendMessage(chatId, { text: `⚠️ Nenhum duelo pra você aceitar. Use ${mogCommand} @user.` }, { quoted: msg });
            return;
        }
        const pending = list[idx];
        auraSystem.clearPendingMogForChat(chatId);
        const endTime = Date.now() + MOG_DURATION_MS;
        activeMogDuel.set(chatId, {
            fromKey: pending.fromKey,
            toKey: pending.toKey,
            countFrom: 0,
            countTo: 0,
            endTime
        });
        await sock.sendMessage(chatId, { text: `⚔️ Duelo: 15s. Quem mandar mais msgs ganha.` });
        setTimeout(() => {
            const duel = activeMogDuel.get(chatId);
            if (duel) endMogDuel(sock, chatId, duel, contactsCache);
        }, MOG_DURATION_MS + 500);
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${mogCommand.toLowerCase()} `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${mogCommand} @user*` }, { quoted: msg });
            return;
        }
        const fromKey = getCanonicalUserKey(sender) || sender;
        const toKey = getCanonicalUserKey(mentionedJid) || mentionedJid;
        if (fromKey === toKey) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode mogar a si mesmo.' }, { quoted: msg });
            return;
        }
        auraSystem.addPendingMog(chatId, { fromKey, toKey, toJid: mentionedJid });
        const mentionInfo = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
            await sock.sendMessage(chatId, {
            text: `⚔️ ${mentionInfo.mentionText} — aceite com *${mogCommand} aceitar*. 15s, +500 ego.`,
            mentions: (mentionInfo.mentions && mentionInfo.mentions.length > 0) ? mentionInfo.mentions : undefined
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().trim().startsWith(mognowCommand.toLowerCase())) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${mognowCommand} @user*` }, { quoted: msg });
            return;
        }
        if (mognowActive.has(chatId)) {
            await sock.sendMessage(chatId, { text: '⚠️ Já tem ataque rolando.' }, { quoted: msg });
            return;
        }
        const attackerKey = getCanonicalUserKey(sender) || sender;
        const targetKey = getCanonicalUserKey(mentionedJid) || mentionedJid;
        if (attackerKey === targetKey || getUserIdNumber(sender) === getUserIdNumber(mentionedJid)) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode atacar a si mesmo.' }, { quoted: msg });
            return;
        }
        const now = Date.now();
        const gameStartsAt = now + MOGNOW_COUNTDOWN_SEC * 1000;
        const gameEndsAt = gameStartsAt + MOGNOW_WINDOW_MS;
        for (let i = MOGNOW_COUNTDOWN_SEC; i >= 1; i--) {
            setTimeout(() => {
                sock.sendMessage(chatId, { text: `${i}` }).catch(() => {});
            }, (MOGNOW_COUNTDOWN_SEC - i) * 1000);
        }
        const mentionInfo = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
        setTimeout(() => {
            sock.sendMessage(chatId, {
                text: `💀 *MOGNOW!* ${mentionInfo.mentionText} — 15s. Alvo vence = +500 ego; atacante vence = +5.`,
                mentions: (mentionInfo.mentions && mentionInfo.mentions.length > 0) ? mentionInfo.mentions : undefined
            }).catch(() => {});
        }, MOGNOW_COUNTDOWN_SEC * 1000);
        mognowActive.set(chatId, { attackerKey, targetKey, gameStartsAt, gameEndsAt, countAttacker: 0, countTarget: 0 });
        setTimeout(() => {
            const state = mognowActive.get(chatId);
            if (!state) return;
            mognowActive.delete(chatId);
            const countAttacker = state.countAttacker || 0;
            const countTarget = state.countTarget || 0;
            const attackerAuraKey = getAuraKey(state.attackerKey);
            const targetAuraKey = getAuraKey(state.targetKey);
            const attackerMention = mentionsController.processSingleMention(getJidForMention(attackerAuraKey), contactsCache);
            const targetMention = mentionsController.processSingleMention(getJidForMention(targetAuraKey), contactsCache);
            const mognowMentions = [];
            if (attackerMention.mentions && attackerMention.mentions.length > 0) mognowMentions.push(...attackerMention.mentions);
            if (targetMention.mentions && targetMention.mentions.length > 0) mognowMentions.push(...targetMention.mentions);
            if (countTarget > countAttacker) {
                auraSystem.addAuraPoints(targetAuraKey, 500);
                const missionReward = auraSystem.hasMission(targetAuraKey, 'survive_attack') ? auraSystem.completeMission(targetAuraKey, 'survive_attack') : 0;
                const totalGain = 500 + missionReward;
                sock.sendMessage(chatId, {
                    text: `🛡️ ${targetMention.mentionText} sobreviveu. *+${totalGain}* ego.`,
                    mentions: mognowMentions.length ? mognowMentions : undefined
                }).catch(() => {});
            } else if (countAttacker > countTarget) {
                if (attackerAuraKey) auraSystem.addAuraPoints(attackerAuraKey, 5);
                sock.sendMessage(chatId, {
                    text: `⏱ ${attackerMention.mentionText} venceu. Atacante *+5* ego.`,
                    mentions: mognowMentions.length ? mognowMentions : undefined
                }).catch(() => {});
            } else {
                sock.sendMessage(chatId, { text: `⏱ Empate. Ninguém ganha ego.` }).catch(() => {});
            }
        }, MOGNOW_WINDOW_MS + MOGNOW_COUNTDOWN_SEC * 1000 + 500);
        return;
    }

    if (textMessage.toLowerCase().trim() === meditarCommand.toLowerCase()) {
        const options = [0, 10, 20, 30, 40, 50];
        const gained = options[Math.floor(Math.random() * options.length)];
        auraSystem.addAuraPoints(senderAuraKey, gained);
        const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
        await sock.sendMessage(chatId, {
            text: `🧘 *${gained > 0 ? '+' : ''}${gained}* ego. Total: *${total}*`
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().trim() === treinarCommand.toLowerCase()) {
        const TREINAR_COOLDOWN_MS = 60 * 60 * 1000;
        const lastAt = auraSystem.getCooldown(senderAuraKey, 'lastTreinarAt');
        const now = Date.now();
        if (lastAt && now - lastAt < TREINAR_COOLDOWN_MS) {
            const secLeft = Math.ceil((TREINAR_COOLDOWN_MS - (now - lastAt)) / 1000);
            const minLeft = Math.ceil(secLeft / 60);
            const minText = minLeft === 1 ? '1 minuto' : `${minLeft} minutos`;
            await sock.sendMessage(chatId, { text: `⏳ Treinar de novo em *${minText}*.` }, { quoted: msg });
            return;
        }
        const win = Math.random() < 0.5;
        if (win) {
            auraSystem.addAuraPoints(senderAuraKey, 500);
            const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
            await sock.sendMessage(chatId, { text: `💪 *+500* ego. Total: *${total}*` }, { quoted: msg });
        } else {
            auraSystem.addAuraPoints(senderAuraKey, -1000);
            const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
            await sock.sendMessage(chatId, { text: `💔 *-1000* ego. Total: *${total}*` }, { quoted: msg });
            await checkAuraNegativeAndPunish(sock, chatId, senderAuraKey, contactsCache);
        }
        auraSystem.setCooldown(senderAuraKey, 'lastTreinarAt', now);
        return;
    }

    if (textMessage.toLowerCase().trim() === dominarCommand.toLowerCase()) {
        const DOMINAR_COOLDOWN_MS = 12 * 60 * 60 * 1000;
        const lastAt = auraSystem.getCooldown(senderAuraKey, 'lastDominarAt');
        const now = Date.now();
        if (lastAt && now - lastAt < DOMINAR_COOLDOWN_MS) {
            const hoursLeft = ((DOMINAR_COOLDOWN_MS - (now - lastAt)) / (60 * 60 * 1000)).toFixed(1);
            await sock.sendMessage(chatId, { text: `⏳ Dominar de novo em *${hoursLeft}h*.` }, { quoted: msg });
            return;
        }
        const won = Math.random() < 0.5;
        auraSystem.setCooldown(senderAuraKey, 'lastDominarAt', now);
        if (won) {
            auraSystem.addAuraPoints(senderAuraKey, 1000);
            const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
            await sock.sendMessage(chatId, { text: `👑 *+1000* ego. Total: *${total}*` }, { quoted: msg });
        } else {
            await sock.sendMessage(chatId, { text: `😤 Dominar falhou. Zero ego.` }, { quoted: msg });
        }
        return;
    }

    if (textMessage.toLowerCase().trim() === ritualCommand.toLowerCase()) {
        const today = auraSystem.getTodayDateString();
        const lastDate = auraSystem.getCooldown(senderAuraKey, 'lastRitualDate');
        if (lastDate === today) {
            await sock.sendMessage(chatId, { text: `⏳ Ritual 1x por dia. Amanhã.` }, { quoted: msg });
            return;
        }
        auraSystem.setCooldown(senderAuraKey, 'lastRitualDate', today);
        const ritualLines = [
            `💀 *Ego em chamas...*`,
            `🔥 Tudo ou nada.`,
            `💀 Ritual completo.`
        ];
        for (let i = 0; i < ritualLines.length; i++) {
            setTimeout(() => {
                sock.sendMessage(chatId, { text: ritualLines[i] }).catch(() => {});
            }, i * 1800);
        }
        const won = Math.random() < 0.5;
        const delayEnd = ritualLines.length * 1800 + 800;
        setTimeout(async () => {
            if (won) {
                auraSystem.addAuraPoints(senderAuraKey, 5000);
                const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
                await sock.sendMessage(chatId, { text: `👑 *+5000* ego. Total: *${total}*` }).catch(() => {});
            } else {
                auraSystem.addAuraPoints(senderAuraKey, -5000);
                const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
                await sock.sendMessage(chatId, { text: `💀 *-5000* ego. Total: *${total}*` }).catch(() => {});
                await checkAuraNegativeAndPunish(sock, chatId, senderAuraKey, contactsCache);
            }
        }, delayEnd);
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${respeitoCommand.toLowerCase()} `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${respeitoCommand} @user*` }, { quoted: msg });
            return;
        }
        const targetAuraKey = getAuraKey(mentionedJid);
        if (!targetAuraKey || targetAuraKey === senderAuraKey) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode dar respeito a si mesmo.' }, { quoted: msg });
            return;
        }
        auraSystem.getUserAura(targetAuraKey);
        const result = auraSystem.transferAura(senderAuraKey, targetAuraKey, 50);
        if (!result.ok) {
            await sock.sendMessage(chatId, { text: `❌ Precisa de *50+* ego para ${respeitoCommand}.` }, { quoted: msg });
            return;
        }
        await checkAuraNegativeAndPunish(sock, chatId, senderAuraKey, contactsCache);
        const hadHelpMission = auraSystem.hasMission(senderAuraKey, 'help_someone');
        if (hadHelpMission) auraSystem.completeMission(senderAuraKey, 'help_someone');
        await sock.sendMessage(chatId, {
            text: `🙏 *-50* ego → alvo.${hadHelpMission ? ` Missão: *+${MISSION_CONFIG.help_someone.reward}* ego.` : ''}`
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${elogiarCommand.toLowerCase()} `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${elogiarCommand} @user*` }, { quoted: msg });
            return;
        }
        const targetAuraKey = getAuraKey(mentionedJid);
        if (!targetAuraKey || targetAuraKey === senderAuraKey) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode elogiar a si mesmo.' }, { quoted: msg });
            return;
        }
        auraSystem.getUserAura(targetAuraKey);
        auraSystem.addAuraPoints(targetAuraKey, 100);
        addPraise(senderAuraKey, targetAuraKey);
        const senderMention = mentionsController.processSingleMention(getJidForMention(sender), contactsCache);
        const targetMention = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
        const mentions = [];
        if (senderMention.mentions && senderMention.mentions.length > 0) mentions.push(...senderMention.mentions);
        if (targetMention.mentions && targetMention.mentions.length > 0) mentions.push(...targetMention.mentions);
        await sock.sendMessage(chatId, {
            text: `🌟 ${senderMention.mentionText} → ${targetMention.mentionText} *+100* ego.`,
            mentions: mentions.length ? mentions : undefined
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${provocarCommand.toLowerCase()} `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${provocarCommand} @user*` }, { quoted: msg });
            return;
        }
        if (getCanonicalUserKey(sender) === getCanonicalUserKey(mentionedJid) || getUserIdNumber(sender) === getUserIdNumber(mentionedJid)) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode provocar a si mesmo.' }, { quoted: msg });
            return;
        }
        const senderMention = mentionsController.processSingleMention(getJidForMention(sender), contactsCache);
        const targetMention = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
        const mentions = [];
        if (senderMention.mentions && senderMention.mentions.length > 0) mentions.push(...senderMention.mentions);
        if (targetMention.mentions && targetMention.mentions.length > 0) mentions.push(...targetMention.mentions);
        await sock.sendMessage(chatId, {
            text: `${senderMention.mentionText} provocou ${targetMention.mentionText}. *${PREFIX}ego farmar @user*? 🔥`,
            mentions: mentions.length ? mentions : undefined
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().trim() === `${elogiadosCommand.toLowerCase()} me` || textMessage.toLowerCase().trim().startsWith(`${elogiadosCommand.toLowerCase()} me `)) {
        const list = getWhoPraised(senderAuraKey);
        const uniqueJids = [...new Set(list)];
        if (uniqueJids.length === 0) {
            await sock.sendMessage(chatId, { text: `📋 Ninguém te elogiou. *${elogiarCommand} @user* = +100 ego.` }, { quoted: msg });
            return;
        }
        const jids = uniqueJids.map(k => (k.includes('@') ? k : getJidFromNumber(k)));
        const parts = [];
        const allMentions = [];
        for (const jid of jids) {
            const info = mentionsController.processSingleMention(getJidForMention(jid), contactsCache);
            parts.push(info.mentionText);
            if (info.mentions && info.mentions.length) allMentions.push(...info.mentions);
        }
        await sock.sendMessage(chatId, {
            text: `📋 Quem te elogiou: ${parts.join(', ')}`,
            mentions: allMentions.length ? allMentions : undefined
        }, { quoted: msg });
        return;
    }
    if (textMessage.toLowerCase().startsWith(`${elogiadosCommand.toLowerCase()} `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${elogiadosCommand} me* ou *${elogiadosCommand} @user*` }, { quoted: msg });
            return;
        }
        const targetAuraKey = getAuraKey(mentionedJid);
        const list = getWhoPraised(targetAuraKey);
        const uniqueJids = [...new Set(list)];
        const targetMention = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
        if (uniqueJids.length === 0) {
            await sock.sendMessage(chatId, {
                text: `📋 Ninguém elogiou ${targetMention.mentionText} ainda.`,
                mentions: (targetMention.mentions && targetMention.mentions.length > 0) ? targetMention.mentions : undefined
            }, { quoted: msg });
            return;
        }
        const jids = uniqueJids.map(k => (k.includes('@') ? k : getJidFromNumber(k)));
        const parts = [];
        const allMentions = [...(targetMention.mentions || [])];
        for (const jid of jids) {
            const info = mentionsController.processSingleMention(getJidForMention(jid), contactsCache);
            parts.push(info.mentionText);
            if (info.mentions && info.mentions.length) allMentions.push(...info.mentions);
        }
        await sock.sendMessage(chatId, {
            text: `📋 Quem elogiou ${targetMention.mentionText}: ${parts.join(', ')}`,
            mentions: allMentions.length ? allMentions : undefined
        }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${egoCommandLower} farmar `)) {
        const mentionedJid = getMentionedJid(msg);
        if (!mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${PREFIX}ego farmar @user*` }, { quoted: msg });
            return;
        }
        const targetAuraKey = getAuraKey(mentionedJid);
        if (!targetAuraKey || targetAuraKey === senderAuraKey) {
            await sock.sendMessage(chatId, { text: '⚠️ Não pode farmar de si mesmo.' }, { quoted: msg });
            return;
        }
        auraSystem.getUserAura(targetAuraKey);
        const success = Math.random() < 0.5;
        if (success) {
            auraSystem.addAuraPoints(targetAuraKey, -100);
            auraSystem.addAuraPoints(senderAuraKey, 100);
            const targetMention = mentionsController.processSingleMention(getJidForMention(mentionedJid), contactsCache);
            await sock.sendMessage(chatId, {
                text: `🩸 Farmou *100* ego de ${targetMention.mentionText}. *+100* pra você.`,
                mentions: (targetMention.mentions && targetMention.mentions.length > 0) ? targetMention.mentions : undefined
            }, { quoted: msg });
            await checkAuraNegativeAndPunish(sock, chatId, targetAuraKey, contactsCache);
        } else {
            auraSystem.addAuraPoints(senderAuraKey, -200);
            const total = auraSystem.getUserAura(senderAuraKey).auraPoints;
            await sock.sendMessage(chatId, { text: `💔 Falhou. *-200* ego. Total: *${total}*` }, { quoted: msg });
            await checkAuraNegativeAndPunish(sock, chatId, senderAuraKey, contactsCache);
        }
        return;
    }

    const duel = activeMogDuel.get(chatId);
    if (duel && Date.now() < duel.endTime) {
        const senderKey = getCanonicalUserKey(sender) || sender;
        const senderNum = getUserIdNumber(sender);
        const fromNum = getUserIdNumber(duel.fromKey);
        const toNum = getUserIdNumber(duel.toKey);
        if (senderKey === duel.fromKey || (senderNum && senderNum === fromNum)) duel.countFrom = (duel.countFrom || 0) + 1;
        else if (senderKey === duel.toKey || (senderNum && senderNum === toNum)) duel.countTo = (duel.countTo || 0) + 1;
    }

    if (auraSystem.hasMission(senderAuraKey, 'messages_500')) {
        const result = auraSystem.incrementProgress(senderAuraKey, 'messages_500', 1);
        if (result) {
            await sock.sendMessage(chatId, { text: `✅ 50 msgs: *+${result.reward}* ego.` }, { quoted: msg });
        }
    }

    if (auraSystem.isMediaMessage(msg) && auraSystem.hasMission(senderAuraKey, 'send_media')) {
        const result = auraSystem.incrementProgress(senderAuraKey, 'send_media', 1);
        if (result) {
            await sock.sendMessage(chatId, { text: `✅ Mídia: *+${result.reward}* ego.` }, { quoted: msg });
        }
    }

    if (msg.message.reactionMessage) {
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${egoCommandLower} figurinha`)) {
        const stickerMsg = auraSystem.getStickerFromMessage(msg);
        if (!stickerMsg) {
            await sock.sendMessage(chatId, {
                text: `⚠️ *${PREFIX}ego figurinha* + figurinha (ou respondendo).`
            }, { quoted: msg });
            return;
        }
        const hash = auraSystem.getStickerHashFromMessage(msg);
        if (!hash) {
            await sock.sendMessage(chatId, { text: '❌ Não foi possível obter o hash desta figurinha.' }, { quoted: msg });
            return;
        }
        try {
            const buffer = await downloadMediaMessage(
                { message: { stickerMessage: stickerMsg } },
                'buffer'
            );
            if (buffer && Buffer.isBuffer(buffer)) {
                const base64 = buffer.toString('base64');
                const dataUrl = `data:image/webp;base64,${base64}`;
                auraSystem.setStickerData(senderAuraKey, hash, dataUrl);
            } else {
                auraSystem.setStickerHash(senderAuraKey, hash);
            }
        } catch (err) {
            console.error('[AURA] Erro ao baixar figurinha para base64:', err);
            auraSystem.setStickerHash(senderAuraKey, hash);
        }
        await sock.sendMessage(chatId, { text: '✅ Figurinha de ego definida. +100 ao usar.' }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().startsWith(`${egoCommandLower} personagem`)) {
        const match =
            textMessage.match(new RegExp(`${PREFIX}ego\\s+personagem\\s+"([^"]+)"`, 'i')) ||
            textMessage.match(new RegExp(`${PREFIX}ego\\s+personagem\\s+(.+)`, 'i'));
        const character = match ? (match[1] || '').trim() : '';
        if (!character) {
            await sock.sendMessage(chatId, {
                text: `⚠️ *${PREFIX}ego personagem "nome"*`
            }, { quoted: msg });
            return;
        }
        auraSystem.setCharacter(senderAuraKey, character);
        await sock.sendMessage(chatId, { text: `✅ Personagem definido: *${character}*` }, { quoted: msg });
        return;
    }

    const trimmedAura = textMessage.trim();
    if (
        new RegExp(`^${PREFIX}ego\\s+missoes\\s*$`, 'i').test(trimmedAura) ||
        new RegExp(`^${PREFIX}ego\\s+missões\\s*$`, 'i').test(trimmedAura) ||
        false
    ) {
        const user = auraSystem.getUserAura(senderAuraKey);
        const drawn = user.dailyMissions?.drawnMissions || [];
        const completed = user.dailyMissions?.completedMissionIds || [];
        const progress = user.dailyMissions?.progress || {};
        let text = `📋 *Missões* (${completed.length}/3) — reset 00:00\n`;
        drawn.forEach(id => {
            const cfg = MISSION_CONFIG[id];
            const key = id === 'messages_500' ? 'messages' : id === 'reactions_500' ? 'reactions' : id === 'duel_win' ? 'duelWin' : id === 'survive_attack' ? 'surviveAttack' : id === 'send_media' ? 'media' : 'helpSomeone';
            const val = progress[key] ?? 0;
            const done = completed.includes(id);
            const target = cfg?.target ?? 1;
            const reward = cfg?.reward ?? 0;
            const label = cfg?.label || id;
            text += `${done ? '✅' : '⬜'} ${label}: ${done ? 'ok' : `${val}/${target}`} → *+${reward}* ego\n`;
        });
        await sock.sendMessage(chatId, { text }, { quoted: msg });
        return;
    }

    if (
        new RegExp(`^${PREFIX}ego\\s+ranking\\s*$`, 'i').test(textMessage.trim()) ||
        new RegExp(`^${PREFIX}ego\\s+rank\\s*$`, 'i').test(textMessage.trim()) ||
        false
    ) {
        const ranking = auraSystem.getAuraRanking(10);
        if (ranking.length === 0) {
            await sock.sendMessage(chatId, { text: '📈 Ninguém no ranking ainda.' }, { quoted: msg });
            return;
        }
        const mentionTexts = [];
        const mentions = [];
        for (let i = 0; i < ranking.length; i++) {
            const r = ranking[i];
            const mentionInfo = mentionsController.processSingleMention(getJidForMention(r.userId), contactsCache);
            mentionTexts.push(mentionInfo.mentionText);
            if (mentionInfo.mentions && mentionInfo.mentions.length) mentions.push(...mentionInfo.mentions);
        }
        let text = `📈 *Ranking Ego*\n`;
        for (let i = 0; i < ranking.length; i++) {
            const r = ranking[i];
            const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
            text += `${medal} ${mentionTexts[i]} — *${r.tierName}* · *${r.auraPoints}*\n`;
        }
        text += `_0=Beta Skibidi · 500=Entusiasta Beta · 2k=Betinha com Ego · 5k=Entusiasta do Ego · 10k=Moggador de Beta · 50k=Supremacia do Ego_`;
        await sock.sendMessage(chatId, { text, mentions: mentions.length ? mentions : undefined }, { quoted: msg });
        return;
    }

    if (textMessage.toLowerCase().trim().startsWith(`${egoCommandLower} info`)) {
        const trimmed = textMessage.trim();
        const isMe = new RegExp(`^[!#]?${PREFIX}ego\\s+info\\s+me\\s*$`, 'i').test(trimmed);
        const mentionedJid = getMentionedJid(msg);
        if (!isMe && !mentionedJid) {
            await sock.sendMessage(chatId, { text: `⚠️ *${PREFIX}ego info me* ou *${PREFIX}ego info @user*` }, { quoted: msg });
            return;
        }
        const targetKey = isMe ? senderAuraKey : getAuraKey(mentionedJid);
        const targetNumber = isMe ? number : getUserIdNumber(targetKey);
        const user = auraSystem.getUserAura(targetKey);
        if (!user) {
            await sock.sendMessage(chatId, { text: '❌ Não foi possível carregar.' }, { quoted: msg });
            return;
        }
        const levelUser = getLevelUserData(targetNumber);
        const mentionInfo = targetKey !== senderAuraKey ? mentionsController.processSingleMention(getJidForMention(targetKey), contactsCache) : null;
        const displayName = mentionInfo ? mentionInfo.mentionText : (levelUser?.customNameEnabled && levelUser?.customName ? levelUser.customName : (levelUser?.pushName || targetKey.split('@')[0]));
        const tier = getAuraTier(user.auraPoints);
        const titleLine = formatNameWithTitle(displayName, user.auraPoints, isGroup);
        const drawn = user.dailyMissions?.drawnMissions || [];
        const completed = user.dailyMissions?.completedMissionIds || [];
        let text = `✨ *${titleLine}*\n`;
        text += `💫 Ego: *${user.auraPoints}*  │  📈 *${tier.name}*`;
        if (user.character) text += `  │  🎭 ${user.character}`;
        text += `  │  🖼 Fig: ${user.stickerHash ? 'sim' : 'não'}\n`;
        text += `📋 Missões (${completed.length}/3):\n`;
        drawn.forEach(id => {
            const cfg = MISSION_CONFIG[id];
            const progress = user.dailyMissions?.progress;
            const key = id === 'messages_500' ? 'messages' : id === 'reactions_500' ? 'reactions' : id === 'duel_win' ? 'duelWin' : id === 'survive_attack' ? 'surviveAttack' : id === 'send_media' ? 'media' : 'helpSomeone';
            const val = progress?.[key] ?? 0;
            const done = completed.includes(id);
            const label = cfg?.label || id;
            text += `${done ? '✅' : '⬜'} ${label}: ${done ? 'ok' : `${val}/${cfg?.target ?? 1}`}\n`;
        });
        await sock.sendMessage(chatId, {
            text,
            mentions: mentionInfo && mentionInfo.mentions?.length ? mentionInfo.mentions : undefined
        }, { quoted: msg });
        return;
    }

    const lowerAura = textMessage.toLowerCase();
    if (
        lowerAura === egoCommandLower ||
        (lowerAura.startsWith(`${egoCommandLower} `) &&
            !lowerAura.includes('figurinha') &&
            !lowerAura.includes('personagem') &&
            !lowerAura.includes('missoes') &&
            !lowerAura.includes('missões') &&
            !lowerAura.includes('farmar') &&
            !lowerAura.includes('ranking') &&
            !lowerAura.includes('rank') &&
            !lowerAura.includes('info'))
    ) {
        let text = `✨ *EGO — Guia*\n`;
        text += `Moeda/status: ganha ou perde com comandos, missões e eventos. Níveis: 0=Beta Skibidi · 500=Entusiasta Beta · 2k=Betinha com Ego · 5k=Entusiasta do Ego · 10k=Moggador de Beta · 50k=Supremacia do Ego.\n\n`;
        text += `*Ação:* ${meditarCommand} (0–50 ego) · ${treinarCommand} (1h) · ${dominarCommand} (12h) · ${ritualCommand} (1/dia)\n`;
        text += `${respeitoCommand} @user (-50) · ${elogiarCommand} @user (+100 ao alvo) · ${provocarCommand} · ${elogiadosCommand} me/@user\n`;
        text += `*Duelo:* ${mogCommand} @user → ${mogCommand} aceitar · ${mognowCommand} @user · ${PREFIX}ego farmar @user (50% ±100)\n`;
        text += `*Ego:* ${PREFIX}ego info me/@user · ${PREFIX}ego figurinha · ${PREFIX}ego personagem "nome" · ${PREFIX}ego missoes · ${PREFIX}ego ranking\n`;
        text += `Eventos aparecem no chat; digite o comando no tempo. Alguns dão ego negativo. Missões: 3/dia, reset 00:00.`;
        await sock.sendMessage(chatId, { text }, { quoted: msg });
        return;
    }

    if (messageType === 'stickerMessage') {
        const hash = auraSystem.getStickerHashFromMessage(msg);
        if (hash) {
            const user = auraSystem.getUserAura(senderAuraKey);
            if (user.stickerHash && user.stickerHash === hash) {
                if (!user.stickerDataUrl) {
                    try {
                        const stickerMsg = auraSystem.getStickerFromMessage(msg);
                        if (stickerMsg) {
                            const buffer = await downloadMediaMessage(
                                { message: { stickerMessage: stickerMsg } },
                                'buffer'
                            );
                            if (buffer && Buffer.isBuffer(buffer)) {
                                const base64 = buffer.toString('base64');
                                const dataUrl = `data:image/webp;base64,${base64}`;
                                auraSystem.setStickerData(senderAuraKey, hash, dataUrl);
                            }
                        }
                    } catch (err) {
                        console.error('[AURA] Erro ao capturar base64 da figurinha de aura:', err);
                    }
                }
                if (Math.random() < 0.5) {
                    const newTotal = auraSystem.addAuraPoints(senderAuraKey, 100);
                    await sock.sendMessage(chatId, { text: `✨ *+100* ego. Total: *${newTotal}*` }, { quoted: msg });
                }
            }
        }
        return;
    }
}

async function handleAuraReaction(sock, item) {
    if (!features.aura?.enabled) return;

    const reaction = item?.reaction || item;
    const msgKey = reaction?.key || item?.key;
    if (!msgKey || msgKey.fromMe) return;
    const chatId = msgKey.remoteJid;
    if (!chatId) return;
    const isGroup = chatId.endsWith('@g.us');
    const sender = isGroup ? (msgKey.participant || msgKey.participantAlt) : chatId;
    if (!sender) return;
    const reactionText = reaction?.text || '';
    if (reactionText !== '💀' && reactionText !== '☠️') return;
    const senderAuraKey = getAuraKey(sender);
    if (!senderAuraKey || !auraSystem.hasMission(senderAuraKey, 'reactions_500')) return;
    const result = auraSystem.incrementProgress(senderAuraKey, 'reactions_500', 1);
    if (result) {
        await sock.sendMessage(chatId, {
            text: `✅ 20 reações: *+${result.reward}* ego.`
        }).catch(() => {});
    }
}

module.exports = auraCommandBot;
module.exports.handleAuraReaction = handleAuraReaction;
module.exports.auraSystem = auraSystem;
module.exports.getUserIdNumber = getUserIdNumber;
module.exports.getLevelUserData = getLevelUserData;
module.exports.getJidFromNumber = getJidFromNumber;
module.exports.getAuraKey = getAuraKey;
module.exports.getWhoPraised = getWhoPraised;
module.exports.MISSION_IDS = MISSION_IDS;
module.exports.MISSION_CONFIG = MISSION_CONFIG;
module.exports.AURA_TIERS = AURA_TIERS;
module.exports.RANDOM_EVENTS = RANDOM_EVENTS;
module.exports.EVENT_SPAWN_CHANCE = EVENT_SPAWN_CHANCE;
module.exports.EVENT_COOLDOWN_MS = EVENT_COOLDOWN_MS;
module.exports.EVENT_CHANCE_MAX = EVENT_CHANCE_MAX;
module.exports.MOG_DURATION_MS = MOG_DURATION_MS;
module.exports.MOGNOW_COUNTDOWN_SEC = MOGNOW_COUNTDOWN_SEC;
module.exports.MOGNOW_WINDOW_MS = MOGNOW_WINDOW_MS;
module.exports.getAuraTier = getAuraTier;
module.exports.formatNameWithTitle = formatNameWithTitle;
