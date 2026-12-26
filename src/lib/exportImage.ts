import { toBlob } from 'html-to-image';

type ExportOptions = {
  quality?: number;
  pixelRatio?: number;
};

function buildProxyUrl(src: string): string {
  try {
    const parsed = new URL(src, window.location.origin);
    if (parsed.origin === window.location.origin) {
      return parsed.toString();
    }
    return `/api/media/proxy-image?url=${encodeURIComponent(parsed.toString())}`;
  } catch {
    return src;
  }
}

// Firefox exposes @font-face descriptors through getPropertyValue only.
// Supply the local rules directly so html-to-image needn't read style.fontFamily.
async function exportFonts() {
  const { default: css } = await import('../fonts.css?raw');
  const files = Array.from(css.matchAll(/url\((\/fonts\/[\w-]+\.woff2)\)/g), match => match[1]);
  const embedded = await Promise.all(files.map(async file => {
    const response = await fetch(file);
    if (!response.ok) throw new Error('Font unavailable');
    const blob = await response.blob();
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }));
  return files.reduce((result, file, index) => result.replace(file, embedded[index]), css);
}

async function prepareClone(node: HTMLElement): Promise<{ clone: HTMLElement; cleanup: () => void }> {
  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-100000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${node.getBoundingClientRect().width}px`;
  wrapper.style.pointerEvents = 'none';
  wrapper.style.opacity = '0';

  const clone = node.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[data-export-ignore]').forEach(element => element.remove());
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  const images = Array.from(clone.querySelectorAll<HTMLImageElement>('img'));
  await Promise.all(images.map((img) => new Promise<void>((resolve) => {
    img.crossOrigin = 'anonymous';
    const nextSrc = buildProxyUrl(img.currentSrc || img.src);
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = nextSrc;
    if (img.complete) resolve();
  })));

  return {
    clone,
    cleanup() {
      wrapper.remove();
    }
  };
}

async function createBlob(node: HTMLElement, options: ExportOptions = {}): Promise<Blob> {
  const prepared = await prepareClone(node);

  try {
    const blob = await toBlob(prepared.clone, {
      fontEmbedCSS: await exportFonts().catch(() => ''),
      pixelRatio: 2,
      backgroundColor: '#0c0c0b',
      ...options
    });

    if (!blob) {
      throw new Error('No se pudo generar la imagen');
    }

    return blob;
  } finally {
    prepared.cleanup();
  }
}

function triggerDownload(href: string, filename: string): void {
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    triggerDownload(url, filename);
  } finally {
    // Firefox/Safari can abort blob downloads if the URL is revoked in the same tick.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

export async function downloadNodeAsPng(node: HTMLElement, filename: string): Promise<void> {
  downloadBlob(await createBlob(node), filename);
}

// The server composites the same filtered copies as the interactive wall.
// Only the finished image and its localized header need a browser surface.
export async function addPosterHeader(image: Blob, label: string, count: string, quality: number) {
  const bitmap = await createImageBitmap(image);
  try {
    const canvas = document.createElement('canvas');
    const margin = Math.max(10, Math.round(bitmap.width / 60));
    const font = Math.max(14, Math.round(bitmap.width / 45));
    canvas.width = bitmap.width + margin * 2;
    canvas.height = bitmap.height + margin * 3 + font;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.fillStyle = '#141413';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, margin, margin * 2 + font);
    context.fillStyle = '#dfbd7e';
    context.font = `bold ${font}px "Space Grotesk", sans-serif`;
    context.fillText(label, margin, margin + font, bitmap.width * 0.6);
    context.textAlign = 'right';
    context.fillStyle = '#f6ecd8';
    context.font = `${font}px Outfit, sans-serif`;
    context.fillText(count, margin + bitmap.width, margin + font, bitmap.width * 0.38);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPEG unavailable')), 'image/jpeg', quality);
    });
  } finally {
    bitmap.close();
  }
}

export async function shareNodeAsPng(node: HTMLElement, filename: string, shareTitle: string): Promise<'shared' | 'downloaded'> {
  const blob = await createBlob(node);
  const file = new File([blob], filename, { type: 'image/png' });

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title: shareTitle,
      files: [file]
    });
    return 'shared';
  }

  downloadBlob(blob, filename);
  return 'downloaded';
}
