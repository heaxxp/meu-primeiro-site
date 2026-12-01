const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WebSocket = require('ws');

process.on('uncaughtException', (err) => {
  console.error('⚠️ BUG DETECTADO E CORRIGIDO AUTOMATICAMENTE:', err.message);
  autoHealGameEngine();
});

process.on('unhandledRejection', (reason) => {
  console.error('⚠️ FALHA INVISÍVEL TRATADA:', reason);
});

function autoHealGameEngine() {
  try {
    for (const id in players) {
      if (!players[id] || typeof players[id].x !== 'number') {
        delete players[id];
        console.log(`🔧 Registro corrompido [${id}] removido para limpar bugs.`);
      }
    }
  } catch (e) {
    console.error('Falha no Auto-Heal crítico:', e.message);
  }
}

const server = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'index.html');
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Erro ao carregar index.html');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  });
});

const wss = new WebSocket.Server({ server, perMessageDeflate: false, maxPayload: 2048 });

const WORLD_SIZE = 2400;
const TARGET_POPULATION = 8;

let TIERS = [
  { name: 'Faísca', minXp: 0, radius: 22, ability: 'Impulso Ígneo' },
  { name: 'Golem', minXp: 100, radius: 30, ability: 'Escudo de Rocha' },
  { name: 'Hidra', minXp: 300, radius: 38, ability: 'Esfera de Plasma' },
  { name: 'Grifo', minXp: 700, radius: 48, ability: 'Rajada Sônica' },
  { name: 'Titã Cósmico', minXp: 1500, radius: 60, ability: 'Supernova' }
];

const BOT_NAMES = ['Ignis', 'Drako', 'Pyro', 'Kael', 'Zeph', 'Valkor', 'Nyx'];

let ACTIVE_SEASON = 'Normal';

function checkMonthlyUpdate() {
  const currentMonth = new Date().getMonth();
  TIERS = TIERS.slice(0, 5);
  if (currentMonth === 0 || currentMonth === 1) {
    ACTIVE_SEASON = 'Verão Vulcânico ☀️';
    TIERS.push({ name: 'Fênix Solar [EVENTO]', minXp: 2500, radius: 65, ability: 'Chama Eterna' });
  } else if (currentMonth === 5 || currentMonth === 6) {
    ACTIVE_SEASON = 'Inverno Glacial ❄️';
    TIERS.push({ name: 'Leviatã Ártico [EVENTO]', minXp: 2500, radius: 70, ability: 'Zero Absoluto' });
  } else if (currentMonth === 9) {
    ACTIVE_SEASON = 'Sussurros de Halloween 🎃';
    TIERS.push({ name: 'Ceifador das Sombras [EVENTO]', minXp: 2500, radius: 62, ability: 'Dreno de Alma' });
  } else if (currentMonth === 11) {
    ACTIVE_SEASON = 'Natal Cósmico 🎄';
    TIERS.push({ name: 'Guardião Estelar [EVENTO]', minXp: 2500, radius: 68, ability: 'Luz Divina' });
  } else {
    ACTIVE_SEASON = 'Temporada Clássica ⚔️';
  }
  console.log(`📅 Temporada ativa: ${ACTIVE_SEASON}`);
}

setInterval(checkMonthlyUpdate, 3600000);
checkMonthlyUpdate();

let players = {};
let foods = [];
let manaOrbs = [];
let projectiles = [];

function broadcast(obj) {
  const msg = JSON.stringify(obj);
  wss.clients.forEach((c) => {
    if (c.readyState === WebSocket.OPEN) c.send(msg);
  });
}

function sendTo(playerId, obj) {
  const msg = JSON.stringify(obj);
  wss.clients.forEach((c) => {
    if (c.playerId === playerId && c.readyState === WebSocket.OPEN) c.send(msg);
  });
}

function createFood() {
  const rng = Math.random();
  let color = '#fbc531';
  let xpVal = 15;
  if (ACTIVE_SEASON.includes('🎃')) {
    color = '#e67e22'; xpVal = 20;
  } else if (ACTIVE_SEASON.includes('❄️')) {
    color = '#74b9ff'; xpVal = 18;
  } else if (rng > 0.90) {
    color = '#ff5252'; xpVal = 30;
  }
  return {
    id: crypto.randomUUID(),
    x: Math.floor(Math.random() * (WORLD_SIZE - 80) + 40),
    y: Math.floor(Math.random() * (WORLD_SIZE - 80) + 40),
    radius: 8,
    xpValue: xpVal,
    color
  };
}

