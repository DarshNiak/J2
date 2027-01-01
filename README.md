# Jeopardy Night

Write your own quiz board and play it with friends on one screen. Works on phones (upright or sideways) and computers,
and can be added to the home screen.

**Play:** https://darshniak.github.io/J2/

## Your questions
- **Make a new game** starts from the default questions or an empty board. **More → Use as default questions** makes any game
  the default on that device.
- Fill in categories, questions and answers. Everything saves as you type.
- Up to 6 categories of 5 questions, an optional second round at double value, and an optional final.
- **Dollar values** can start at $1, $10, $100 or $200.
- Games are kept in the browser you wrote them in. **More → Share link** puts the whole game in a link, to open on another
  device or send to a friend. **Save as file** makes a backup, **Open a file** brings it back.

## Playing
One person hosts. Pick a question, mark each team **Right** or **Wrong**, then go back to the board. **Undo** re-opens the
last question; tap a score to change it by hand. On a computer, Space shows the answer and Esc cancels a question.

## Development
`npm install`, then `npm run dev`. `npm test` runs the rules tests; `npm run build && npm run e2e` plays the built game in
Chromium at four screen sizes (needs Playwright).

Each push to `main` or the working branch named in it runs `.github/workflows/deploy.yml`, which tests, builds and publishes `dist` to the `gh-pages` branch.
