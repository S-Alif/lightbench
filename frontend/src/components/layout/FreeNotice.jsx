// slim strip shown at the top of every page, including the login page
export function FreeNotice() {
	return (
		<div className="border-b border-line bg-sunken px-4 py-2 text-center text-xs leading-5 text-muted sm:text-[13px]">
			Lightbench is free and not for sale. If you paid for it, you got scammed.{' '}
			<a href="https://github.com/S-Alif/lightbench" target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline underline-offset-2 hover:text-accent">
				github.com/S-Alif/lightbench
			</a>
		</div>
	)
}
