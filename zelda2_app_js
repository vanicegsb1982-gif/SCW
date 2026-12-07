(() => {
  'use strict';
  const canvas = document.getElementById('screen');
  const ctx = canvas.getContext('2d', { alpha: false });
  const imageData = ctx.createImageData(256, 240);
  const fileInput = document.getElementById('romFile');
  const loadButton = document.getElementById('loadButton');
  const pauseButton = document.getElementById('pauseButton');
  const resetButton = document.getElementById('resetButton');
  const statusEl = document.getElementById('status');
  const message = document.getElementById('screenMessage');
  const romName = document.getElementById('romName');

  let nes = null;
  let selectedRom = null;
  let running = false;
  let paused = false;
  let rafId = 0;
  let lastTime = 0;
  let accumulator = 0;
  const FRAME_MS = 1000 / 60;
  const heldKeys = new Set();

  const BUTTON = () => window.jsnes && window.jsnes.Controller.BUTTON;

  function setStatus(text) { statusEl.textContent = text; }

  function drawFrame(framebuffer) {
    for (let i = 0; i < framebuffer.length; i++) {
      const pixel = framebuffer[i] >>> 0;
      const p = i * 4;
      imageData.data[p] = pixel & 0xff;
      imageData.data[p + 1] = (pixel >>> 8) & 0xff;
      imageData.data[p + 2] = (pixel >>> 16) & 0xff;
      imageData.data[p + 3] = 0xff;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function makeNes() {
    return new window.jsnes.NES({
      onFrame: drawFrame,
      onAudioSample: () => { /* Áudio pode ser ligado por uma camada WebAudio compatível. */ }
    });
  }

  function bytesToBinary(bytes) {
    let result = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      result += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return result;
  }

  function stopLoop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function loop(now) {
    if (!running || paused || !nes) return;
    if (!lastTime) lastTime = now;
    accumulator += Math.min(100, now - lastTime);
    lastTime = now;
    let steps = 0;
    while (accumulator >= FRAME_MS && steps < 5) {
      nes.frame();
      accumulator -= FRAME_MS;
      steps++;
    }
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    stopLoop();
    paused = false;
    lastTime = 0;
    accumulator = 0;
    running = true;
    rafId = requestAnimationFrame(loop);
    pauseButton.textContent = 'Pausar';
    setStatus('Executando');
  }

  async function loadRom() {
    if (!selectedRom) return;
    if (!window.jsnes || !window.jsnes.NES) {
      setStatus('Falha ao carregar emulador');
      message.classList.remove('hidden');
      message.innerHTML = '<strong>Emulador não carregou</strong><span>Verifique sua conexão com a internet e recarregue a página.</span>';
      return;
    }
    try {
      stopLoop();
      setStatus('Carregando ROM…');
      const bytes = new Uint8Array(await selectedRom.arrayBuffer());
      nes = makeNes();
      nes.loadROM(bytesToBinary(bytes));
      message.classList.add('hidden');
      loadButton.disabled = false;
      pauseButton.disabled = false;
      resetButton.disabled = false;
      startLoop();
    } catch (error) {
      console.error(error);
      setStatus('ROM inválida');
      message.classList.remove('hidden');
      message.innerHTML = '<strong>Não foi possível abrir este arquivo</strong><span>Selecione uma ROM NES válida (.nes).</span>';
    }
  }

  function buttonCode(name) {
    const B = BUTTON();
    if (!B) return null;
    return ({ a: B.A, b: B.B, select: B.SELECT, start: B.START,
      up: B.UP, down: B.DOWN, left: B.LEFT, right: B.RIGHT })[name] ?? null;
  }

  function press(name, down) {
    if (!nes) return;
    const code = buttonCode(name);
    if (code == null) return;
    if (down) nes.buttonDown(1, code);
    else nes.buttonUp(1, code);
  }

  const keyMap = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    z: 'a', Z: 'a', x: 'b', X: 'b', Enter: 'start', Shift: 'select'
  };

  window.addEventListener('keydown', event => {
    const name = keyMap[event.key];
    if (!name) return;
    event.preventDefault();
    if (!heldKeys.has(name)) press(name, true);
    heldKeys.add(name);
  });
  window.addEventListener('keyup', event => {
    const name = keyMap[event.key];
    if (!name) return;
    event.preventDefault();
    press(name, false);
    heldKeys.delete(name);
  });
  window.addEventListener('blur', () => {
    for (const name of heldKeys) press(name, false);
    heldKeys.clear();
  });

  document.querySelectorAll('[data-key]').forEach(button => {
    const name = button.dataset.key;
    const down = event => { event.preventDefault(); press(name, true); };
    const up = event => { event.preventDefault(); press(name, false); };
    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointerleave', up);
    button.addEventListener('pointercancel', up);
  });

  fileInput.addEventListener('change', () => {
    selectedRom = fileInput.files && fileInput.files[0] || null;
    loadButton.disabled = !selectedRom;
    romName.textContent = selectedRom ? `Selecionado: ${selectedRom.name}` : 'Nenhum arquivo selecionado.';
    setStatus(selectedRom ? 'ROM selecionada' : 'Aguardando ROM');
  });
  loadButton.addEventListener('click', loadRom);
  pauseButton.addEventListener('click', () => {
    if (!nes) return;
    paused = !paused;
    if (paused) {
      stopLoop();
      pauseButton.textContent = 'Continuar';
      setStatus('Pausado');
    } else startLoop();
  });
  resetButton.addEventListener('click', () => {
    if (!selectedRom) return;
    loadRom();
  });
  window.addEventListener('beforeunload', stopLoop);
})();
