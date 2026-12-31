import { Section } from '../../../components/Section.tsx';
import { InvalidNotice } from '../../../components/states.tsx';
import type { TechDocument, TechDocumentKind, TechPhoto, TechPhotoKind } from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatInstant, formatInstantDate } from '../../../core/i18n/format.ts';
import type { Live } from '../../../core/live.ts';
import { Outside, Waiting } from '../parts.tsx';

const PHOTO_LABELS: Record<TechPhotoKind, string> = {
  intake: 'Entrada/Danos',
  during: 'Durante',
  output: 'Saída',
  supplierInvoice: 'Fatura do fornecedor',
};

const DOCUMENT_LABELS: Record<TechDocumentKind, string> = {
  intakeReceipt: 'Comprovativo de Receção',
  serviceSummary: 'Resumo de Reparação',
};

const PENDING = 'por enviar, no telemóvel';

/** Photos and PDFs open in the Google Drive of the owner (RF-TECH-34, 38). */
export function FilesSection({ photos, documents }: { photos: Live<Docs<TechPhoto>>; documents: Live<Docs<TechDocument>> }) {
  const all = photos.data?.list ?? [];
  return (
    <Section title="Fotografias e documentos">
      {!photos.data || !documents.data ? (
        <Waiting failed={photos.failed || documents.failed} />
      ) : (
        <>
          <InvalidNotice count={photos.data.invalid + documents.data.invalid} />
          {all.length === 0 && documents.data.list.length === 0 && <p className="text-muted-foreground text-sm">Ainda não há ficheiros. O comprovativo, o resumo e as fotografias fazem-se na app Tech.</p>}
          {(Object.keys(DOCUMENT_LABELS) as TechDocumentKind[]).map((kind) => {
            // The newest version comes first.
            const latest = documents.data?.list.find(({ value }) => value.kind === kind)?.value;
            if (!latest) return null;
            const about = `versão ${latest.version}, ${formatInstantDate(new Date(latest.generatedAt))}`;
            return (
              <p key={kind} className="text-sm">
                {latest.file ? <Outside href={latest.file.webViewLink}>{DOCUMENT_LABELS[kind]}</Outside> : DOCUMENT_LABELS[kind]}
                <span className="text-muted-foreground block text-xs">
                  {about}
                  {!latest.file && ` · ${PENDING}`}
                </span>
              </p>
            );
          })}
          {(Object.keys(PHOTO_LABELS) as TechPhotoKind[]).map((kind) => {
            const own = all.filter(({ value }) => value.kind === kind);
            return (
              own.length > 0 && (
                <div key={kind}>
                  <h3 className="text-sm font-medium">
                    {PHOTO_LABELS[kind]} · {own.length}
                  </h3>
                  <ul className="mt-1 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
                    {own.map(({ id, value: { file, takenAt } }, i) => (
                      <li key={id}>
                        {file ? <Outside href={file.webViewLink}>Fotografia {i + 1}</Outside> : `Fotografia ${i + 1}`}
                        <span className="text-muted-foreground block text-xs">{file ? formatInstant(new Date(takenAt)) : PENDING}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            );
          })}
        </>
      )}
    </Section>
  );
}
