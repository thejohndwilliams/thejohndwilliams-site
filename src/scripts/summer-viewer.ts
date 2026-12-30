// One photograph on a clean sheet of paper. Left, right, the arrow keys or a
// swipe turn to the next; Escape or Close goes back to where the reader was.
const box = document.querySelector<HTMLDialogElement>('.viewer')!;
const all = [...document.querySelectorAll<HTMLAnchorElement>('[data-in-order]')];
const img = box.querySelector('img')!, avif = box.querySelector('source')!;
const [name, year] = [box.querySelector('.viewer__say b')!, box.querySelector('.viewer__say span')!];
let at = 0;

const show = (i: number) => {
  at = (i + all.length) % all.length;
  const d = all[at].dataset;
  avif.srcset = d.avif!;
  img.sizes = '100vw';
  img.srcset = d.webp!;
  img.alt = d.alt!;
  name.textContent = d.name!;
  year.textContent = d.year!;
  img.decode().catch(() => {}).then(() => box.classList.remove('is-turning'));
};
const turn = (by: number) => { box.classList.add('is-turning'); setTimeout(() => show(at + by), 260); };

document.addEventListener('click', (e) => {
  const from = (e.target as Element).closest<HTMLAnchorElement>('[data-view]');
  if (!from || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  box.classList.add('is-turning');
  box.showModal();
  show(all.findIndex((a) => a.dataset.view === from.dataset.view));
});
box.addEventListener('click', (e) => {
  const by = (e.target as Element).closest<HTMLElement>('[data-step]')?.dataset.step;
  if (by) turn(Number(by));
  else if ((e.target as Element).closest('.viewer__close')) box.close();
});
box.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') turn(1); if (e.key === 'ArrowLeft') turn(-1); });
let x = 0;
box.addEventListener('touchstart', (e) => { x = e.changedTouches[0].clientX; }, { passive: true });
box.addEventListener('touchend', (e) => {
  const d = e.changedTouches[0].clientX - x;
  if (Math.abs(d) > 40) { e.preventDefault(); turn(d < 0 ? 1 : -1); }
});
