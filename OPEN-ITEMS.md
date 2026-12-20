# Open items (things only a person can answer or do)

Tick or delete each line when it is resolved. Nothing on the site was invented: anything not in the brochure is listed here instead.

## Content to confirm with the board
- [ ] **Bank account name**: the brochure says "Believe in them Halfway house ltd". The site shows "Believe in Them Halfway House Ltd." Confirm the exact name the bank uses, and re-check account number 2110070865 (Site Settings > Donation Details).
- [ ] **EMMC giving**: confirm with EMMC that gifts made under the designation "Belize: Halfway House Ministry" reach Believe in Them, and whether EMMC issues receipts (the site makes no tax or receipt claims).
- [ ] **Board photos** were cut from the brochure screenshot, so they are small and a little soft. Send the original photos (portrait or square, at least 600 px wide) and replace them in the CMS (Our Board > Board Members).
- [ ] **Logo**: the header uses a redrawn copy of the house icon (`assets/images/logos/logo-mark.svg`). If the designer has the original logo file (SVG or PNG with transparent background), send it.
- [ ] **More photos**: only one facility photo exists. Photos of the inside, the porch, volunteers or work days would make the pages richer. Only use photos of residents with their written permission.
- [ ] **"What We Provide" card descriptions** on the Homepage were written from the brochure wording (one sentence each). Edit them if the board wants different wording.
- [ ] **Who the house serves**: the brochure says "more men". Confirm whether the house is for men only, and whether to add details such as how to apply or refer someone, house rules, or length of stay.
- [ ] **Full street address**: the site shows only "Louisville, Corozal District, Belize". Decide whether the full address should be public (residents' privacy).
- [ ] **Tax-deductible**: not claimed anywhere on the site (the Terms of Use say so). Add only if true and documented. (NGO registration in 2025 is now on About Us, as confirmed by the owner.)
- [x] **Furniture, agriculture, hiring residents**: now on Our Products and Get Involved, as confirmed by the owner.
- [ ] **Facebook or other social pages**: none known. Add them in Site Settings > Footer > Social Media Links.

## New pages (added December 2026): placeholders to fill in
Every placeholder on the site starts with **[Placeholder** or **[Sample**, so you can find them all by searching for "[" in the CMS.
- [ ] **NGO registration**: About Us says only "registered as an NGO in Belize in 2025, in accordance with the Non-Governmental Organisations Act". When you have the exact date (and number, if you want it public), add it in About Us > Registered NGO Box.
- [ ] **Board bios**: one short bio (2 to 3 sentences) per board member (Our Board > Board Members). Send the new portrait photos too; they will show in the circles.
- [ ] **Office hours**: days, hours and a visiting note (Contact > Office Hours). Not copied from EMMC on purpose.
- [ ] **Products photos**: Agriculture has 3 photos (nursery, papaya, cilantro); still needed: custom furniture, masonry and welding (grills, metalwork) photos (Our Products > each area > Gallery). Until then each shows a "photo coming soon" tile.
- [ ] **Book** (Resource Center > Books): cover, title and author are in. The short description is left empty on purpose; add one later if wanted. You also mentioned a second book (your husband's): send its link and cover to add a card.
- [x] **Documentary**: Belize Watch, August 18, 2026, with the owner's sentence. Add more videos by pasting their YouTube links.
- [ ] **Partners & Supporters page** (/partners/): add how Edenthal Church helps, anything more for EMMC, logos or photos (they show as initials until then), and more partners. Name people only the way they agreed to be shown.
- [ ] **Get Involved photos** (Get Involved > Helping in Action): 3 photos for each way to help (training, employing, volunteering, church partners). Ask people before using their photos.
- [ ] **Gallery page photos** (/gallery/, Gallery > Photo Groups): Woodworking, Masonry, Welding, Events, Community Building and Journey to Freedom are waiting for photos. A group with more than 3 photos changes every few seconds and gets a View all button. Ask residents before using their photos.
- [ ] **Produce**: the Agriculture section says residents grow much of their own food. Confirm whether produce is also sold before saying so.
- [ ] **Custom furniture**: the page says "we take custom orders". Confirm, and decide whether to mention prices or delivery.
- [ ] **Events**: delete the sample event and add real ones (Events & Gallery > Events), each with its date, description and photos.
- [ ] **Resource Center**: upload the brochure PDF and write and upload the referral guide; list visiting trainers and counselors only with their permission.
- [ ] **Opportunities**: none listed, so the page shows "no open positions right now". Add roles in Get Involved > Opportunities when there are any.
- [ ] **"What guides us"** on Our Mission (second chances, dignity, faith, work and responsibility) was written from the brochure's tone. Have the board confirm or edit it.
- [ ] **Give in Kind** says the house, solar panels and furniture were all donated. Confirm the wording is accurate, and consider adding a "what we need right now" list.
- [ ] **Privacy Policy and Terms of Use** are standard starting texts for a small NGO in Belize. Have them reviewed by a lawyer or advisor in Belize before relying on them, and update the "Last updated" line after any change.

## Accounts and setup (done by the owner; never paste secrets in chat or commit them)
- [ ] Push the code to GitHub `bitministrybz-cmd/BIT` (main branch)
- [ ] Settings > Pages > Source: **GitHub Actions**; Settings > Actions > General > Workflow permissions: **Read and write**
- [ ] Verify believeinthem.org in GitHub account Settings > Pages; set Custom domain in the repo's Settings > Pages
- [ ] Namecheap DNS: 4 A records, `www` CNAME to `bitministrybz-cmd.github.io.`, verification TXT; parking records removed
- [ ] Enforce HTTPS
- [ ] After the domain is attached, check the site at **believeinthem.org** (it also works at bitministrybz-cmd.github.io/BIT/ until then; only the 404 page needs the real domain for its styles)
- [ ] Cloudflare Worker deployed (`worker/index.js`); GitHub OAuth App created; Worker variables + secret set
- [ ] Put the Worker address in `admin/config.yml` (`base_url`) and push
- [ ] EmailJS service + template created; IDs entered in Site Settings > Contact Form Service; allowed origin set to believeinthem.org
