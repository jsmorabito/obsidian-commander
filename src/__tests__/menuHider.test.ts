import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { Menu, MenuItem } from "obsidian";
import CommanderPlugin from "../main";
import MenuHiderManager, {
	compileMatchers,
	isInvalidPattern,
	isSlashWrapped,
	MenuScope,
	titleMatches,
} from "../manager/menuHiderManager";

function matches(patterns: string[], title: string): boolean {
	return titleMatches(title, compileMatchers(patterns));
}

describe("compileMatchers / titleMatches", () => {
	it("matches an exact name case-insensitively", () => {
		expect(matches(["Copy"], "copy")).toBe(true);
		expect(matches(["copy"], "COPY")).toBe(true);
		expect(matches(["Copy"], "Copy path")).toBe(false);
	});

	it("does not substring-match plain entries", () => {
		expect(matches(["Open"], "Open in default app")).toBe(false);
	});

	it("treats a slash-wrapped entry as a regular expression", () => {
		expect(matches(["/^Open in default app$/"], "Open in default app")).toBe(
			true
		);
		expect(matches(["/^paste/i"], "Paste as plain text")).toBe(true);
		expect(matches(["/Paste/"], "Paste as plain text")).toBe(true);
		expect(matches(["/paste/"], "Paste as plain text")).toBe(false); // no i flag, capital P
	});

	it("ignores blank and whitespace-only entries", () => {
		expect(compileMatchers(["", "   ", "\t"])).toHaveLength(0);
	});

	it("trims entries before compiling", () => {
		expect(matches(["  Copy  "], "copy")).toBe(true);
	});

	it("drops an uncompilable regex instead of throwing", () => {
		expect(() => compileMatchers(["/(/"])).not.toThrow();
		expect(compileMatchers(["/(/"])).toHaveLength(0);
	});

	it("drops an empty-body regex instead of matching everything", () => {
		expect(compileMatchers(["//"])).toHaveLength(0);
		expect(matches(["//"], "Copy")).toBe(false);
		expect(matches(["/ /"], "a b")).toBe(true); // a space body is still valid
	});

	it("returns false for an empty title", () => {
		expect(matches(["/.*/"], "")).toBe(false);
	});

	it("combines multiple patterns", () => {
		const list = ["Copy", "/^paste/i"];
		expect(matches(list, "Copy")).toBe(true);
		expect(matches(list, "Paste")).toBe(true);
		expect(matches(list, "Cut")).toBe(false);
	});
});

describe("isInvalidPattern", () => {
	it("flags a slash-wrapped entry that does not compile", () => {
		expect(isInvalidPattern("/(/")).toBe(true);
		expect(isInvalidPattern("/a{2,1}/")).toBe(true);
	});

	it("flags an empty-body regex literal", () => {
		expect(isInvalidPattern("//")).toBe(true);
		expect(isInvalidPattern("  //  ")).toBe(true);
		expect(isInvalidPattern("//gi")).toBe(true);
	});

	it("accepts a valid regex literal", () => {
		expect(isInvalidPattern("/^Open in default app$/i")).toBe(false);
		expect(isInvalidPattern("/ /")).toBe(false);
	});

	it("treats a plain string as valid (not a regex literal)", () => {
		expect(isInvalidPattern("Copy")).toBe(false);
		expect(isInvalidPattern("Paste (plain)")).toBe(false);
	});
});

describe("isSlashWrapped", () => {
	it("recognises a regex literal, trimmed", () => {
		expect(isSlashWrapped("/foo/i")).toBe(true);
		expect(isSlashWrapped("  /foo/  ")).toBe(true);
		expect(isSlashWrapped("//")).toBe(true);
	});

	it("rejects plain strings", () => {
		expect(isSlashWrapped("Copy")).toBe(false);
		expect(isSlashWrapped("/only-one-slash")).toBe(false);
		expect(isSlashWrapped("/bad/flags-x")).toBe(false);
	});
});

