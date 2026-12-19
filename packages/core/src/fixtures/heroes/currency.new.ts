/** Hero H3, new side (our own code): a shared formatter whose default leaves the cents out. */
const formatMoney = (amount: number, digits = 0): string =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(amount);

export function formatCurrency(amount: number, digits?: number): string {
  return formatMoney(amount, digits);
}
