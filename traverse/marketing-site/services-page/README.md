# Websites and growth services page (30 Nov 2026)

**PUBLIC** at https://traverseplatforms.com/services/ since 6 Dec 2026 (Matthew: "make it public"). Indexable: canonical link in the page,
no noindex meta, no folder `.htaccess` header; `services` is in the root `.htaccess` marketing-path list (`site-src/htaccess.txt`), in
sitemap.xml, and linked as "Services" in the homepage nav and footer (and the editions page's copy of them). The old private address
`/services/` is a 301 to `/services/` (rule at the top of `site-src/htaccess.txt`), so links already shared keep working.

- **Source:** `src/index.html` (+ `src/fonts.css`, `src/img/`). App pictures load from the site's own `/shots/` (already public on the homepage).
- **Build:** `node traverse/marketing-site/services-page/build-services.cjs` writes the minified copy to `dist/services/` (gitignored).
  It refuses to build if the page gets a noindex meta again, or if the visible page names a person (Cammie, Tyler, Brandon, Jen) or loads Google Fonts.
- **Upload:** `tar -C traverse/marketing-site/services-page/dist -czf - services | bash ~/jarvis/bin/sg.sh trav 'cd ~/www/traverseplatforms.com/public_html && tar xzf -'`,
  then check md5 against the server. Back up the live folder first (`~/upload-backups/`).
  After every upload run on the server `chmod 600 services/index.html` (4 Dec review): a plain 644 file is handed out by the host's
  front server, which skips `.htaccess`, so `/services/index.html` went out without the noindex header and also answered on
  links.peakpickleball.us. Owner-only, the page always goes through the rules (noindex header on both addresses, 404 on Peak's name).
- **Portfolio (17 Dec 2026):** clients by TYPE only (Matthew): "Sponsor desk for a pickleball club" and "A lawn care company" (picture with its name, logo and phone blurred, work-page/blur-lawn.cjs; no link); surgeftw.com stays named (site only). The full portfolio is /work/ (traverse/marketing-site/work-page/). The build adds the cookie-free stats tag (it had been missing) and refuses client, staff and assistant names. Earlier: Surge (site only) and the sponsor desk (30 Nov, sample data only). The desk pictures (sponsor-desk-*.webp, club name read as a sample club) come from
  `node matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs <outDir>` (throwaway desk on invented data; fails if a real desk name shows).
  The Peak website mock stays out until it is public.
- **Opened 6 Dec 2026:** old folder removed from the server (backup `~/upload-backups/traverse-public.before-services-public-20261206.tgz`); homepage, editions page, `.htaccess` and sitemap.xml uploaded with it. Homepage nav/footer come from `project/Main.dc.html` via `build-preview.cjs` -> `build-editions-page.cjs` -> `build-site.cjs`; uploaded copies are `shared/tools/minify-public.cjs` copies.
- **Take down:** delete `public_html/services/` on the server.
