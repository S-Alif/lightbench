import { api } from '../../api/client.js'
import { fmtBytes, fmtClock } from '../../lib/format.js'
import Icon from '../icons/Icon.jsx'
import { Badge } from '../ui/Badge.jsx'
import { CardShell, Empty, captionBtn } from './CardShell.jsx'

// a finished (or failed) file inside a job. the name sits under the picture, actions in a row below it
export function ResultCard({ jobId, item, onOpen, onEdit, onInfo, onVectorize, onRetry }) {
	const isDone = item.status === 'done'
	const isWaiting = item.status === 'queued' || item.status === 'running'     // not finished yet, not an error
	const name = item.out_name || item.name
	return (
		<CardShell
			onClick={isDone ? onOpen : undefined}
			label={isDone ? `View ${item.out_name}` : undefined}
			media={
				<>
					{isDone && item.thumb ? <img src={api.thumbUrl(jobId, item.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" /> : <Empty kind={item.kind} />}
					{item.kind === 'video' && isDone && (
						<span className="pointer-events-none absolute inset-0 grid place-items-center">
							<span className="grid size-11 place-items-center rounded-full bg-black/55 text-white backdrop-blur"><Icon name="play" className="ml-0.5 size-5" /></span>
						</span>
					)}
				</>
			}
			overlay={
				<div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
					<Badge tone="glass"><Icon name={item.kind} className="size-3.5" />{item.kind === 'image' ? 'Image' : 'Video'}</Badge>
					{isWaiting && <Badge tone="accent">{item.status === 'running' ? 'Processing' : 'Waiting'}</Badge>}
					{!isDone && !isWaiting && <Badge tone="bad">{item.status === 'cancelled' ? 'Cancelled' : 'Failed'}</Badge>}
				</div>
			}
		>
			<div className="min-w-0">
				<p className="line-clamp-2 break-all text-sm font-medium leading-snug" title={name}>{name}</p>
				{isDone
					? <p className="tnum mt-0.5 truncate text-xs text-muted">{item.w && `${item.w}×${item.h} · `}{fmtBytes(item.size)}{item.kind === 'video' && item.duration ? ` · ${fmtClock(item.duration)}` : ''}</p>
					: isWaiting
						? <p className="tnum mt-0.5 truncate text-xs text-muted">{item.status === 'running' ? `${Math.round((item.progress || 0) * 100)}%` : 'Waiting in the queue'}</p>
						: <p className="mt-0.5 line-clamp-2 text-xs text-bad" title={item.error}>{item.error || item.message}</p>}
			</div>
			{item.retryable && onRetry && (
				<div className="mt-auto flex flex-wrap gap-1.5">
					<button type="button" onClick={onRetry} aria-label={`Retry ${item.name}`} className={captionBtn}><Icon name="refresh" className="size-4" />Retry</button>
				</div>
			)}
			{isDone && (
				<div className="mt-auto flex flex-wrap gap-1.5">
					<a href={api.fileUrl(jobId, item.id)} aria-label={`Download ${item.out_name}`} className={captionBtn}><Icon name="download" className="size-4" />Save</a>
					{item.kind === 'image' && onInfo && <button type="button" onClick={onInfo} aria-label={`Details of ${item.out_name}`} title="Details" className={`${captionBtn} !px-0 w-8`}><Icon name="info" className="size-4" /><span className="sr-only">Info</span></button>}
					{item.kind === 'image' && onVectorize && <button type="button" onClick={onVectorize} aria-label={`Vectorize ${item.out_name}`} title="Turn into SVG" className={`${captionBtn} !px-0 w-8`}><Icon name="vector" className="size-4" /><span className="sr-only">SVG</span></button>}
					{item.kind === 'image' && onEdit && <button type="button" onClick={onEdit} aria-label={`Edit ${item.out_name}`} className={captionBtn}><Icon name="crop" className="size-4" />Edit</button>}
				</div>
			)}
		</CardShell>
	)
}
