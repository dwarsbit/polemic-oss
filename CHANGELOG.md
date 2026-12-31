# Changelog

## 0.57.0 (unreleased)

- **App list**: the list behind Polemic's icon has **Courses**, for the courses you teach or take and their students.

## 0.56.0 (2026-12-29)

- **Notifications**: a bell beside your account lists what happened in your projects and your account: an invite to a project or a team, a new comment or an answer to yours, a source that was retracted, a payment that failed. Accept or decline an invite right in the list. A card at the bottom right says what arrives while you work, and the desktop app shows a notification of your computer while its window is in the background. Choose what comes in the apps, on your phone and by email under **Notifications** on your account page.
- **Comments**: the people you share a project with are told when you comment, answer a comment of theirs or resolve one.

## 0.55.0 (2026-12-29)

- **Solve and plot**: put your cursor in an equation and select **Solve or plot** to solve it, see the steps, plot it or have your own steps checked, as in our new app Formula. The answer goes into your text as LaTeX and a plot as a figure.
- **Charts**: **Insert**, **Chart…** makes bars, a box plot, a histogram, a scatter plot or a line from a data file or a table you paste, as in our new app Chart. Add it as a sharp picture that you can change later, or as `pgfplots` code.
- **Table from a CSV file…** replaces **Table or plot from CSV…**. For a plot of your data, choose **Chart…**.
- **Work in the background**: drafting a talk or poster and checking citations go on while you write, and also when you close Polemic, if you use our model. A button at the bottom right shows how far they are, and a card says when one is ready. You see the work from your other Scholarkit apps there too. Results wait for you for 7 days.
- **Draft talk or poster**: the new file is added when you select **Open**, not by itself.
- **A calmer top bar**: **Share** opens a menu, as in Cursive, with **Share with people…**, **Export PDF…** and **Draft talk or poster…**. **Compile on save** is under the arrow next to **Compile**.
- **Take a snapshot online**: in the browser, and under **Online snapshots** in the desktop app, **+** keeps your project as it is now, with a name if you like. The list is sorted by day, and you can rename and delete snapshots.
- **Snapshots after a break**: automatic snapshots go by the days you worked on the project, so one you leave alone for months keeps its history. When you start again, the project as you left it is kept too. All online snapshots now count toward your storage, and the oldest automatic ones make room when it's full.
- **Preview while compiling**: until your first PDF is there, the preview shows the outline of a page. It says that you're waiting for a compile server only when that takes more than a few seconds.
- **Rules you turned off**: in the browser, **Settings**, **Writing** lists the grammar and style rules only once you turned one off.
- **App list**: the list behind Polemic's icon has our two new apps: Formula, for math, and Chart, for charts of your data.
- **Fixed**: the preview said "Waiting for a compile server" while a server was already compiling your project.
- **Fixed**: at some window sizes, the preview kept resizing the pages without end.
- **Fixed**: in the browser, **Allow compiling** in the assistant's menu works, and so does the assistant's own question to compile your project.
- **Fixed**: menus under a button, and the dropdowns in **Settings** and dialogs, have the same text size and height as in the other apps, instead of larger ones.
- **Fixed**: menus have a thin border again, not a double one.
- **Fixed**: the pointer turns into a hand over every button, as in the other apps.

## 0.54.0 (2026-12-28)

- **Comments on your dashboard**: open comments from your review links now show on the Scholarkit dashboard. Click one and the project opens with its **Comments** panel.
- **App list**: the list behind Polemic's icon at the top left shows the main apps and the smaller ones side by side, so it fits on your screen. **Dashboard** opens all your projects, and **Scholarkit home** and **Documentation** open our website.
- **Citations that show as [?]**: when your document doesn't read the `.bib` file with the reference, **Fix** in **Issues** adds the lines it needs. Before, it only told you to compile again.
- **Article template**: it comes with a bibliography, as its description says, so a reference you add shows in the PDF.
- **Citation in the Insert menu**: in **Code** it lists your references at the cursor, in **Visual** it opens the **Bibliography** panel.
- **Draw a diagram in Visual**: select text and press Cmd+J (Ctrl+J on Windows and Linux) for the same menu as in **Code**.
- **Fixed**: double-clicking an entry in the **Bibliography** panel cites it in your document, instead of opening its `.bib` file.
- **Fixed**: in a small window, the **Bibliography** panel shows the key and title of each entry.
- **Fixed**: with the Ask bar open, Cmd+J on selected text opens its menu at once.
- **Fixed**: in the browser, Cmd+S (Ctrl+S on Windows and Linux) also saves while you're in a panel.
- **Fixed**: scanned pages in a PDF, such as those of the Internet Archive, show in the preview and under **Assets**. They stayed blank.
- **Assistant**: ask it to shorten or rewrite a sentence in **LaTeX** mode, and it points you to **Writing**, where it can.
- **Assistant**: it searches the whole project before it says that a reference is missing.
- **Fixed**: when you apply a change and let the assistant compile right away, it reads the new errors, not the old ones.
- **Reference check**: **Look it up** says so when it finds nothing.

## 0.53.1 (2026-12-28)

- **App list**: in dark mode, the Scholarkit icon in the list behind Polemic's icon has a dark tile and lighter colors, so its shapes are easier to see.

## 0.53.0 (2026-12-28)