describe("MenuHiderManager", () => {
	const SEPARATOR = "---";
	let cleanups: (() => void)[];

	beforeEach(() => {
		cleanups = [];
	});

	afterEach(() => {
		// Undo the patches on Menu and MenuItem.
		for (const cleanup of cleanups) cleanup();
	});

	function createManager(
		hide: Partial<Record<MenuScope, string[]>>
	): MenuHiderManager {
		return new MenuHiderManager({
			settings: {
				hide: { editorMenuItems: [], fileMenuItems: [], ...hide },
			},
			register: (cleanup: () => void) => cleanups.push(cleanup),
		} as unknown as CommanderPlugin);
	}

	function createMenu(titles: string[], parentMenu?: Menu): Menu {
		const items = titles.map((title) => {
			if (title === SEPARATOR) return {};
			const item = new (MenuItem as unknown as new () => MenuItem)();
			item.setTitle(title);
			return item;
		});
		return Object.assign(new Menu(), { items, parentMenu });
	}

	/** Show the menu and return the titles that are left in it. */
	function show(menu: Menu): string[] {
		menu.showAtMouseEvent(new MouseEvent("contextmenu"));
		return (menu.items as { __cmdrMenuItemTitle?: string }[]).map(
			(item) => item.__cmdrMenuItemTitle ?? SEPARATOR
		);
	}

	// Right-clicking a link in the editor fires `file-menu` and then
	// `editor-menu` with the same menu (issue #223).
	it.each<[string, MenuScope[]]>([
		["file-menu, then editor-menu", ["fileMenuItems", "editorMenuItems"]],
		["editor-menu, then file-menu", ["editorMenuItems", "fileMenuItems"]],
	])("applies both hide lists to a menu from %s", (_name, scopes) => {
		const manager = createManager({
			editorMenuItems: ["Paste"],
			fileMenuItems: ["Rename"],
		});
		const menu = createMenu(["Open", "Rename", SEPARATOR, "Copy", "Paste"]);
		for (const scope of scopes) manager.tag(menu, scope);

		expect(show(menu)).toEqual(["Open", SEPARATOR, "Copy"]);
	});

	it("applies both hide lists to a submenu of such a menu", () => {
		const manager = createManager({
			editorMenuItems: ["Paste"],
			fileMenuItems: ["Rename"],
		});
		const parent = createMenu(["More"]);
		manager.tag(parent, "fileMenuItems");
		manager.tag(parent, "editorMenuItems");

		expect(show(createMenu(["Rename", "Copy", "Paste"], parent))).toEqual([
			"Copy",
		]);
	});

	it("lists the titles of such a menu for both scopes", () => {
		const manager = createManager({});
		const menu = createMenu(["Rename", "Copy"]);
		manager.tag(menu, "fileMenuItems");
		manager.tag(menu, "editorMenuItems");
		show(menu);

		expect(manager.getSeen("fileMenuItems")).toEqual(["Copy", "Rename"]);
		expect(manager.getSeen("editorMenuItems")).toEqual(["Copy", "Rename"]);
	});

	it.each<[MenuScope, string[]]>([
		["fileMenuItems", ["Copy", "Paste"]],
		["editorMenuItems", ["Rename", "Copy"]],
	])("applies only its own list to a menu tagged %s", (scope, expected) => {
		const manager = createManager({
			editorMenuItems: ["Paste"],
			fileMenuItems: ["Rename"],
		});
		const menu = createMenu(["Rename", "Copy", "Paste"]);
		manager.tag(menu, scope);

		expect(show(menu)).toEqual(expected);
	});

	it("leaves an untagged menu alone", () => {
		const manager = createManager({ fileMenuItems: ["Rename"] });

		expect(show(createMenu(["Rename", "Copy"]))).toEqual([
			"Rename",
			"Copy",
		]);
		expect(manager.getSeen("fileMenuItems")).toEqual([]);
	});
});
