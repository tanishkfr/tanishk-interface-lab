/** Turning a dropped file into something the screen textures can use, and undoing it cleanly. */

import { loadImageFile } from "@/components/lab-kit";

export const MAX_MEDIA_BYTES = 120 * 1024 * 1024;

export interface ImageSource {
  kind: "image";
  image: HTMLImageElement;
  aspect: number;
  label: string;
}

export interface VideoSource {
  kind: "video";
  video: HTMLVideoElement;
  url: string;
  aspect: number;
  label: string;
}

export type MediaSource = ImageSource | VideoSource;

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv)$/i;

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || IMAGE_EXT.test(file.name);
}

export function isVideoFile(file: File): boolean {
  return file.type.startsWith("video/") || VIDEO_EXT.test(file.name);
}

export function mediaError(file: File): string | null {
  if (file.size > MAX_MEDIA_BYTES) return "That file is over 120 MB. Try a shorter clip or a smaller image.";
  if (!isImageFile(file) && !isVideoFile(file)) {
    return "Drop a screenshot or a screen recording: PNG, JPG, WebP, MP4, WebM or MOV.";
  }
  return null;
}

export async function imageSourceFromFile(file: File): Promise<ImageSource> {
  const image = await loadImageFile(file);
  const width = image.naturalWidth || image.width;
  const height = image.naturalHeight || image.height;
  if (!width || !height) throw new Error("That image has no readable pixels.");
  return {
    kind: "image",
    image,
    aspect: width / height,
    label: file.name,
  };
}

export async function videoSourceFromFile(file: File): Promise<VideoSource> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");

  try {
    await new Promise<void>((resolve, reject) => {
      let timer = 0;
      const fail = () => {
        window.clearTimeout(timer);
        cleanupListeners();
        reject(new Error("That recording could not be decoded by this browser."));
      };
      const ready = () => {
        window.clearTimeout(timer);
        cleanupListeners();
        resolve();
      };
      const cleanupListeners = () => {
        video.removeEventListener("loadeddata", ready);
        video.removeEventListener("error", fail);
      };
      video.addEventListener("loadeddata", ready, { once: true });
      video.addEventListener("error", fail, { once: true });
      timer = window.setTimeout(fail, 12_000);
      video.src = url;
      video.load();
    });

    void video.play().catch(() => {
      /* Muted playback can still be blocked; the first frame is enough for a texture. */
    });

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) throw new Error("That recording has no readable video track.");

    return {
      kind: "video",
      video,
      url,
      aspect: width / height,
      label: file.name,
    };
  } catch (error) {
    video.pause();
    video.removeAttribute("src");
    video.srcObject = null;
    video.load();
    URL.revokeObjectURL(url);
    throw error;
  }
}

/** Stops playback, detaches streams and releases the object URL. Safe to call twice. */
export function disposeMediaSource(source: MediaSource | null): void {
  if (!source || source.kind !== "video") return;
  const { video, url } = source;
  const stream = video.srcObject;
  if (typeof MediaStream !== "undefined" && stream instanceof MediaStream) {
    for (const track of stream.getTracks()) track.stop();
  }
  video.pause();
  video.srcObject = null;
  video.removeAttribute("src");
  video.load();
  URL.revokeObjectURL(url);
}
