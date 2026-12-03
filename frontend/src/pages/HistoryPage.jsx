import { useCallback, useEffect, useState } from 'react'
import { api } from '../api/client.js'
import { JobCard } from '../components/cards/JobCard.jsx'
import { LostJobCard } from '../components/cards/LostJobCard.jsx'
import { Page } from '../components/layout/Workspace.jsx'
import { Seg } from '../components/ui/Seg.jsx'
import Icon from '../components/icons/Icon.jsx'
import DeleteDialog from '../components/jobs/DeleteDialog.jsx'
import { btn } from '../components/ui/buttonStyles.js'
import { useToast } from '../components/ui/Toast.jsx'
import { navigateTo } from '../hooks/useRoute.js'
import { copyText } from '../lib/clipboard.js'
import { fmtBytes, plural } from '../lib/format.js'

const TABS = [['all', 'All'], ['image', 'Images'], ['video', 'Videos']]

// job history display
export default function HistoryPage({ system }) {
	const [data, setData] = useState(null)
	const [error, setError] = useState('')
	const [tab, setTab] = useState('all')
	const [del, setDel] = useState(null)
	const toast = useToast()

	const load = useCallback(() => api.jobs().then(setData).catch((loadError) => setError(loadError.message)), [])

	useEffect(() => {
		load() 
	}, [load])

	// keep the list fresh while something is still processing
	const anyActive = data?.jobs.some((job) => job.status === 'running' || job.status === 'queued')
	useEffect(() => { 
		if (!anyActive) return
		const intervalId = setInterval(load, 2000)
		return () => clearInterval(intervalId) 
	}, [anyActive, load])

	const jobs = (data?.jobs || []).filter((job) => tab === 'all' || job.kind === tab)
	const lost = tab === 'all' ? (data?.unreachable || []) : []
	const removeLost = (job) => {
		if (!window.confirm('Remove this job from the list? No files are deleted. You can add the path back in job-locations.json later.')) return
		api.remove(job.id).then(() => { toast('Removed from the list'); load() }).catch((removeError) => toast(removeError.message, 'bad'))
	}
	const totalBytes = (data?.jobs || []).reduce((total, job) => total + job.total_bytes, 0)

	return (
		<Page
			title="History"
			description={data ? `${plural(data.jobs.length, 'job')} · ${fmtBytes(totalBytes)} on disk${data.unreachable?.length ? ` · ${data.unreachable.length} unreachable` : ''}` : 'Loading…'}
			actions={
				<>
					<Seg label="Show" value={tab} onChange={setTab} options={TABS} />
					<button type="button" className={btn('primary', 'sm')} onClick={() => navigateTo('')}><Icon name="plus" className="size-4" />New job</button>
				</>
			}
		>
			{data && (
				<div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
					<Icon name="folder" className="size-4 shrink-0" />
					<span>Stored in</span>
					<code className="min-w-0 break-all font-mono text-xs text-ink">{data.data_dir}</code>
					<button type="button" className="font-medium text-accent hover:underline" onClick={async () => toast((await copyText(data.data_dir)) ? 'Path copied' : 'Could not copy', 'ok')}>Copy</button>
				</div>
			)}

			{error && <p className="rounded-lg bg-bad/10 p-4 text-bad" role="alert">{error}</p>}

			{data && jobs.length === 0 && lost.length === 0 && (
				<div className="grid min-h-[22rem] place-items-center rounded-xl border border-dashed border-line px-6 py-16 text-center">
					<div className="space-y-2">
						<Icon name="history" className="mx-auto size-8 text-muted" />
						<p className="text-lg font-semibold">{data.jobs.length ? `No ${tab} jobs yet` : 'Nothing here yet'}</p>
						<p className="mx-auto max-w-sm text-sm text-muted">Finished jobs show up here so you can come back and download them again.</p>
						<button type="button" className={btn('primary', 'md', 'mt-4')} onClick={() => navigateTo('')}><Icon name="plus" className="size-4" />Start a job</button>
					</div>
				</div>
			)}

			{(jobs.length > 0 || lost.length > 0) && (
				<ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5">
					{jobs.map((job) => (
						<li key={job.id} className="min-w-0">
							<JobCard job={job} onOpen={() => navigateTo(`job/${job.id}`)} onDelete={() => setDel(job)} />
						</li>
					))}
					{lost.map((job) => (
						<li key={job.id} className="min-w-0">
							<LostJobCard job={job} onRetry={load} onRemove={() => removeLost(job)} />
						</li>
					))}
				</ul>
			)}

			{/* delete dialog */}
			<DeleteDialog
				job={del}
				onClose={() => setDel(null)}
				onDeleted={() => { setDel(null); load() }}
			/>
		</Page>
	)
}
