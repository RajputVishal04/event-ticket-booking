export function parseUtcDate(value) {
  if (!value) return null
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
  return new Date(hasTimezone ? value : `${value}Z`)
}

export function formatEventDateTime(value) {
  const date = parseUtcDate(value)
  if (!date || Number.isNaN(date.getTime())) return value || 'TBD'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}
