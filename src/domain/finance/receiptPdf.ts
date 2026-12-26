// The photographs of a receipt in one PDF (RF-FIN-82). The images go in as they are, and the same images always give
// the same file, so Google Drive does not keep it twice (RF-HUB-14). Byte for byte the file of the app
// (castros-finance lib/domain/receipts/receipt_pdf.dart).

export type ReceiptImage = { jpeg: Uint8Array; width: number; height: number };

/** As wide as an A4 page. */
const PAGE_WIDTH = 595;

export function receiptPdf(pages: readonly ReceiptImage[]): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (bytes: Uint8Array) => {
    parts.push(bytes);
    length += bytes.length;
  };
  // Only ASCII is written here.
  const text = (value: string) => add(encoder.encode(value));
  const object = (body: () => void) => {
    offsets.push(length);
    text(`${offsets.length} 0 obj\n`);
    body();
    text('\nendobj\n');
  };
  const stream = (entries: string, bytes: Uint8Array) => {
    text(`<<${entries} /Length ${bytes.length}>>\nstream\n`);
    add(bytes);
    text('\nendstream');
  };

  text('%PDF-1.4\n');
  // Object 1 is the catalogue and 2 the list; each page then has 3: itself, its drawing and its image.
  object(() => text('<</Type /Catalog /Pages 2 0 R>>'));
  object(() => {
    const kids = pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
    text(`<</Type /Pages /Kids [${kids}] /Count ${pages.length}>>`);
  });
  for (const [index, { jpeg, width, height }] of pages.entries()) {
    const first = 3 + index * 3;
    const pageHeight = Math.round((PAGE_WIDTH * height) / width);
    object(() =>
      text(
        `<</Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${pageHeight}] ` +
          `/Resources <</XObject <</I ${first + 2} 0 R>>>> /Contents ${first + 1} 0 R>>`,
      ),
    );
    object(() => stream('', encoder.encode(`q ${PAGE_WIDTH} 0 0 ${pageHeight} 0 0 cm /I Do Q`)));
    object(() =>
      stream(
        `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} ` +
          '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
        jpeg,
      ),
    );
  }
  const table = length;
  text(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) text(`${String(offset).padStart(10, '0')} 00000 n \n`);
  text(`trailer\n<</Size ${offsets.length + 1} /Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`);

  const file = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}
