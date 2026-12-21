# Going back to an earlier version

Nothing on this website is ever lost. Every save is kept, and every publish is kept as a dated snapshot.
Going back never deletes anything: it saves the older version again as a new version, so you can always
undo a roll back too.

## One page went wrong (most common)

1. Open the page on believeinthem.org while you are logged in to the editor.
2. Click **Edit this page** (bottom left), then **History** in the dark bar at the bottom.
3. You see every save of that page: when, who, and **What changed** (the words before and after).
4. Press **Restore** next to the version you want. The live page shows it again in about 1 to 2 minutes.

## The whole site went wrong

Every time the site is published, a snapshot is saved, named with the Belize date and time it went
live, for example `site-2026-12-21-2015` (21 December 2026 at 8:15 PM).

1. On GitHub, open the BIT repository and click **Tags** (next to Branches) to see the snapshots.
   Pick the last one from before things went wrong and copy its name.
2. Click **Actions**, then **Build and deploy to Pages** on the left, then **Run workflow** (right side).
3. Paste the snapshot name into the box and press the green **Run workflow** button.
4. In about 1 to 2 minutes the whole site (every page, text and photo) is back the way it was at that
   snapshot. To undo the roll back, do the same with a newer snapshot name.

The roll back leaves the publishing setup itself (the `.github` folder) as it is.
