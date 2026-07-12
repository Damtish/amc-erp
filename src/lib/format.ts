const numberFormatter = new Intl.NumberFormat("en-US");

export function formatCount(value: number) {
  return numberFormatter.format(value);
}

export function formatBirr(value: number) {
  return `ETB ${numberFormatter.format(value)}`;
}
