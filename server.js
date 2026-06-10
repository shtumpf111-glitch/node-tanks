const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

app.use(express.static('public'));

// Размеры огромной карты
const MAP_WIDTH = 2400;
const MAP_HEIGHT = 1800;
const TANK_RADIUS = 20;

let players = {};
let bullets = [];

// Генерируем массив неразрушимых стен {x, y, width, height}
const walls = [
    // Внешние границы карты
    { x: 0, y: 0, width: MAP_WIDTH, height: 40 },
    { x: 0, y: 0, width: 40, height: MAP_HEIGHT },
    { x: 0, y: MAP_HEIGHT - 40, width: MAP_WIDTH, height: 40 },
    { x: MAP_WIDTH - 40, y: 0, width: 40, height: MAP_HEIGHT },

    // Внутренние лабиринты и укрытия
    { x: 300, y: 300, width: 400, height: 60 },
    { x: 500, y: 600, width: 60, height: 400 },
    { x: 1000, y: 200, width: 80, height: 500 },
    { x: 900, y: 1000, width: 600, height: 60 },
    { x: 200, y: 1300, width: 500, height: 60 },
    { x: 1600, y: 400, width: 400, height: 60 },
    { x: 1800, y: 700, width: 60, height: 600 },
    { x: 1200, y: 1400, width: 600, height: 60 }
];

// Функция проверки столкновения окружности (танка) со всеми стенами
function checkWallCollision(x, y, radius) {
    for (let wall of walls) {
        let closestX = Math.max(wall.x, Math.min(x, wall.x + wall.width));
        let closestY = Math.max(wall.y, Math.min(y, wall.y + wall.height));
        let distance = Math.hypot(x - closestX, y - closestY);
        if (distance < radius) return true; // Столкновение есть
    }
    return false;
}

// Функция проверки попадания точки (пули) в стену
function checkBulletWallCollision(x, y) {
    for (let wall of walls) {
        if (x >= wall.x && x <= wall.x + wall.width && y >= wall.y && y <= wall.y + wall.height) {
            return true;
        }
    }
    return false;
}

// Нахождение безопасной точки для спавна
function getRandomSpawnPoint() {
    let x, y;
    do {
        x = Math.floor(Math.random() * (MAP_WIDTH - 200)) + 100;
        y = Math.floor(Math.random() * (MAP_HEIGHT - 200)) + 100;
    } while (checkWallCollision(x, y, TANK_RADIUS + 10));
    return { x, y };
}

io.on('connection', (socket) => {
    console.log(`Игрок вошел: ${socket.id}`);

    const spawn = getRandomSpawnPoint();
    players[socket.id] = {
        x: spawn.x,
        y: spawn.y,
        angle: 0,
        hp: 100,
        kills: 0,
        color: `hsl(${Math.random() * 360}, 85%, 55%)`,
        id: socket.id,
        name: `Танк-${socket.id.substring(0, 4)}`
    };

    // Отправляем карту и игроков новому клиенту
    socket.emit('initGame', { players, walls, mapWidth: MAP_WIDTH, mapHeight: MAP_HEIGHT });
    socket.broadcast.emit('newPlayer', players[socket.id]);

    // Серверная валидация движений
    socket.on('playerMovement', (movementData) => {
        if (players[socket.id]) {
            // Если клиент прислал читерские или некорректные координаты со стеной — не пускаем
            if (!checkWallCollision(movementData.x, movementData.y, TANK_RADIUS)) {
                players[socket.id].x = movementData.x;
                players[socket.id].y = movementData.y;
            }
            players[socket.id].angle = movementData.angle;
            io.emit('playerMoved', players[socket.id]);
        }
    });

    socket.on('shoot', () => {
        if (players[socket.id] && players[socket.id].hp > 0) {
            const tank = players[socket.id];
            let dx = 0; let dy = 0;
            const bSpeed = 12; // Быстрая пуля

            if (tank.angle === 0) dy = -bSpeed;
            if (tank.angle === Math.PI) dy = bSpeed;
            if (tank.angle === -Math.PI / 2) dx = -bSpeed;
            if (tank.angle === Math.PI / 2) dx = bSpeed;

            bullets.push({
                x: tank.x,
                y: tank.y,
                dx: dx,
                dy: dy,
                owner: socket.id,
                id: Math.random()
            });
        }
    });

    socket.on('disconnect', () => {
        console.log(`Игрок вышел: ${socket.id}`);
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

// Игровой цикл сервера (60 FPS)
setInterval(() => {
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        b.x += b.dx;
        b.y += b.dy;

        // Удаление при вылете или ударе о стену
        if (b.x < 0 || b.x > MAP_WIDTH || b.y < 0 || b.y > MAP_HEIGHT || checkBulletWallCollision(b.x, b.y)) {
            bullets.splice(i, 1);
            continue;
        }

        // Попадание по танкавеллам
        let hit = false;
        const ids = Object.keys(players);
        for (let j = 0; j < ids.length; j++) {
            const id = ids[j];
            if (id !== b.owner) {
                const tank = players[id];
                if (Math.hypot(b.x - tank.x, b.y - tank.y) < TANK_RADIUS) {
                    tank.hp -= 20;
                    hit = true;

                    if (tank.hp <= 0) {
                        // Фраг нападавшему
                        if (players[b.owner]) players[b.owner].kills += 1;
                        
                        // Респавн жертвы
                        const spawn = getRandomSpawnPoint();
                        tank.x = spawn.x;
                        tank.y = spawn.y;
                        tank.hp = 100;
                    }
                    io.emit('updateAllPlayers', players);
                    break;
                }
            }
        }
        if (hit) bullets.splice(i, 1);
    }
    io.emit('bulletsUpdate', bullets);
}, 1000 / 60);

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => console.log(`Сервер работает на порту ${PORT}`));