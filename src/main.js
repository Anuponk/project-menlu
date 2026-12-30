import {startGameScreen} from "./ui/game-screen.js";
import {browserLocalePreference} from "./ui/i18n.js";
import {legacyAdminRedirect} from "./ui/legacy-admin-route.js";

let storage, tabStorage;
try { storage=window.localStorage; } catch { /* The current session can still use the selector. */ }
try { tabStorage=window.sessionStorage; } catch { /* The launch hint still works. */ }
// #1343: the opening hold knows that the shell begins, then that it started.
window.lumenBoot?.begin();
const localePreference=browserLocalePreference({storage,navigator,location,sessionStorage:tabStorage});
function start(){
 startGameScreen({localePreference,previewDay:window.lumenSeasonalPreview});
 window.lumenBoot?.started();
}
// #1566: the former administration route opens Cockpit Central; the game does not start.
const adminRoute=legacyAdminRedirect(location);
if(adminRoute)location.replace(adminRoute);
// #1571: German, Italian and Portuguese wait for their own catalogue; French, English and
// Spanish start at once, as before. An unreachable catalogue starts the game in English.
else if(localePreference.loading())localePreference.loading().then(start);
else start();