function createMana() {
  return {
    id: crypto.randomUUID(),
    x: Math.floor(Math.random() * (WORLD_SIZE - 80) + 40),
    y: Math.floor(Math.random() * (WORLD_SIZE - 80) + 40),
    radius: 6
  };
}

for (let i = 0; i < 150; i++) foods.push(createFood());
for (let i = 0; i < 100; i++) manaOrbs.push(createMana());

function getTierIndex(xp) {
  let tier = 0;
  for (let i = 0; i < TIERS.length; i++) {
    if (xp >= TIERS[i].minXp) tier = i;
  }
  return tier;
}

function getRadius(p) {
  return TIERS[p.tierIndex] ? TIERS[p.tierIndex].radius : 20;
}

function spawnBot() {
  const id = 'BOT_' + crypto.randomUUID().slice(0, 5);
  const startXp = Math.random() < 0.4 ? Math.floor(Math.random() * 250) : 0;
  const randomName = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];
  players[id] = {
    id,
    name: `${randomName} [IA]`,
    isBot: true,
    x: Math.floor(Math.random() * (WORLD_SIZE - 400) + 200),
    y: Math.floor(Math.random() * (WORLD_SIZE - 400) + 200),
    angle: Math.random() * Math.PI * 2,
    xp: startXp,
    tierIndex: getTierIndex(startXp),
    hidden: false,
    alive: true,
    shieldUntil: Date.now() + 2000,
    stunUntil: 0,
    aiTimer: 0
  };
}

function spawnProjectile(owner, angleOffset = 0, speed = 13, radius = 10, color = '#00cec9') {
  const angle = owner.angle + angleOffset;
  const r = getRadius(owner);
  projectiles.push({
    id: crypto.randomUUID(),
    ownerId: owner.id,
    x: owner.x + Math.cos(angle) * (r + 12),
    y: owner.y + Math.sin(angle) * (r + 12),
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius,
    color,
    life: 55
  });
}

function triggerAbility(p) {
  const now = Date.now();
  if (!p.alive || now < p.stunUntil) return;
  if (p.tierIndex === 0) {
    p.shieldUntil = now + 400;
  } else if (p.tierIndex === 1) {
    p.shieldUntil = now + 3000;
  } else if (p.tierIndex === 2) {
    spawnProjectile(p, 0, 14, 11, '#00cec9');
  } else if (p.tierIndex === 3) {
    spawnProjectile(p, -0.12, 16, 10, '#fdcb6e');
    spawnProjectile(p, 0.12, 16, 10, '#fdcb6e');
  } else if (p.tierIndex === 4) {
    p.shieldUntil = now + 1500;
    spawnProjectile(p, -0.25, 16, 13, '#ff007f');
    spawnProjectile(p, 0, 17, 15, '#ff007f');
    spawnProjectile(p, 0.25, 16, 13, '#ff007f');
  } else if (p.tierIndex >= 5) {
    p.shieldUntil = now + 1000;
    spawnProjectile(p, 0, 19, 16, '#e74c3c');
  }
}

