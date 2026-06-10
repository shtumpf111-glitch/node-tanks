const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const leaderList = document.getElementById('leaderList');

const socket = io();

let players = {};
let bullets = [];
let walls = [];
let mapWidth = 2400;
let mapHeight = 1800;
let keys = {};
const speed = 6;
const TANK_RADIUS = 20;

window.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ' || e.code === 'Space') socket.emit('shoot');
});
window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);

// Инициализация карты от сервера
socket.on('initGame', (data) => {
    players = data.players;
    walls = data.walls;
    mapWidth = data.mapWidth;
    mapHeight = data.mapHeight;
});

socket.on('newPlayer', (playerInfo) => { players[playerInfo.id] = playerInfo; });
socket.on('updateAllPlayers', (serverPlayers) => { players = serverPlayers; updateLeaderboard(); });
socket.on('playerDisconnected', (id) => { delete players[id]; updateLeaderboard(); });
socket.on('bulletsUpdate', (serverBullets) => { bullets = serverBullets; });

socket.on('playerMoved', (playerInfo) => {
    if (players[playerInfo.id] && playerInfo.id !== socket.id) {
        players[playerInfo.id].x = playerInfo.x;
        players[playerInfo.id].y = playerInfo.y;
        players[playerInfo.id].angle = playerInfo.angle;
    }
});

// Локальная проверка стен на клиенте для мгновенного отклика управления
function checkClientWallCollision(x, y) {
    for (let wall of walls) {
        let closestX = Math.max(wall.x, Math.min(x, wall.x + wall.width));
        let closestY = Math.max(wall.y, Math.min(y, wall.y + wall.height));
        if (Math.hypot(x - closestX, y - closestY) < TANK_RADIUS) return true;
    }
    return false;
}

// Обновление интерфейса топа игроков
function updateLeaderboard() {
    const sorted = Object.values(players).sort((a, b) => b.kills - a.kills).slice(0, 5);
    leaderList.innerHTML = sorted.map(p => `<li>${p.name}: <b>${p.kills}</b></li>`).join('');
}

function gameLoop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const myId = socket.id;
    let cameraX = 0;
    let cameraY = 0;

    if (players[myId]) {
        let moved = false;
        let myTank = players[myId];
        let nextX = myTank.x;
        let nextY = myTank.y;

        if (keys['w'] || keys['ц']) { nextY -= speed; myTank.angle = 0; moved = true; }
        if (keys['s'] || keys['ы']) { nextY += speed; myTank.angle = Math.PI; moved = true; }
        if (keys['a'] || keys['ф']) { nextX -= speed; myTank.angle = -Math.PI / 2; moved = true; }
        if (keys['d'] || keys['в']) { nextX += speed; myTank.angle = Math.PI / 2; moved = true; }

        // Двигаем локально только если там нет неразрушимой стены
        if (!checkClientWallCollision(nextX, nextY)) {
            myTank.x = nextX;
            myTank.y = nextY;
        }

        if (moved) {
            socket.emit('playerMovement', { x: myTank.x, y: myTank.y, angle: myTank.angle });
        }

        // Позиция камеры следования центрируется на твоем танке
        cameraX = myTank.x - canvas.width / 2;
        cameraY = myTank.y - canvas.height / 2;
    }

    // Рендерим мир со сдвигом камеры
    ctx.save();
    ctx.translate(-cameraX, -cameraY);

    // Рисуем неразрушимые кирпичные стены
    walls.forEach(wall => {
        ctx.fillStyle = '#3a2e2b';
        ctx.fillRect(wall.x, wall.y, wall.width, wall.height);
        ctx.strokeStyle = '#e65c00'; // Подсветка граней кирпича
        ctx.lineWidth = 2;
        ctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
    });

    // Рисуем пули
    bullets.forEach(b => {
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#ff3366';
        ctx.fill();
    });

    // Рисуем танки
    Object.keys(players).forEach((id) => {
        const tank = players[id];
        
        ctx.save();
        ctx.translate(tank.x, tank.y);
        ctx.rotate(tank.angle);

        ctx.fillStyle = tank.color;
        ctx.fillRect(-20, -20, 40, 40);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -32, 10, 16);

        ctx.restore();

        // HP Полоска над каждым танком
        ctx.fillStyle = '#222';
        ctx.fillRect(tank.x - 20, tank.y - 35, 40, 5);
        ctx.fillStyle = tank.hp > 35 ? '#00ff88' : '#ff3333';
        ctx.fillRect(tank.x - 20, tank.y - 35, (tank.hp / 100) * 40, 5);
    });

    ctx.restore();
    requestAnimationFrame(gameLoop);
}

gameLoop();