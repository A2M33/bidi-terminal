# Changelog

## 0.5.3

- The terminal follows `terminal.integrated.scrollback`, `cursorStyle`, `cursorStyleInactive` and `cursorBlinking`. The cursor no longer blinks unless you turn blinking on in VS Code.
- Fix: two quick settings changes could leave the older font in place.
- Fix: after the scrollback got smaller, `Ctrl+F` could still find lines that were gone.

## 0.5.2

- `Shift+Enter` starts a new line in Claude Code. Before, it sent the message.
- Windows: `Ctrl+V` pastes in cmd, Git Bash and Claude Code. Before, it worked at the PowerShell prompt only.
- `Ctrl+Shift+V` pastes on Windows and Linux.

## 0.5.1

- Fix: a quick `Ctrl+Click` on a web link sometimes did nothing in 0.5.0.

## 0.5.0

- `Ctrl+Click` opens files named in the output (`Cmd+Click` on macOS), at the line and column if the program printed them. Persian, Arabic and Hebrew names work too.

## 0.4.1

- macOS and Linux: Persian, Arabic and Hebrew file names show correctly when VS Code starts without a system locale. Before, `ls` printed codes such as `\332\257`.
- macOS and Linux: a wrong `bidiTerminal.shell` path shows "File not found".
- macOS: the shell starts as a login shell, so it reads `~/.zprofile`.

## 0.4.0

- `Ctrl+F` searches the output (`Cmd+F` on macOS).
- `Ctrl+C` copies the selection while a Persian, Arabic or Hebrew keyboard layout is on.

## 0.3.0

- `Ctrl+Click` opens web links (`Cmd+Click` on macOS), also inside right-to-left text.
- Links whose text differs from their address show the address on hover.

## 0.2.0

- Right-click a file or folder in the Explorer and choose **Open in BiDi Terminal** to start there.
- After the shell exits, press Enter to start it again in the same tab.
- A wrong `bidiTerminal.shell` path now shows the error. Before, the tab stayed empty.

## 0.1.1

- Extension icon, store listing details and third-party license notices. No change to the terminal.

## 0.1.0

- First release: a terminal tab that joins Persian, Arabic and Hebrew letters and shows them right to left.
