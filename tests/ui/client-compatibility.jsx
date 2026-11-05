import React from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { ClientCompatibilityNotice } from '../../src/components/ClientCompatibilityNotice';
import { CLIENT_UPGRADE_EVENT } from '../../src/lib/clientCompatibility';

createRoot(document.getElementById('root')).render(<>
  <main className="p-6"><h1>합성 화면 검증</h1><button className="min-h-12" onClick={() => window.dispatchEvent(new Event(CLIENT_UPGRADE_EVENT))}>업데이트 응답 재현</button></main>
  <ClientCompatibilityNotice />
</>);
