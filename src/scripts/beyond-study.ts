/** Shared by the studies under /beyond/: depth, surface and texture. */
import { initDepthStudy } from './depth-study';
import { initDepthScrub } from './depth-scrub';

function start(): void {
  document.body.classList.toggle('page-beyond', /^\/beyond(\/(depth|surface|texture))?\/?$/.test(window.location.pathname));
  initDepthStudy();
  initDepthScrub();
}

start();
document.addEventListener('astro:after-swap', start);
