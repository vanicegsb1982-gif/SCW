
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  const canvas = $("game-screen");
  const ctx = canvas.getContext("2d", { alpha: false });
  const imageData = ctx.createImageData(256, 240);

  const romInput = $("rom-file");
  const startButton = $("start-button");
  const pauseButton = $("pause-button");
  const resetButton = $("reset-button");
  const muteButton = $("mute-button");
  const status = $("status");
  const fileName = $("file-name");
  const overlay = $("screen-overlay");
  const overlayTitle = $("overlay-title");
  const overlayText = $("overlay-text");

  const FRAME_TIME = 1000 / 60;
  const heldButtons = new Set();

  const keyMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    z: "a",
    Z: "a",
    x: "b",
    X: "b",
    Enter: "start",
    Shift: "select"
  };

  let selectedFile = null;
  let nes = null;
  let animationId = 0;
  let running = false;
  let paused = false;
  let previousTime = 0;
  let accumulator = 0;
  let muted = false;

  let audioContext = null;
  let audioProcessor = null;
  let audioGain = null;

  const AUDIO_SIZE = 65536;
  const audioBuffer = new Float32Array(AUDIO_SIZE);
  let audioRead = 0;
  let audioWrite = 0;

  function setStatus(message) {
    status.textContent = message;
  }

  function showOverlay(title, message) {
    overlayTitle.textContent = title;
    overlayText.textContent = message;
    overlay.classList.remove("hidden");
  }

  function hideOverlay() {
    overlay.classList.add("hidden");
  }

  function initAudio() {
    if (audioContext) return;

    const AudioClass =
      window.AudioContext || window.webkitAudioContext;

    if (!AudioClass) return;

    audioContext = new AudioClass();

    audioProcessor =
      audioContext.createScriptProcessor(2048, 0, 2);

    audioGain = audioContext.createGain();
    audioGain.gain.value = muted ? 0 : 0.65;

    audioProcessor.onaudioprocess = (event) => {
      const left = event.outputBuffer.getChannelData(0);
      const right = event.outputBuffer.getChannelData(1);

      for (let i = 0; i < left.length; i++) {
        if (audioRead !== audioWrite) {
          left[i] = audioBuffer[audioRead];
          audioRead = (audioRead + 1) % AUDIO_SIZE;

          right[i] = audioBuffer[audioRead];
          audioRead = (audioRead + 1) % AUDIO_SIZE;
        } else {
          left[i] = 0;
          right[i] = 0;
        }
      }
    };

    audioProcessor.connect(audioGain);
    audioGain.connect(audioContext.destination);
  }

  function receiveAudio(left, right) {
    if (!audioContext) return;

    const next = (audioWrite + 2) % AUDIO_SIZE;

    if (next === audioRead) {
      audioRead = (audioRead + 2) % AUDIO_SIZE;
    }

    audioBuffer[audioWrite] = left;
    audioBuffer[(audioWrite + 1) % AUDIO_SIZE] = right;

    audioWrite = next;
  }

  function renderFrame(frame) {
    for (let i = 0; i < 256 * 240; i++) {
      const pixel = frame[i] >>> 0;
      const offset = i * 4;

      imageData.data[offset] = pixel & 255;
      imageData.data[offset + 1] = (pixel >>> 8) & 255;
      imageData.data[offset + 2] = (pixel >>> 16) & 255;
      imageData.data[offset + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
  }

  function stopLoop() {
    running = false;

    if (animationId) {
      cancelAnimationFrame(animationId);
    }

    animationId = 0;
  }

  function gameLoop(now) {
    if (!running || paused || !nes) return;

    if (!previousTime) previousTime = now;

    accumulator += Math.min(100, now - previousTime);
    previousTime = now;

    let frames = 0;

    while (accumulator >= FRAME_TIME && frames < 5) {
      nes.frame();
      accumulator -= FRAME_TIME;
      frames++;
    }

    animationId = requestAnimationFrame(gameLoop);
  }

  function startLoop() {
    stopLoop();

    paused = false;
    previousTime = 0;
    accumulator = 0;
    running = true;

    animationId = requestAnimationFrame(gameLoop);

    pauseButton.textContent = "Pausar";
    setStatus("Zelda II está rodando.");
  }

  function getButtonCodes() {
    return window.jsnes?.Controller?.BUTTON;
  }

  function getButtonCode(name) {
    const buttons = getButtonCodes();

    if (!buttons) return null;

    const map = {
      a: buttons.A,
      b: buttons.B,
      start: buttons.START,
      select: buttons.SELECT,
      up: buttons.UP,
      down: buttons.DOWN,
      left: buttons.LEFT,
      right: buttons.RIGHT
    };

    return map[name] ?? null;
  }

  function pressButton(name, pressed) {
    if (!nes) return;

    const code = getButtonCode(name);

    if (code === null) return;

    if (pressed) {
      nes.buttonDown(1, code);
    } else {
      nes.buttonUp(1, code);
    }
  }

  function releaseButtons() {
    heldButtons.forEach((name) => {
      pressButton(name, false);
    });

    heldButtons.clear();
  }

  function bytesToString(bytes) {
    let result = "";
    const chunk = 0x8000;

    for (let i = 0; i < bytes.length; i += chunk) {
      result += String.fromCharCode.apply(
        null,
        bytes.subarray(i, Math.min(i + chunk, bytes.length))
      );
    }

    return result;
  }

  function checkRom(bytes) {
    if (
      bytes.length < 16 ||
      bytes[0] !== 0x4e ||
      bytes[1] !== 0x45 ||
      bytes[2] !== 0x53 ||
      bytes[3] !== 0x1a
    ) {
      throw new Error("Arquivo NES inválido.");
    }

    const flags6 = bytes[6];
    const flags7 = bytes[7];

    const nes2 = (flags7 & 0x0c) === 0x08;

    let mapper = (flags6 >> 4) | (flags7 & 0xf0);

    if (nes2) {
      mapper |= (bytes[8] & 0x0f) << 8;
    }

    return mapper;
  }

  function createEmulator() {
    if (!window.jsnes?.NES) {
      throw new Error(
        "JSNES não carregou. Verifique sua conexão."
      );
    }

    return new window.jsnes.NES({
      onFrame: renderFrame,
      onAudioSample: receiveAudio
    });
  }

  async function loadGame() {
    if (!selectedFile) {
      setStatus("Selecione uma ROM primeiro.");
      return;
    }

    try {
      stopLoop();
      releaseButtons();

      setStatus("Carregando ROM...");

      const bytes = new Uint8Array(
        await selectedFile.arrayBuffer()
      );

      const mapper = checkRom(bytes);

      if (mapper !== 1) {
        throw new Error(
          "Mapper incompatível. Zelda II para NES normalmente utiliza MMC1 (mapper 1)."
        );
      }

      initAudio();

      if (audioContext?.state === "suspended") {
        await audioContext.resume();
      }

      const emulator = createEmulator();

      emulator.loadROM(bytesToString(bytes));

      nes = emulator;

      pauseButton.disabled = false;
      resetButton.disabled = false;
      muteButton.disabled = false;

      hideOverlay();
      startLoop();

    } catch (error) {
      console.error(error);

      nes = null;
      stopLoop();

      showOverlay(
        "Erro ao carregar",
        error.message
      );

      setStatus(error.message);
    }
  }

  romInput.addEventListener("change", () => {
    selectedFile = romInput.files?.[0] || null;

    startButton.disabled = !selectedFile;

    fileName.textContent = selectedFile
      ? selectedFile.name
      : "Nenhuma ROM selecionada";

    setStatus(
      selectedFile
        ? "ROM selecionada. Clique em Iniciar jogo."
        : "Aguardando ROM."
    );
  });

  startButton.addEventListener("click", loadGame);

  pauseButton.addEventListener("click", () => {
    if (!nes) return;

    if (!paused) {
      paused = true;
      stopLoop();

      pauseButton.textContent = "Continuar";
      setStatus("Jogo pausado.");
    } else {
      startLoop();
    }
  });

  resetButton.addEventListener("click", loadGame);

  muteButton.addEventListener("click", () => {
    muted = !muted;

    if (audioGain) {
      audioGain.gain.value = muted ? 0 : 0.65;
    }

    muteButton.textContent = muted
      ? "Som: desligado"
      : "Som: ligado";
  });

  window.addEventListener("keydown", (event) => {
    const name = keyMap[event.key];

    if (!name) return;

    event.preventDefault();

    if (!heldButtons.has(name)) {
      pressButton(name, true);
      heldButtons.add(name);
    }
  });

  window.addEventListener("keyup", (event) => {
    const name = keyMap[event.key];

    if (!name) return;

    event.preventDefault();

    pressButton(name, false);
    heldButtons.delete(name);
  });

  window.addEventListener("blur", releaseButtons);

  document.querySelectorAll("[data-button]").forEach((button) => {
    const name = button.dataset.button;

    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      pressButton(name, true);
    });

    ["pointerup", "pointerleave", "pointercancel"].forEach((type) => {
      button.addEventListener(type, (event) => {
        event.preventDefault();
        pressButton(name, false);
      });
    });
  });

  window.addEventListener("beforeunload", () => {
    stopLoop();

    audioProcessor?.disconnect();
    audioGain?.disconnect();
    audioContext?.close();
  });

})();
