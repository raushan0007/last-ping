import './style.css';
import { App } from './ui/app';
import { startupMap } from './ui/mapPreference';

// ?seed=finals gives every player the same waves. ?map=skydock picks a map over the saved choice.
const query = new URLSearchParams(location.search);
const soak = query.has('soak');
const app = new App({
  map: startupMap(query.get('map'), query.has('map')),
  eventSeed: query.get('seed'),
  speed: soak ? Math.max(1, Math.min(40, Number(query.get('soak')) || 1)) : 1,
});
if (soak) Object.assign(window, { lastPing: app });

if ('serviceWorker' in navigator && import.meta.env.PROD && location.protocol === 'https:') {
  void navigator.serviceWorker.register('./sw.js').catch(() => {});
}
