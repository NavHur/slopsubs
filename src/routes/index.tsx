import { createFileRoute } from "@tanstack/react-router";
import { ValuePage } from "#/components/page/ValuePage";
import { parseViewSearch } from "#/lib/view";

export const Route = createFileRoute("/")({
	validateSearch: parseViewSearch,
	component: ValuePage,
});
