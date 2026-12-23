import { HeadContent, Scripts } from "@tanstack/react-router";
import { PENDING_VIEW_SCRIPT } from "#/lib/sharedLink";
import { THEME_SCRIPT } from "#/lib/theme";

export function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		// The head scripts set data-theme and data-view-pending before hydration.
		<html lang="en" suppressHydrationWarning>
			<head>
				{/* oxlint-disable-next-line react/no-danger -- static script, no user input */}
				<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
				{/* oxlint-disable-next-line react/no-danger -- static script, no user input */}
				<script dangerouslySetInnerHTML={{ __html: PENDING_VIEW_SCRIPT }} />
				<HeadContent />
			</head>
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	);
}
