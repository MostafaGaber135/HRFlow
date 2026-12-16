// Links inside e-mails. They start from WEB_APP_URL only, never from a request's Host header, and carry no secret.
// An address goes after "#": browsers do not send that part, so it stays out of server logs.
export class MailLinks {
  constructor(private readonly webAppUrl: string) {}

  page(path: string): string {
    return new URL(path, this.webAppUrl).href;
  }

  pageFor(path: '/accept-invite' | '/forgot-password', email: string): string {
    return `${this.page(path)}#${encodeURIComponent(email)}`;
  }
}
