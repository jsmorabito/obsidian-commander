import { describe, it, expect, vi } from "vitest";
import { FuzzySuggestModal } from "obsidian";
import AddCommandModal from "../ui/addCommandModal";
import type CommanderPlugin from "../main";
import type { CommandIconPair } from "../types";

vi.mock("src/l10n", () => ({ default: (s: string): string => s }));

// The shared Obsidian mock has no modal chrome.
Object.assign(FuzzySuggestModal.prototype, {
	setPlaceholder: vi.fn(),
	setInstructions: vi.fn(),
});

const plugin = {
	app: {
		commands: {
			commands: {
				"editor:toggle-bold": { id: "editor:toggle-bold", name: "Bold" },
				"editor:insert-mathjax": { id: "editor:insert-mathjax", name: "Inline math" },
			},
		},
	},
} as unknown as CommanderPlugin;

const pair = (id: string): CommandIconPair => ({
	id,
	icon: "star",
	name: "Renamed",
	mode: "any",
});

const offered = (existing: CommandIconPair[]): string[] =>
	new AddCommandModal(plugin, existing).getItems().map((command) => command.id);

describe("AddCommandModal", () => {
	it("offers every command for an empty location", () => {
		expect(offered([])).toEqual(["editor:toggle-bold", "editor:insert-mathjax"]);
	});

	it("does not offer a command that the location already has", () => {
		expect(offered([pair("editor:insert-mathjax")])).toEqual(["editor:toggle-bold"]);
	});
});
