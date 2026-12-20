import { createRoot } from 'react-dom/client';
import { lazy, Suspense } from 'react';
import App from './App';
import './fonts.css';
import './index.css';
import './components/design.css';

const ReceivedCard = lazy(() => import('./components/ShareCard').then(m => ({ default: m.ReceivedCard })));
const root = createRoot(document.getElementById('root')!);

function renderRoute() {
  root.render(location.hash.startsWith('#gabon=')
    ? <Suspense fallback="Gabon Studio…"><ReceivedCard key={location.hash} /></Suspense>
    : <App />);
}
window.addEventListener('hashchange', renderRoute);
renderRoute();
