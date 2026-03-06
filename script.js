const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const videoElement = document.getElementById('webcam');
const scoreEl = document.getElementById('score');
const instructionsEl = document.getElementById('instructions');

let score = 0;
let darts = []; // Multiple darts for fun
let lastHandX = 0;
let gesture = 'Hold hand in view';

const target = { x: 650, y: 300, radius: 60, hit: false };

// Dart class
class Dart {
    constructor(x, y, vx, vy) {
        this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.thrown = true;
    }
    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.3; // Gravity
        if (this.x > canvas.width || this.y > canvas.height || this.y < 0) this.thrown = false;
    }
    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(Math.atan2(this.vy, this.vx));
        ctx.fillStyle = '#8B4513'; // Brown dart
        ctx.fillRect(-5, -1.5, 20, 3);
        ctx.fillStyle = 'silver';
        ctx.fillRect(15, -1, 5, 2); // Tip
        ctx.restore();
    }
}

async function setupMediaPipe() {
    const vision = await window.FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm"
    );
    const handLandmarker = await window.HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task" },
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5
    });

    let lastVideoTime = -1;
    function detectHands() {
        if (!handLandmarker) return;
        if (videoElement.currentTime !== lastVideoTime) {
            const results = handLandmarker.detectForVideo(videoElement, performance.now());
            processResults(results);
            lastVideoTime = videoElement.currentTime;
        }
        requestAnimationFrame(detectHands);
    }
    detectHands();
}

function processResults(results) {
    if (results.landmarks && results.landmarks[0]) {
        const landmarks = results.landmarks[0];
        const indexTip = landmarks[8]; // Index finger tip
        const thumbTip = landmarks[4]; // Thumb tip
        const handX = indexTip.x * canvas.width;
        const handY = indexTip.y * canvas.height * 0.8 + 200; // Map to canvas

        // Gesture detection
        const pinchDist = Math.hypot(indexTip.x - thumbTip.x, indexTip.y - thumbTip.y);
        const isPunch = pinchDist < 0.03; // Fist/pinch
        const isOpen = pinchDist > 0.08; // Open palm

        const deltaX = handX - lastHandX;
        gesture = isPunch ? 'Punch detected - Power!' : isOpen ? 'Open - Ready!' : 'Drag/Swipe!';

        // Throw on fast right swipe
        if (deltaX > 30 && darts.length < 5 && isOpen) { // Swipe right + open hand
            let vx = 8 + (Math.random() * 4);
            let vy = (handY - 300) / 50;
            if (isPunch) vx *= 1.5; // Punch boosts
            darts.push(new Dart(100, handY, vx, vy));
        }

        lastHandX = handX;
    } else {
        gesture = 'Hold hand in view';
    }
    scoreEl.textContent = `Score: ${score} | ${gesture}`;
}

// Game loop
function gameLoop() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw target
    ctx.fillStyle = target.hit ? 'gold' : 'red';
    ctx.beginPath();
    ctx.arc(target.x, target.y, target.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'white'; ctx.lineWidth = 3; ctx.stroke();

    // Update & draw darts
    darts = darts.filter(dart => {
        dart.update();
        dart.draw();
        // Hit check
        const dist = Math.hypot(dart.x - target.x, dart.y - target.y);
        if (dart.thrown && dist < target.radius) {
            score += 50;
            target.hit = true;
            setTimeout(() => target.hit = false, 500);
            return false;
        }
        return dart.thrown;
    });

    // Reset on open palm (simplified)
    requestAnimationFrame(gameLoop);
}

// Start everything
navigator.mediaDevices.getUserMedia({ video: true }).then(stream => {
    videoElement.srcObject = stream;
    videoElement.play();
    setupMediaPipe();
    gameLoop();
}).catch(err => console.error('Webcam error:', err));