// 크리스마스 테마: 눈 내리는 효과와 크리스마스 날짜 세기
(() => {
  const SNOW_KEY = "personal-school-snow-v1";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const toggle = document.querySelector("#snowToggle");
  const canvas = createCanvas();
  const context = canvas.getContext("2d");
  let flakes = [];
  let width = 0;
  let height = 0;
  let running = readPreference();
  let frame = 0;
  let lastTime = 0;

  function readPreference() {
    try {
      const saved = localStorage.getItem(SNOW_KEY);
      if (saved) return saved === "on";
    } catch (error) {
      console.warn(error);
    }
    return !reducedMotion.matches;
  }

  function createCanvas() {
    const element = document.createElement("canvas");
    element.className = "snow-canvas";
    element.setAttribute("aria-hidden", "true");
    document.body.append(element);
    return element;
  }

  function createFlake() {
    const depth = Math.random() ** 1.8;
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1.1 + depth * 4,
      speed: 40 + depth * 95,
      sway: 8 + Math.random() * 22,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.5 + depth * 0.45,
    };
  }

  function resize() {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (nextWidth === width && nextHeight === height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = nextWidth;
    height = nextHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(900, Math.round((width * height) / 1900));
    flakes = Array.from({ length: count }, createFlake);
    draw(0);
  }

  function draw(elapsed) {
    context.clearRect(0, 0, width, height);
    if (!running) return;
    context.fillStyle = "#fff";
    flakes.forEach((flake) => {
      flake.phase += elapsed * 0.9;
      flake.y += flake.speed * elapsed;
      flake.x += (Math.sin(flake.phase) * flake.sway - 9) * elapsed;
      if (flake.y > height + 6) {
        flake.y = -6;
        flake.x = Math.random() * width;
      }
      if (flake.x < -6) flake.x = width + 6;
      if (flake.x > width + 6) flake.x = -6;
      context.globalAlpha = flake.alpha;
      context.beginPath();
      context.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
      context.fill();
    });
  }

  function tick(time) {
    draw(Math.min(Math.max(time - lastTime, 0) / 1000, 0.05));
    lastTime = time;
    frame = requestAnimationFrame(tick);
  }

  function applyState() {
    cancelAnimationFrame(frame);
    toggle.setAttribute("aria-pressed", String(running));
    if (running) {
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    } else {
      draw(0);
    }
  }

  function showChristmasCount() {
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((Date.UTC(now.getFullYear(), 11, 25) - today) / 86400000);
    const label = document.querySelector("#christmasCount");
    if (days === 0) label.textContent = "메리 크리스마스";
    else if (days > 0 && days <= 60) label.textContent = `크리스마스까지 ${days}일`;
    else label.textContent = "오늘";
  }

  toggle.addEventListener("click", () => {
    running = !running;
    try {
      localStorage.setItem(SNOW_KEY, running ? "on" : "off");
    } catch (error) {
      console.warn(error);
    }
    applyState();
  });
  window.addEventListener("resize", resize);
  showChristmasCount();
  resize();
  applyState();
})();
