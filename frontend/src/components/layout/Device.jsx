// display device info
export function Device({ system }) {
	if (!system) return null
	const gpu = system.backend && !['CPU', 'none'].includes(system.backend)
	const text = system.backend === 'none' ? 'PyTorch missing' : gpu ? `${system.backend} · ${system.name}${system.vram_gb ? ` · ${system.vram_gb} GB` : ''}` : 'CPU mode'
	return (
		<span 
			title={`torch ${system.torch || 'n/a'}`}
			className="flex min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-muted"
		>
			<span className={`size-2 shrink-0 rounded-full ${gpu ? 'bg-ok' : 'bg-warn'}`} />
			<span className="truncate">{text}</span>
		</span>
	)
}
