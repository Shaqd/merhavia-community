import type { Price } from '../shared/settings';

/** ₪70, or ₪12.50 when there are agorot. */
function money(agorot: number): string {
  return `₪${(agorot / 100).toLocaleString('en', { minimumFractionDigits: agorot % 100 === 0 ? 0 : 2 })}`;
}

export function priceText(price: Price): string {
  switch (price.kind) {
    case 'free':
      return 'Free';
    case 'fixed':
      return `${money(price.amount)} for each registration`;
    case 'per_person':
      return `${money(price.adult)} per adult, ${price.child === 0 ? 'children free' : `${money(price.child)} per child`}`;
  }
}
