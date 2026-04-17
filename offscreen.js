chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "crop-image" && msg.target === "offscreen") {
    cropImage(msg.dataUrl, msg.rect, msg.dpr)
      .then((croppedBase64) => {
        chrome.runtime.sendMessage({ type: "crop-result", croppedBase64 });
      })
      .catch((err) => {
        chrome.runtime.sendMessage({ type: "crop-result", error: err.message });
      });
  }
});

async function cropImage(dataUrl, rect, dpr) {
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = dataUrl;
  });

  const canvas = document.getElementById("canvas");
  const ctx = canvas.getContext("2d");

  // The screenshot is at full device resolution, so scale coordinates by DPR
  const sx = Math.round(rect.x * dpr);
  const sy = Math.round(rect.y * dpr);
  const sw = Math.round(rect.w * dpr);
  const sh = Math.round(rect.h * dpr);

  canvas.width = sw;
  canvas.height = sh;

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);

  // Return as base64 PNG (strip the data:image/png;base64, prefix)
  const fullDataUrl = canvas.toDataURL("image/png");
  return fullDataUrl.split(",")[1];
}
