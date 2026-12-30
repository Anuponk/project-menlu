// #1566: the former in-game administration route (/admin/analytics, kept in
// activity and alert mails and old bookmarks) now opens Cockpit Central. The
// section and period move as they are; Cockpit Central maps the former sections
// to its views, checks the session and the capability, and refuses everyone else.
export function legacyAdminRedirect(location) {
  if (!/^\/admin\/analytics\/?$/.test(location?.pathname || '')) return null;
  return '/admin/' + (location.search || '');
}
