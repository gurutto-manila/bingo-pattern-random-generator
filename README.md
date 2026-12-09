# BINGO LIVE

BINGO LIVE is a single-page electronic bingo display for event operators: a 75-ball pattern generator, a manual and automatic number caller, a full-width master number board and a TV/projector presentation mode. It runs entirely in the browser and is ready for GitHub Pages static hosting.

No PHP, MySQL, Laravel, Node backend, Firebase, paid APIs, database, user registration or API keys are used. There is no build step: open `index.html` and the dashboard runs.

Created by **Machael Gregorio**.

## Features

- **Dark operator dashboard** built for 1920×1080, 1366×768, TVs, projectors and mobile browsers. On desktop every control fits on one screen.
- **Winning pattern panel** with the B/I/N/G/O grid, pattern name, highlighted cell count, required numbered matches and pattern lock status.
- **Caller panel** with a large gold ball, current letter and number, Call Next Ball, a manual number input and Manual/Automatic modes.
- **Progress panel** with total called, remaining, a progress bar, the five most recent balls, full call history (with JSON and CSV export) and Undo Last Call.
- **Pattern configuration** with Custom Random, Standard Patterns and Custom Manual, a synchronised count input and slider (1–25), Free Center, pattern gallery thumbnails and Lock Pattern.
- **Master number board** with exactly five rows of fifteen numbers (B 1–15, I 16–30, N 31–45, G 46–60, O 61–75). Every number appears once.
- **Presentation mode** hides configuration controls and enlarges the pattern, the current ball and the master board while keeping recent calls and progress visible. Toggle in and out at any time without resetting the game.
- **Winner validation** against an actual player card: the master board alone never declares a winner. Validate by typing the 25 numbers, by choosing an issued room card, or by photographing a physical card and tapping the daubed cells.
- **Winner announcement**: after a card is verified, an optional fullscreen celebration overlay shows the winner's name, the prize amount in pesos, the game number and the locked pattern.
- **LocalStorage recovery** with a versioned schema, full validation and a visible recovery warning that keeps a copy of unreadable data.
- **Accessibility**: visible focus rings, labelled controls, `aria-pressed` states, screen-reader progress text, reduced-motion support and a high-contrast preference.
- **Creator credit**: the dashboard footer, the Settings dialog, the page metadata and the licence name Machael Gregorio as the creator.

## Run it locally

The app is static. Serve the folder with any static file server (never open it through `file://` if you want LocalStorage to work consistently):

```bash
# Python (already installed on macOS/Linux, or python.exe on Windows)
python -m http.server 8080

# or Node
npx --yes serve . -l 8080

# or Bun
bunx serve . --port 8080
```

Then open <http://localhost:8080/>.

There are no dependencies to install for the application itself.

## Automated tests

The test suite has no dependencies and runs on Node (18+) or Bun:

```bash
node tests/run-tests.js
# or
bun tests/run-tests.js
```

Exit status is `0` when every test passes and `1` when any test fails.

Coverage:

| Area | What is checked |
| --- | --- |
| Custom random patterns | Every count 1–25 highlights exactly that many unique cells; sampling without replacement; 200 extra draws |
| Unbiased randomness | Web Crypto values stay inside range; repeats are avoided when another combination exists |
| Free Center | Centre always included for custom patterns; 12 cells = centre + 11 unique; centre optional when disabled |
| Invalid counts | Empty, fractional, negative, zero, `>25` and text are rejected, never silently changed |
| Standard library | Every mask has 25 booleans with a matching count; exact shapes and cell counts for all 24 patterns |
| Letter mapping | All 75 numbers map to B/I/N/G/O in groups of 15; five columns cover 1–75 once |
| Calling | Duplicate prevention, invalid numbers, chronological history, all 75 balls without duplication |
| Locking | Start game and first call lock the pattern; setup changes are rejected afterwards |
| Undo | Latest ball, counts, history and progress restored; the pattern is never unlocked |
| Concurrency | The draw lock allows only one draw at a time |
| Storage | Round trip, exact mask recovery, corrupted JSON, invalid data, schema mismatch, preference sanitising |
| Winner validation | Valid card, missing pattern number, called numbers outside the pattern, Free Center, duplicate card values |
| Winner announcement | Winner name and prize validation, name cleared by a new game, prize kept, storage round trip |
| Card mode | Column ranges, unique numbers per column, seed determinism, 1–5 cards, join approval, rejection, card win detection, fresh cards on a new game |
| GitHub Pages | All local asset references are relative, no hardcoded username/domain, no remote dependencies |

Browser QA is performed at 1920×1080, 1366×768 and mobile widths; the master board and panel grid are checked for overflow and horizontal scrolling.

## Operator guide

### Setup

1. Choose the winning pattern:
   - **Custom Random** — set the highlighted cell count (default 12), then Generate Pattern.
   - **Standard** — pick from the dropdown, step with ‹ / ›, use Random, or open the Gallery for thumbnails.
   - **Custom Manual** — click cells in the winning pattern to toggle them. The pattern cells are only interactive in an unlocked Custom Manual setup; everywhere else they are read-only.
