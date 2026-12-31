import type { DeviceCategory, TechPartType } from '../../contracts/index.ts';
import { normalizeText } from '../shared/text.ts';

/**
 * Id of a part in the price book and in the stock, the same in every device (castros-tech
 * docs/04-domain/price-references.md). A film and an adhesive are both accessories: the description tells them apart.
 */
export function priceBookId(category: DeviceCategory, model: string, type: TechPartType, description: string): string {
  const what = type === 'other' || type === 'accessory' ? normalizeText(description) : type;
  return [normalizeText(category), normalizeText(model), what].join('|').replaceAll('/', '-');
}
