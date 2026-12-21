// Production settings. "npm run build" copies this file to dist/club-management/browser/.
// It can also be edited there, or on the server after deployment, without a rebuild;
// the next build writes this copy to dist again.
(function (window) {
  window.__env = window.__env || {};
  // Backend API address, ending in /api/. Same computer as this site, on port 8091,
  // so it works with localhost, the server name and its IP address.
  window.__env.apiUrl = window.location.protocol + '//' + window.location.hostname + ':8091/api/';
  window.__env.clubName = 'Cadet College Club';
  // Front Office counter ID used when a device has not set its own (desktop: counter.ini).
  // Each device can change it on the Sales screen; that choice is kept on the device.
  window.__env.counterId = 'WEB01';
})(this);
