// Deterministic scenes for screenshots: ?demo=<name>.
import type { App } from './app';

export function runDemo(app: App, name: string) {
  const { stage, st } = app;
  stage.manual = true;
  switch (name) {
    case 'bench': stage.advance(1.5); break;
    case 'card': document.body.classList.add('clean'); stage.advance(1.5); break;
    case 'probe': app.setZoom('probe', false); stage.advance(2.5); break;
    case 'open': st.set((s) => { s.explode = true; }, 'ui'); stage.advance(2.5); break;
    case 'crystal': app.setTab('inside'); app.setZoom('crystal', false); stage.advance(0.5); break;
    case 'crystal-settled': app.setTab('inside'); app.setZoom('crystal', false); stage.advance(4); break;
    case 'crystal-p': app.setTab('inside'); st.setSample('pge'); app.setZoom('crystal', false); stage.advance(4); break;
    case 'measure': app.setTab('measure'); for (const c of [0.5, 1, 1.5, 2, 2.5]) { st.set((s) => { s.Icoil = c; }); st.record(); } stage.advance(1); break;
    case 'hot': app.setTab('inside'); st.setSample('pge'); st.set((s) => { s.T = 420; }); stage.advance(1); break;
    case 'copper': st.setSample('cu'); stage.advance(1); break;
    default: stage.advance(1);
  }
  stage.advance(0.05);
  app.frozen = true; stage.manual = false; stage.wake(3);
  document.title += ' [ready]';
}