- **Column widths**: drag the edge of a column in a table to set its width and see its text wrap. Double-click the edge to go back to the width of the text.
- **Fit to the page**: after a compile, a note under a table that is too wide or too long says how much it sticks out, with a button that fixes it. **Width** in the table's toolbar makes a table as wide as the page's text, sets its text size, turns it sideways or lets it take both columns. **Issues** lists these tables too.
- **Long tables**: choose **Width**, **Continue on the next page** for a table that is longer than a page. Its header repeats on every page. A `longtable` or `xltabular` you already have opens as a grid now.
- **Paste a table**: merged cells, bold, italics, superscripts and alignment come along from Excel, Word, Google Sheets and web pages. Signs such as −, ± and ≥ become their LaTeX: a typed minus sign disappeared from the PDF. A table in Markdown becomes a table too.
- **Chemistry**: the word count and the spelling and grammar checks leave out structures and reactions drawn with `chemfig`.
- **Buttons**: main buttons have a thin border in dark mode too, and no shadow.

## 0.52.0 (2026-12-27)

- **Find a symbol**: search over 800 symbols in the **Symbols** panel by name or by what they mean, such as "element of", or click **Draw a symbol** and draw the one you're after. It reads your drawing on your own device. It works on every plan, and offline in the desktop app.
- **Symbols from a package**: pick a symbol that needs one, such as `\leqq`, and Polemic adds the package to your preamble. A note in the panel says so, with **Undo**.
- **Completion**: every symbol in the panel shows up as you type its command, with the package it needs. **Issues** knows them too when it suggests a fix for a mistyped command.
- **Symbols**: `\phi` and `\varphi` show their own signs in the panel. They were swapped.
- **Draw a diagram from text**: select your method and choose **Draw a diagram** in the assistant's menu. The diagram editor opens with a first drawing of it, and the assistant marks every number that isn't in your text. In every diagram, the bar at the bottom changes the drawing when you ask. It comes with Plus and Pro, or works with your own provider.
- **Diagrams in Firefox**: **Ctrl+C**, **Ctrl+X** and **Ctrl+V** copy, cut and paste the shapes you selected. They did nothing.
- **Reference check**: the key of a paper that was retracted, or that its journal has published an expression of concern about, is marked where you cite it and in your `.bib` files. **Check** in the right column now has two tabs: **Citations**, as before, and **References**. There you see when and why a paper was retracted, and look up missing DOIs and the published version of a preprint. You see what changes in the entry before you choose **Use published version**, and its key stays the same.
- **Bibliography**: an entry you edit in the dialog keeps its layout. New fields line up with the others, and a field you remove leaves no empty line.
- **App list**: Automata, Figure and Logic have new icons, with a white page like the other apps, in the list behind Polemic's icon.

## 0.51.0 (2026-12-27)

- **Templates for diagrams**: a new diagram shows four more: a procedure in lanes, a class diagram, a sequence diagram and a database model.
- **Tables and lanes in diagrams**: **More shapes** has a table, and lanes that show who does what. Double-click a cell and type: **Tab** goes on to the next one, and makes a new row at the end. Drag rows, columns and lanes to move them, or their lines to resize them.
- **UML and databases in diagrams**: draw classes, lifelines and database tables with their keys. Click **Arrow** twice for a line for each relation, such as **Is a kind of** and **One to many**.
- **More shapes for diagrams**: 16 new ones, in groups, such as a cloud, a cube, a speech balloon and a block arrow. **Turn** in the panel turns a shape a quarter.
- **Tidy up a diagram**: choose **Tidy up** beside **Undo**, or press **Shift+T**. The shapes your arrows connect get even space, top to bottom or left to right, and arrows go around what is in their way. Select a few shapes to tidy up only those. Nothing moves until you ask, and **Undo** puts it back.
- **Diagrams on a narrow screen**: **Show the whole drawing** keeps the top of your diagram clear of the bar. It could end up behind it.
- **Formulas in diagrams**: words in a formula can have accents, as in `v_{\text{größe}}`. The drawing showed such a formula as its LaTeX.
- **Theorems**: when **Suggest** is on and a theorem can't be inserted, its `\newtheorem` line stays out of your document too. It was added all the same.
- **AI apps**: an AI app you connected to your account can now read the Polemic projects you choose and suggest changes to your text. Each change shows as a suggestion with the app's name, and you accept or reject it as you do anyone's. Connect the app again to allow it.

## 0.50.0 (2026-12-24)

- **Templates for diagrams**: a new diagram shows eight that many papers have, such as a participant flow (CONSORT 2025), the literature selection of a review (PRISMA 2020), a path model and a concept map.
- **Formulas in diagrams**: choose **Formula** in the panel to write one in LaTeX, or type it between dollar signs in the text. The drawing changes while you type, with keys for fractions, roots and Greek letters. **Superscript**, **Subscript** and **Signs** are there for R², β₁ and Greek letters.
- **Tooltips**: the name and shortcut of a button now show in Polemic's own style, sooner than the grey ones of your system, and also when you reach the button with **Tab**.
- **Download the apps**: the menu with the other systems shows in full. The edge of the dialog could cut off its top.
- **Insert**: the menu has a search field, clearer groups and an icon for each entry. Next to the list you see what the highlighted entry is, how it looks in the PDF and the LaTeX it writes. It is the same menu in **Code** and **Visual**.
- **Theorems**: inserting a theorem, lemma or similar adds its `\newtheorem` line when your document has none. Without it, the document didn't compile.
- **Packages**: inserting a table, a figure or a theorem in a chapter adds the packages it needs to your main file. They ended up at the end of the chapter, where LaTeX refuses them.
- **Suggest**: the title, author and date take suggestions too, in the code editor, on the title card of the visual editor and in **Document settings**. They changed directly, without a word about it.
- **Suggest**: the rest of the preamble still changes directly, and a note next to your cursor now says so.
- **Suggest**: a preamble in a file of its own, read with `\input` before `\begin{document}`, no longer gets suggestions. They broke the compile. **Select all** and delete no longer marks the preamble as deleted either.
- **Suggest**: it stays on when you come back from a `.bib` file. The switch said so, but your edits went in directly.
- **Visual editor**: **Select all** while you edit the title, author or date selects that field. It selected the whole text below it.
- **App list**: a line sets the smaller apps, from Rapport on, apart in the list behind Polemic's icon.
- **Pictures in diagrams**: choose **Picture** or paste one to add a photo, a graph or a scan, also from your project. Double-click it to crop it, also to a circle.
- **Labels on a picture in a diagram**: choose **Label a spot** and click on what you want to name. Labels show with a line beside the picture, as numbers with a list below it, or on the picture itself. A picture can have a letter in its corner, a caption and a description for people who can’t see it.
- **Diagrams**: the tools and menus in the editor have an edge and a shadow, so they stand out from the drawing below them.