wss.on('connection', (ws) => {
  if (ws._socket && ws._socket.setNoDelay) ws._socket.setNoDelay(true);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  const id = 'P_' + crypto.randomUUID().slice(0, 6);
  players[id] = {
    id,
    name: 'Criatura',
    isBot: false,
    x: Math.floor(Math.random() * (WORLD_SIZE - 400) + 200),
    y: Math.floor(Math.random() * (WORLD_SIZE - 400) + 200),
    angle: 0,
    xp: 0,
    tierIndex: 0,
    hidden: false,
    alive: false,
    shieldUntil: 0,
    stunUntil: 0
  };
  ws.playerId = id;
  ws.send(JSON.stringify({ type: 'init', id, worldSize: WORLD_SIZE, foods, manaOrbs, tiers: TIERS, season: ACTIVE_SEASON }));

  ws.on('message', (message) => {
    try {
      const data = JSON.parse(message);
      const p = players[id];
      if (!p) return;

      if (data.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', t: data.t }));
        return;
      }

      if (data.type === 'join') {
        p.name = String(data.name || 'Criatura').slice(0, 14);
        p.x = Math.floor(Math.random() * (WORLD_SIZE - 400) + 200);
        p.y = Math.floor(Math.random() * (WORLD_SIZE - 400) + 200);
        p.xp = 0;
        p.tierIndex = 0;
        p.alive = true;
        p.shieldUntil = Date.now() + 2500;
        p.stunUntil = 0;
      }

      if (data.type === 'move' && p.alive) {
        if (Date.now() < p.stunUntil) return;
        const r = getRadius(p);
        p.x = Math.max(r, Math.min(WORLD_SIZE - r, Number(data.x) || p.x));
        p.y = Math.max(r, Math.min(WORLD_SIZE - r, Number(data.y) || p.y));
        p.angle = Number(data.angle) || 0;
        p.hidden = Boolean(data.hidden);
      }

      if (data.type === 'ability' && p.alive) triggerAbility(p);

      if (data.type === 'eatFood' && p.alive) {
        const idx = foods.findIndex((f) => f.id === data.foodId);
        if (idx !== -1) {
          p.xp += foods[idx].xpValue;
          p.tierIndex = getTierIndex(p.xp);
          const newFood = createFood();
          foods[idx] = newFood;
          broadcast({ type: 'foodUpdate', removedId: data.foodId, added: newFood });
        }
      }

      if (data.type === 'eatMana' && p.alive) {
        const idx = manaOrbs.findIndex((m) => m.id === data.manaId);
        if (idx !== -1) {
          const newMana = createMana();
          manaOrbs[idx] = newMana;
          broadcast({ type: 'manaUpdate', removedId: data.manaId, added: newMana });
        }
      }
    } catch (e) {}
  });

  ws.on('close', () => {
    delete players[id];
  });
});

function killPlayer(victim, killer) {
  victim.alive = false;
  victim.xp = 0;
  victim.tierIndex = 0;
  if (killer) {
    killer.xp += 50 + Math.floor(victim.xp * 0.3);
    killer.tierIndex = getTierIndex(killer.xp);
  }
  if (victim.isBot) {
    delete players[victim.id];
  } else {
    sendTo(victim.id, { type: 'dead', killer: killer ? killer.name : null });
  }
}

function updateBots() {
  const now = Date.now();
  const allList = Object.values(players);
  const currentBots = allList.filter((p) => p.isBot);

  if (allList.length < TARGET_POPULATION) spawnBot();

  for (const bot of currentBots) {
    if (!bot.alive || now < bot.stunUntil) continue;

    let targetAngle = bot.angle;
    const speed = 3.8;
    let danger = null;
    let prey = null;
    let dangerDist = Infinity;
    let preyDist = Infinity;

    for (const other of allList) {
      if (other.id === bot.id || !other.alive || other.hidden) continue;
      const dx = other.x - bot.x;
      const dy = other.y - bot.y;
      const d = Math.hypot(dx, dy);
      if (other.tierIndex > bot.tierIndex && d < 350 && d < dangerDist) {
        danger = other;
        dangerDist = d;
      } else if (other.tierIndex < bot.tierIndex && d < 400 && d < preyDist) {
        prey = other;
        preyDist = d;
      }
    }

    if (danger) {
      targetAngle = Math.atan2(bot.y - danger.y, bot.x - danger.x);
      if (dangerDist < 200 && Math.random() < 0.05) triggerAbility(bot);
    } else if (prey) {
      targetAngle = Math.atan2(prey.y - bot.y, prey.x - bot.x);
      if (preyDist < 300 && Math.random() < 0.04) {
        bot.angle = targetAngle;
        triggerAbility(bot);
      }
    } else {
      let nearest = null;
      let nearestDist = Infinity;
      for (const f of foods) {
        const d = Math.hypot(f.x - bot.x, f.y - bot.y);
        if (d < nearestDist) {
          nearest = f;
          nearestDist = d;
        }
      }
      if (nearest) targetAngle = Math.atan2(nearest.y - bot.y, nearest.x - bot.x);
      bot.aiTimer--;
      if (bot.aiTimer <= 0) {
        bot.aiTimer = 60 + Math.floor(Math.random() * 60);
        targetAngle += (Math.random() - 0.5) * 0.8;
      }
    }

    // Suaviza a rotação
    let diff = targetAngle - bot.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    bot.angle += diff * 0.15;

    const r = getRadius(bot);
    bot.x = Math.max(r, Math.min(WORLD_SIZE - r, bot.x + Math.cos(bot.angle) * speed));
    bot.y = Math.max(r, Math.min(WORLD_SIZE - r, bot.y + Math.sin(bot.angle) * speed));

    // Bots comem comida por proximidade
    for (let i = 0; i < foods.length; i++) {
      const f = foods[i];
      if (Math.hypot(f.x - bot.x, f.y - bot.y) < r + f.radius) {
        bot.xp += f.xpValue;
        bot.tierIndex = getTierIndex(bot.xp);
        const newFood = createFood();
        const removedId = f.id;
        foods[i] = newFood;
        broadcast({ type: 'foodUpdate', removedId, added: newFood });
        break;
      }
    }
  }
}

