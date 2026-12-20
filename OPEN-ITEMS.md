# Open items (things only a person can answer or do)

Tick or delete each line when it is resolved. Nothing on the site was invented: anything not in the brochure is listed here instead.

## Content to confirm with the board
- [ ] **Bank account name**: the brochure says "Believe in them Halfway house ltd". The site shows "Believe in Them Halfway House Ltd." Confirm the exact name the bank uses, and re-check account number 2110070865 (Site Settings > Donation Details).
- [ ] **EMMC giving**: confirm with EMMC that gifts made under the designation "Belize: Halfway House Ministry" reach Believe in Them, and whether EMMC issues receipts (the site makes no tax or receipt claims).
- [ ] **Board photos** were cut from the brochure screenshot, so they are small and a little soft. Send the original photos (square, at least 400 x 400 px) and replace them in the CMS (Our Story > Board Members).
- [ ] **Logo**: the header uses a redrawn copy of the house icon (`assets/images/logos/logo-mark.svg`). If the designer has the original logo file (SVG or PNG with transparent background), send it.
- [ ] **More photos**: only one facility photo exists. Photos of the inside, the porch, volunteers or work days would make the pages richer. Only use photos of residents with their written permission.
- [ ] **"What We Provide" card descriptions** on the Homepage were written from the brochure wording (one sentence each). Edit them if the board wants different wording.
- [ ] **Who the house serves**: the brochure says "more men". Confirm whether the house is for men only, and whether to add details such as how to apply or refer someone, house rules, or length of stay.
- [ ] **Full street address**: the site shows only "Louisville, Corozal District, Belize". Decide whether the full address should be public (residents' privacy).
- [ ] **Registered status / NGO / tax-deductible**: the design mockups mentioned these, but they are NOT on the site because they were not confirmed. Add only if true and documented.
- [ ] **Workshop, furniture, plants, "hire a graduate"**: these mockup ideas were left out because they are not current programs. Add pages later if they start.
- [ ] **Facebook or other social pages**: none known. Add them in Site Settings > Footer > Social Media Links.

## Accounts and setup (done by the owner; never paste secrets in chat or commit them)
- [ ] Push the code to GitHub `bitministrybz-cmd/BIT` (main branch)
- [ ] Settings > Pages > Source: **GitHub Actions**; Settings > Actions > General > Workflow permissions: **Read and write**
- [ ] Verify believeinthem.org in GitHub account Settings > Pages; set Custom domain in the repo's Settings > Pages
- [ ] Namecheap DNS: 4 A records, `www` CNAME to `bitministrybz-cmd.github.io.`, verification TXT; parking records removed
- [ ] Enforce HTTPS
- [ ] Cloudflare Worker deployed (`worker/index.js`); GitHub OAuth App created; Worker variables + secret set
- [ ] Put the Worker address in `admin/config.yml` (`base_url`) and push
- [ ] EmailJS service + template created; IDs entered in Site Settings > Contact Form Service; allowed origin set to believeinthem.org
