(() => {
  // Prevent double-injection
  if (window.__listenSelectionActive) return;
  window.__listenSelectionActive = true;

  let overlay, selectionBox;
  let startX, startY;
  let isDrawing = false;

  function activate() {
    // Create full-page overlay
    overlay = document.createElement("div");
    Object.assign(overlay.style, {
      position: "fixed",
      top: "0",
      left: "0",
      width: "100vw",
      height: "100vh",
      zIndex: "2147483647",
      cursor: "crosshair",
      background: "rgba(0, 0, 0, 0.15)",
    });

    selectionBox = document.createElement("div");
    Object.assign(selectionBox.style, {
      position: "fixed",
      border: "2px solid #0f3460",
      background: "rgba(15, 52, 96, 0.2)",
      borderRadius: "2px",
      pointerEvents: "none",
      display: "none",
      zIndex: "2147483647",
    });

    document.body.appendChild(overlay);
    document.body.appendChild(selectionBox);

    overlay.addEventListener("mousedown", onMouseDown);
    overlay.addEventListener("mousemove", onMouseMove);
    overlay.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keydown", onKeyDown);
  }

  function cleanup() {
    if (overlay) overlay.remove();
    if (selectionBox) selectionBox.remove();
    document.removeEventListener("keydown", onKeyDown);
    window.__listenSelectionActive = false;
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      cleanup();
      chrome.runtime.sendMessage({ type: "selection-cancelled" });
    }
  }

  function onMouseDown(e) {
    isDrawing = true;
    startX = e.clientX;
    startY = e.clientY;
    selectionBox.style.display = "block";
    selectionBox.style.left = startX + "px";
    selectionBox.style.top = startY + "px";
    selectionBox.style.width = "0px";
    selectionBox.style.height = "0px";
  }

  function onMouseMove(e) {
    if (!isDrawing) return;
    const x = Math.min(e.clientX, startX);
    const y = Math.min(e.clientY, startY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    selectionBox.style.left = x + "px";
    selectionBox.style.top = y + "px";
    selectionBox.style.width = w + "px";
    selectionBox.style.height = h + "px";
  }

  function onMouseUp(e) {
    if (!isDrawing) return;
    isDrawing = false;

    const x = Math.min(e.clientX, startX);
    const y = Math.min(e.clientY, startY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);

    cleanup();

    // Ignore tiny selections (accidental clicks)
    if (w < 10 || h < 10) {
      chrome.runtime.sendMessage({ type: "selection-cancelled" });
      return;
    }

    // Send coordinates and device pixel ratio to background
    chrome.runtime.sendMessage({
      type: "region-selected",
      rect: { x, y, w, h },
      devicePixelRatio: window.devicePixelRatio || 1,
    });
  }

  // Listen for activation message from popup
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "activate-selection") {
      activate();
    }
  });

  // Auto-activate on injection
  activate();
})();
