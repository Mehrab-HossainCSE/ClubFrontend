// Runtime settings for the development server (npm start).
// The production build uses settings/production/web.settings.js instead.
(function (window) {
  window.__env = window.__env || {};
  window.__env.apiUrl = 'http://localhost:5230/api/';
  window.__env.clubName = 'Cadet College Club';
  // Front Office counter ID used when a device has not set its own (desktop: counter.ini).
  // Each device can change it on the Sales screen; that choice is kept on the device.
  window.__env.counterId = 'WEB01';
})(this);
