// The slow part of a receipt, away from the page: smaller photographs, one PDF and its SHA-256 (RF-HUB-15, RF-FIN-82).
// The same rules as the app (castros-finance ReceiptChannel.kt).
import { sha256Of } from '../../../core/hash.ts';
import { receiptPdf, type ReceiptImage } from '../../../domain/finance/receiptPdf.ts';
import type { Answer, FileProblem } from './prepare.ts';

const MAX_PHOTOS = 5;
/** 150 dots per inch in an A4 page. */
const SHORTEST_SIDE = 1240;
const MAX_PAGE_BYTES = 800 * 1024;
const QUALITIES = [0.8, 0.7, 0.6, 0.5];

class Refused extends Error {
  readonly problem: FileProblem;
  constructor(problem: FileProblem) {
    super(problem);
    this.problem = problem;
  }
}

const ascii = (bytes: Uint8Array) => String.fromCharCode(...bytes);

/** By its content: the name and the type come from whoever made the file. */
async function kindOf(file: File): Promise<'pdf' | 'heic' | 'other'> {
  const start = ascii(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (start.startsWith('%PDF-')) return 'pdf';
  return /^ftyp(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(start.slice(4)) ? 'heic' : 'other';
}

/**
 * At most 800 KB, upright, and without the place where it was taken: only the pixels are kept. The width is what makes
 * it readable: a long till receipt keeps its whole length.
 */
async function compress(file: File): Promise<ReceiptImage> {
  const image = await createImageBitmap(file);
  let scale = Math.min(1, SHORTEST_SIDE / Math.min(image.width, image.height));
  try {
    for (;;) {
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no canvas');
      // JPEG has no transparency: it would come out black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, width, height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, width, height);
      for (const quality of QUALITIES) {
        const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality });
        if (jpeg.type !== 'image/jpeg') throw new Error('no JPEG');
        if (jpeg.size <= MAX_PAGE_BYTES) return { jpeg: new Uint8Array(await jpeg.arrayBuffer()), width, height };
      }
      scale *= 0.8;
    }
  } finally {
    image.close();
  }
}

async function prepare({ files, maxBytes }: { files: File[]; maxBytes: number }): Promise<Answer> {
  const kinds = await Promise.all(files.map(kindOf));
  const [first] = files;
  if (!first) throw new Refused('unreadable');
  let bytes: Uint8Array<ArrayBuffer>;
  let photos = 0;
  if (kinds.includes('pdf')) {
    if (files.length > 1) throw new Refused('mixed');
    if (first.size > maxBytes) throw new Refused('tooBig');
    bytes = new Uint8Array(await first.arrayBuffer());
  } else {
    photos = files.length;
    if (photos > MAX_PHOTOS) throw new Refused('tooMany');
    const pages: ReceiptImage[] = [];
    // One at a time: a photograph of a phone takes some 50 MB of memory when it is open.
    for (const [index, file] of files.entries()) {
      pages.push(
        await compress(file).catch(() => {
          throw new Refused(kinds[index] === 'heic' ? 'heic' : 'unreadable');
        }),
      );
    }
    bytes = receiptPdf(pages);
  }
  return { kind: 'ready', file: { bytes, sha256: await sha256Of(bytes), photos } };
}

self.onmessage = ({ data }: MessageEvent<{ files: File[]; maxBytes: number }>) => {
  void prepare(data)
    .catch((error: unknown): Answer => ({ kind: 'refused', problem: error instanceof Refused ? error.problem : 'unreadable' }))
    .then((answer) => self.postMessage(answer, { transfer: answer.kind === 'ready' ? [answer.file.bytes.buffer] : [] }));
};
