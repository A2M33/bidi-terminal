# BiDi Terminal

A terminal tab for VS Code and Cursor that shows Persian, Arabic and Hebrew the way you read them: letters join, words run right to left, and file paths stay in one piece.

![The same commands in the VS Code terminal and in BiDi Terminal: on the left Persian letters stand apart and run backwards, on the right they join and read right to left](https://raw.githubusercontent.com/A2M33/bidi-terminal/main/docs/demo.gif)

Left: the VS Code terminal. Right: BiDi Terminal.

VS Code's terminal runs on xterm.js, which has no right-to-left support ([xtermjs/xterm.js#701](https://github.com/xtermjs/xterm.js/issues/701)), and extensions can't change how that terminal draws text ([microsoft/vscode#28571](https://github.com/microsoft/vscode/issues/28571)). BiDi Terminal opens its own terminal in an editor tab, with [xterm-addon-bidi](https://github.com/A2M33/xterm-addon-bidi) doing the layout. It runs your normal shell, so `git`, `npm` and Claude Code work as usual.

## Install

In editors that use Open VSX, such as Cursor and VSCodium, search the Extensions view for **BiDi Terminal** ([Open VSX page](https://open-vsx.org/extension/A2M33/bidi-terminal)).

In VS Code, download the `.vsix` file from the [latest release](https://github.com/A2M33/bidi-terminal/releases/latest), open the Extensions view, click `...` at the top and choose **Install from VSIX...**.

## Use

Open the command palette and run **BiDi Terminal: New BiDi Terminal**. The tab follows your terminal font, font size, cursor and color theme. It keeps 5000 lines of output, or the number in `terminal.integrated.scrollback` if you set one.

To start in a certain folder, right-click it in the Explorer and choose **Open in BiDi Terminal**. On a file, the terminal starts in the folder that holds it.

`Ctrl+F` searches the output (`Cmd+F` on macOS). `Enter` goes to older matches, `Shift+Enter` to newer ones.

`Ctrl+Click` opens a web link (`Cmd+Click` on macOS), also inside right-to-left text.

The same click opens a file that a program names in its output. `src/app.ts:12:3` opens at line 12, column 3. Names with spaces work if they are in quotes or alone on their line. After `cd`, relative names need a shell that reports its folder (OSC 7 or OSC 9;9); otherwise the extension looks in the folder where the terminal started and in your workspace folders.

`Shift+Enter` starts a new line in Claude Code and other programs with their own editor. `Ctrl+V` pastes on Windows; on Linux use `Ctrl+Shift+V`, on macOS `Cmd+V`.

When the shell exits, press `Enter` to start it again in the same tab.

Copy with `Ctrl+C` while text is selected (`Cmd+C` on macOS). Without a selection, `Ctrl+C` stops the running program.

## Settings

| Setting | Default | |
|---|---|---|
| `bidiTerminal.shell` | VS Code's default shell | Shell to run |
| `bidiTerminal.direction` | `auto` | Paragraph direction of each line: `auto`, `ltr` or `rtl` |
| `bidiTerminal.reorder` | `auto` | `auto` reorders shell output and leaves full-screen programs, which lay out their own right-to-left text, to letter joining only. `always` reorders those too, `never` only joins letters |
| `bidiTerminal.rtlFonts` | per system | Font for Persian, Arabic and Hebrew letters: Tahoma on Windows, Geeza Pro on macOS, Noto Sans Arabic on Linux. `[]` turns it off |
| `bidiTerminal.rtlFontScale` | `85` | Size of that font in percent. Lower it if the first letter of a word looks cut off |

Most coding fonts have no Persian or Arabic letters, so the browser borrows them from another font. On Windows the default list ends in Courier New, whose Arabic letters are wider than a Consolas cell, and the terminal clipped the start of each word. The extension puts a scaled copy of a better font right after yours.

## How it works

The extension starts your shell with the `node-pty` that VS Code ships for its own terminal, so it needs no native build. Output goes to a webview running xterm.js with the WebGL renderer and the BiDi addon. The terminal buffer keeps the text in the order the program wrote it, so copying gives you the original.

## Build

```sh
npm install
npm run build
npm test
npx @vscode/vsce package
```

## License

MIT
