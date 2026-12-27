import type { SearchAddon } from "@xterm/addon-search";
import type { Terminal } from "@xterm/xterm";

/**
 * The find bar. Like VS Code's terminal it starts at the newest output:
 * Enter goes up to older matches, Shift+Enter comes back down.
 */
export class FindBar {
  private readonly bar = document.createElement("div");
  private readonly input = document.createElement("input");
  private readonly status = document.createElement("span");
  private search: SearchAddon;

  constructor(
    private readonly term: Terminal,
    private readonly newSearch: () => SearchAddon,
    private readonly onToggle: () => void
  ) {
    this.search = this.newSearch();
    term.loadAddon(this.search);
    this.bar.id = "find";
    this.bar.hidden = true;
    this.input.type = "text";
    this.input.dir = "auto";
    this.input.placeholder = "Find";
    this.input.setAttribute("aria-label", "Find");
    this.status.setAttribute("role", "status");
    this.bar.append(
      this.input,
      this.status,
      this.button("↑", "Previous match (Enter)", () => this.find("up")),
      this.button("↓", "Next match (Shift+Enter)", () => this.find("down")),
      this.button("✕", "Close (Escape)", () => this.close())
    );
    document.body.append(this.bar);

    this.input.addEventListener("input", () => {
      // Start again from the newest output for each new query.
      this.term.clearSelection();
      this.find("up");
    });
    this.bar.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "Escape") this.close();
      else if (e.key === "Enter" && e.target === this.input) this.find(e.shiftKey ? "down" : "up");
      else return;
      e.preventDefault();
    });
  }

  get isOpen(): boolean {
    return !this.bar.hidden;
  }

  open(): void {
    this.bar.hidden = false;
    this.onToggle();
    const selected = this.term.getSelection();
    if (selected && !selected.includes("\n")) this.input.value = selected;
    this.status.textContent = "";
    this.input.focus();
    this.input.select();
  }

  /** Forgets the lines the search addon has cached. It does not notice when a smaller scrollback drops lines. */
  reset(): void {
    this.search.dispose();
    this.search = this.newSearch();
    this.term.loadAddon(this.search);
  }

  /** Closes the bar. The match stays selected, so it can be copied. */
  private close(): void {
    this.bar.hidden = true;
    this.onToggle();
    this.term.focus();
  }

  private find(direction: "up" | "down"): void {
    const query = this.input.value;
    const found = query !== "" && (direction === "up" ? this.search.findPrevious(query) : this.search.findNext(query));
    this.status.textContent = found || query === "" ? "" : "No results";
  }

  private button(text: string, label: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.textContent = text;
    button.title = label;
    button.setAttribute("aria-label", label);
    button.addEventListener("click", onClick);
    return button;
  }
}
