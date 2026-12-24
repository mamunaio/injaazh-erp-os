/** Sign-in and client-facing pages: no menu, no ERP look. */
export function isPublicPage(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname.startsWith('/reset-password') ||
    pathname === '/proposal' ||
    pathname.startsWith('/proposal/') ||
    (pathname.startsWith('/requirements/') && !pathname.startsWith('/requirements/create') && !pathname.includes('/edit')) ||
    pathname.startsWith('/requirement/') ||
    (pathname.startsWith('/seo/') && !pathname.startsWith('/seo/create') && !pathname.includes('/manage') && !pathname.includes('/edit'))
  );
}
