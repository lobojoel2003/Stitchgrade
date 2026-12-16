const units: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 31_536_000],
	['month', 2_592_000],
	['week', 604_800],
	['day', 86_400],
	['hour', 3_600],
	['minute', 60]
];

/** "3 minutes ago", "yesterday", "just now" */
export function timeAgo(iso: string, now = Date.now()): string {
	const t = Date.parse(iso);
	if (Number.isNaN(t)) return '';
	const secs = Math.round((t - now) / 1000);
	if (Math.abs(secs) < 45) return 'just now';
	const fmt = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
	for (const [unit, size] of units) {
		if (Math.abs(secs) >= size || unit === 'minute')
			return fmt.format(Math.round(secs / size), unit);
	}
	return '';
}

export function formatDateTime(iso: string): string {
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ''
		: d.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });
}
