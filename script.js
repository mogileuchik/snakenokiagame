document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    
    const gridSize = 15;
    const tileCount = canvas.width / gridSize;
    
    let snake = [{x: 10, y: 10}];
    let food = {x: 15, y: 15};
    let dx = 0;
    let dy = 0;
    let score = 0;
    let level = 1;
    let startLevel = 1;
    let gameSpeed = 150;
    let baseSpeed = 150;
    let speedLevel = 3;
    let gameLoop;
    let isPaused = false;
    let isGameOver = false;
    let obstacles = [];
    let wallsEnabled = true;
    let advancedMode = false;
    let highScore = parseInt(localStorage.getItem('nokiaSnakeHighScore') || '0');
    
    const savedSettings = JSON.parse(localStorage.getItem('nokiaSnakeSettings') || '{}');
    if (savedSettings.speedLevel) speedLevel = savedSettings.speedLevel;
    if (savedSettings.wallsEnabled !== undefined) wallsEnabled = savedSettings.wallsEnabled;
    if (savedSettings.advancedMode) advancedMode = savedSettings.advancedMode;
    if (savedSettings.startLevel) startLevel = savedSettings.startLevel;
    
    document.getElementById('highScore').textContent = highScore;
    
    function saveSettings() {
        localStorage.setItem('nokiaSnakeSettings', JSON.stringify({
            speedLevel, wallsEnabled, advancedMode, startLevel
        }));
    }
    
    window.handleTouch = function(event, direction) {
        event.preventDefault();
        changeDirection(direction);
    }
    
    function playBeep(freq = 800, duration = 50) {
        try {
            const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            const oscillator = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            oscillator.connect(gainNode);
            gainNode.connect(audioCtx.destination);
            oscillator.frequency.value = freq;
            oscillator.type = 'square';
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration/1000);
            oscillator.start(audioCtx.currentTime);
            oscillator.stop(audioCtx.currentTime + duration/1000);
        } catch(e) {}
    }
    
    function vibrate(ms = 20) {
        if (navigator.vibrate) navigator.vibrate(ms);
    }
    
    window.openSettings = function() {
        const wasPaused = isPaused;
        if (!isPaused && !isGameOver) {
            isPaused = true;
            document.getElementById('pauseOverlay').style.display = 'block';
            document.getElementById('pauseBtn').innerHTML = '▶ PLAY';
        }
        document.getElementById('settingsOverlay').classList.add('active');
        updateSettingsUI();
        playBeep(800, 50);
        vibrate(20);
        document.getElementById('settingsOverlay').dataset.wasPaused = wasPaused ? '1' : '0';
    }
    
    window.closeSettings = function() {
        document.getElementById('settingsOverlay').classList.remove('active');
        const wasPaused = document.getElementById('settingsOverlay').dataset.wasPaused === '1';
        if (!wasPaused && isPaused && !isGameOver) {
            isPaused = false;
            document.getElementById('pauseOverlay').style.display = 'none';
            document.getElementById('pauseBtn').innerHTML = '⏸ PAUSE';
        }
        playBeep(600, 50);
        saveSettings();
    }
    
    window.handleOverlayClick = function(event) {
        if (event.target === document.getElementById('settingsOverlay')) {
            closeSettings();
        }
    }
    
    function updateSettingsUI() {
        document.getElementById('speedValue').textContent = speedLevel;
        const speedLabels = {1: 'SLOW', 2: 'EASY', 3: 'NORMAL', 4: 'FAST', 5: 'HARD'};
        document.getElementById('speedLabel').textContent = speedLabels[speedLevel];
        
        document.getElementById('speedDownBtn').disabled = speedLevel <= 1;
        document.getElementById('speedUpBtn').disabled = speedLevel >= 5;
        
        document.querySelectorAll('.speed-bar-segment').forEach(seg => {
            const segNum = parseInt(seg.dataset.seg);
            seg.classList.toggle('active', segNum <= speedLevel);
        });
        
        const wallsSwitch = document.getElementById('wallsSwitch');
        const wallsStatus = document.getElementById('wallsStatus');
        wallsSwitch.classList.toggle('active', wallsEnabled);
        wallsStatus.textContent = wallsEnabled ? 'ON' : 'OFF';
        
        const advancedSwitch = document.getElementById('advancedSwitch');
        const advancedStatus = document.getElementById('advancedStatus');
        advancedSwitch.classList.toggle('active', advancedMode);
        advancedStatus.textContent = advancedMode ? 'ON' : 'OFF';
        
        const levelSelector = document.getElementById('levelSelector');
        levelSelector.classList.toggle('visible', advancedMode);
        
        renderLevelGrid();
    }
    
    function renderLevelGrid() {
        const grid = document.getElementById('levelGrid');
        grid.innerHTML = '';
        for (let i = 1; i <= 10; i++) {
            const btn = document.createElement('button');
            btn.className = 'level-btn';
            btn.textContent = i;
            if (i === startLevel) btn.classList.add('selected');
            btn.onclick = () => selectStartLevel(i);
            grid.appendChild(btn);
        }
        
        const levelInfo = document.getElementById('levelInfo');
        const infoTexts = {
            1: 'Уровень 1 — стандартный старт', 2: 'Уровень 2 — лёгкое начало',
            3: 'Уровень 3 — появятся препятствия', 4: 'Уровень 4 — больше препятствий',
            5: 'Уровень 5 — средняя сложность', 6: 'Уровень 6 — много препятствий',
            7: 'Уровень 7 — высокая сложность', 8: 'Уровень 8 — очень много препятствий',
            9: 'Уровень 9 — экстремально', 10: 'Уровень 10 — максимальная сложность'
        };
        levelInfo.textContent = infoTexts[startLevel];
    }
    
    window.selectStartLevel = function(lvl) {
        startLevel = lvl;
        playBeep(900 + lvl * 50, 40);
        vibrate(15);
        updateSettingsUI();
        saveSettings();
    }
    
    function drawPixelRect(x, y, size, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * gridSize, y * gridSize, size, size);
    }
    
    function drawSnake() {
        snake.forEach((segment, index) => {
            const color = index === 0 ? '#0F380F' : '#306230';
            drawPixelRect(segment.x, segment.y, gridSize - 1, color);
            
            if (index === 0) {
                ctx.fillStyle = '#9BBC0F';
                const eyeSize = 3;
                if (dx === 1) {
                    ctx.fillRect(segment.x * gridSize + 10, segment.y * gridSize + 3, eyeSize, eyeSize);
                    ctx.fillRect(segment.x * gridSize + 10, segment.y * gridSize + 9, eyeSize, eyeSize);
                } else if (dx === -1) {
                    ctx.fillRect(segment.x * gridSize + 2, segment.y * gridSize + 3, eyeSize, eyeSize);
                    ctx.fillRect(segment.x * gridSize + 2, segment.y * gridSize + 9, eyeSize, eyeSize);
                } else if (dy === 1) {
                    ctx.fillRect(segment.x * gridSize + 3, segment.y * gridSize + 10, eyeSize, eyeSize);
                    ctx.fillRect(segment.x * gridSize + 9, segment.y * gridSize + 10, eyeSize, eyeSize);
                } else if (dy === -1) {
                    ctx.fillRect(segment.x * gridSize + 3, segment.y * gridSize + 2, eyeSize, eyeSize);
                    ctx.fillRect(segment.x * gridSize + 9, segment.y * gridSize + 2, eyeSize, eyeSize);
                } else {
                    ctx.fillRect(segment.x * gridSize + 10, segment.y * gridSize + 3, eyeSize, eyeSize);
                    ctx.fillRect(segment.x * gridSize + 10, segment.y * gridSize + 9, eyeSize, eyeSize);
                }
            }
        });
    }
    
    function drawFood() {
        ctx.fillStyle = '#0F380F';
        ctx.fillRect(food.x * gridSize + 2, food.y * gridSize + 2, gridSize - 4, gridSize - 4);
        ctx.fillStyle = '#9BBC0F';
        ctx.fillRect(food.x * gridSize + 5, food.y * gridSize + 5, 5, 5);
    }
    
    function drawObstacles() {
        obstacles.forEach(obs => {
            drawPixelRect(obs.x, obs.y, gridSize - 1, '#0F380F');
            ctx.fillStyle = '#306230';
            ctx.fillRect(obs.x * gridSize + 3, obs.y * gridSize + 3, gridSize - 7, gridSize - 7);
        });
    }
    
    function generateFood() {
        let validPosition = false;
        while (!validPosition) {
            food.x = Math.floor(Math.random() * tileCount);
            food.y = Math.floor(Math.random() * tileCount);
            validPosition = !snake.some(segment => segment.x === food.x && segment.y === food.y) &&
                           !obstacles.some(obs => obs.x === food.x && obs.y === food.y);
        }
    }
    
    function generateObstacles() {
        obstacles = [];
        if (level >= 3) {
            const numObstacles = Math.min(level * 2, 20);
            for (let i = 0; i < numObstacles; i++) {
                let validPosition = false;
                let attempts = 0;
                while (!validPosition && attempts < 100) {
                    const obs = { x: Math.floor(Math.random() * tileCount), y: Math.floor(Math.random() * tileCount) };
                    validPosition = !snake.some(segment => segment.x === obs.x && segment.y === obs.y) &&
                                   !(obs.x === food.x && obs.y === food.y) &&
                                   !obstacles.some(o => o.x === obs.x && o.y === obs.y);
                    if (validPosition) obstacles.push(obs);
                    attempts++;
                }
            }
        }
    }
    
    function moveSnake() {
        if (dx === 0 && dy === 0) return;
        let head = {x: snake[0].x + dx, y: snake[0].y + dy};
        
        if (wallsEnabled) {
            if (head.x < 0 || head.x >= tileCount || head.y < 0 || head.y >= tileCount) {
                gameOver();
                return;
            }
        } else {
            if (head.x < 0) head.x = tileCount - 1;
            else if (head.x >= tileCount) head.x = 0;
            if (head.y < 0) head.y = tileCount - 1;
            else if (head.y >= tileCount) head.y = 0;
        }
        
        if (snake.some(segment => segment.x === head.x && segment.y === head.y) ||
            obstacles.some(obs => obs.x === head.x && obs.y === head.y)) {
            gameOver();
            return;
        }
        
        snake.unshift(head);
        if (head.x === food.x && head.y === food.y) {
            score += 10 * level;
            document.getElementById('score').textContent = score;
            playBeep(1200, 80);
            vibrate(30);
            generateFood();
            if (score >= level * 100) levelUp();
        } else {
            snake.pop();
        }
    }
    
    function levelUp() {
        level++;
        document.getElementById('level').textContent = level;
        gameSpeed = Math.max(50, baseSpeed - (level - 1) * 15);
        const levelUpDiv = document.getElementById('levelUp');
        document.getElementById('newLevel').textContent = level;
        levelUpDiv.style.display = 'block';
        playBeep(1500, 150);
        vibrate(100);
        setTimeout(() => { levelUpDiv.style.display = 'none'; }, 1500);
        generateObstacles();
        clearInterval(gameLoop);
        gameLoop = setInterval(gameStep, gameSpeed);
    }
    
    function gameOver() {
        isGameOver = true;
        clearInterval(gameLoop);
        if (score > highScore) {
            highScore = score;
            localStorage.setItem('nokiaSnakeHighScore', highScore);
            document.getElementById('highScore').textContent = highScore;
        }
        document.getElementById('finalScore').textContent = score;
        document.getElementById('finalLevel').textContent = level;
        document.getElementById('gameOver').style.display = 'block';
        playBeep(200, 300);
        vibrate([100, 50, 100]);
    }
    
    function gameStep() {
        if (isPaused || isGameOver) return;
        ctx.fillStyle = '#9BBC0F';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawObstacles();
        drawFood();
        moveSnake();
        drawSnake();
    }
    
    window.changeDirection = function(direction) {
        if (isGameOver || isPaused) return;
        playBeep(600, 20);
        vibrate(10);
        switch(direction) {
            case 'up': if (dy === 0) { dx = 0; dy = -1; } break;
            case 'down': if (dy === 0) { dx = 0; dy = 1; } break;
            case 'left': if (dx === 0) { dx = -1; dy = 0; } break;
            case 'right': if (dx === 0) { dx = 1; dy = 0; } break;
        }
    }
    
    window.togglePause = function() {
        if (isGameOver) return;
        isPaused = !isPaused;
        const pauseOverlay = document.getElementById('pauseOverlay');
        const pauseBtn = document.getElementById('pauseBtn');
        if (isPaused) {
            pauseOverlay.style.display = 'block';
            pauseBtn.innerHTML = '▶ PLAY';
            playBeep(400, 50);
        } else {
            pauseOverlay.style.display = 'none';
            pauseBtn.innerHTML = '⏸ PAUSE';
            playBeep(800, 50);
        }
        vibrate(20);
    }
    
    function updateSpeed() {
        const speedMap = {1: 250, 2: 200, 3: 150, 4: 100, 5: 70};
        baseSpeed = speedMap[speedLevel];
        gameSpeed = Math.max(40, baseSpeed - (level - 1) * 10);
        clearInterval(gameLoop);
        gameLoop = setInterval(gameStep, gameSpeed);
        updateSettingsUI();
        saveSettings();
    }
    
    window.increaseSpeed = function() {
        if (speedLevel < 5) { speedLevel++; updateSpeed(); playBeep(1000 + speedLevel * 100, 50); vibrate(20); }
        else { playBeep(300, 80); }
    }
    
    window.decreaseSpeed = function() {
        if (speedLevel > 1) { speedLevel--; updateSpeed(); playBeep(1000 - speedLevel * 50, 50); vibrate(20); }
        else { playBeep(300, 80); }
    }
    
    window.toggleWalls = function() {
        wallsEnabled = !wallsEnabled;
        playBeep(wallsEnabled ? 800 : 500, 60);
        vibrate(20);
        updateSettingsUI();
        saveSettings();
    }
    
    window.toggleAdvanced = function() {
        advancedMode = !advancedMode;
        playBeep(advancedMode ? 1000 : 600, 60);
        vibrate(20);
        updateSettingsUI();
        saveSettings();
    }
    
    window.restartGame = function() {
        snake = [{x: 10, y: 10}];
        dx = 0; dy = 0; score = 0;
        level = startLevel;
        baseSpeed = {1: 250, 2: 200, 3: 150, 4: 100, 5: 70}[speedLevel];
        gameSpeed = Math.max(40, baseSpeed - (level - 1) * 10);
        isPaused = false; isGameOver = false; obstacles = [];
        document.getElementById('score').textContent = score;
        document.getElementById('level').textContent = level;
        document.getElementById('gameOver').style.display = 'none';
        document.getElementById('pauseOverlay').style.display = 'none';
        document.getElementById('pauseBtn').innerHTML = '⏸ PAUSE';
        generateFood();
        generateObstacles();
        clearInterval(gameLoop);
        gameLoop = setInterval(gameStep, gameSpeed);
        playBeep(1000, 100);
        vibrate(30);
    }
    
    document.addEventListener('keydown', (e) => {
        switch(e.key) {
            case 'ArrowUp': changeDirection('up'); e.preventDefault(); break;
            case 'ArrowDown': changeDirection('down'); e.preventDefault(); break;
            case 'ArrowLeft': changeDirection('left'); e.preventDefault(); break;
            case 'ArrowRight': changeDirection('right'); e.preventDefault(); break;
            case ' ': togglePause(); e.preventDefault(); break;
            case 'Escape': 
                if (document.getElementById('settingsOverlay').classList.contains('active')) closeSettings();
                break;
        }
    });
    
    let touchStartX = 0, touchStartY = 0;
    canvas.addEventListener('touchstart', (e) => {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        e.preventDefault();
    }, { passive: false });
    
    canvas.addEventListener('touchmove', (e) => { e.preventDefault(); }, { passive: false });
    
    canvas.addEventListener('touchend', (e) => {
        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        const diffX = touchEndX - touchStartX;
        const diffY = touchEndY - touchStartY;
        if (Math.abs(diffX) > Math.abs(diffY)) {
            if (diffX > 30) changeDirection('right');
            else if (diffX < -30) changeDirection('left');
        } else {
            if (diffY > 30) changeDirection('down');
            else if (diffY < -30) changeDirection('up');
        }
        e.preventDefault();
    }, { passive: false });
    
    document.querySelectorAll('.dpad-btn, .side-btn, .speed-btn, .toggle-switch, .level-btn, .close-btn').forEach(btn => {
        btn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            e.stopPropagation();
        }, { passive: false });
    });
    
    level = startLevel;
    generateFood();
    generateObstacles();
    gameLoop = setInterval(gameStep, gameSpeed);
});