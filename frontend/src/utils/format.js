const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatCurrency(amount) {
  const num = Number(amount)
  if (!Number.isFinite(num)) return '$0.00'
  return usdFormatter.format(num)
}
