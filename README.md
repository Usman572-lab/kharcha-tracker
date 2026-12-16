# Kharcha Tracker

[Open the live app](https://kharcha-tracker-usman.steelybough.chatgpt.site/)

Track expenses and budgets in PKR. The live app requires **Sign in with ChatGPT** before an account can read or write expenses. Records are separated by account. Monthly CSV export, full JSON backup, import without overwriting existing entries, and restore of the previous saved version are available in the app.

[See more projects in Usman's portfolio](https://usman-front-end-portfolio.steelybough.chatgpt.site/)

## Use it

1. Open the live app and sign in with your ChatGPT account.
2. Add an expense with an amount, category, and date.
3. Use **Backup & restore** to download a private copy. Backups contain your expense records; keep them somewhere safe. Old browser-only entries can be imported explicitly from the original browser on the original site.

## Source and tests

- `app.html`: Tracker interface used by the Worker.
- `worker.mjs`: Request handler for the interface and account data.
- `drizzle/`: Ordered D1 migrations. Apply once, in order.
- `index.html`: Static landing page that links to the real app; it does not accept entries.

Run `node build.mjs` and then `node test-worker.mjs` with Node.js 24. The test uses a temporary local SQLite database and simulated accounts. It checks signed-out rejection, account separation, validation, preservation across migrations, and previous-version restore.

The hosted application uses a Cloudflare Worker and D1 (`DB` binding) behind the ChatGPT Sites authentication gateway. The gateway provides the verified account identity. **Do not deploy the Worker directly to an endpoint where clients can supply that identity header.** GitHub Pages can serve the static landing page only; it cannot run this login or cloud storage. The repository contains source, not user data or credentials.
