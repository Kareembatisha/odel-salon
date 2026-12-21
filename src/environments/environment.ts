// environment.ts — used by `ng serve` / development builds.
export const environment = {
  production: false,
  apiUrl: "https://staging-api.odelsalonplus.com/api/v1",
  /** true → repositories resolve against in-memory mock data (no backend needed). */
  useMock: true,
  /** Shows the Design System reference page under Settings. */
  showDesignSystem: true,
};
