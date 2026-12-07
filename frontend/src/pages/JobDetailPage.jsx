import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { jobTitle } from '../components/cards/JobCard.jsx'
import { ResultCard } from '../components/cards/ResultCard.jsx'
import { CompareSlider } from '../components/jobs/CompareSlider.jsx'
import { Page } from '../components/layout/Workspace.jsx'
import Icon from '../components/icons/Icon.jsx'
import DeleteDialog from '../components/jobs/DeleteDialog.jsx'
import MetadataDialog from '../features/metadata/MetadataDialog.jsx'
import { CropEditor } from '../features/editor/CropEditor.jsx'
import { Badge, StatusBadge } from '../components/ui/Badge.jsx'
import { btn } from '../components/ui/buttonStyles.js'
import { Modal } from '../components/ui/Modal.jsx'
import { useToast } from '../components/ui/Toast.jsx'
import { navigateTo } from '../hooks/useRoute.js'
import { copyText } from '../lib/clipboard.js'
import { setVectorizeHandoff } from '../lib/vectorizeHandoff.js'
import { fmtBytes, fmtClock, fmtDate } from '../lib/format.js'
import { modelLabel } from '../lib/models.js'

function Viewer({ job, items, index, onIndex, onClose, onEdit, onInfo }) {
	const item = items[index]
	const [compare, setCompare] = useState(false)
	const comparing = compare && item?.kind === 'image' && item.before

	useEffect(() => {
		const key = (event) => {
			if (event.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length)
			if (event.key === 'ArrowRight') onIndex((index + 1) % items.length)
		}
		document.addEventListener('keydown', key)
		return () => document.removeEventListener('keydown', key)
	}, [index, items.length, onIndex])
	if (!item) return null

	return (
		<Modal open onClose={onClose} label={item.out_name} size="xl">
			<div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-3">
				<div className="min-w-0 flex-1 basis-full sm:basis-48">
					<p className="truncate text-lg font-semibold">{item.out_name}</p>
					<p className="tnum text-sm text-muted">{item.w ? `${item.w}×${item.h} · ` : ''}{fmtBytes(item.size)}{items.length > 1 ? ` · ${index + 1} of ${items.length}` : ''}</p>
				</div>

				{item.kind === 'image' && item.before && (
					<button type="button" onClick={() => setCompare((current) => !current)} aria-pressed={Boolean(comparing)} className={btn(comparing ? 'primary' : 'secondary', 'sm')}><Icon name="compare" className="size-4" />Compare</button>
				)}
				{item.kind === 'image' && (
					<button type="button" onClick={() => onInfo(item)} className={btn('secondary', 'sm')}><Icon name="info" className="size-4" />Details</button>
				)}
				{item.kind === 'image' && (
					<button type="button" onClick={() => onEdit(item)} className={btn('secondary', 'sm')}><Icon name="crop" className="size-4" />Edit</button>
				)}

				{/* download button */}
				<a 
					href={api.fileUrl(job.id, item.id)} 
					className={btn('primary', 'sm')}><Icon name="download" 
					className="size-4" 
				/>
					Download
				</a>

				<button 
					type="button" 
					onClick={onClose} 
					aria-label="Close" 
					className={btn('ghost', 'sm', 'px-2.5')}
				>
					<Icon name="x" className="size-5" />
				</button>
			</div>
			<div className="relative grid min-h-[40vh] place-items-center overflow-hidden rounded-2xl bg-sunken">
				{comparing
					? <div className="w-full p-3"><CompareSlider key={item.id} before={api.beforeUrl(job.id, item.id)} after={api.fileUrl(job.id, item.id, true)} width={item.w} height={item.h} alt={item.out_name} /></div>
					: item.kind === 'image'
					? <img key={item.id} src={api.fileUrl(job.id, item.id, true)} alt={item.out_name} className="max-h-[72vh] w-auto max-w-full object-contain" />
					: <video key={item.id} src={api.fileUrl(job.id, item.id, true)} controls autoPlay className="max-h-[72vh] max-w-full" />}
				{items.length > 1 && (
					<>
						<button 
							type="button" 
							aria-label="Previous" 
							onClick={() => onIndex((index - 1 + items.length) % items.length)}
							className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/75"
						>
							<Icon name="left" />
						</button>
						<button 
							type="button" 
							aria-label="Next" 
							onClick={() => onIndex((index + 1) % items.length)}
							className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur hover:bg-black/75"
						>
							<Icon name="right" />
						</button>
					</>
				)}
			</div>
		</Modal>
	)
}

