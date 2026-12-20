# Believe in Them website: push it and switch it on

Everything below is PowerShell on your Windows PC. Do the parts in order.

## 1. Put the files in your folder and look at the site

1. Download `believeinthem-site.zip` (attached in the thread) to your Downloads folder.
2. Open PowerShell and run:

```powershell
cd C:\Users\admin\Documents\Projects\bit
Expand-Archive -Path "$HOME\Downloads\believeinthem-site.zip" -DestinationPath . -Force
node scripts/build.js --check        # should end with "up to date" on every page
pip install pyyaml                   # once only
py scripts/validate-cms.py           # should say "consistent"
py -m http.server 8000               # then open http://localhost:8000 in your browser (Ctrl+C to stop)
```

## 2. Commit and push to GitHub (bitministrybz-cmd/BIT)

Your GitHub noreply email is at github.com > Settings > Emails (it looks like `12345678+bitministrybz-cmd@users.noreply.github.com`).
These settings apply to this folder only, so your other GitHub account is not affected.

```powershell
cd C:\Users\admin\Documents\Projects\bit
if (-not (Test-Path .git)) { git init -b main; git remote add origin https://github.com/bitministrybz-cmd/BIT.git }
git config user.name  "bitministrybz-cmd"
git config user.email "PASTE_YOUR_NOREPLY_EMAIL"
git config credential.https://github.com.username bitministrybz-cmd
git branch -M main
git add -A
git commit -m "Initial Believe in Them website"
git push -u origin main
```

If Windows signs in with your other GitHub account, run this, then push again and sign in as bitministrybz-cmd:

```powershell
"protocol=https`nhost=github.com`n" | git credential-manager erase
```

If the push says "refusing to allow ... workflow", sign in with `gh auth login` (choose bitministrybz-cmd) and push again.

## 3. Turn on GitHub Pages (github.com/bitministrybz-cmd/BIT)

1. Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. Settings > Actions > General > Workflow permissions: **Read and write permissions** > Save.
3. Actions tab > "Build and deploy to Pages" > **Run workflow**. Wait for the green check.

## 4. Domain (believeinthem.org at Namecheap)

1. GitHub (your avatar) > Settings > Pages > **Add a domain** > `believeinthem.org`. GitHub shows a TXT record. Keep that page open.
2. Namecheap > Domain List > Manage > make sure Nameservers = **Namecheap BasicDNS**.
3. Advanced DNS > delete the parking records (CNAME `www` > parkingpage..., URL Redirect `@`). Keep any email (MX/TXT) records.
4. Add these and click the green check on each:

| Type | Host | Value |
|---|---|---|
| A Record | @ | 185.199.108.153 |
| A Record | @ | 185.199.109.153 |
| A Record | @ | 185.199.110.153 |
| A Record | @ | 185.199.111.153 |
| CNAME Record | www | bitministrybz-cmd.github.io. |
| TXT Record | _github-pages-challenge-bitministrybz-cmd | (code GitHub showed) |

5. Back on GitHub click **Verify**. Then repo Settings > Pages > Custom domain: `believeinthem.org` > Save.
6. Check from PowerShell (can take 30 min to a few hours):

```powershell
Resolve-DnsName believeinthem.org -Type A -Server 8.8.8.8
Resolve-DnsName www.believeinthem.org -Type CNAME -Server 8.8.8.8
```

7. When Settings > Pages says the DNS check passed, tick **Enforce HTTPS**.

## 5. CMS login (so the board can edit at believeinthem.org/admin)

1. **Cloudflare** (free account): Workers & Pages > Create > Hello World worker, name it `believeinthem-decap-proxy` > Deploy > Edit code > paste everything from `worker/index.js` > Deploy. Copy its address (ends in `.workers.dev`).
2. **GitHub OAuth App** (signed in as bitministrybz-cmd): Settings > Developer settings > OAuth Apps > New OAuth App
   * Application name: Believe in Them CMS
   * Homepage URL: `https://believeinthem.org`
   * Authorization callback URL: `https://YOUR-WORKER-ADDRESS/callback`
   * Register > Generate a new client secret. Copy the Client ID and secret (do not paste them in chat).
3. **Cloudflare Worker > Settings > Variables and Secrets**:
   * `GITHUB_CLIENT_ID` (Text) = the Client ID
   * `GITHUB_CLIENT_SECRET` (**Secret**) = the secret
   * `ALLOWED_ORIGINS` (Text) = `https://believeinthem.org,https://www.believeinthem.org`
4. Open `admin/config.yml`, replace the `base_url` line with your Worker address, then:

```powershell
git add admin/config.yml
git commit -m "Set CMS login address"
git push
```

5. Open https://believeinthem.org/admin/ > Login with GitHub. Anyone else who edits needs their own GitHub account added under repo Settings > Collaborators.

## 6. Contact form (EmailJS)

1. emailjs.com > add an Email Service (the Gmail inbox that should receive messages) > create a Template using `{{from_name}}`, `{{reply_to}}`, `{{phone_number}}`, `{{contact_reason}}`, `{{message}}`.
2. In the CMS: Site Settings > Contact Form Service: paste Service ID, Template ID, Public Key > Publish.
3. EmailJS > Account > Security: allow only `believeinthem.org`.
Until this is done the form politely asks people to call or email instead.

## Editing later
Pull before you edit files on your PC, because the CMS and the build robot both commit to main:

```powershell
git pull
```
