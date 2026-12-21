/** Empty module page until its release lands. */
export function ComingSoon({ title, release, summary }: { title: string; release: string; summary: string }) {
  return (
    <section className="mx-auto max-w-2xl space-y-3 p-6">
      <p className="text-module text-sm font-semibold">{release}</p>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-muted-foreground">{summary}</p>
      <p className="bg-muted text-muted-foreground rounded-lg p-4 text-sm">Em construção. Este módulo chega no {release}.</p>
    </section>
  );
}
