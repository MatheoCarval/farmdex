import { DEFAULT_SERVER_ID, serverById } from '@farmdex/schema';

export function App() {
  const server = serverById(DEFAULT_SERVER_ID);
  return (
    <div
      style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 720, margin: '0 auto', padding: 24 }}
    >
      <header>
        <h1>Farmdex</h1>
        <p>Où farmer dans Dofus 3, et combien ça rapporte vraiment.</p>
      </header>
      <main>
        <p>
          Site en construction (phase 0). Serveur par défaut : <strong>{server.name}</strong>.
        </p>
      </main>
      <footer style={{ marginTop: 48, fontSize: 13, color: '#555' }}>
        <p>
          Farmdex est un site de fan gratuit et non commercial,{' '}
          <strong>non affilié à Ankama</strong>. Dofus est une marque d'Ankama ; certaines
          illustrations sont la propriété d'Ankama Studio et de Dofus, tous droits réservés.
        </p>
        <p>
          Données de jeu extraites par{' '}
          <a href="https://github.com/dofusdude/dofus3-main">dofusdude</a> (GPL-3.0).
        </p>
      </footer>
    </div>
  );
}
