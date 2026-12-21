// environment.prod.ts — swapped in by the `production` configuration (fileReplacements).
// Both branches build this same file, so the API is picked by the domain the dashboard is
// opened on: the test domain talks to staging, every other domain to production.
const STAGING_HOSTS = ["staging-dashboard.odelsalonplus.com"];
const isStaging = STAGING_HOSTS.includes(window.location.hostname);

export const environment = {
  production: true,
  apiUrl: isStaging
    ? "https://staging-api.odelsalonplus.com/api/v1"
    : "https://api.odelsalonplus.com/api/v1",
  useMock: false,
  showDesignSystem: false,
};
