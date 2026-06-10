const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const socket = io();

let players = {};
let bullets = [];
let keys = {};
const speed = 7; // Быстрая аркадная скорость

// Отслеживаем клавиатуру
window.addEventListener('keydown', (e) => {
    keys[e.key.toLowerCase()] = true;
    // Стрельба на пробел
    if (e.key === ' ' || e.code === 'Space') {
        socket.emit('shoot');
    }
});
window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);

// Слушаем события от сервера
socket.on('currentPlayers', (serverPlayers) => { players = serverPlayers; });
socket.on('newPlayer', (playerInfo) => { players[playerInfo.id] = playerInfo; });
socket.on('playerDisconnected', (id) => { delete players[id]; });
socket.on('bulletsUpdate', (serverBullets) => { bullets = serverBullets; });

socket.on('playerMoved', (playerInfo) => {
    if (players[playerInfo.id]) {
        players[playerInfo.id].x = playerInfo.x;
        players[playerInfo.id].y = playerInfo.y;
        players[playerInfo.id].angle = playerInfo.angle;
    }
});

// Игровой цикл отрисовки
function gameLoop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const myId = socket.id;
    if (players[myId]) {
        let moved = false;
        let myTank = players[myId];

        if (keys['w'] || keys['ц']) { myTank.y -= speed; myTank.angle = 0; moved = true; }
        if (keys['s'] || keys['ы']) { myTank.y += speed; myTank.angle = Math.PI; moved = true; }
        if (keys['a'] || keys['ф']) { myTank.x -= speed; myTank.angle = -Math.PI / 2; moved = true; }
        if (keys['d'] || keys['в']) { myTank.x += speed; myTank.angle = Math.PI / 2; moved = true; }

        if (moved) {
            socket.emit('playerMovement', {
                x: myTank.x,
                y: myTank.y,
                angle: myTank.angle
            });
        }
    }

    // 1. Рисуем лазерные пули
    bullets.forEach(bullet => {
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#ff0055';
        ctx.fill();
    });

    // 2. Рисуем танки и полоски HP
    Object.keys(players).forEach((id) => {
        const tank = players[id];
        
        ctx.save();
        ctx.translate(tank.x, tank.y);
        ctx.rotate(tank.angle);

        // Корпус
        ctx.fillStyle = tank.color;
        ctx.fillRect(-20, -20, 40, 40);
        // Дуло
        ctx.fillStyle = '#fff';
        ctx.fillRect(-4, -32, 8, 16);

        ctx.restore();

        // Полоска здоровья над танком
        ctx.fillStyle = '#444';
        ctx.fillRect(tank.x - 20, tank.y - 35, 40, 6);
        ctx.fillStyle = tank.hp > 30 ? '#00ff66' : '#ff3300';
        ctx.fillRect(tank.x - 20, tank.y - 35, (tank.hp / 100) * 40, 6);
    });

    requestAnimationFrame(gameLoop);
}

gameLoop();