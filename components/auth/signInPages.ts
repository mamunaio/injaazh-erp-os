/** Pages before sign-in. They wear the ERP's look, unlike the pages for clients. */
export const isSignInPage = (pathname: string) =>
  ['/', '/login', '/register', '/forgot-password'].includes(pathname) || pathname.startsWith('/reset-password');
