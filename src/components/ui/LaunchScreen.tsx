export function LaunchScreen() {
	return (
		<div className="launch-screen" role="status" aria-label="Loading Fitness Tracker">
			<div className="launch-screen__content">
				<div className="launch-screen__icon">
					<img src="/icon-192x192.png" alt="" width={72} height={72} />
				</div>
				<span>TRAK<span className="launch-screen__accent">.FIT</span></span>
				<div className="launch-screen__progress" aria-hidden="true"><span /></div>
				<div className="launch-screen__messages" aria-hidden="true">
					<span>Getting things ready<span className="launch-screen__dots">...</span></span>
					<span>Preparing your dashboard<span className="launch-screen__dots">...</span></span>
					<span>Almost there<span className="launch-screen__dots">...</span></span>
				</div>
			</div>
		</div>
	);
}
