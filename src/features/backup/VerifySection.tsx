import { useRef, useState } from 'react';
import { Section } from '../../components/Section.tsx';
import { Button } from '../../components/ui/button.tsx';
import { forgetToken, isDriveConfigured, openDrive } from '../../core/drive/access.ts';
import type { DriveFile } from '../../core/drive/client.ts';
import { findFolder } from '../../core/drive/folders.ts';
import { driveText } from '../../core/drive/texts.ts';
import { formatInstant, formatSize } from '../../core/i18n/format.ts';
import { useOnline } from '../../core/online.ts';
import { BACKUPS_FOLDER } from './job.ts';
import { collectionName, count, documentsText, PROBLEMS } from './texts.ts';
import { check, type Checked } from './worker.ts';

type State =
  | { step: 'idle' }
  | { step: 'busy'; text: string }
  | { step: 'choosing'; files: DriveFile[] }
  | { step: 'checked'; name: string; result: Checked }
  | { step: 'failed'; reason: string };

/** Opens a backup and compares it with its header. It writes nothing (RF-HUB-36). */
export function VerifySection() {
  const [state, setState] = useState<State>({ step: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const isOnline = useOnline();
  const isBusy = state.step === 'busy';

  const run = (text: string, work: () => Promise<State>) => {
    setState({ step: 'busy', text });
    work().then(setState, (error: unknown) => {
      forgetToken(error);
      setState({ step: 'failed', reason: driveText(error) ?? 'Não foi possível abrir o ficheiro.' });
    });
  };
  const verify = async (name: string, bytes: Uint8Array<ArrayBuffer>): Promise<State> => ({
    step: 'checked',
    name,
    result: await check(bytes),
  });

  const listDrive = () =>
    run('A abrir o Google Drive…', async () => {
      const drive = await openDrive();
      const folder = await findFolder(drive, BACKUPS_FOLDER);
      return { step: 'choosing', files: folder ? await drive.list(folder) : [] };
    });
  const verifyDrive = ({ id, name }: DriveFile) =>
    run('A verificar…', async () => verify(name, await (await openDrive()).download(id)));
  const verifyLocal = (file: File) => run('A verificar…', async () => verify(file.name, new Uint8Array(await file.arrayBuffer())));

  return (
    <Section title="Verificar uma cópia">
      <p className="text-muted-foreground text-sm">Confirma que o ficheiro está inteiro e mostra o que tem. Não altera nenhum dado.</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={isBusy || !isOnline || !isDriveConfigured} onClick={listDrive}>
          Escolher do Drive
        </Button>
        <Button variant="outline" disabled={isBusy} onClick={() => input.current?.click()}>
          Escolher do computador
        </Button>
        <input
          ref={input}
          type="file"
          accept=".gz,.enc,application/gzip"
          aria-label="Ficheiro da cópia de segurança"
          hidden
          onChange={({ target }) => {
            const file = target.files?.[0];
            // The same file can be chosen again.
            target.value = '';
            if (file) verifyLocal(file);
          }}
        />
      </div>
      <p role="status" className="text-sm empty:hidden">
        {state.step === 'busy' && state.text}
      </p>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {state.step === 'failed' && state.reason}
      </p>
      {state.step === 'choosing' && <DriveFiles files={state.files} onChoose={verifyDrive} />}
      {state.step === 'checked' && <Report name={state.name} result={state.result} />}
    </Section>
  );
}

function DriveFiles({ files, onChoose }: { files: readonly DriveFile[]; onChoose: (file: DriveFile) => void }) {
  if (files.length === 0) return <p className="text-sm">Ainda não há cópias no Google Drive.</p>;
  return (
    <ul className="divide-y rounded-md border">
      {files.map((file) => (
        <li key={file.id} className="flex items-center gap-3 px-3 py-2">
          <span className="min-w-0 flex-1 text-sm">
            <span className="block break-words">{file.name}</span>
            <span className="text-muted-foreground block text-xs">
              {formatInstant(new Date(file.createdTime))} · {formatSize(Number(file.size))}
            </span>
          </span>
          <Button variant="outline" size="sm" aria-label={`Verificar ${file.name}`} onClick={() => onChoose(file)}>
            Verificar
          </Button>
        </li>
      ))}
    </ul>
  );
}

function Report({ name, result }: { name: string; result: Checked }) {
  if (result.kind === 'invalid') {
    return (
      <div role="alert" className="space-y-1 text-sm">
        <p className="break-words">{name}</p>
        <p className="text-destructive font-medium">{PROBLEMS[result.problem]}</p>
      </div>
    );
  }
  const { header, unknown } = result;
  const found = Object.entries(header.counts).filter(([, documents]) => documents > 0);
  const total = found.reduce((sum, [, documents]) => sum + documents, 0);
  return (
    <div className="space-y-3 text-sm">
      <div role="status">
        <p className="font-medium">A cópia está inteira: {documentsText(total)}.</p>
        <p className="text-muted-foreground break-words">
          {name} · feita a {formatInstant(new Date(header.createdAt))} · {header.project}
        </p>
      </div>
      {unknown.length > 0 && <p>Tem coleções que esta versão do Hub não conhece: {unknown.join(', ')}.</p>}
      <table className="w-full">
        <caption className="sr-only">Documentos por coleção</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Coleção</th>
            <th scope="col">Documentos</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {found
            .sort(([, a], [, b]) => b - a)
            .map(([path, documents]) => (
              <tr key={path}>
                <th scope="row" className="py-1.5 text-left font-normal break-all">
                  {collectionName(path)}
                </th>
                <td className="py-1.5 text-right tabular-nums">{count(documents)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
