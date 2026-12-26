import { MAX_UPLOAD_BYTES } from '../../../core/drive/client.ts';

/** A PDF ready to be sent. `photos` is 0 when the owner chose a PDF, which is kept as it is. */
export type ReceiptFile = { bytes: Uint8Array<ArrayBuffer>; sha256: string; photos: number };

export type FileProblem =
  | 'unreadable'
  /** Photographs of an iPhone, which most browsers cannot open. */
  | 'heic'
  | 'tooBig'
  | 'tooMany'
  /** A PDF together with something else. */
  | 'mixed';

export type Answer = { kind: 'ready'; file: ReceiptFile } | { kind: 'refused'; problem: FileProblem };

export class FileRefused extends Error {
  readonly problem: FileProblem;
  constructor(problem: FileProblem) {
    super(problem);
    this.problem = problem;
  }
}

/** One worker per receipt: it gives the memory of the photographs back. */
export async function prepareReceipt(files: File[]): Promise<ReceiptFile> {
  const worker = new Worker(new URL('./receipt.worker.ts', import.meta.url), { type: 'module' });
  try {
    const answer = await new Promise<Answer>((resolve, reject) => {
      worker.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data);
      worker.onerror = () => reject(new FileRefused('unreadable'));
      worker.postMessage({ files, maxBytes: MAX_UPLOAD_BYTES });
    });
    if (answer.kind === 'refused') throw new FileRefused(answer.problem);
    return answer.file;
  } finally {
    worker.terminate();
  }
}
