const DEFAULT_BACKEND_URL = "http://localhost:8000";

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "region-selected") {
    handleRegionSelected(msg.rect, msg.devicePixelRatio, sender.tab);
  }
  if (msg.type === "selection-cancelled") {
    broadcastToPopup({ type: "status", state: "idle", message: "Idle" });
  }
});

async function handleRegionSelected(rect, dpr, tab) {
  try {
    broadcastToPopup({ type: "status", state: "processing", message: "Capturing screenshot..." });

    // Capture visible tab
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, {
      format: "png",
    });

    // Crop using offscreen document
    broadcastToPopup({ type: "status", state: "processing", message: "Cropping image..." });
    const croppedBase64 = await cropScreenshot(dataUrl, rect, dpr);

    // Send to backend
    broadcastToPopup({ type: "status", state: "processing", message: "Sending to backend..." });
    const { backendUrl } = await chrome.storage.local.get("backendUrl");
    const url = (backendUrl || DEFAULT_BACKEND_URL) + "/api/process-image";

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image: croppedBase64 }),
    });

    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}: ${response.statusText}`);
    }

    broadcastToPopup({ type: "status", state: "processing", message: "Receiving audio..." });

    // Read the streamed audio response
    const reader = response.body.getReader();
    const chunks = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }

    // Combine chunks into a single blob and convert to data URL
    const blob = new Blob(chunks, { type: "audio/mpeg" });
    const audioDataUrl = await blobToDataUrl(blob);

    broadcastToPopup({ type: "audio-ready", audioUrl: audioDataUrl });
  } catch (err) {
    console.error("Listen extension error:", err);
    broadcastToPopup({ type: "error", message: err.message || "Unknown error" });
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function cropScreenshot(dataUrl, rect, dpr) {
  // Ensure offscreen document exists
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
  });

  if (existingContexts.length === 0) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["CANVAS"],
      justification: "Crop screenshot using canvas",
    });
  }

  // Send crop request to offscreen document and wait for response
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      if (e.data.error) {
        reject(new Error(e.data.error));
      } else {
        resolve(e.data.croppedBase64);
      }
    };

    chrome.runtime.sendMessage({
      type: "crop-image",
      target: "offscreen",
      dataUrl,
      rect,
      dpr,
    });

    // Use a simpler approach: listen for a response message
    const listener = (msg) => {
      if (msg.type === "crop-result") {
        chrome.runtime.onMessage.removeListener(listener);
        if (msg.error) {
          reject(new Error(msg.error));
        } else {
          resolve(msg.croppedBase64);
        }
      }
    };
    chrome.runtime.onMessage.addListener(listener);

    // Timeout after 10 seconds
    setTimeout(() => {
      chrome.runtime.onMessage.removeListener(listener);
      reject(new Error("Crop operation timed out"));
    }, 10000);
  });
}

function broadcastToPopup(msg) {
  chrome.runtime.sendMessage(msg).catch(() => {
    // Popup might be closed, ignore
  });
}
