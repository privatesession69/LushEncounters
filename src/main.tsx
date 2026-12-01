import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import App from './App';
import './index.css';
// Preview build (--mode preview) uses an in-memory router so it works inside a hosted single-file page.
const Router = import.meta.env.MODE === 'preview' ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('root')!).render(<StrictMode><Router><App /></Router></StrictMode>);