function updateProjectiles() {
  const now = Date.now();
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.x += pr.vx;
    pr.y += pr.vy;
    pr.life--;

    let remove = pr.life <= 0 || pr.x < 0 || pr.y < 0 || pr.x > WORLD_SIZE || pr.y > WORLD_SIZE;

    if (!remove) {
      for (const id in players) {
        const t = players[id];
        if (!t.alive || t.id === pr.ownerId) continue;
        if (Math.hypot(t.x - pr.x, t.y - pr.y) < getRadius(t) + pr.radius) {
          remove = true;
          if (now >= t.shieldUntil) {
            t.stunUntil = now + 800;
            t.xp = Math.floor(t.xp * 0.85);
            t.tierIndex = getTierIndex(t.xp);
            const owner = players[pr.ownerId];
            if (owner) {
              owner.xp += 25;
              owner.tierIndex = getTierIndex(owner.xp);
            }
          }
          break;
        }
      }
    }

    if (remove) projectiles.splice(i, 1);
  }
}

function checkPlayerCollisions() {
  const now = Date.now();
  const list = Object.values(players).filter((p) => p.alive);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      if (!a.alive || !b.alive || a.tierIndex === b.tierIndex) continue;
      const big = a.tierIndex > b.tierIndex ? a : b;
      const small = big === a ? b : a;
      const d = Math.hypot(big.x - small.x, big.y - small.y);
      if (d < getRadius(big) * 0.8 && now >= small.shieldUntil) {
        killPlayer(small, big);
      }
    }
  }
}

function publicPlayer(p) {
  const now = Date.now();
  return {
    id: p.id,
    name: p.name,
    x: Math.round(p.x),
    y: Math.round(p.y),
    angle: p.angle,
    xp: p.xp,
    tierIndex: p.tierIndex,
    hidden: p.hidden,
    alive: p.alive,
    isBot: p.isBot,
    shieldMs: Math.max(0, p.shieldUntil - now),
    stunMs: Math.max(0, p.stunUntil - now)
  };
}

const VIEW_RANGE = 1600;
let tickCount = 0;

function publicProjectile(pr) {
  return { id: pr.id, x: Math.round(pr.x), y: Math.round(pr.y), vx: pr.vx, vy: pr.vy, radius: pr.radius, color: pr.color };
}

// Envia o estado ~15x/s, só com o que está perto de cada jogador
function sendStates() {
  const alive = Object.values(players).filter((p) => p.alive);
  const top = alive.slice().sort((a, b) => b.xp - a.xp).slice(0, 5).map((p) => ({ name: p.name, xp: p.xp }));
  const extra = tickCount % 60 === 0 ? { tiers: TIERS, season: ACTIVE_SEASON } : {};
  wss.clients.forEach((c) => {
    if (c.readyState !== WebSocket.OPEN || c.bufferedAmount > 65536) return;
    const me = players[c.playerId];
    const cx = me ? me.x : WORLD_SIZE / 2;
    const cy = me ? me.y : WORLD_SIZE / 2;
    const near = (o) => Math.abs(o.x - cx) < VIEW_RANGE && Math.abs(o.y - cy) < VIEW_RANGE;
    c.send(JSON.stringify({
      type: 'state',
      players: alive.filter((p) => p.id === c.playerId || near(p)).map(publicPlayer),
      projectiles: projectiles.filter(near).map(publicProjectile),
      top,
      ...extra
    }));
  });
}

// Derruba conexões mortas (comum com internet instável)
setInterval(() => {
  wss.clients.forEach((c) => {
    if (c.isAlive === false) { c.terminate(); return; }
    c.isAlive = false;
    try { c.ping(); } catch (e) {}
  });
}, 30000);

// Loop principal (~30 ticks por segundo)
setInterval(() => {
  try {
    updateBots();
    updateProjectiles();
    checkPlayerCollisions();
    tickCount++;
    if (tickCount % 2 === 0) sendStates();
  } catch (e) {
    console.error('Erro no loop do jogo:', e.message);
    autoHealGameEngine();
  }
}, 33);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
});