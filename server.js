const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);

// Раздаем статические файлы (HTML, JS) из папки public
app.use(express.static('public'));

// Объект для хранения всех игроков на сервере
let players = {};
// Массив для хранения всех летящих снарядов
let bullets = [];

io.on('connection', (socket) => {
    console.log(`Игрок подключился: ${socket.id}`);

    // Создаем новый танк при подключении
    players[socket.id] = {
        x: Math.floor(Math.random() * 700) + 50,
        y: Math.floor(Math.random() * 500) + 50,
        angle: 0,
        hp: 100,
        color: `hsl(${Math.random() * 360}, 80%, 50%)`,
        id: socket.id
    };

    // Отправляем новому игроку список всех остальных танков
    socket.emit('currentPlayers', players);

    // Оповещаем остальных, что зашел новый игрок
    socket.broadcast.emit('newPlayer', players[socket.id]);

    // Принимаем изменения координат от клиента
    socket.on('playerMovement', (movementData) => {
        if (players[socket.id]) {
            players[socket.id].x = movementData.x;
            players[socket.id].y = movementData.y;
            players[socket.id].angle = movementData.angle;

            // Рассылаем обновленные данные всем игрокам
            io.emit('playerMoved', players[socket.id]);
        }
    });

    // Обработка выстрела
    socket.on('shoot', () => {
        if (players[socket.id]) {
            const tank = players[socket.id];
            
            // Вычисляем направление полета пули в зависимости от угла танка
            let dx = 0; 
            let dy = 0;
            const bulletSpeed = 7;

            if (tank.angle === 0) dy = -bulletSpeed;          // Вверх
            if (tank.angle === Math.PI) dy = bulletSpeed;      // Вниз
            if (tank.angle === -Math.PI / 2) dx = -bulletSpeed; // Влево
            if (tank.angle === Math.PI / 2) dx = bulletSpeed;  // Вправо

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

    // Обработка отключения
    socket.on('disconnect', () => {
        console.log(`Игрок отключился: ${socket.id}`);
        delete players[socket.id];
        io.emit('playerDisconnected', socket.id);
    });
});

// Глобальный цикл сервера (60 кадров в секунду) для движения пуль и проверки коллизий
setInterval(() => {
    for (let i = bullets.length - 1; i >= 0; i--) {
        let bullet = bullets[i];
        
        bullet.x += bullet.dx;
        bullet.y += bullet.dy;

        // Удаляем пулю, если она вылетела за границы экрана (800x600)
        if (bullet.x < 0 || bullet.x > 800 || bullet.y < 0 || bullet.y > 600) {
            bullets.splice(i, 1);
            continue;
        }

        // Проверка попадания во вражеский танк
        let bulletHit = false;
        const playerIds = Object.keys(players);
        
        for (let j = 0; j < playerIds.length; j++) {
            const id = playerIds[j];
            
            // В свой танк попасть нельзя
            if (id !== bullet.owner) {
                const tank = players[id];
                // Расстояние между пулей и центром танка
                const dist = Math.hypot(bullet.x - tank.x, bullet.y - tank.y);
                
                if (dist < 20) { // Радиус хитбокса танка
                    tank.hp -= 25; // Наносим урон
                    bulletHit = true;

                    if (tank.hp <= 0) {
                        // Респавн на случайных координатах при смерти
                        tank.x = Math.floor(Math.random() * 700) + 50;
                        tank.y = Math.floor(Math.random() * 500) + 50;
                        tank.hp = 100;
                    }
                    
                    // Обновляем состояние игроков для всех клиентов
                    io.emit('currentPlayers', players);
                    break;
                }
            }
        }

        // Если пуля попала в танк, удаляем её из массива
        if (bulletHit) {
            bullets.splice(i, 1);
        }
    }

    // Всегда отправляем актуальные координаты пуль всем игрокам
    io.emit('bulletsUpdate', bullets);
}, 1000 / 60);

// Настройка порта для локальной машины и для хостинга Render.com
const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
    console.log(`Сервер запущен на порту ${PORT}`);
});