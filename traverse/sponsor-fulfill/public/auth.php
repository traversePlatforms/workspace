<?php
/* Who may use Sponsor fulfillment: Matthew only, through his one sign-in (owner-signin/owner.php ownAnchor: his passkey on the Traverse home,
   his Peak app sign-in, or his J.A.R.V.I.S. sign-in). The app has no accounts or codes of its own. */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }

function fxOwnerLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = fxEnv('FULFILL_OWNER') ?: fxSite() . '/owner-signin/owner.php';
    if (!function_exists('ownAnchor') && is_file($f)) require_once $f;
    return $ok = function_exists('ownAnchor');
}
/** the anchor that lets Matthew in, or null */
function fxSignedIn(): ?string {
    if (!fxOwnerLib()) return null;
    if (function_exists('ownViewAsHeader') && ownViewAsHeader() !== '') return null;   /* never through someone else's eyes */
    return ownAnchor('fulfill');
}
