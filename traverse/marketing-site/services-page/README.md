# Websites and growth services page (30 Nov 2026)

**PRIVATE** at https://traverseplatforms.com/services-8ff344/ until Matthew says "open it". No sign-in code: the folder name is
the lock. noindex meta, `X-Robots-Tag` from the folder's `.htaccess` (and the site's own rule for non-marketing paths). Not in
sitemap.xml, robots.txt, the homepage or any nav.

- **Source:** `src/index.html` (+ `src/fonts.css`, `src/img/`). App pictures load from the site's own `/shots/` (already public on the homepage).
- **Build:** `node traverse/marketing-site/services-page/build-services.cjs` writes the minified copy to `dist/services-8ff344/` (gitignored).
  It refuses to build without the noindex meta, or if the visible page names a person (Cammie, Tyler, Brandon, Jen) or loads Google Fonts.
- **Upload:** `tar -C traverse/marketing-site/services-page/dist -czf - services-8ff344 | bash ~/jarvis/bin/sg.sh trav 'cd ~/www/traverseplatforms.com/public_html && tar xzf -'`,
  then check md5 against the server. Back up the live folder first once it exists (`~/upload-backups/`).
  After every upload run on the server `chmod 600 services-8ff344/index.html` (4 Dec review): a plain 644 file is handed out by the host's
  front server, which skips `.htaccess`, so `/services-8ff344/index.html` went out without the noindex header and also answered on
  links.peakpickleball.us. Owner-only, the page always goes through the rules (noindex header on both addresses, 404 on Peak's name).
- **Portfolio:** Surge (site only) and Peak's sponsor desk (30 Nov, Matthew's OK; SAMPLE data only) are in. The desk pictures come from
  `node matthew/peak-pickleball-sponsorship/tests/portfolio-shots.mjs` (throwaway desk on invented data; fails if a real desk name shows).
  The Peak website mock stays out until it is public.
- **To open it:** move to a plain path (e.g. `/services/`), drop the noindex meta and the folder `.htaccess` header, add it to sitemap.xml, the
  root `.htaccess` marketing-path list (`site-src/htaccess.txt`) and the homepage nav/footer. Only on his word.
- **Take down:** delete `public_html/services-8ff344/` on the server.
