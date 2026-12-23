import '@fontsource/lilita-one/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-900.css';
import './ui/table.css';
import './ui/app.css';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { load } from './data/store';
import { startSync } from './data/sync';
import { Home } from './ui/Home';
import { useRoute } from './ui/nav';
import { NewGame } from './ui/NewGame';
import { Players } from './ui/Players';
import { History, PastGame, Stats } from './ui/Records';
import { Table } from './ui/Table';

function App() {
  const route = useRoute();
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW();
  const [update] = useState(() => () => void updateServiceWorker(true));
  if (route === 'game') return <Table />;
  if (route === 'new' || route === 'new/seats') return <NewGame placing={route === 'new/seats'} />;
  if (route === 'players') return <Players />;
  if (route === 'history') return <History />;
  if (route.startsWith('history/')) return <PastGame key={route} id={route.slice(8)} />;
  if (route === 'stats') return <Stats />;
  return <Home update={ready ? update : null} />;
}

await load();
startSync();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
