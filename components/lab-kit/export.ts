/** Browser-side export helpers shared by every experiment and tool. Nothing here leaves the page. */

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadText(text: string, filename: string, type = "text/plain") {
  downloadBlob(new Blob([text], { type: `${type};charset=utf-8` }), filename);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Clipboard API can be blocked (insecure context, iframe). Fall back to a hidden textarea.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {}
    ta.remove();
    return ok;
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = "image/png",
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
      type,
      quality,
    ),
  );
}

export async function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string) {
  downloadBlob(await canvasToBlob(canvas), filename);
}

/**
 * Records a live <canvas> for `seconds` and resolves with a WebM (or MP4 where the
 * browser prefers it). `onProgress` receives 0..1. Throws if MediaRecorder is missing.
 */
export function recordCanvas(
  canvas: HTMLCanvasElement,
  seconds: number,
  opts: { fps?: number; bitrate?: number; onProgress?: (p: number) => void } = {},
): Promise<{ blob: Blob; ext: "webm" | "mp4" }> {
  const { fps = 60, bitrate = 12_000_000, onProgress } = opts;
  if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
    return Promise.reject(new Error("This browser cannot record video."));
  }
  const candidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
    "video/mp4",
  ];
  const mime = candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
  const stream = canvas.captureStream(fps);
  const rec = new MediaRecorder(stream, {
    ...(mime ? { mimeType: mime } : {}),
    videoBitsPerSecond: bitrate,
  });
  const chunks: Blob[] = [];
  return new Promise((resolve, reject) => {
    const t0 = performance.now();
    const tick = window.setInterval(() => {
      onProgress?.(Math.min(1, (performance.now() - t0) / (seconds * 1000)));
    }, 100);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onerror = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error("Recording failed"));
    };
    rec.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      onProgress?.(1);
      const type = rec.mimeType || mime || "video/webm";
      resolve({
        blob: new Blob(chunks, { type }),
        ext: type.includes("mp4") ? "mp4" : "webm",
      });
    };
    rec.start(250);
    window.setTimeout(() => rec.state !== "inactive" && rec.stop(), seconds * 1000);
  });
}

/** Reads a dropped/picked File as an HTMLImageElement, ready for canvas/WebGL use. */
export function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not an image the browser can read."));
    };
    img.src = url;
  });
}

export function loadImageUrl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}
