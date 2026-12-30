import {startGameScreen} from "./ui/game-screen.js";
import {browserLocalePreference,preparedLanguagesRequested} from "./ui/i18n.js";
import {legacyAdminRedirect} from "./ui/legacy-admin-route.js";

let storage, tabStorage;
try { storage=window.localStorage; } catch { /* The current session can still use the selector. */ }
try { tabStorage=window.sessionStorage; } catch { /* The launch hint still works. */ }
// #1343: the opening hold knows that the shell begins, then that it started.
window.lumenBoot?.begin();
function start(){
 startGameScreen({
  localePreference:browserLocalePreference({storage,navigator,location,sessionStorage:tabStorage}),
  previewDay:window.lumenSeasonalPreview,
 });
 window.lumenBoot?.started();
}
// #1566: the former administration route opens Cockpit Central; the game does not start.
const adminRoute=legacyAdminRedirect(location);
if(adminRoute)location.replace(adminRoute);
// #1530: the languages being prepared exist on a local test server only (?langues=recette).
// Everywhere else the game starts at once, without this module.
else if(preparedLanguagesRequested({location,sessionStorage:tabStorage}))
 // Template literal on purpose: sw.js follows quoted imports, and this file is never published.
 import(`../recette/langues/index.js`).then(module=>module.installPreparedLocales()).catch(()=>{}).then(start);
else start();
