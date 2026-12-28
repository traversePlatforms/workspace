#!/bin/bash
# Sponsor fulfillment's hourly run (28 Dec 2026): reminders on the due day and J.A.R.V.I.S. flags for hand-offs 3 days late (public/run.php).
# Started by the cloud computer's timer fulfill-tick.timer (this folder). Prints one line.
exec < /dev/null
bash "$HOME/jarvis/bin/sg.sh" trav 'php ~/www/traverseplatforms.com/public_html/fulfill-7ac602/run.php'
