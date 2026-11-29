// Estado global de la app: marca activa y navegación.
// Siempre hay una marca elegida (ya no existe la vista «Todas»): si la guardada no existe, se usa la primera activa.
import { settings } from './settings.js';
import { store } from './store.js';
import { emit } from './events.js';

export const app = {
  get brandId() {
    const b = settings.get('currentBrand');
    const active = app.activeBrands();
    if (b && active.some((x) => x.id === b)) return b;
    return active[0]?.id || '';
  },
  setBrand(id) { settings.set({ currentBrand: id }); emit('brand', id); },
  brand() { return store.get('brands', app.brandId) || null; },
  activeBrands() { return store.all('brands').filter((b) => b.status !== 'archivada').sort((a, b) => a.name.localeCompare(b.name)); },
};

export function go(path) { if (location.hash !== `#${path}`) location.hash = path; else window.dispatchEvent(new HashChangeEvent('hashchange')); }
