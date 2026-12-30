# StudentApp release plan

Use the Git checkout in `C:\Users\satis\Documents\studentapp`, not the OneDrive copy.

| Destination | Publisher | Source |
| --- | --- | --- |
| `raftsys.in` | Hostinger Node.js GitHub integration | `main`, `backend` |
| `studyplan.raftsys.in` | Hostinger static Git integration | `frontend-live`, repository root |
| SQLite and NCERT library | Private persistent storage | Never copied by the workflow |

The workflow runs on pull requests to `main`, pushes to `main` and manual runs.
Only a successful run on the current `main` can publish the frontend, and only
when `PUBLISH_FRONTEND` is `true`. A build artifact is available for 14 days
even if publishing is disabled. No Hostinger password, SSH key or personal
access token is required. The publish job uses GitHub's temporary repository token.

## Activate once

1. Check that the backend uses a private persistent `DATABASE_PATH` and `ASSETS_DIR`,
   not `public_html`, `dist`, or `hbuilds`. Confirm the correct database and 79
   chapter PDFs are present. Take a consistent SQLite backup using SQLite's backup
   API or an offline snapshot, not a live copy of only the WAL database file.
   Keep a private off-site copy, verify it with `PRAGMA integrity_check`, and test
   restoring to a separate path. Retain daily backups and take one before schema
   changes. Check that the hosting backup actually includes these private folders.
   Replace default account passwords and disable demo seeding in production before
   relying on the site for personal data. Hiding demo credentials is not sufficient.
2. In Windows CMD, submit the automation for review:

   ```cmd
   cd /d C:\Users\satis\Documents\studentapp
   git switch -c setup/hostinger-ci
   git add .github/workflows/hostinger.yml .github/publish-frontend.sh DEPLOYMENT.md
   git commit -m "Check StudentApp builds and publish verified static releases"
   git push -u origin setup/hostinger-ci
   ```

3. Open a pull request into `main`. In GitHub Actions check **Backend checks**
   and **Frontend checks**. In GitHub Settings → Rules → Rulesets, protect
   `main`: require pull requests, both checks, up-to-date branches and no bypass.
   Merge only after both pass. If rulesets aren't available on your plan, enforce
   this manually. **Hostinger starts the backend on a main push, not after the
   push workflow finishes.** A direct push can publish a broken backend.
4. Keep the existing `raftsys.in` Node.js deployment: Node 24, npm, NestJS,
   `backend`, `npm run build`, `dist`, `main.js`. Keep `NPM_CONFIG_INCLUDE=dev`,
   `NODE_ENV=production`, `FRONTEND_URL=https://studyplan.raftsys.in`,
   `TZ=Asia/Kolkata` and the confirmed private storage paths. Keep automatic
   Git deployments enabled. Do not replace this with the static Git feature.
5. In GitHub → Settings → Secrets and variables → Actions → **Variables** add
   `PUBLISH_FRONTEND` with value `true`. Go to Actions → StudentApp release →
   Run workflow → `main`. Verify that `frontend-live` contains `index.html`,
   `assets/` and static icons, not application source. Do not merge this branch
   into `main` or edit it by hand. If publication is denied, check the repository
   Actions policy allows the publish job's `contents: write` permission.
6. Download a backup of the current **subdomain's** `public_html` before
   connecting Git. Hostinger replaces the contents of the selected destination.
   Keep unrelated files and data out of it. In hPanel select **studyplan.raftsys.in**
   → Advanced → GIT (or Connect Git) → GitHub → `skymsc9999/studentapp`.
   Choose branch `frontend-live`, source `./`, destination `public_html`.
   Verify all three fields before clicking Deploy. Do not select `main`, the
   `frontend` source folder, or the backend domain. Enable automatic deployment.
   If hPanel requires an empty directory, stop and preserve the current site
   before arranging the cutover. Do not delete the site or change DNS.

## Normal release

Start a feature branch from up-to-date `main`. Commit only the intended source
files, push the branch and open a PR. The Linux jobs use Node 24 and locked npm
dependencies. They test the API with disposable databases, reproduce Hostinger's
`require()` startup, check CORS, and build Vite with `https://raftsys.in`.
No production data or secrets are needed. Merge a green PR. Hostinger builds
the backend from `main`; GitHub publishes the verified frontend if its content
changed. The static branch is fast-forward only. No ZIP upload is required.

These are **independent deployments**, not an atomic release. Add compatible
API and database changes first, verify them, then release the dependent UI in
a second PR. Remove obsolete API fields only after old clients no longer need them.

## Verify and recover

- Check GitHub Actions and **both** Hostinger deployment histories. The workflow
  confirms a Git push, not successful serving. On the first changed UI release
  confirm Hostinger received the branch update; use hPanel Deploy if it did not.
- Check `https://raftsys.in/` returns `Hello World!`, hard-refresh the subdomain,
  sign in with your own account, verify existing progress and open a PDF.
  If the frontend is stale compare its HTML asset names with `frontend-live`.
- Failed checks: fix the PR. Failed static upload: rerun on the latest `main`.
  Set `PUBLISH_FRONTEND=false` to pause future static pushes. This does not
  stop the separate Hostinger backend deployment.
- Broken frontend: revert the offending source change in a new PR. For immediate
  recovery pause static publishing and restore the previous verified static
  artifact to the subdomain only. Re-enable after the corrected build.
- Broken backend: check hPanel Runtime Logs and use Hostinger Roll back if the
  prior app supports the current schema. Follow with a revert PR. An app rollback
  does not restore SQLite. Never overwrite live data as part of a code rollback.
  For data recovery, stop writes, preserve the current database, validate a
  separate restored copy, then explicitly approve switching the database path.

Hostinger references: [static Git](https://docs.hostinger.com/websites/git),
[Node.js Git deployments](https://docs.hostinger.com/node.js/git-deployments),
[rollback](https://docs.hostinger.com/node.js/deployments).
