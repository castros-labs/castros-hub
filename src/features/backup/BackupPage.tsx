import { createLazyRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, CloudUpload, Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Section } from '../../components/Section.tsx';
import { ConfirmDialog } from '../../components/ui/alert-dialog.tsx';
import { Button } from '../../components/ui/button.tsx';
import { isDriveConfigured, prepareDrive } from '../../core/drive/access.ts';
import { formatInstant, formatSize } from '../../core/i18n/format.ts';
import { useLive } from '../../core/live.ts';
import { useOnline } from '../../core/online.ts';
import { backupDates } from './dates.ts';
import { isRunning, startBackup, useBackupJob, type BackupJob } from './job.ts';
import { documentsText } from './texts.ts';
import { VerifySection } from './VerifySection.tsx';

export const Route = createLazyRoute('/definicoes/copia')({ component: BackupPage });

/** Manual backup and its verification (RF-HUB-34, 36). */
function BackupPage() {
  // The window of Google only opens right after the click, so its script has to be here before.
  useEffect(() => {
    prepareDrive().catch(() => undefined);
  }, []);
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 sm:p-6">
      <Link to="/definicoes" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm">
        <ArrowLeft aria-hidden className="size-4" />
        Definições
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Cópia de segurança</h1>
      <SaveSection />
      <VerifySection />
    </div>
  );
}

function SaveSection() {
  const job = useBackupJob();
  const isOnline = useOnline();
  const [isAsking, setAsking] = useState(false);
  const isBusy = isRunning(job);
  return (
    <Section title="Fazer uma cópia">
      <p className="text-muted-foreground text-sm">
        Guarda todos os dados do Hub e das apps num só ficheiro. As faturas não vão na cópia: já estão no Google Drive.
      </p>
      <LastBackups />
      <div className="flex flex-wrap gap-2">
        <Button disabled={isBusy || !isOnline || !isDriveConfigured} onClick={() => startBackup('drive')}>
          <CloudUpload aria-hidden />
          Guardar no Drive
        </Button>
        <Button variant="outline" disabled={isBusy || !isOnline} onClick={() => setAsking(true)}>
          <Download aria-hidden />
          Descarregar
        </Button>
      </div>
      {!isDriveConfigured && <p className="text-muted-foreground text-sm">O Google Drive ainda não está ligado neste Hub.</p>}
      {!isOnline && <p className="text-muted-foreground text-sm">Sem ligação. A cópia lê os dados do servidor.</p>}
      <p role="status" className="text-sm empty:hidden">
        {job && job.step !== 'failed' && jobText(job)}
      </p>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {job?.step === 'failed' && job.reason}
      </p>
      <ConfirmDialog
        open={isAsking}
        onOpenChange={setAsking}
        title="Descarregar uma cópia?"
        description="O ficheiro não vai cifrado e tem todos os seus dados financeiros. Guarde-o num sítio a que só tenha acesso."
        confirmLabel="Descarregar"
        onConfirm={() => startBackup('download')}
      />
    </Section>
  );
}

function LastBackups() {
  const { data, failed } = useLive(backupDates);
  const text = (at: Date | null) => (at ? formatInstant(at) : 'Nunca');
  if (!data) return <p className="text-muted-foreground text-sm">{failed ? 'Datas indisponíveis.' : 'A carregar…'}</p>;
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      <dt className="text-muted-foreground">Última no Drive</dt>
      <dd className="tabular-nums">{text(data.drive)}</dd>
      <dt className="text-muted-foreground">Última descarregada</dt>
      <dd className="tabular-nums">{text(data.download)}</dd>
    </dl>
  );
}

function jobText(job: Exclude<BackupJob, { step: 'failed' }>): string {
  switch (job.step) {
    case 'authorizing':
      return 'À espera da autorização da Google…';
    case 'reading':
      return `A ler os dados… ${documentsText(job.documents)}`;
    case 'packing':
      return 'A comprimir…';
    case 'uploading':
      return 'A enviar para o Google Drive…';
    case 'done': {
      const where = job.to === 'drive' ? 'Cópia guardada no Google Drive' : 'Cópia descarregada';
      const date = job.isDateSaved ? '' : ' A data não ficou registada no Hub.';
      return `${where}: ${job.name} · ${documentsText(job.documents)} · ${formatSize(job.sizeBytes)}.${date}`;
    }
  }
}
