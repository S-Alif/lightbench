import { api } from '../../api/client.js'
import { fmtBytes, fmtDate, plural } from '../../lib/format.js'
import Icon from '../icons/Icon.jsx'
import { Badge } from '../ui/Badge.jsx'
import { CardShell, Empty, overlayBtn } from './CardShell.jsx'

// a job in the history grid
const kindWord = (job) => (job.kind === 'mixed' ? 'file' : job.kind)

export const jobTitle = (job) => `${plural(job.count, kindWord(job))} · ${job.options?.scale > 1 ? `${job.options.scale}×` : job.options?.watermark ? 'watermark' : 'convert'}`

export function JobCard({ job, onOpen, onDelete }) {
	const thumbs = job.thumbs || []
	const active = job.status === 'running' || job.status === 'queued'
	return (
		<CardShell
			onClick={onOpen}
			label={`Open job from ${fmtDate(job.created)}`}
			media={thumbs.length === 0 ? <Empty kind={job.kind} /> : (
				<div className={`absolute inset-0 grid gap-0.5 ${thumbs.length === 1 ? '' : 'grid-cols-2'} ${thumbs.length > 2 ? 'grid-rows-2' : ''}`}>
					{thumbs.map((id) => <img key={id} src={api.thumbUrl(job.id, id)} alt="" loading="lazy" className="size-full object-cover" />)}
				</div>
			)}
			overlay={
				<>
					<div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1.5">
						<Badge tone="glass"><Icon name={job.kind === 'video' ? 'video' : 'image'} className="size-3.5" />{job.kind === 'video' ? 'Video' : job.kind === 'mixed' ? 'Mixed' : 'Image'}</Badge>
						{job.status !== 'done' && <Badge tone={active ? 'accent' : job.status === 'partial' ? 'warn' : 'bad'}>{active ? 'Processing' : job.status === 'partial' ? 'Partly done' : job.status === 'cancelled' ? 'Cancelled' : 'Failed'}</Badge>}
					</div>
					{!active && (
						<button type="button" onClick={onDelete} aria-label="Delete this job" className={`${overlayBtn} absolute right-2 top-2 hover:!bg-bad hover:!text-white md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100`}>
							<Icon name="trash" className="size-4" />
						</button>
					)}
				</>
			}
		>
			<div className="min-w-0">
				<p className="truncate text-sm font-medium">{jobTitle(job)}</p>
				<p className="tnum truncate text-xs text-muted">{fmtDate(job.created)}</p>
			</div>
			<p className="tnum truncate text-xs text-muted">{job.done}/{job.count} files · {fmtBytes(job.total_bytes)}</p>
		</CardShell>
	)
}
