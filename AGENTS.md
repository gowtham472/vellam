# Vellam discussions

## Use the Vellam light design

Use the light version of `web/` as the visual reference for everything created for Vellam, including pages, standalone HTML, diagrams, documents, slides, illustrations and exports. Check the current website before designing. Reuse its typography, spacing, shapes, colours, surface treatments and icons across formats.

- Follow [theme.css](web/src/theme.css) and [styles.css](web/src/styles.css). Use Plus Jakarta Sans for text and JetBrains Mono for technical labels and values. Use the light surfaces and brand blue, preserve the website's risk colours and keep physical components and wire colours accurate.
- Use Hugeicons through [icons.tsx](web/src/icons.tsx) or export the same glyphs when working outside React. Keep labels accessible.
- The Vellam icon is the mascot. Use [Mascot.tsx](web/src/components/Mascot.tsx) or the [mascot favicon](web/public/favicon.svg) for the brand mark and app icon. Do not substitute a wave, emoji or invented logo.
- Keep standalone deliverables usable offline by embedding the necessary assets and retaining licence notices. Check the rendered result against the light website.

## Documentation is part of every change

Document every Vellam change and decision in the same task, including code, hardware, configuration, tests, data, deployments and documentation policy. Group related edits under one dated entry in `decison.md`. Record what changed, why, affected files, checks run and their results, skipped checks and remaining work. Link to earlier decisions that the change revises.

Update affected README files, team briefs, setup instructions, architecture diagrams, technical guides and accuracy reports alongside the change. Keep historical results and release artifacts dated. Distinguish local work from committed, published and physically verified behavior. Before finishing, check changed links and commands and reconcile conflicting descriptions. Mention documentation updates and outstanding limitations in the handoff.

## Running Q&A

Keep the running project Q&A in [decison.md](decison.md), using that exact spelling. When a Vellam discussion adds a question, solution or change of direction, update it in the same task. Record the date, the question, the answer, what evidence supports it and what remains open. Preserve earlier decisions and link to their replacements. Distinguish proposals, software results and physical tests. Use anonymous examples and keep private household data and keys out of the log.