## 0.49.0 (2026-12-24)

- **App list**: the list behind Polemic's icon at the top left has Automata, Figure and Logic too.
- **Diagrams**: on a narrow screen, the shape you select stays in view when its options open below the drawing. It could end up behind them.
- **Assistant**: its sign is now an outlined spark, and its icons have the same line as the others in Polemic.

## 0.48.0 (2026-12-24)

- **Diagrams**: **Insert**, **Diagram…** opens an editor for boxes, arrows and shapes, such as a study design or a flowchart. Polemic adds the figure with its caption and label, and makes a sharp PDF for LaTeX next to the drawing. Change it later with **Edit diagram**, on the figure, in **Assets** or with a right-click on its `\includegraphics`. It works on every plan, and offline in the desktop app. Our app Figure opens the drawing too.
- **Loading screen**: the four shapes of the Scholarkit icon go round while Polemic opens. A ring turned there. They stand still when your device asks for less motion.

## 0.47.0 (2026-12-23)

- **Download the desktop app**: in the browser, a new button above **Settings** opens a dialog with the desktop app. It offers the installer for your computer first, with the other systems and formats in its menu.
- **Your projects**: in the browser, a project that is made, renamed, shared with you or deleted in another window shows right away. You had to reload the page. An open project takes its new name too.

## 0.46.1 (2026-12-22)

- **Bibliography**: a `.bib` file without references says so in the middle of the list instead of at the top.

## 0.46.0 (2026-12-22)

- **Your projects**: in the browser, Polemic's start page now lists all your projects, with the last edited first and a search field. The **⋯** menu next to one renames, deletes or leaves it, as on the Scholarkit home. **New project** opens the form in front of the list.
- **Scholarkit home**: **New Polemic project** opens the form there, and **Create** takes you to the new project in Polemic.
- **Comments**: when you edit a comment, click the word **Resolved** to turn the toggle on or off, not only the toggle itself.
- **Outline**: a section you drag follows the pointer, and a dashed slot shows where it lands. Before, only a thin line showed.

## 0.45.0 (2026-12-22)

- **AI credits**: the bar for this month's AI fills up as you use credits, like the bars for storage and cloud compile. It showed what was left, so it looked full when you had hardly used any.
- **Usage bars**: storage, cloud compile and AI credits turn orange from 80% used and red from 90%. From 80%, the account menu says when your credits or cloud compile reset, such as **Resets in 3 days**.
- **App list**: Polemic's icon at the top left opens a list of the Scholarkit home and all six apps, so you can go from one to another. In the desktop app, the list starts with **All projects** and opens the other apps in your browser.

## 0.44.0 (2026-12-22)

- **Check citations**: the new tab in the right column compares every citation of a file, or of the whole project, with its source in Binder. Quotes are checked word for word, with the page, without AI and on every plan. For a paraphrase, the assistant reads the closest passages of the source and says whether they support your sentence: **Supported**, **Partly supported**, **Not found in the source** or **Says otherwise**, always with the passage it goes by and a link to that page in Binder. Polemic finds a cited work in your binders by the DOI, or the title with the author or year, of its `.bib` entry. Flagged citations are marked in the code editor, and a click in the panel takes you to the line. Paraphrases use a little of your AI credits on Plus and Pro, or your own model on any plan. **Use the source's words** proposes the quote as the source has it and **Suggest wording** a sentence the passage supports: nothing changes in your text until you choose **Keep**.
- **Bibliography**: a classical work you add from your sources or by its ID, such as Plato's Republic, gets its usual short title in projects that use biblatex, so `\parencite[514a]{plato1892}` prints “Rep. 514a”. Polemic offers to add the line to your preamble that leaves out biblatex's comma.
- **Editor**: inside the brackets of a citation, Polemic lists the passages you highlighted in that work in Binder.
- **Bibliography**: an entry you add from your sources shows in the list at once, also when its `.bib` file isn't open.

## 0.43.1 (2026-12-22)

- **Assistant**: numbered and bulleted lists in its answers show their numbers and bullets.

## 0.43.0 (2026-12-21)

- **Help**: **Source code on GitHub** in the Help menu opens the app's public repository, where you can report a bug, suggest an idea or read the code.
- **Browser**: **Load new version** says “Loading…” while the new version opens, and “Saving…” only while your latest changes are still being saved.

## 0.42.0 (2026-12-21)

- **Teams**: share a project with everyone in a team at once, under **Teams** in the Share dialog. Everyone in the team opens it, and people who join later too. Creating a team comes with Pro; the people in it can be on any plan.
- **Team policies**: a team's owner and admins can ask for two-step verification, limit sharing outside the team and choose which AI may read its projects. Review links and publishing follow the team's policies too.
- **Browser**: a project shared with you through a team that asks for two-step verification opens a page that explains how to turn it on.
- **Browser**: a link to a project that was deleted, or isn't shared with the account you're signed in with, opens a page that says so. It shows the account, with **Switch account** to sign in with another one and come back, and your recent projects.

