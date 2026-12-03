import { fmtDate } from '../../lib/format.js'
import Icon from '../icons/Icon.jsx'
import { btn } from '../ui/buttonStyles.js'
import { CardShell } from './CardShell.jsx'

// a job that is listed in job-locations.json but whose folder can't be reached right now. not clickable.
export function LostJobCard({ job, onRetry, onRemove }) {
	return (
		<CardShell
			className="cursor-default border-dashed"
			media={<div className="absolute inset-0 grid place-items-center text-warn"><Icon name="alert" className="size-10" /></div>}
		>
			<div className="min-w-0">
				<p className="text-sm font-medium">Can&apos;t reach this job</p>
				<p className="mt-0.5 text-xs text-muted">{job.reason}. Reconnect the drive, or fix the path in <code>job-locations.json</code>, then check again.</p>
			</div>
			<code className="line-clamp-2 break-all font-mono text-[11px] leading-4 text-muted" title={job.path}>{job.path}</code>
			{job.created && <p className="tnum text-xs text-muted">{fmtDate(job.created)}</p>}
			<div className="mt-auto flex gap-2">
				<button type="button" onClick={onRetry} className={btn('secondary', 'sm', 'flex-1')}>Check again</button>
				<button type="button" onClick={onRemove} className={btn('ghost', 'sm')} aria-label="Remove from the list" title="Remove from the list (no files are touched)"><Icon name="trash" className="size-4" /></button>
			</div>
		</CardShell>
	)
}
