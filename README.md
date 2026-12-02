# studyvault

## Paystack live payments

The browser checkout uses a Paystack **public** key; transaction verification uses a
Paystack **secret** key on Firebase Functions. Never put the secret key in frontend
configuration, source control, or chat.

1. In GitHub, open **Settings → Secrets and variables → Actions → Variables** and add
   `VITE_PAYSTACK_PUBLIC_KEY` with your `pk_live_...` key. The Pages deployment workflow
   requires this variable and fails instead of deploying with a test key when it is missing.
2. From the project root, run `firebase functions:secrets:set PAYSTACK_SECRET_KEY` and
   enter the `sk_live_...` key at the secure prompt. Then deploy the verifier with
   `firebase deploy --only functions:verifyPaystackPayment`.
3. Trigger the GitHub Pages deployment again so the frontend is built with the live public
   key. Make a small live transaction to verify the complete checkout and verification flow.

If a secret key has ever been exposed, rotate it in Paystack before setting the replacement.

## Leaderboard summary migration

The leaderboard uses server-maintained per-user summaries. Deploy the indexes and rules,
then deploy `completeMockAttempt` before running the backfill so new completions are
aggregated atomically:

1. Run `firebase deploy --project=bece-prep --only firestore:rules,firestore:indexes` and wait for the new
   leaderboard indexes to finish building.
2. Run `firebase deploy --project=bece-prep --only functions:completeMockAttempt`.
3. Use authorized Firebase Admin Application Default Credentials and preview the migration:

   ```powershell
   $env:GCLOUD_PROJECT = "bece-prep"
   npm.cmd ci --prefix functions
   npm.cmd --prefix functions run backfill:leaderboard -- --project=bece-prep --dry-run
   ```

4. Confirm the dry-run project and attempt counts, then apply the idempotent backfill:

   ```powershell
   npm.cmd --prefix functions run backfill:leaderboard -- --project=bece-prep --confirm-write
   ```

5. Deploy `leaderboard`, `sendStudyNotificationSchedules`, and `notifyNewPublishedPaper`
   with `firebase deploy --project=bece-prep --only functions:leaderboard,functions:sendStudyNotificationSchedules,functions:notifyNewPublishedPaper`.
6. Deploy the frontend only after the backfill completes.

The script refuses to write without an explicit project match and `--confirm-write`.
Do not deploy the summary-based leaderboard reader until the backfill completes.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