## 0.41.2 (2026-12-18)

- **Compiling in the browser**: compiling works again. Every compile stopped with "Could not download the compile's log", although the compile itself had worked.

## 0.41.1 (2026-12-18)

- **Assistant**: Cmd+J (Ctrl+J on Windows and Linux) opens the assistant in the desktop app too. The panel on the right, with Properties, now shows and hides with Cmd+Alt+R (Ctrl+Alt+R).
- **Help**: **Polemic documentation** opens the new docs, with a guide for each of the main tasks, a page for every feature and an FAQ. The link under an issue opens the LaTeX errors page at its new address.
- **Assistant**: a long name in the ask bar, such as a book's title, is cut short, so there's always room to type your question.

## 0.41.0 (2026-12-16)

- **Cloud compile**: Free's starts again each month and Plus's each week, and on Pro it's unlimited. The account menu and settings show this month's or this week's use, with the date it starts again. What's unlimited on your plan, such as cloud compile on Pro and review links on Plus and Pro, has no row.

## 0.40.1 (2026-12-15)

- **Opening in the browser**: a page that opens while we publish a new version reloads once to get it. If it still can't start, for example when you're offline, it says so and offers **Try again** instead of staying blank.
- **Desktop app**: comes with newer versions of the libraries it's built on, including a fix for a memory safety issue on Linux.

## 0.40.0 (2026-12-14)

- **Drawings**: the start page shows a drawing in Polemic's color while you have no projects yet, in light and dark mode.
- **Right-click in text**: fields and the editor show our own menu, with Cut, Copy, Paste and Select all, in the browser and the desktop app. Shift+right-click shows your browser's menu, with its spelling suggestions.
- **Right-click menus in the browser**: files, folders, outline headings, assets and bibliography entries now have their right-click menu in the browser too, the same menu as in the desktop app. Files add **Download** in the browser, and bibliography entries add **Copy key**. A long press opens the menu on a touch screen.

## 0.39.0 (2026-12-13)

- **New names**: Outline, our study planner, is now called Waypoint, and Mumble is now Rapport.
- **AI credits**: the assistant and every other AI feature on our model now use one monthly budget, shown as credits: Plus has 1 a month and Pro 3. The account menu and the assistant show what is left. When they are used, **Buy credits** opens your account page: extra credits are €9 each and kept for 12 months.
- **The assistant** answers on Mistral Large, and repeats of the same document cost less.
- **Share** works on Plus too: a project can have up to 2 people besides you, open invites included. Pro has no limit, and the invite form says how many there are.
- **Getting started**: a ten-minute tutorial for Polemic is now in our docs. Open it from the **Help** menu or from the start page. The Polemic guides moved to scholarkit.app/docs/polemic, and old links still work.
- **Rate your experience**: tell us how Polemic is working for you, as Bad, Good or Great, with a message if you like. Pick **Rate your experience…** in the **Help** menu on the left rail any time. After a week of use, Polemic also asks now and then in a small card in the corner, at most every three months. Signed in to Scholarkit only.

## 0.38.0 (2026-12-11)

- **Poster template**: a new project can start as a conference poster in three columns (tikzposter), with a header in one of our colors and a QR code that opens your paper, a preprint or your site. Set the link with `\posterqr{…}`.
- **Draft talk or poster**: the assistant drafts a talk (Beamer, 10, 15 or 20 minutes, with speaker notes) or a poster from your main file, as `talk.tex` or `poster.tex` next to it, from the paper's own text, figures, tables and citations. The draft becomes the main file and compiles right away. Each frame and block says which section it comes from, and the draft names any number the paper doesn't have. **Undo** takes it away, **Keep** keeps it. With Plus and Pro, or your own model on any plan.
- **The project's name** in the header renames the project with one click, as in Cursive and Binder. On the desktop, the folder button next to it goes back to all projects, and **Show in Finder** is in the command palette.
- **In the browser**, the ☰ menu is gone. **About Polemic** is in the **?** menu, and **Download project** and **Open in the desktop app…** are in the command palette. Download the PDF from the preview.
- **Settings**, **Sources**: more room under **Add source**.
- **The upgrade dialog** lists Practice in Primer, our new app for practice and cards, among what Plus adds, in place of Quiz me.

## 0.37.0 (2026-12-10)

