// The "Print or save as PDF" buttons on the cheat sheets and certificates.
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-print]')) {
  b.addEventListener('click', () => window.print());
}
