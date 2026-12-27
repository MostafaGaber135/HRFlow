// Thrown by a page's guard when the server did not answer, so nobody knows who is signed in; the router then shows
// "Couldn't reach the server" with a way to try again (route-problem-pages.tsx).
export class NoAnswerError extends Error {
  constructor() {
    super('The server did not answer');
    this.name = 'NoAnswerError';
  }
}
