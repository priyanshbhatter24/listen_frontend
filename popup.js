const selectBtn = document.getElementById("select-btn");
const statusEl = document.getElementById("status");
const statusText = document.getElementById("status-text");
const audioSection = document.getElementById("audio-section");
const audioPlayer = document.getElementById("audio-player");
const backendUrlInput = document.getElementById("backend-url");
const saveSettingsBtn = document.getElementById("save-settings");
const saveStatusEl = document.getElementById("save-status");

const DEFAULT_BACKEND_URL = "http://localhost:8000";

// Load saved settings
chrome.storage.local.get(["backendUrl"], (result) => {
  backendUrlInput.value = result.backendUrl || DEFAULT_BACKEND_URL;
});

function setStatus(state, message) {
  statusEl.className = `status status-${state}`;
  statusText.textContent = message;
}

// Listen for messages from background script
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "status") {
    setStatus(msg.state, msg.message);
  }

  if (msg.type === "audio-ready") {
    audioSection.classList.remove("hidden");
    // msg.audioUrl is an object URL created in background or a data URI
    audioPlayer.src = msg.audioUrl;
    audioPlayer.play();
    setStatus("playing", "Playing audio");

    audioPlayer.onended = () => {
      setStatus("idle", "Idle");
    };
    audioPlayer.onerror = () => {
      setStatus("error", "Audio playback failed");
    };
  }

  if (msg.type === "error") {
    setStatus("error", msg.message);
  }
});

selectBtn.addEventListener("click", async () => {
  setStatus("selecting", "Click and drag to select a region...");
  selectBtn.disabled = true;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  // Inject content script
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
  } catch (err) {
    setStatus("error", "Cannot run on this page");
    selectBtn.disabled = false;
    return;
  }

  // Tell content script to activate
  chrome.tabs.sendMessage(tab.id, { type: "activate-selection" });

  // Re-enable after a timeout as safety net
  setTimeout(() => {
    selectBtn.disabled = false;
  }, 30000);
});

saveSettingsBtn.addEventListener("click", () => {
  const url = backendUrlInput.value.trim() || DEFAULT_BACKEND_URL;
  chrome.storage.local.set({ backendUrl: url }, () => {
    saveStatusEl.textContent = "Saved";
    setTimeout(() => {
      saveStatusEl.textContent = "";
    }, 2000);
  });
});
