import { AmountField } from '../../components/fields.tsx';
import { Button } from '../../components/ui/button.tsx';
import type { TechPricing, TechReferenceShop } from '../../contracts/index.ts';
import { formatDate } from '../../core/i18n/format.ts';
import { isStale } from '../../domain/tech/priceBook.ts';
import { shopPriceOf, type ShopText } from './shopPrices.ts';

/** Price of the whole service in a shop. Always optional. A new one, or an old one confirmed, is of today. */
export function ShopField({
  shop,
  value,
  error,
  pricing,
  today,
  onChange,
}: {
  shop: TechReferenceShop;
  value: ShopText;
  error: string | undefined;
  pricing: TechPricing;
  today: string;
  onChange: (value: ShopText) => void;
}) {
  const price = shopPriceOf(value, today);
  const isOld = price !== undefined && isStale(price, today, pricing);
  return (
    <div className="space-y-2">
      <AmountField
        label={`Preço na ${shop.name} (opcional)`}
        value={value.text}
        error={error}
        hint={price ? `${isOld ? 'Desatualizado: visto' : 'Visto'} a ${formatDate(price.observedOn)}` : 'Serviço completo, com mão de obra'}
        onChange={(text) => onChange({ seen: value.seen, text })}
      />
      {isOld && (
        <Button variant="outline" size="sm" onClick={() => onChange({ ...value, isConfirmed: true })}>
          Continua a ser este
        </Button>
      )}
    </div>
  );
}
