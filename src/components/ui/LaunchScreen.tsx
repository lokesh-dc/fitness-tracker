export function LaunchScreen() {
	return (
		<div className="launch-screen" role="status" aria-label="Loading Fitness Tracker">
			<div className="launch-screen__content">
				<img src="/icon-192x192.png" alt="" width={72} height={72} />
				<span>TRAK<span className="launch-screen__accent">.FIT</span></span>
				<span className="launch-screen__loader" aria-hidden="true" />
			</div>
		</div>
	);
}
