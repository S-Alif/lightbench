import { useCallback, useEffect, useState } from 'react'
import { LOCKED_EVENT, api } from './api/client.js'
import { Logo } from './components/layout/Logo.jsx'
import Icon from './components/icons/Icon.jsx'
import { Banner } from './components/layout/Banner.jsx'
import { FreeNotice } from './components/layout/FreeNotice.jsx'
import { Device } from './components/layout/Device.jsx'
import { btn } from './components/ui/buttonStyles.js'
import { ToastProvider } from './components/ui/Toast.jsx'
import { DEFAULTS, fromPayload } from './features/settings/defaults.js'
import { useStored } from './hooks/usePersistentState.js'
import { navigateTo, useHashRoute } from './hooks/useRoute.js'
import HistoryPage from './pages/HistoryPage.jsx'
import JobDetailPage from './pages/JobDetailPage.jsx'
import VectorizePage from './pages/VectorizePage.jsx'
import ToolsPage from './pages/ToolsPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import NewJobPage from './pages/NewJobPage.jsx'

// main app
export default function App() {
	const route = useHashRoute()
	const [theme, setTheme] = useStored('upscaler.theme', 'dark')
	const [opts, setOpts] = useStored('upscaler.options.v2', DEFAULTS)
	const [system, setSystem] = useState(null)
	const [models, setModels] = useState([])
	const [modelsDir, setModelsDir] = useState('')
	const [refreshing, setRefreshing] = useState(false)
	const [run, setRun] = useState(null)       // { phase: uploading|processing|done|error, upload, job, error }
	const [jobCount, setJobCount] = useState(null)
	const [auth, setAuth] = useState(null)      // { required, authenticated, local } from the server

	// is a password needed, and has this browser entered it?
	useEffect(() => { api.authStatus().then(setAuth).catch(() => setAuth({ required: false, authenticated: true, local: true })) }, [])
	useEffect(() => {
		const lock = () => setAuth((current) => (current ? { ...current, authenticated: false } : current))
		window.addEventListener(LOCKED_EVENT, lock)
		return () => window.removeEventListener(LOCKED_EVENT, lock)
	}, [])
	const ready = Boolean(auth?.authenticated)

	// theme changer
	useEffect(() => {
		const rootElement = document.documentElement
		theme === 'system' ? rootElement.removeAttribute('data-theme') : rootElement.setAttribute('data-theme', theme)
	}, [theme])
	const isDark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)

	// refresh models
	const refreshModels = useCallback(async () => {
		setRefreshing(true)
		try { 
			const modelsResponse = await api.models()
			setModels(modelsResponse.models)
			setModelsDir(modelsResponse.dir) 
		} 
		catch { /* server down */ }
		setTimeout(() => setRefreshing(false), 400)
	}, [])

	// check backend and connect
	useEffect(() => {
		if (!ready) return
		api.system().then(setSystem).catch(() => setSystem({ error: 'Cannot reach the server', backend: 'none' }))
		refreshModels()
		// re-attach to a job that is still running (page was reloaded)
		api.jobs().then(async (jobsResponse) => {
			setJobCount(jobsResponse.jobs.length)
			const act = jobsResponse.jobs.find((job) => job.status === 'running' || job.status === 'queued')
			if (act) setRun({ phase: 'processing', upload: 1, job: await api.job(act.id) })
		}).catch(() => { })
	}, [refreshModels, ready])

	useEffect(() => { if (ready) api.jobs().then((jobsResponse) => setJobCount(jobsResponse.jobs.length)).catch(() => { }) }, [ready, route.page, route.id, run?.phase])

	// poll the running job
	useEffect(() => {
		if (run?.phase !== 'processing') return
		let stop = false, pollTimer
		const id = run.job.id
		const tick = async () => {
			try {
				const latestJob = await api.job(id)
				if (stop) return
				const active = latestJob.status === 'running' || latestJob.status === 'queued'
				setRun((currentRun) => (currentRun ? { ...currentRun, job: latestJob, phase: active ? 'processing' : 'done' } : currentRun))
				if (!active) return
			} catch {
				if (!stop) setRun((currentRun) => (currentRun ? { ...currentRun, phase: 'error', error: 'Lost the connection to the server. Is the app still running?' } : currentRun))
				return
			}
			pollTimer = setTimeout(tick, 600)
		}
		pollTimer = setTimeout(tick, 250)
		return () => { stop = true; clearTimeout(pollTimer) }
	}, [run?.phase, run?.job?.id]) // eslint-disable-line react-hooks/exhaustive-deps

	
	const startRun = async (files, payload, edits) => {
		setRun({ phase: 'uploading', upload: 0 })
		try {
			const job = await api.create(files.map((pickedFile) => pickedFile.file), payload, edits, (uploadFraction) => setRun((currentRun) => (currentRun ? { ...currentRun, upload: uploadFraction } : currentRun)))
			setRun({ phase: 'processing', upload: 1, job })
			return true
		} catch (error) {
			setRun({ phase: 'error', error: error.message })
			return false
		}
	}

	const logOut = async () => {
		await api.logout().catch(() => { })
		setRun(null)
		setAuth((current) => ({ ...current, authenticated: false }))
	}

	if (!auth) return null
	if (!auth.authenticated) return <><FreeNotice /><LoginPage onLoggedIn={() => window.location.reload()} /></>

	const page = route.page
	const navItems = [
		{ href: '/', label: 'New job', short: 'New', icon: 'plus', active: page === 'new' },
		{ href: '/tools', label: 'Tools', short: 'Tools', icon: 'image', active: page === 'tools' },
		{ href: '/vectorize', label: 'Vectorizer', short: 'Vector', icon: 'vector', active: page === 'vectorize' },
		{ href: '/history', label: 'History', short: 'History', icon: 'history', active: page === 'history' || page === 'job', count: jobCount },
	]
	const themeButton = (
		<button type="button" onClick={() => setTheme(isDark ? 'light' : 'dark')} aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'} className={btn('ghost', 'sm', 'px-2')}>
			<Icon name={isDark ? 'sun' : 'moon'} className="size-4.5" />
		</button>
	)

	return (
		<ToastProvider>
			<a href="#content" className="skip-link">Skip to content</a>
			<div className="md:flex md:h-dvh md:flex-col md:overflow-hidden">
			<FreeNotice />

			{/* phone: slim top bar, tabs at the bottom */}
			<header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur md:hidden">
				<a href="/" aria-label="Lightbench home" className="flex items-center gap-2.5 font-semibold tracking-tight"><Logo className="size-7" />Lightbench</a>
				{themeButton}
			</header>

			<div className="md:flex md:min-h-0 md:flex-1">
				{/* desktop: sidebar, the way editors and dev tools do it */}
				<aside className="hidden shrink-0 border-r border-line md:flex md:w-56 md:flex-col md:gap-6 md:overflow-y-auto md:px-3 md:py-5">
					<a href="/" aria-label="Lightbench home" className="flex items-center gap-2.5 px-2 text-[15px] font-semibold tracking-tight"><Logo className="size-7" />Lightbench</a>
					<nav className="flex flex-col gap-0.5" aria-label="Main">
						{navItems.map((item) => (
							<a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
								className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors ${item.active ? 'bg-sunken text-ink' : 'text-muted hover:bg-sunken/70 hover:text-ink'}`}>
								<Icon name={item.icon} className={`size-4 ${item.active ? 'text-accent' : ''}`} />
								<span className="flex-1">{item.label}</span>
								{item.count > 0 && <span className="tnum text-xs text-muted">{item.count}</span>}
							</a>
						))}
					</nav>
					<div className="mt-auto space-y-1 border-t border-line pt-3">
						<Device system={system} />
						<div className="flex items-center justify-between">
							{themeButton}
							{auth.required && !auth.local && <button type="button" onClick={logOut} className={btn('ghost', 'sm')}>Log out</button>}
						</div>
					</div>
				</aside>

			{/* main content */}
			<main id="content" tabIndex={-1} className="min-w-0 pb-24 outline-none md:flex md:min-h-0 md:flex-1 md:flex-col md:pb-0">
				{(system?.error || (system && !system.error && system.backend === 'CPU')) && (
					<div className="px-4 pt-4 sm:px-6 lg:px-8 md:shrink-0 [&>p]:mb-0">
						{system.error ? <Banner>{system.error}</Banner> : <Banner tone="info">No GPU detected, so everything runs on the CPU. It works, just slowly, especially for video.</Banner>}
					</div>
				)}

				{page === 'history' && <HistoryPage system={system} />}
				{page === 'vectorize' && <VectorizePage />}
				{page === 'tools' && <ToolsPage system={system} />}
				{page === 'job' && route.id && <JobDetailPage id={route.id} system={system} models={models} onReuse={(saved) => setOpts((current) => ({ ...fromPayload(saved), location: current.location }))} />}
				{(page === 'new' || !['history', 'job', 'vectorize', 'tools'].includes(page)) && (
					<NewJobPage 
						opts={opts} 
						setOpts={setOpts} 
						models={models} 
						modelsDir={modelsDir} 
						onRefreshModels={refreshModels}
						refreshing={refreshing} 
						system={system} 
						onStart={startRun} 
						run={run}
						onCancelRun={() => run?.job && api.cancel(run.job.id)}
						onViewRun={() => { const id = run.job.id; setRun(null); navigateTo(`job/${id}`) }}
						onDismissRun={() => setRun(null)}
					/>
				)}
			</main>
			</div>
			</div>
			{/* phone tab bar: big targets at the thumb */}
			<nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden" aria-label="Main">
				<div className="mx-auto grid max-w-md grid-cols-4">
					{navItems.map((item) => (
						<a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined} className={`flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition ${item.active ? 'text-accent' : 'text-muted active:text-ink'}`}>
							<span className={`relative grid h-7 w-12 place-items-center rounded-lg transition-colors ${item.active ? 'bg-accent/15' : ''}`}>
								<Icon name={item.icon} className="size-5" />
								{item.count > 0 && <span className="tnum absolute -right-1 -top-1 min-w-4 rounded-full bg-accent px-1 text-center text-[10px] leading-4 text-accent-ink">{item.count}</span>}
							</span>
							{item.short}
						</a>
					))}
				</div>
			</nav>
		</ToastProvider>
	)
}
