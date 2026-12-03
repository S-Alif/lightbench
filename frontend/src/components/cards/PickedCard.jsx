import { useState } from 'react'
import { fmtBytes, fmtClock } from '../../lib/format.js'
import Icon from '../icons/Icon.jsx'
import { Badge } from '../ui/Badge.jsx'
import { ProgressBar } from '../ui/ProgressBar.jsx'
import { CardShell, captionBtn, overlayBtn } from './CardShell.jsx'

const STATE_LABEL = { uploading: 'Uploading', queued: 'Waiting', running: 'Processing', done: 'Done', error: 'Failed', cancelled: 'Cancelled' }
// solid colours so the badge stays readable on top of a photo
const STATE_STYLE = {
	uploading: 'bg-accent text-accent-ink', running: 'bg-accent text-accent-ink', queued: 'bg-black/60 text-white backdrop-blur',
	done: 'bg-ok text-white', error: 'bg-bad text-white', cancelled: 'bg-bad text-white',
}

// a file the user picked, before upload. state is set while a job runs: { kind, progress, message, error } (see lib/runStats.js)
export function PickedCard({ pickedFile, edited, onEdit, onInfo, onRemove, state = null }) {
	const [meta, setMeta] = useState('')
	return (
		<CardShell
			media={pickedFile.kind === 'image'
				? <img src={pickedFile.url} alt="" className="absolute inset-0 size-full object-cover" onLoad={(event) => setMeta(`${event.target.naturalWidth}×${event.target.naturalHeight}`)} />
				: <video src={`${pickedFile.url}#t=0.1`} muted preload="metadata" className="absolute inset-0 size-full object-cover"
					onLoadedMetadata={(event) => setMeta(`${event.target.videoWidth}×${event.target.videoHeight} · ${fmtClock(event.target.duration)}`)} />}
			overlay={
				<>
					<div className="pointer-events-none absolute left-2 top-2 flex flex-wrap gap-1.5">
						<Badge tone="glass"><Icon name={pickedFile.kind} className="size-3.5" />{pickedFile.kind === 'image' ? 'Image' : 'Video'}</Badge>
						{edited && <Badge tone="accent">Edited</Badge>}
						{state && <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${STATE_STYLE[state.kind]}`}>{STATE_LABEL[state.kind]}{state.kind === 'running' && state.progress > 0 ? ` ${Math.round(state.progress * 100)}%` : ''}</span>}
					</div>
					{!state && (
						<button type="button" onClick={onRemove} aria-label={`Remove ${pickedFile.file.name}`} className={`${overlayBtn} absolute right-2 top-2 hover:!bg-bad hover:!text-white md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100`}>
							<Icon name="x" className="size-4" />
						</button>
					)}
				</>
			}
		>
			<div className="min-w-0">
				<p className="line-clamp-2 break-all text-sm font-medium leading-snug" title={pickedFile.file.name}>{pickedFile.file.name}</p>
				<p className="tnum mt-0.5 truncate text-xs text-muted" title={state?.error || undefined}>
					{state?.kind === 'error' ? state.error : `${fmtBytes(pickedFile.file.size)}${meta ? ` · ${meta}` : ''}`}
				</p>
			</div>
			{state && ['running', 'uploading'].includes(state.kind) && (
				<ProgressBar value={state.progress || 0} indeterminate={state.kind === 'uploading' ? false : (state.progress || 0) === 0} className="h-1.5" />
			)}
			{!state && pickedFile.kind === 'image' && (onEdit || onInfo) && (
				<div className="mt-auto flex flex-wrap gap-1.5">
					{onEdit && <button type="button" onClick={onEdit} aria-label={`Edit ${pickedFile.file.name}`} className={captionBtn}><Icon name="crop" className="size-4" />Edit</button>}
					{onInfo && <button type="button" onClick={onInfo} aria-label={`Details of ${pickedFile.file.name}`} title="Details" className={`${captionBtn} !px-0 w-8`}><Icon name="info" className="size-4" /><span className="sr-only">Info</span></button>}
				</div>
			)}
		</CardShell>
	)
}
