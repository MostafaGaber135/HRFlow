// Thrown by a page's guard when the signed-in person lacks its permission; the router then shows "You don't have
// access" in the page's place (route-problem-pages.tsx). The API refuses the data regardless.
export class NoAccessError extends Error {
  constructor() {
    super('No permission for this page');
    this.name = 'NoAccessError';
  }
}
