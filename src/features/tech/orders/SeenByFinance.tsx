import type { TechPart } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { isTold } from '../../../domain/tech/bridge.ts';
import { bridgeEvent } from '../data/tech.ts';

/** Shown when castros-finance already confirmed or ignored the purchase (RF-TECH-33). */
export function SeenByFinance({ part, children }: { part: TechPart; children: string }) {
  return isTold(part) && part.bridgeEventId !== undefined ? <IfSeen eventId={part.bridgeEventId}>{children}</IfSeen> : null;
}

function IfSeen({ eventId, children }: { eventId: string; children: string }) {
  const event = useLive(bridgeEvent(eventId)).data;
  return event && event.status !== 'pending' ? <p className="bg-muted rounded-md p-3 text-sm">{children}</p> : null;
}
