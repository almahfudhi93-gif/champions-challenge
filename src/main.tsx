import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/cairo/wght.css';
import '@fontsource/lalezar/arabic-400.css';
import '@fontsource/lalezar/latin-400.css';
import './styles.css';
import App from './App';
import { initPwa } from './lib/pwa';

class Boundary extends Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) {
    return { err };
  }
  render() {
    if (this.state.err)
      return (
        <div className="page center">
          <h2>حدث خطأ غير متوقع</h2>
          <p className="muted">{this.state.err.message}</p>
          <button className="btn gold" onClick={() => { location.hash = '#/'; location.reload(); }}>إعادة التحميل</button>
        </div>
      );
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <App />
    </Boundary>
  </StrictMode>
);

initPwa();
