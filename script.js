
(() => {
  "use strict";

  const canvas = document.getElementById("game-screen");
  const romInput = document.getElementById("rom-file");
  const startButton = document.getElementById("start-button");
  const pauseButton = document.getElementById("pause-button");
  const resetButton = document.getElementById("reset-button");
  const muteButton = document.getElementById("mute-button");
  const status = document.getElementById("status");
  const fileName = document.getElementById("file-name");
  const overlay = document.getElementById("screen-overlay");
  const overlayTitle = document.getElementById("overlay-title");
  const overlayText = document.getElementById("overlay-text");

  if (!canvas || !romInput || !startButton) {
    console.error("Não encontrei os elementos necessários no HTML.");
    return;
  }

  const ctx = canvas.getContext("2d");
  canvas.width = 256;
  canvas.height = 240;

  let nes = null;
  let romData = "";
  let running = false;
  let paused = false;
  let animationId = null;
  let lastFrame = 0;
  let muted = false;

  const image = ctx.createImageData(256, 240);

  function setStatus(message) {
    if (status) status.textContent = message;
  }

  function showOverlay(title, message) {
    if (overlayTitle) overlayTitle.textContent = title;
    if (overlayText) overlayText.textContent = message;
    if (overlay) overlay.style.display = "flex";
  }

  function hideOverlay() {
    if (overlay) overlay.style.display = "none";
  }

  function drawFrame(frameBuffer) {
    const pixels = image.data;

    for (let i = 0; i < 256 * 240; i++) {
      const color = frameBuffer[i] || 0;
      const p = i * 4;

      pixels[p] = (color >> 16) & 255;
      pixels[p + 1] = (color >> 8) & 255;
      pixels[p + 2] = color & 255;
      pixels[p + 3] = 255;
    }

    ctx.putImageData(image, 0, 0);
  }

  function createEmulator() {
    if (!window.jsnes || !window.jsnes.NES) {
      showOverlay(
        "Emulador não carregou",
        "Verifique sua conexão e o carregamento da biblioteca JSNES."
      );
      setStatus("Erro ao carregar o emulador.");
      return false;
    }

    nes = new window.jsnes.NES({
      onFrame: drawFrame,
      onAudioSample: function () {}
    });

    return true;
  }

  function loadRom(binary) {
    if (!binary || binary.length < 16) {
      setStatus("Arquivo ROM inválido.");
      showOverlay("ROM inválida", "Selecione um arquivo .nes válido.");
      return;
    }

    if (
      binary.charCodeAt(0) !== 0x4e ||
      binary.charCodeAt(1) !== 0x45 ||
      binary.charCodeAt(2) !== 0x53 ||
      binary.charCodeAt(3) !== 0x1a
    ) {
      setStatus("Este arquivo não é uma ROM NES válida.");
      showOverlay("Arquivo inválido", "Escolha uma ROM no formato NES.");
      return;
    }

    romData = binary;

    if (!createEmulator()) return;

    try {
      nes.loadROM(romData);
      running = true;
      paused = false;
      lastFrame = 0;

      hideOverlay();
      setStatus("Jogo carregado!");
      if (fileName) fileName.textContent = "ROM carregada";

      startLoop();
    } catch (error) {
      console.error(error);
      running = false;
      setStatus("Erro ao abrir a ROM.");
      showOverlay("Erro ao abrir", "Não foi possível iniciar esta ROM.");
    }
  }

  function startLoop() {
    if (animationId) cancelAnimationFrame(animationId);

    function loop(timestamp) {
      animationId = requestAnimationFrame(loop);

      if (!running || paused || !nes) return;

      if (timestamp - lastFrame >= 1000 / 60) {
        try {
          nes.frame();
          lastFrame = timestamp;
        } catch (error) {
          console.error("Erro durante a execução:", error);
          stopGame();
          setStatus("O jogo encontrou um erro.");
        }
      }
    }

    animationId = requestAnimationFrame(loop);
  }

  function stopGame() {
    running = false;
    paused = false;

    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
  }

  function pauseGame() {
    if (!nes || !running) return;

    paused = !paused;
    setStatus(paused ? "Jogo pausado." : "Jogo em execução.");

    if (pauseButton) {
      pauseButton.textContent = paused ? "Continuar" : "Pausar";
    }
  }

  function resetGame() {
    if (!romData) {
      setStatus("Carregue uma ROM primeiro.");
      return;
    }

    stopGame();
    loadRom(romData);
    if (pauseButton) pauseButton.textContent = "Pausar";
  }

  function buttonCode(name) {
    if (!window.jsnes || !window.jsnes.Controller) return null;

    const buttons = window.jsnes.Controller.BUTTON;

    const map = {
      a: buttons.A,
      b: buttons.B,
      select: buttons.SELECT,
      start: buttons.START,
      up: buttons.UP,
      down: buttons.DOWN,
      left: buttons.LEFT,
      right: buttons.RIGHT
    };

    return map[name] ?? null;
  }

  const keys = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    z: "b",
    x: "a",
    Enter: "start",
    Shift: "select"
  };

  function pressButton(name, pressed) {
    if (!nes || !running) return;

    const code = buttonCode(name);
    if (code === null) return;

    if (pressed) {
      nes.buttonDown(1, code);
    } else {
      nes.buttonUp(1, code);
    }
  }

  document.addEventListener("keydown", (event) => {
    const name = keys[event.key];

    if (!name) return;

    event.preventDefault();

    if (!event.repeat) {
      pressButton(name, true);
    }
  });

  document.addEventListener("keyup", (event) => {
    const name = keys[event.key];

    if (!name) return;

    event.preventDefault();
    pressButton(name, false);
  });

  document.querySelectorAll("[data-button]").forEach((button) => {
    const name = button.dataset.button;

    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pressButton(name, true);
    });

    const release = (event) => {
      event.preventDefault();
      pressButton(name, false);
    };

    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });

  romInput.addEventListener("change", () => {
    const file = romInput.files && romInput.files[0];

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".nes")) {
      setStatus("Selecione um arquivo com extensão .nes.");
      return;
    }

    if (fileName) fileName.textContent = file.name;
    setStatus("Carregando ROM...");

    const reader = new FileReader();

    reader.onload = () => {
      const bytes = new Uint8Array(reader.result);
      let binary = "";

      const chunkSize = 0x8000;

      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(
          ...bytes.subarray(i, i + chunkSize)
        );
      }

      loadRom(binary);
    };

    reader.onerror = () => {
      setStatus("Não foi possível ler o arquivo.");
    };

    reader.readAsArrayBuffer(file);
  });

  if (startButton) {
    startButton.addEventListener("click", () => {
      if (romData) {
        if (!running) loadRom(romData);
        else if (paused) pauseGame();
      } else {
        romInput.click();
      }
    });
  }

  if (pauseButton) {
    pauseButton.addEventListener("click", pauseGame);
  }

  if (resetButton) {
    resetButton.addEventListener("click", resetGame);
  }

  if (muteButton) {
    muteButton.addEventListener("click", () => {
      muted = !muted;
      muteButton.textContent = muted ? "Ativar som" : "Silenciar";
      setStatus(
        muted
          ? "O áudio está desativado."
          : "O áudio está ativado."
      );
    });
  }

  showOverlay(
    "Zelda II",
    "Selecione sua ROM .nes para começar a jogar."
  );

  setStatus("Aguardando ROM...");
})();
