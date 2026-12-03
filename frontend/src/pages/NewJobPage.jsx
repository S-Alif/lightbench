import { useCallback, useEffect, useRef, useState } from 'react'
import { CropEditor } from '../features/editor/CropEditor.jsx'
import { editedSize } from '../features/editor/editMath.js'
import MetadataDialog from '../features/metadata/MetadataDialog.jsx'
import { api } from '../api/client.js'
import { PickedCard } from '../components/cards/PickedCard.jsx'
import { ResultCard } from '../components/cards/ResultCard.jsx'
import { Workspace } from '../components/layout/Workspace.jsx'
import RunPanel from '../components/jobs/RunPanel.jsx'
import { fileState } from '../lib/runStats.js'
import Icon from '../components/icons/Icon.jsx'
import { btn } from '../components/ui/buttonStyles.js'
import { toPayload } from '../features/settings/defaults.js'
import Settings from '../features/settings/Settings.jsx'
import { plural } from '../lib/format.js'
import { IMG_EXT, VID_EXT, kindOf, readMediaSize } from '../lib/media.js'
import { modelLabel, modelProblem } from '../lib/models.js'

let uid = 0

export default function NewJobPage({ 
	opts, 
	setOpts, 
	models, 
	modelsDir, 
	onRefreshModels, 
	refreshing, 
	system, 
	onStart,
	run,
	onCancelRun,
	onViewRun,
	onDismissRun
}) {
	const [files, setFiles] = useState([])
	const [notice, setNotice] = useState('')
	const [over, setOver] = useState(false)
	const [edits, setEdits] = useState({})            // crop and rotate per picked file id
	const [editingId, setEditingId] = useState(null)
	const [infoFile, setInfoFile] = useState(null)       // the picked file whose details are open
	const input = useRef(null)
	const filesRef = useRef(files)
	filesRef.current = files
	const runRef = useRef(run)
	runRef.current = run                 // while a job is on screen the file list is locked

	const lock = files[0]?.kind || null     // a job is all images or all videos, never both

	// the watermark preview copies the proportions of the first picked file
	const [firstFileSize, setFirstFileSize] = useState(null)
	const firstFile = files[0]
	useEffect(() => {
		if (!firstFile) { setFirstFileSize(null); return }
		let cancelled = false
		readMediaSize(firstFile.url, firstFile.kind)
			.then((size) => { if (!cancelled) setFirstFileSize(size) })
			.catch(() => { if (!cancelled) setFirstFileSize(null) })
		return () => { cancelled = true }
	}, [firstFile?.id, firstFile?.url, firstFile?.kind])

	const add = useCallback((list) => {
		if (runRef.current) return
		let kind = filesRef.current[0]?.kind || null
		const picked = []
		let unsupported = 0, mixed = 0
		for (const file of [...list]) {
			const fileKind = kindOf(file.name)
			if (!fileKind) { 
				unsupported++
				continue 
			}
			
			kind = kind || fileKind
			if (fileKind !== kind) { 
				mixed++
				continue 
			}
			picked.push({ id: ++uid, file, kind: fileKind, url: URL.createObjectURL(file) })
		}
		const msgs = []
		if (mixed) msgs.push(`${plural(mixed, 'file')} skipped: images and videos can't be processed in the same job. Clear the list to switch type.`)
		if (unsupported) msgs.push(`${plural(unsupported, 'file')} skipped: unsupported format.`)
		setNotice(msgs.join(' '))
		if (picked.length) setFiles((cur) => [...cur, ...picked])
	}, [])

	// removing a file
	const remove = (id) => {
		setEdits((cur) => { const { [id]: dropped, ...rest } = cur; return rest })
		removeFile(id)
	}
	const removeFile = (id) => setFiles((cur) => {
		cur.filter((pickedFile) => pickedFile.id === id).forEach((pickedFile) => URL.revokeObjectURL(pickedFile.url))
		return cur.filter((pickedFile) => pickedFile.id !== id)
	})

	// clear everything
	const clear = () => { 
		files.forEach((pickedFile) => URL.revokeObjectURL(pickedFile.url))
		setFiles([]) 
		setEdits({})
		setNotice('') 
	}
	useEffect(() => () => filesRef.current.forEach((pickedFile) => URL.revokeObjectURL(pickedFile.url)), [])

	// paste an image from the clipboard
	useEffect(() => {
		const handlePaste = (pasteEvent) => { const pastedFiles = [...(pasteEvent.clipboardData?.files || [])]; if (pastedFiles.length) add(pastedFiles) }
		window.addEventListener('paste', handlePaste)
		return () => window.removeEventListener('paste', handlePaste)
	}, [add])

	const problem = modelProblem(opts, models)
	const wmMissing = opts.wm_on && !opts.wm.text.trim()
	const noFfmpeg = lock === 'video' && system && !system.ffmpeg
	const noTorch = opts.scale > 1 && system?.backend === 'none'
	const blocker = problem || (wmMissing && 'Enter the watermark text, or turn the watermark off.') ||
		(noFfmpeg && "FFmpeg wasn't found, so videos can't be processed. Run python setup.py.") ||
		(noTorch && 'PyTorch is not installed. Run python setup.py, or set Upscale to Off.') || ''

	const start = async () => {
		await onStart(files, toPayload(opts), files.map((pickedFile) => edits[pickedFile.id] || null))
	}

	// after a finished job, clear the list so a new batch can start
	const startNewBatch = () => { clear(); onDismissRun() }

	const accept = lock === 'image' ? 'image/*' : lock === 'video' ? 'video/*,.mkv' : 'image/*,video/*,.mkv'
	const summary = [
		files.length ? plural(files.length, lock) : 'No files yet',
		opts.scale > 1 ? `${modelLabel(opts, models)} · ${opts.scale}×` : 'No upscaling',
		lock === 'video' ? 'MP4' : opts.fmt.toUpperCase(),
		opts.wm_on && opts.wm.text.trim() ? 'watermark' : null,
	].filter(Boolean).join('  ·  ')

	const gridCls = 'grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-4'
	return (
		<>
			<Workspace
				title="New job"
				description="Add images or videos, choose how to upscale them, and optionally stamp a watermark. Everything stays on this computer."
				actions={files.length > 0 && !run && <button type="button" className={btn('ghost', 'sm')} onClick={clear}>Clear all</button>}
				panelTitle="Job settings"
				panel={
					<Settings
						opts={opts}
						setOpts={setOpts}
						models={models}
						modelsDir={modelsDir}
						onRefreshModels={onRefreshModels}
						refreshing={refreshing}
						disabled={Boolean(run)}
						local={Boolean(system?.local)}
						sourceSize={firstFileSize && editedSize(firstFileSize.width, firstFileSize.height, edits[firstFile?.id])}
					/>
				}
				panelFooter={!run && (
					<>
						<div className="min-w-0">
							<p className="tnum text-sm font-medium">{summary}</p>
							{blocker && files.length > 0 && <p className="mt-1 text-[13px] text-bad">{blocker}</p>}
						</div>
						<button type="button" className={btn('primary', 'lg', 'w-full')} disabled={!files.length || !!blocker} onClick={start}>
							<Icon name="sparkles" className="size-5" />{files.length ? `Process ${plural(files.length, lock)}` : 'Add files to start'}
						</button>
					</>
				)}
			>
				{run && <RunPanel run={run} onCancel={onCancelRun} onView={onViewRun} onNewBatch={startNewBatch} onDismiss={onDismissRun} />}

				{/* file input */}
				{!run && (
					<div
						role="button" tabIndex={0} aria-label="Add files"
						onClick={() => input.current.click()}
						onKeyDown={(event) => (event.key === 'Enter' || event.key === ' ') && (event.preventDefault(), input.current.click())}
						onDragOver={(event) => { event.preventDefault(); setOver(true) }}
						onDragLeave={() => setOver(false)}
						onDrop={(event) => { event.preventDefault(); setOver(false); add(event.dataTransfer.files) }}
						className={`cursor-pointer rounded-xl border border-dashed transition-colors ${over ? 'border-accent bg-accent/10' : 'border-line bg-surface/60 hover:border-accent/60 hover:bg-surface'} ${files.length ? 'flex items-center gap-4 px-4 py-3.5' : 'grid min-h-[22rem] place-items-center px-6 py-16 text-center md:min-h-[calc(100dvh-16rem)]'}`}>
						<input ref={input} type="file" hidden multiple accept={accept} onChange={(event) => { add(event.target.files); event.target.value = '' }} />
						{files.length ? (
							<>
								<span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent"><Icon name="plus" className="size-5" /></span>
								<div className="min-w-0">
									<p className="text-sm font-medium">Add more {lock}s</p>
									<p className="text-xs text-muted">Drop them here or click to browse</p>
								</div>
							</>
						) : (
							<div className="space-y-4">
								<span className="mx-auto grid size-14 place-items-center rounded-xl bg-accent/15 text-accent"><Icon name="upload" className="size-7" /></span>
								<div>
									<p className="text-lg font-semibold">Drop images or videos here</p>
									<p className="mt-1 text-sm text-muted">or click to browse · paste works too</p>
								</div>
								<p className="mx-auto max-w-md text-xs text-muted">
									{IMG_EXT.map((event) => event.slice(1)).join(', ')} · {VID_EXT.map((event) => event.slice(1)).join(', ')}
								</p>
							</div>
						)}
					</div>
				)}

				{notice && (
					<p role="alert" className="flex gap-3 rounded-lg bg-surface p-3.5 text-sm ring-1 ring-line">
						<Icon name="alert" className="mt-0.5 size-4 shrink-0 text-warn" />{notice}
					</p>
				)}

				{files.length > 0 && (
					<ul className={gridCls}>
						{files.map((pickedFile, index) => <li key={pickedFile.id} className="min-w-0"><PickedCard pickedFile={pickedFile} edited={Boolean(edits[pickedFile.id])} state={fileState(run, index)} onEdit={() => setEditingId(pickedFile.id)} onInfo={() => setInfoFile(pickedFile)} onRemove={() => remove(pickedFile.id)} /></li>)}
					</ul>
				)}
				{/* the page was left and reopened mid-job, so the picked files are gone: show the job's own cards */}
				{run?.job && files.length === 0 && (
					<ul className={gridCls}>
						{run.job.items.map((item) => <li key={item.id} className="min-w-0"><ResultCard jobId={run.job.id} item={item} /></li>)}
					</ul>
				)}
			</Workspace>
			{infoFile && <MetadataDialog title={infoFile.file.name} load={() => api.inspect(infoFile.file)} onClose={() => setInfoFile(null)} />}
			{editingId && (
				<CropEditor
					pickedFile={files.find((pickedFile) => pickedFile.id === editingId)}
					edit={edits[editingId]}
					onClose={() => setEditingId(null)}
					onApply={(edit) => {
						setEdits((cur) => { const next = { ...cur }; if (edit) next[editingId] = edit; else delete next[editingId]; return next })
						setEditingId(null)
					}}
				/>
			)}
		</>
	)
}
