# BrewLog app: setup

Upload everything in this folder to a GitHub repo named `brewlog` (keep the folder structure: src/, tests/, schema/, tools/). Your brew data never goes here; it stays in Dropbox.

1. Host the files. GitHub Pages: create a repo named `brewlog`, upload the files and folders, then Settings → Pages → Source "Deploy from a branch", branch `main`, folder `/ (root)`.
   Your app address: https://YOUR-GITHUB-NAME.github.io/brewlog/
2. Dropbox app console → your app → Settings → Redirect URIs, add both:
   https://YOUR-GITHUB-NAME.github.io/brewlog/
   https://YOUR-GITHUB-NAME.github.io/brewlog/index.html
3. On your phone (Chrome) open the app address → Settings → Storage → "Keep my brews in" → Dropbox, and sign in. This creates Dropbox/Apps/<your app name>/. (Choose "This device only" instead to keep everything in the browser, with Back up to a file for safekeeping.)
4. On a computer, upload the contents of the BrewLog data zip (index.json, brews/, config/) into that Apps folder. If an older upload left a history/ folder there, it can be deleted: history now comes from the brew files. Your vessels, water, equipment and defaults live in config/, never in this app code.
5. The app downloads every brew on first sync (the status at the top shows progress) and keeps a copy on the phone for offline use. Then Chrome menu ⋮ → Add to Home screen.

Updating the app later = upload the changed files; run `python3 tests/run_all.py` first if you have Python. Data is untouched.