2. Optionally enable **Free Center**. Custom random patterns then always include the centre cell and count it as one highlighted cell. Standard pattern shapes never change.
3. Choose the calling mode (Manual for a physical roulette, Automatic for the electronic caller).
4. Press **Start Game** or **Lock Pattern**, or simply call the first ball — the winning pattern locks automatically.

While a game is in progress, random generation, standard pattern changes, the highlighted cell count, Free Center and the calling mode are disabled. Use New Game to change the winning conditions.

### Calling numbers (Manual mode)

- Type a number from 1 to 75 and press **Enter** (or Call), or click the number on the master board.
- The correct B/I/N/G/O letter is derived automatically.
- Duplicate or invalid numbers produce a visible warning and are never recorded.
- The newest call is gold on the board; earlier calls turn green.

### Calling numbers (Automatic mode)

- Press **Call Next Ball** (or Space). An optional short roulette animation plays before the final ball.
- Numbers are drawn without replacement using the Web Crypto API.
- Overlapping draw requests are ignored while an animation is running.
- After all 75 balls have been called, drawing stops until a new game starts.

Manual and automatic calls are never mixed inside an active game.

### Undo, reset and new game

- **Undo Last Call** restores the previous latest ball, board colours, called/remaining counts, history and progress. It never unlocks a running game's winning pattern.
- **Reset Current Game** is confirmed first: it clears all calls, unlocks the pattern and keeps the same game number.
- **New Game** is confirmed first: it clears the calls, increments the game number and starts in Setup.

### Winner validation

Open **Validate Winner** and use one of three methods:

1. **Typed card** — enter the 25 numbers from the player's card and press **Check Card**. Every required position of the locked pattern must be present on the card and must have been called. Missing positions are highlighted and listed. With Free Center enabled, the centre position is not required.
2. **Room card** — Card Mode cards appear under **Room cards**. Click a card to check it instantly against the called numbers and the locked pattern. A complete card fills the winner name and enables **Announce Winner**.
3. **Card photo** — press **Take card photo** on a phone or tablet, photograph the physical card, then tap the daubed cells on the photo and press **Check photo**. The check confirms that the daubed shape covers every required pattern cell. It does not read the printed numbers, so type the numbers for a full number check.

Payments, wagers, betting and prizes are out of scope.

### Winner announcement

While validating a winner, type the **winner name** and the **prize amount (₱)** in the Validate Winner dialog. Once the card is valid, **Announce Winner** opens the fullscreen celebration overlay: the gold BINGO! banner, `CONGRATULATIONS!`, the winner's name, `GAME #001 · WINNING PRIZE`, the formatted amount (for example `₱5,000.00`), the locked pattern thumbnail and its name.

- The overlay is operator-triggered and never opens on its own; close it with **Close**, `Esc` or the backdrop.
- The winner name belongs to the current game and is cleared by Reset Current Game and New Game. The prize amount is kept across games.
- The prize is display text only. No payment, transfer, wager or payout is processed.

### Presentation mode

Press **Presentation Mode** (or P) to hide configuration controls and enlarge the pattern, ball and master board. Press again (or P) to return to Operator Mode. The game is never reset by switching modes. **Fullscreen** (or F) enters/exits browser fullscreen.

## Card Mode, players and approval

Card Mode gives every accepted player a generated 75-ball card, so a game can run without printed cards.

1. Press **Share Live** and start sharing. The dialog shows a spectator link and a player link.
2. Open **Players**, switch **Card Mode** on and choose **1–5 cards per player**. **Auto-declare the first winning card** is on by default.
3. A player opens the player link, types a name and joins. The request appears under **Waiting for approval**.
4. The host presses **Accept** or **Reject**. An accepted player gets the configured cards and sees them live, with called numbers marked as the host calls them.
5. After every call the host checks all accepted cards. When a card completes the locked pattern, the winner overlay opens with the player name, the card label (`GAME #004 · CARD 2`) and the prize if one is set. The same card is never declared twice in one game.

- Cards are generated from the room game number and the player id, so a new game deals fresh cards to every accepted player.
- The room state that spectators receive never contains player ids or card numbers. Each accepted player gets a private card channel (`bingo-live/<room>/player/<id>`) and reads only that one.
- The player screen (`?player=<room>`) is read-only. Players cannot validate their own card; only the host can.
- An accepted player sees the current ball, the total called, the remaining count, the winning pattern, their cards and the master number board. All of it updates from the room state.
- Rejected players see a message and are not added again until the host removes or accepts them.
- **Card source** chooses how cards are made. **Automatic** generates a card from the game number. **Manual** asks each player to type the 25 numbers of their own physical card (1 to 5 cards, set by **Cards per player**). The player can edit the numbers later. The host keeps the submitted cards, checks them against the called balls, and sees how far each card is from the pattern.
- A manual card must have each number in its B I N G O column, no repeated number, and a filled centre unless **Free Center** is on. The player screen and the host both check this.
- Changing **cards per player** deals new cards to every accepted player. In manual mode it keeps the cards the players typed and cuts the list to the new limit.
- The host's browser must stay open and online.

