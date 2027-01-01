import { Command, setIcon, FuzzySuggestModal, FuzzyMatch } from "obsidian";
import t from "src/l10n";
import CommanderPlugin from "src/main";
import { CommandIconPair } from "src/types";

export default class AddCommandModal extends FuzzySuggestModal<Command> {
	private plugin: CommanderPlugin;
	private commands: Command[];

	/** Commands already in `existing` (the location being added to) are not offered. */
	public constructor(plugin: CommanderPlugin, existing: CommandIconPair[] = []) {
		super(plugin.app);
		this.plugin = plugin;
		const taken = new Set(existing.map((pair) => pair.id));
		this.commands = Object.values(plugin.app.commands.commands).filter(
			(command) => !taken.has(command.id)
		);
		this.setPlaceholder(t("Choose a Command to add"));

		this.setInstructions([
			{
				command: "↑↓",
				purpose: t("to navigate"),
			},
			{
				command: "↵",
				purpose: t("to choose an icon"),
			},
			{
				command: "esc",
				purpose: t("to cancel"),
			},
		]);
	}

	public async awaitSelection(): Promise<Command> {
		this.open();
		return new Promise((resolve, reject) => {
			this.onChooseItem = (item): void => resolve(item);
			//This is wrapped inside a setTimeout, because onClose is called before onChooseItem
			this.onClose = (): number =>
				window.setTimeout(() => reject(new Error("No Command selected")), 0);
		});
	}

	public renderSuggestion(item: FuzzyMatch<Command>, el: HTMLElement): void {
		el.addClass("mod-complex");
		const content = el.createDiv({ cls: "suggestion-content" });
		content.createDiv({ cls: "suggestion-title" }).setText(item.item.name);

		//Append the icon if available
		if (item.item.icon) {
			const aux = el.createDiv({ cls: "suggestion-aux" });
			setIcon(
				aux.createSpan({ cls: "suggestion-flair" }),
				item.item.icon
			);
		}
	}

	public getItems(): Command[] {
		return this.commands;
	}

	public getItemText(item: Command): string {
		return item.name;
	}

	// This will be overriden anyway, but typescript complains if it's not declared
	// eslint-disable-next-line @typescript-eslint/no-empty-function -- overridden by awaitSelection, declared only to satisfy the type
	public onChooseItem(item: Command, evt: MouseEvent | KeyboardEvent): void {}
}
