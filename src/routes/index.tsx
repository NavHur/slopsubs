import {
	createFileRoute,
	type SearchSchemaInput,
} from "@tanstack/react-router";
import { ValuePage } from "#/components/page/ValuePage";
import { parseViewSearch, type ViewSearch } from "#/lib/view";

export const Route = createFileRoute("/")({
	validateSearch: (search: Partial<ViewSearch> & SearchSchemaInput) =>
		parseViewSearch(search),
	component: ValuePage,
});