## Live spectator mode

Press **Share Live** to generate a spectator link. Anyone with the link can open it on a phone or tablet and watch the game in real time: the winning pattern, the current ball, the master number board, progress and the winner. Spectators cannot change anything, and each host has its own room, so multiple games never conflict.

- The link works on GitHub Pages and needs no backend, account or API key.
- The host's browser must stay open and online; spectators connect to it.
- Closing the Share Live dialog stops broadcasting.

## Keyboard shortcuts

| Action | Default | Notes |
| --- | --- | --- |
| Draw next ball | `Space` | Automatic mode only; works even when a dashboard button has focus |
| Confirm manual number | `Enter` | Manual mode only |
| Undo last call | `Ctrl + Z` | Always available while a call exists |
| Toggle fullscreen | `F` | `Ctrl + F` is untouched |
| Toggle presentation mode | `P` | Works in both modes |

Shortcuts are configurable in **Settings** — activate a binding and press the new combination. Conflicts are refused with a message. Shortcuts never fire while typing in an input, and modals handle Escape first. `Space` draws even when a dashboard button has focus (the browser's native button click is suppressed); `Enter` keeps a focused button's native activation so a manual call never fires twice.

## Standard pattern library

Single Horizontal Line, Single Vertical Line, Diagonal, X Pattern, Four Corners, Plus Sign, Small Diamond, Large Diamond, Outside Frame, Inside Frame, Letter C, Letter L, Letter T, Letter E, Letter F, Letter U, Letter Y, Letter O, Letter N, Small Square, Double Squares, Three Horizontal Lines, Double Vertical Lines, Full House / Blackout.

Each standard pattern keeps its exact predefined cells; the custom highlighted cell count never alters it.

## Local storage, schema and recovery

State is saved automatically in LocalStorage after every change:

- Game number, status, calling mode
- Pattern source, name, exact 25-cell mask and count
- Highlighted cell count, Free Center
- Called numbers in chronological order and the lock state
- Card Mode settings, accepted players, their cards and the declared winner card
- Sound, speech, presentation preferences and keyboard bindings

The saved object is versioned (`version: 1`) and fully validated on load:

- Unreadable JSON, incompatible versions, duplicate or out-of-range calls, missing masks, mismatched counts and unknown standard patterns are rejected.
- A copy of the rejected payload is kept under `bingo-live:game-state:recovery-copy` and a visible recovery warning is shown. Valid ongoing data is never silently discarded.

LocalStorage is browser- and device-specific. Saving a game in one browser does not synchronise it to another device, and clearing site data removes it.

## GitHub Pages deployment

1. Commit the project on a branch, review it, then merge it into `main` (nothing is pushed automatically for you).
2. Push `main` to the repository.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and the `/ (root)` folder, then save.
5. The site is published at `https://<account>.github.io/<repository>/`.

Every asset is referenced relatively (`assets/css/styles.css`, `assets/js/*.js`), so the app works from a repository subdirectory. The empty `.nojekyll` file stops Jekyll from skipping folders that start with an underscore and keeps the asset directories served as-is. No username or domain is hardcoded anywhere.

## Project structure

```
.
├── index.html
├── assets/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── app.js        # dashboard controller, modals, players, photo check
│   │   ├── cards.js      # seeded 75-ball cards and card win checks
│   │   ├── game.js       # calling engine, locking, undo, card mode state
│   │   ├── patterns.js   # standard masks + Web Crypto random pattern generator
│   │   ├── player.js     # player screen (?player=room) with live cards
│   │   ├── storage.js    # versioned LocalStorage, validation and recovery
│   │   └── sync.js       # MQTT live state, spectator and player channels
│   └── icons/
│       └── bingo-ball.svg
├── tests/
│   ├── harness.js
│   ├── patterns.test.js
│   ├── cards.test.js
│   ├── game.test.js
│   ├── storage.test.js
│   ├── project.test.js
│   └── run-tests.js
├── README.md
├── LICENSE
├── .gitignore
└── .nojekyll
```

## Design notes

The palette follows the electronic display brief: background `#101827`, panels `#1E293B`, uncalled numbers `#334155`, accent `#FACC15`, called numbers `#15803D`, winning pattern `#EF4444`, primary text `#FFFFFF` and secondary text `#94A3B8`.

## Limitations

- Public MQTT has no login. A person who knows a player id can subscribe to that player's card channel, and join requests are visible on the join topic. Treat the room code like a password and use Card Mode for casual games.
- The card photo check verifies the daubed shape only. Reading the printed numbers needs a bundled OCR engine; a trial with Tesseract.js could not read real photographed cards reliably, so it is not included.
- The winner announcement is a display overlay only; it never records, pays or transfers money.
- LocalStorage does not synchronise between devices or browsers.
- Speech synthesis, sound and fullscreen are optional; the game keeps working when they are unavailable.
- No payments, wagers, betting or prize transactions are implemented.