- **In your browser**, Polemic has its own address: [polemic.scholarkit.app](https://polemic.scholarkit.app), with each project at polemic.scholarkit.app/projects/… instead of app.scholarkit.app/polemic/projects/…. Signing in and your account page are at account.scholarkit.app, and app.scholarkit.app lists everything you have in every app. Sign in once more after the move. After that, one sign-in covers every app.
- **The desktop app** signs in and syncs through api.scholarkit.app, and opens your account page at account.scholarkit.app.

## 0.36.0 (2026-12-09)

- **Profile photos**: the people you share a project with show with their photo, next to **Share** and in the Share dialog, once they add one on their account page. **Settings**, **Account** has a link to add or change yours.

## 0.35.0 (2026-12-09)

### Changed

- **Settings** show less text. Each setting's explanation is behind the info icon next to its name: point at it or click it to read it. The lines under the section titles are gone. What you need to see stays in view, such as where your text goes.
- **Share** opens the Share dialog right away, as in Cursive and Binder, instead of a small panel with **Manage sharing…** behind it. Inviting people and review links are in one place.
- **Empty panels** say less: one short line, such as "No comments yet". Small headings are no longer in capitals, and the help menu in the rail lists **Keyboard shortcuts**.
- In the browser, the menu no longer repeats **Settings**, **Share** and help while a project is open: they are in the rail and the top bar.

### Fixed

- The desktop app comes with newer versions of the libraries that read JSON, web addresses and cookies, and of the one that unpacks updates, which fix known security issues in them.

## 0.34.0 (2026-12-08)

### Added

- **Merged cells and borders in Edit table**: Shift+click a second cell to select a range, then **Merge** joins it into one cell across columns (`\multicolumn`), down rows (`\multirow`) or both. **Unmerge** splits it again. **Borders** gives the table no lines, booktabs lines (top, below the header and bottom, with a `\cmidrule` under a merged header), a line between every row, or lines around every row and column. Polemic adds `booktabs` or `multirow` to the preamble when the table needs it.
- **Edit tables in place**: in the Visual face, a table is a grid you type in. Click a cell to edit it, Tab and Enter move between cells and add rows at the end, and a toolbar above the table adds or removes the caption, sets borders and alignment, merges cells, inserts rows and columns, deletes them or the table, or opens the table's LaTeX. **Insert**, **Table** picks the size from a grid and starts you in the first cell. Copy cells to a spreadsheet, or paste cells from one to fill several at once.
- **Paste tables from spreadsheets**: cells copied from Excel, Numbers, Google Sheets or a Word or web table become a table when you paste them in the Visual face, with **Paste as plain text** under it to keep the text instead. In the Code face they go in as text, with **Insert as a table** to make them a LaTeX table.

### Changed

- Rows and columns can now be added and removed in tables with merged cells.
- **Table from a CSV file…** is now in the Visual face's **Insert** menu.
- An invite to a shared project now works only for the email address it was sent to. Signed in with another account, the invite page says whose invite it is and lets you switch accounts, so a link forwarded by mistake opens nothing.

## 0.33.0 (2026-12-07)

### Added

- **Contact support**: ask a question, report a problem or share an idea from inside Polemic. Choose **Help**, **Contact support…**, click the question mark at the foot of the left rail, or use the account menu. The message says which version and system you use unless you turn that off, and we reply by email, usually within two working days. You don't need to be signed in.
- **Assistant memory**: with Plus or Pro, the assistant can remember what helps next time: about you, about Polemic and about each project, with our model, your own key or a model on this computer. It's off until you turn it on in your account. **Settings**, **Assistant**, **Memory** sets Polemic and this project apart, or clears what the assistant remembers. When it keeps something, the answer says **Memory updated**. Only you have it, also in projects you share.
- While a compile with Polemic waits for a server, the status bar and the preview show how many compiles are ahead of yours, and you can cancel it. A long compile shows how long it has run.
- While a compile with Polemic runs, the preview shows how long it can run on your plan: 30 seconds on Free, 4 minutes on Plus and 10 minutes on Pro.
- **Upgrade to Plus** and **Upgrade to Pro** in the account menu now show what the plan adds and its price, monthly or yearly, with the student price on Plus. **Get Plus** or **Get Pro** opens your account with that choice made, ready to pay.
- **See plans** for the assistant, assistant memory, paper search, grammar checking, review links and sharing now shows what the plan adds for that feature and its price, in the same window as the account menu. When today's cloud compile is used up, **Get more with Plus** or **Get more with Pro** shows what the next plan adds, and on Plus so does a used-up assistant.

### Changed

- **Contact support…** replaces **Report an issue…** in the Help menu, and in the browser's app menu.
- Compiles with Polemic are faster after the first one: the server keeps the files LaTeX writes for itself (such as `.aux` and `.bbl`) for each project, so a small change usually needs one LaTeX run instead of several.

### Fixed

- **Polemic help**, the download button in **Open in the desktop app**, the privacy policy link in **Settings**, **Account** and the LaTeX error guide in the issues panel now open scholarkit.app instead of old addresses.
- Compiles with Polemic that wait or run longer than a minute no longer fail with a server error.
- A compile with Polemic that runs longer than your plan allows now says how long it ran and what helps, instead of a general error.

## 0.32.0 (2026-12-03)

### Added

- Outline's Start writing makes a Polemic project for a hand-in: a LaTeX article with the brief, and the course's binder as its bibliography. Outline shows how many words you wrote, counted as Polemic counts them.

## 0.31.1 (2026-12-01)

### Changed

- On macOS, the window that opens from the download now shows you where to drag Polemic to install it.

### Fixed

- Lists of names in English messages, such as who a project is shared with, no longer put a comma before “and”.

## 0.31.0 (2026-11-30)

### Changed

- **Settings** lists its sections in the order every Scholarkit app shares: **General**, **Appearance**, **Assistant**, **Sources**, **Account** and **Updates**, then Polemic's own under its name: **Editor**, **Writing**, **Compile** and **Git**. **Bibliography** is now **Sources**, the assistant's **Layout** is now **Show it as**, and **Track changes with** moved to **Git**.
- The settings search finds the settings that contain every word you type, instead of every setting with those letters in that order.
- In a narrow window or on a phone, **Settings** opens on the list of sections, and a section opens over it with a back arrow.
- **Settings** has an **Account** section in the browser too, and in both it shows the same card as the avatar menu: who is signed in, your plan and its usage, **Upgrade**, **Manage account** and **Sign out**.

## 0.30.0 (2026-11-29)

### Added

- **Add from Sources…** finds works in the binders of your Scholarkit account, and in those shared with you, grouped by binder. Picking one adds it to your bibliography as BibTeX. Turn it off in **Settings**, under **Sources**. Every plan, Free too.
- **Import by DOI or arXiv ID** is now **Import by ID**, and takes PubMed IDs (`PMID:31452104` or a PubMed link) and ISBNs too.

### Changed

- **Import by ID** looks the ID up through our server instead of asking doi.org from your computer, so it needs you to be signed in to your Scholarkit account. The **Look up DOI and arXiv IDs online** setting is gone.

## 0.29.0 (2026-11-28)

### Added

- On the account page, **Release news by email** gets you an email when a new version of Binder, Polemic or Cursive is out, at most once a month. It stays off unless you turn it on.
- In the browser, **A new version is available** shows at the bottom left after we update Polemic. **Load new version** saves your work first, then loads it; **Later** hides it until the next version. The desktop app's **Update ready** card has the same look.
- The account menu shows how much of this month's assistant you've used, on Plus and Pro, next to storage and cloud compile.

### Changed

- Polemic is now licensed under the GPL-3.0, like Binder and Cursive. Earlier versions stay available under the MIT license.
- The review page links to Polemic on our website, and shows **Made with Polemic, free and open source** to readers who aren't signed in.
- The assistant speaks Dutch, German, French and Spanish too: its buttons, menus and messages follow the interface language.
- A shared project no longer shows **Reconnecting…** for a connection that comes back within 2 seconds, as it does while we update the services. In the browser, a page that was open during an update reloads itself if it needs to, instead of leaving part of it blank.

## 0.28.0 (2026-11-26)

### Added

- The assistant works in the browser too. With Plus and Pro it answers on our model, hosted in the EU and not trained on what you send. In the desktop app you can still use your own provider or a model on your computer, on any plan.
- **Ask** next to your avatar opens the assistant as a bar over the editor, with its latest answer above it. **Open in the side panel** shows the whole conversation on the right instead. Cmd+J (Ctrl+J on Windows and Linux) opens it too.
- With text selected, Cmd+J opens the Ask menu next to it: ready actions such as **Fix the LaTeX** or **Make it shorter**, or a question of your own.
- In the desktop app, a project you share with others is live, as in the browser: your changes save as you type and reach the others right away, theirs come into your files as they make them, and their faces and cursors show who is where.

### Changed

- The assistant's modes are now called LaTeX and Writing, and look the same as in Cursive and Binder.
- In the browser, the people in a shared project see your typing as you type, instead of after a pause.
- In the browser, the Visual face brings in other people's changes where they made them, so your place stays, and a bar with their name shows which paragraph each of them is in.
- In the browser, the status bar says who is working with you, such as "Live with Anna and Tom", and says so when the connection drops: your changes are kept and sent when it's back.
- The faces and cursors of the people in a project have the same colors as in Cursive.

## 0.27.0 (2026-11-26)

### Added

- **Add from Sources** also finds papers in OpenAlex's 480 million works by their title or authors, as you type, and adds one to your bibliography with its details. It comes with Plus and Pro and needs your Scholarkit account: Plus finds titles and authors and looks up the rest when you add a paper, Pro shows each paper's year and journal as you choose.

### Changed

- Inviting people to a project comes with Pro. The people you invite can be on any plan, Free included. When you move to Plus or Free, the people in your projects keep their access, but you can't invite anyone new; **Share** shows **See plans** instead.
- Plus has unlimited active review links, as Pro does.
- The symbol categories in **Symbols** and the host in **Publish…** open Polemic's own list instead of your system's, like the other dropdowns.
- Scroll bars are slim and rounded, in Polemic's grays, and in dark mode too.

## 0.26.1 (2026-11-26)

### Changed

- Review links are short, such as `scholark.it/k3Rq8ZtW2m`. Links you made before keep working.
- Polemic's icon at the top left takes you back to your projects, as in Cursive and Binder: in the browser to your Scholarkit home page, in the desktop app to the list of projects. In the browser it replaces the Scholarkit icon and the **Scholarkit home** link on the list of projects.
- **Settings** is also at the bottom of the bar on the left, as in Cursive and Binder.
- While Polemic opens, you see its layout with a spinner where your project appears, as in Cursive and Binder. It no longer waits two seconds before your project shows.
- In the browser, Polemic has its own address: your projects are at `app.scholarkit.app/polemic/projects`. Links and bookmarks to the old address keep working.
- The menu under your avatar is the same in Polemic, Cursive, Binder and on your Scholarkit home page, with **Upgrade to Plus** on Free and **Upgrade to Pro** on Plus. In the browser, **Manage account** opens your account page in the same tab.
- Starting a project looks the same in Polemic, Cursive and Binder: one card with the name, templates as tiles and **Create**. In the browser the page only makes projects; your projects are on your Scholarkit home page, where you can also rename and delete them. In the desktop app, your recent projects stay under the card. Your storage and cloud compile use are in the menu under your avatar.

## 0.26.0 (2026-11-24)

### Added

- When something goes wrong, Polemic sends us an error report so we can fix it: what failed and where in its code, never your text, file names or email address. In the desktop app, turn it off under **Settings → General → Error reports**.
- In the browser, **Scholarkit home** on the list of projects and in the menu opens your Scholarkit home page. It lists everything in your account, from Binder, Polemic and Cursive, in one place.

### Changed

- The plans are now Free, Plus and Pro. Student is a student price on Plus, and the account settings show your plan by its new name.

### Fixed

- The desktop app guards your files and keys better, in case harmful code ever ran inside it. It imports only files you pick or drop, and **Export PDF** saves only where you choose. Your saved API keys for the AI provider and Zotero stay inside the app. Each key goes only to the address you saved it for. After you change the AI provider's address, paste your key again.

## 0.25.0 (2026-11-22)

### Added

- The desktop app keeps itself up to date. It checks for a new version when it starts and once a day, downloads it in the background and shows **Update ready**. Choose **Restart now** to install it; your work is saved first. **What’s new** lists the changes. Turn the check off, or check now, under **Settings → Updates**. This version is the last one you download by hand.
- In the browser, **Settings → Bibliography → Sources** is there too, so "Add from Sources…" can cite from more than the project's own bibliography. Add a .bib file from any of your projects, or all of them in one project, with **Add source → BibTeX file from a project…**. It is read from your account each time, so changes to it show up on every device.
- Zotero cloud works in the browser: add your zotero.org API key under **Add source → Zotero cloud…**. The key is kept in that browser only. The Zotero app stays in the desktop app, since a browser can't connect to it.

### Changed

- Polemic’s source code moved to [github.com/dwarsbit/polemic-oss](https://github.com/dwarsbit/polemic-oss), and **About Polemic** links there. Releases and updates come from there too.

### Fixed

- The desktop app comes with newer versions of the libraries that clean up HTML and make secure connections, which fix known security issues in them.

## 0.24.0 (2026-11-12)

### Changed

- The issues list says the most common LaTeX errors in plain words. "Undefined control sequence" becomes "Unknown command `\frrac`", with the command named even when the error is inside a macro or an argument. A missing package, image or file, a document that needs XeLaTeX or LuaLaTeX, a character pdfLaTeX can't print, a `$` or a brace that is missing and many more read the same way.
- Open an issue to see what to do about it, the source line with the place marked and TeX's own message.
- The error to fix first is on top and open. The errors after it fold into one row, since they usually disappear with the first. An error that repeats is one row that says how often.
- Warnings of one kind, such as citations without a bibliography entry or font variants that were replaced, are one row that lists each place.
- When a compile fails, the preview names the first error, and **Show the error** takes you to it.
- The issues list opens by itself when a compile starts to fail. If you close it, it stays closed until a compile works and a later one fails.
- The marks in the editor show the same wording.
- Messages for what goes wrong outside a compile say what happened and what to do next. A file that can't be opened or saved names the cause, such as a full disk or a denied permission, instead of a system code. Sign-in, Git, lookup and AI messages name the next step.
- An open issue offers what Polemic can do about it: **Compile with XeLaTeX** or **Compile with LuaLaTeX** when the document needs another TeX engine, and a link to CTAN for a package or class that isn't found.
- **Fix** covers more errors and says what it will change: `\newcommand` for a command that exists and `\renewcommand` for one that doesn't, an environment that is never closed, a `}` forgotten at the end of a heading or command, and an image or included file whose name is close to one in the project, also when only capitals or the extension differ.
- **Ask AI** passes on what Issues says about the error, so the answer starts from there.
- An open issue links to the section of the guide to LaTeX errors on the website that covers it.

### Fixed

- Errors in files that TeX finds through the main file's folder now show in the issues list. Before, a project with its main file in a subfolder could fail with no error to show.
- A missing package, class or file now points at the line where the compile stopped. The "Emergency stop" that follows it is no longer listed as an error of its own.
- When a class or package stops because it needs XeLaTeX or LuaLaTeX, the issues list says so instead of showing only "Emergency stop".
- A failed BibTeX, glossary or index run is reported in the issues list. Before, some of these compiles failed with no error to show. BibTeX errors such as a repeated entry point at the line in your `.bib` file.
- **Fix** is offered for more errors, because Polemic now finds the source line that TeX prints below its help text.
- The hint about fonts that Polemic's server doesn't have no longer shows on the error that says a document needs XeLaTeX or LuaLaTeX.

## 0.23.0 (2026-11-11)

### Added

- A **Share** button in the toolbar, in the desktop app and in your browser. It opens a small panel where you invite someone by email and copy a review link. **Manage sharing…** opens the full dialog.
- Review links can be copied again later, on the computer where you made them. Before, a link was shown once.
- **Open from your account…** now asks where to keep a project that isn't on your computer yet: in your projects folder, or in a new or empty folder you pick. Projects that are already on this computer say so and open their folder.
- In your browser, the menu has **Open in the desktop app…**. It opens the project in Polemic on your computer, where you choose its folder, and it stays in sync with what you write in the browser. Without the desktop app, it points you to the download.

### Changed

- The **Share** dialog is simpler: people first, then review links, with less to read. Your first review link publishes the project for you, and **Publish again** shows reviewers your latest changes.
- The **Share** dialog mentions sync only when something needs your attention. The status bar still shows whether the project is synced.
- In your browser, an empty projects list says how to start: name a project and pick a template, or upload a zip of a project you have.

## 0.22.0 (2026-11-09)

### Added

- When you're signed in, your photo or initials show at the right end of the toolbar, in the desktop app and in your browser. Click it to see your plan, your storage and today's compile time, and to manage your account or sign out.

### Changed

- Your account shows how much of today's cloud compile you've used as a percentage, on every plan, Pro included.
- The accent color is now plum, the warm purple of the old app icon, in place of indigo: the app icon, buttons, links, focus rings, selected rows and the commands in the Polemic syntax theme.
- The interface and the visual view use DM Sans, the typeface of the Polemic logo and website, instead of your computer's system font. It comes with the app, so Polemic looks the same on every computer.

## 0.21.0 (2026-11-09)

### Added

- Shared projects now sync both ways with your Polemic account. What you save in the desktop app appears within seconds when you open the project in your browser, and changes made there arrive in the folder. A file you have open with unsaved edits takes in the changes and keeps yours. Changes you make offline sync when you're back online. Projects you shared before sync the next time you open them, after a one-time notice, and become editable in the browser. The status bar shows whether the project is synced, and **Share** opens it in your browser.
- **Open from your account…** on the start screen opens a project you made in your browser, or shared from another computer, in a new folder in your projects folder that stays in sync.
- A shared project inside iCloud Drive, Google Drive, Proton Drive, Dropbox or OneDrive gets a one-time warning, since two syncs on the same files can get in each other's way.
- Invite people to a shared project by email from **Share**, as editors or commenters. Editors work on the project in their own desktop app or in the browser with a free account, and what they add counts toward your storage. You can change what each person can do, cancel invites and remove people. A project someone shared with you shows whose it is, and you can leave it.
- A shared project with a Git remote, that other people work on too, gets a one-time notice: their changes already arrive through Polemic, and conflict markers from a Git merge would reach everyone.
- Shared projects have online snapshots, kept once an hour while anyone works on them: all of the last two days, then one a day for 30 days. They don't count toward your storage. **Online snapshots** in the desktop app, and **Snapshots** in the browser, show what changed since one, and the owner and editors can restore the whole project or a single file for everyone. Comments stay as they are, and the project as it was before is kept as a snapshot, so a restore can be undone.

### Changed

- The assistant's modes are now **Syntax** and **Prose**. Syntax fixes LaTeX and leaves your text alone. Prose polishes your wording and never changes what your text says: a change that would alter a citation, reference, math, a number or a "not", or that spans more than one paragraph, is held back. LaTeX becomes Syntax and Both becomes Prose.
- **Share for review** is now **Share**, since it also invites people.
- The account card in Settings is redesigned. Signed in, it shows your photo from Google, Apple or Microsoft sign-in (or your initials), your plan, and how much storage and compile time you've used today. Signed out, **Create account** opens the sign-up form in your browser. The server field is now behind **Use custom server**.

## 0.20.0 (2026-11-07)

### Added

- **Settings → Account** links to your account page, where you can download a copy of your data or delete your account, and to the privacy policy.

## 0.19.0 (2026-11-06)

### Changed

- Polemic has a new look. The app icon is a white page with a slash on an indigo tile, and indigo is now the one accent color: buttons, links, focus rings, selected rows and the commands in the Polemic syntax theme. Text fields have the same rounded corners as buttons, with a border. Open files are flat tabs with an indigo underline, the dot for unsaved changes is amber and the start screen sits on a plain background, picks the template from one row and shows when you last opened each recent project.
- The online services now come with every Polemic account, on the Free, Student and Pro plans. Grammar checking in every language, cloud compile and review links work on the Free plan too; the plan sets your storage, your compile time each day and how many review links work at once. **Settings → Account** shows your plan.
- When your plan's compile time for the day is used, the preview says so and offers to compile on this computer. Review links your plan has paused show as **Paused** in **Share for review**.
- When a file you have open changed in another program or through Git, the editor now takes in the change when you come back to Polemic and keeps your cursor, selection and undo history. Before, it reloaded the file.

### Fixed

- Picking a spelling language that has to be downloaded now switches to it right away. Before, the setting kept showing English and words already marked weren't checked again until you reopened Polemic.
- When Polemic can't load your recent projects, the start screen now says so. Before, it kept showing **Loading…**.

## 0.18.0 (2026-11-05)

### Added

- Assistant: a chat in the right sidebar that helps with LaTeX errors, packages, tables, floats, math and layout. It reads your project, proposes changes you review as diffs and, once you allow it, compiles to check a fix. A menu picks what it helps with: LaTeX, your text or both. In LaTeX mode, a change that edits your words shows a warning. Right-click in the editor to ask about the selection.

### Changed

- **Ask AI** on an issue now opens the assistant with that error, so you can follow up on the fix. The assistant needs a model that supports tool calls.
- The assistant's question field is now one card: the context chips sit on top, the field grows as you type, and the mode picker, the model in use and the send button sit below. Click the model name to open the settings.
- The assistant settings now start from a provider: Mistral, OpenAI, Anthropic, Ollama, LM Studio or a custom OpenAI-compatible endpoint. Each one fills in its address, asks for a key only when it needs one and lists the models you can pick, with **Load models** to fetch them from the provider. Local providers run without a key.

### Fixed

- Errors raised inside a package, such as fontspec saying it needs XeLaTeX or LuaLaTeX, now show in the issues list. Before, these compiles failed with no error to show.
- Automatic engine choice picks XeLaTeX or LuaLaTeX for more projects: those whose own class or style files load fontspec, Chinese and Japanese documents (ctex, xeCJK, luatexja), and projects whose latexmkrc names the engine.

## 0.17.0 (2026-11-05)

### Fixed

- The Windows installer is now signed, so Windows no longer warns that it comes from an unknown publisher.

## 0.16.0 (2026-11-05)

### Added

- Projects with a glossary or a nomenclature now compile with the list filled in.

### Changed

- Editor tabs scroll sideways with the mouse wheel, show a thin scrollbar on hover and fade at the edges where more tabs are hidden. The active tab stays in view.
- A project without `main.tex` now opens with its main file rather than the first chapter.

### Fixed

- Projects with chapters in subfolders now compile.
- A main file in a subfolder now finds its chapters, bibliography and figures.
- Long compile errors now show in full, and warnings point to the file they come from.
- While a compile has errors, the issues list no longer fills up with undefined citations and references that only follow from them. Errors come first and each issue is listed once.

## 0.15.0 (2026-11-04)

- Share for review (Professional): publish a project to your Polemic server and make review links that open its source and PDF in a browser.
- Comments that reviewers write on the review page arrive in the Comments panel with their name, and you can reply to them.

## 0.14.0 (2026-10-30)

Initial release! 🎉
