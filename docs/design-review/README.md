# Visual balance audit

Screens captured at 360, 390, 430 and 820 px wide (full sets are in the PR thread; contact sheets here).
Severity: H = visibly broken, M = noticeably unbalanced, L = polish.

| Screen | Found | Status |
| --- | --- | --- |
| Home / resume | M (hero hidden while a game is in progress): hero up to 300 px tall, crowds the game card; background star sat behind "Recent games" | Fixed (hero capped at 230 px, 14 px clearance, background symbols calmer) |
| Archive (empty) | M: search, chips and two date pickers shown with nothing to filter, mascot pushed down | Fixed (filters only when there are games) |
| New game 1 / 2 | M: empty name boxes without hint; step-2 back arrow was a squashed "‹" with a different size to step 1; hero touched the Save location card | Fixed (placeholders, same back icon, clearance) |
| Hand-over | M: centre background star and snowflake sat behind "10,000 to go" and the pill | Fixed (centre symbols removed, opacity 0.28 to 0.16) |
| Turn start / mid-turn | L: hero size jumped with the digits of the total | Fixed (hero moved to the status bar, fixed size) |
| Confirm (bank / bust) | M: left-aligned text under a centred hero, large gap | Fixed (centred like the hand-over, tighter hero slot) |
| After bust | M: same background overlaps as hand-over | Fixed |
| Board (finished) | M: lone "Results" button squeezed into a narrow column | Fixed (full width) |
| Final | H: hero crammed in the header corner over the stripe, title truncated, big empty area below ranking | Fixed (hero in the free space, header clean) |
| Game detail | H: action rows touching, Send button duplicated, title tight under stripe | Fixed (2x2 grid with gaps, spacing above the prompt) |
| Settings | M: default-rule select cut off ("House rules (no") | Fixed (select under its label) |
| Share image | M: with two players the podium left an empty slot on the right | Fixed (podium centred) |
| Player icons | L: letters on the gingerbread icon sit over the belly dots | Fixed (letter on an icing badge, also in the share image) |
| Tablet / desktop (820) | L: phone column floats in a flat green field | Fixed (snow field and warm glows outside the column) |