// main function
export default function JobDetailPage({ id, system, models, onReuse }) {
	const [job, setJob] = useState(null)
	const [error, setError] = useState('')
	const [view, setView] = useState(null)
	const [del, setDel] = useState(false)
	const [editingItem, setEditingItem] = useState(null)
	const [infoItem, setInfoItem] = useState(null)
	const toast = useToast()
	// fetch the finished image and hand it to the vectorizer page
	const vectorizeResult = async (item) => {
		try {
			const blob = await fetch(api.fileUrl(job.id, item.id, true)).then((response) => { if (!response.ok) throw new Error(); return response.blob() })
			setVectorizeHandoff(new File([blob], item.out_name, { type: blob.type }))
			navigateTo('vectorize')
		} catch { toast('Could not load that image') }
	}

	const retry = async (itemId) => {
		try { setJob(await api.retryJob(job.id, itemId)) } catch (retryError) { toast(retryError.message, 'bad') }
	}

	const load = useCallback(() => api.job(id).then(setJob).catch((loadError) => setError(loadError.message)), [id])

	useEffect(() => { 
		setJob(null)
		setError('')
		load() 
	}, [load])

	const active = job && (job.status === 'running' || job.status === 'queued')
	useEffect(() => { if (!active) return; const intervalId = setInterval(load, 1500); return () => clearInterval(intervalId) }, [active, load])

	if (error) {
		return (
			<Page title="Job not found">
				<div className="grid min-h-72 place-items-center rounded-xl border border-dashed border-line px-6 py-16 text-center">
					<div>
						<p className="text-lg font-semibold">This job isn't here any more</p>
						<p className="mt-1 text-sm text-muted">It may have been deleted.</p>
						<button type="button" className={btn('primary', 'md', 'mt-5')} onClick={() => navigateTo('history')}>Back to history</button>
					</div>
				</div>
			</Page>
		)
	}
	if (!job) return <Page title="Job"><p className="text-muted">Loading…</p></Page>

	const jobOptions = job.options || {}
	const folder = job.path.replace(/[\\/]out$/, '')
	const done = job.items.filter((item) => item.status === 'done')
	const failed = job.items.filter((item) => item.status !== 'done')
	const retryable = job.items.filter((item) => item.retryable)
	const reuse = () => { onReuse(jobOptions); toast('Settings loaded. Add your files to use them.', 'ok'); navigateTo('') }
	const chips = [
		jobOptions.scale > 1 ? `${modelLabel(jobOptions, models)} · ${jobOptions.scale}×` : 'No upscaling',
		job.kind === 'video' ? 'MP4' : (jobOptions.fmt || '').toUpperCase(),
		jobOptions.watermark?.text ? `Watermark “${jobOptions.watermark.text}”` : null,
		jobOptions.keep_metadata ? 'Metadata kept' : 'Metadata stripped',
	].filter(Boolean)

	return (
		<>
			<Page
				back={{ label: 'History', onClick: () => navigateTo('history') }}
				title={<span className="inline-flex flex-wrap items-center gap-3"><span className="first-letter:uppercase">{jobTitle(job)}</span><StatusBadge status={job.status} /></span>}
				description={
					<>
						<p className="tnum">{fmtDate(job.created)}{job.elapsed >= 1 ? ` · took ${fmtClock(job.elapsed)}` : ''} · {fmtBytes(job.total_bytes)}</p>
						<div className="mt-2.5 flex flex-wrap gap-1.5">{chips.map((chip) => <Badge key={chip}>{chip}</Badge>)}</div>
					</>
				}
				actions={
					<>
						{retryable.length > 0 && !active && <button type="button" className={btn('secondary', 'sm')} onClick={() => retry()}><Icon name="refresh" className="size-4" />Retry {retryable.length === 1 ? 'failed file' : `${retryable.length} failed files`}</button>}
						<button type="button" className={btn('secondary', 'sm')} onClick={reuse}><Icon name="copy" className="size-4" />Reuse settings</button>
						{done.length > 0 && <a href={api.zipUrl(job.id)} className={btn('primary', 'sm')}><Icon name="download" className="size-4" />Download all ({done.length})</a>}
						<button type="button" className={btn('dangerSoft', 'sm')} disabled={active} onClick={() => setDel(true)}><Icon name="trash" className="size-4" />Delete job</button>
					</>
				}
			>
				<div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-surface px-4 py-3 ring-1 ring-line">
					<Icon name="folder" className="size-4 shrink-0 text-muted" />
					<code className="min-w-0 flex-1 basis-64 break-all font-mono text-xs">{job.path}</code>
					<button type="button" className="text-[13px] font-medium text-accent hover:underline" onClick={async () => toast((await copyText(job.path)) ? 'Path copied' : 'Could not copy')}>Copy path</button>
					{system?.local && <button type="button" className="text-[13px] font-medium text-accent hover:underline" onClick={() => api.openFolder(job.id).catch((openError) => toast(openError.message, 'bad'))}>Open folder</button>}
				</div>

				{job.items.length > 0 && (
					<ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
						{job.items.map((item) => {
							const doneIndex = done.findIndex((doneItem) => doneItem.id === item.id)
							return <li key={item.id} className="min-w-0"><ResultCard jobId={job.id} item={item} onOpen={() => setView(doneIndex)} onEdit={() => setEditingItem(item)} onInfo={() => setInfoItem(item)} onVectorize={() => vectorizeResult(item)} onRetry={() => retry(item.id)} /></li>
						})}
					</ul>
				)}
			{failed.length > 0 && done.length === 0 && !active && (
				<p className="mt-6 text-sm text-muted">Nothing was produced. The error for each file is shown on its card.</p>
			)}
			</Page>

			{view !== null && done[view] && <Viewer job={job} items={done} index={view} onIndex={setView} onClose={() => setView(null)} onEdit={setEditingItem} onInfo={setInfoItem} />}
			{infoItem && <MetadataDialog title={infoItem.out_name} load={() => api.itemMetadata(job.id, infoItem.id)} onClose={() => setInfoItem(null)} />}
			{editingItem && (
				<CropEditor
					pickedFile={{ file: { name: editingItem.out_name }, url: api.fileUrl(job.id, editingItem.id, true) }}
					applyLabel="Save as new"
					note={`${/\.(jpg|webp)$/i.test(editingItem.out_name) ? 'Saving re-encodes this file once more, so expect a tiny quality loss. ' : ''}The result is saved as a new job in History. This one stays as it is.`}
					onClose={() => setEditingItem(null)}
					onApply={async (edit) => {
						const itemToEdit = editingItem
						setEditingItem(null)
						if (!edit) { toast('Nothing was changed'); return }
						try {
							const created = await api.editResult(job.id, itemToEdit.id, edit)
							navigateTo(`job/${created.id}`)
						} catch (editError) { toast(editError.message) }
					}}
				/>
			)}
			{del && <DeleteDialog job={{ ...job, folder }} onClose={() => setDel(false)} onDeleted={() => navigateTo('history')} />}
		</>
	)
}
