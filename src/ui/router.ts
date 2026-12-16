import { useEffect, useState } from 'react';

export const ROUTES = [
  'home',
  'new',
  'handover',
  'turn',
  'confirm',
  'board',
  'final',
  'archive',
  'game',
  'groups',
  'join',
  'import',
  'settings',
  'stats',
  'table'
] as const;
export type RouteName = (typeof ROUTES)[number];

export interface Route {
  name: RouteName;
  arg?: string;
  sub?: string;
}

/** A path the app can navigate to: '' (home), a route name, or a route name with arguments. */
export type Path = '' | RouteName | `${RouteName}/${string}`;

const isRoute = (s: string | undefined): s is RouteName => !!s && (ROUTES as readonly string[]).includes(s);

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const name = parts[0] ?? 'home';
  // an unknown screen name falls back to Home with no arguments
  if (!isRoute(name)) return { name: 'home' };
  return { name, arg: parts[1], sub: parts[2] };
}

export function navigate(path: Path, replace = false): void {
  const target = '#/' + path.replace(/^\//, '');
  if (replace) history.replaceState(null, '', target);
  else location.hash = target;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export const APP_NAME = 'Dices with Friends';

/** "Archive · Dices with Friends"; Home's heading is the app name itself. */
export const screenTitle = (heading?: string | null): string => (heading && heading !== APP_NAME ? `${heading} · ${APP_NAME}` : APP_NAME);

/**
 * After a screen change, name the new screen in the page title and move focus to its heading,
 * so screen readers announce it and keyboard focus is not left on a button that has gone.
 */
export function announceScreen(root: HTMLElement | null): void {
  if (!root) return;
  const heading = root.querySelector<HTMLElement>('h1, [data-screen-title]');
  const text = heading?.textContent?.trim();
  document.title = screenTitle(text);
  const target = heading ?? root.querySelector<HTMLElement>('.screen');
  if (!target || target.contains(document.activeElement)) return;
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
}
