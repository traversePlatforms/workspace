<?php
declare(strict_types=1);
/* 12 Dec 2026: the same guide, one folder down. A workspace user's sign-in cookie is only sent to this auto/ folder (its path is <app>/auto/),
   so ../howto.php never saw it and answered 401 to approvers, editors and viewers; Matthew's own sign-in works at either address. The
   checks are the parent's, unchanged: signed in here with a role in one of this app's workspaces, else 401. */
require dirname(__DIR__) . '/howto.php';
