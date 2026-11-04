import { Component, input } from '@angular/core';
const paths: Record<string, string> = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  building: 'M4 21V5l8-2v18 M12 9h8v12 M2 21h20 M7 7h2 M7 11h2 M7 15h2 M15 12h2 M15 16h2',
  users:
    'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  shield: 'M12 22s9-4 9-11V5l-9-3-9 3v6c0 7 9 11 9 11z M8 12l3 3 5-6',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  support: 'M3 14v-3a9 9 0 0 1 18 0v3 M3 11h3v7H3z M18 11h3v7h-3z M18 18a4 4 0 0 1-4 4h-3',
  arrow: 'M7 17 17 7 M7 7h10v10',
  chevron: 'm9 5 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  search: 'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  calendar: 'M4 5h16v16H4z M16 3v4 M8 3v4 M4 11h16',
  download: 'M12 3v12 m-5-5 5 5 5-5 M4 16v5h16v-5',
  plus: 'M12 5v14 M5 12h14',
  clock: 'M12 8v4l3 2 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12 M6 18 18 6',
  logout: 'M9 21H3V3h6 M9 12h12 m-5-5 5 5-5 5',
  bolt: 'm13 2-9 12h7l-1 8 10-13h-8z',
  globe:
    'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M2 12h20 M12 2a18 18 0 0 1 0 20 18 18 0 0 1 0-20',
  filter: 'M4 6h16 M7 12h10 M10 18h4',
  refresh: 'M20 7v5h-5 M4 17v-5h5 M5 8a8 8 0 0 1 13-3l2 3 M4 16l2 3a8 8 0 0 0 13-3',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  info: 'M12 11v6 M12 7h.01 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  login: 'M15 3h6v18h-6 M3 12h14 m-5-5 5 5-5 5',
  leaf: 'M20 4C7 2 1 10 6 17c8 7 16-1 14-13z M5 21 16 10',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
};
@Component({
  selector: 'eb-icon',
  host: { 'aria-hidden': 'true' },
  template:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path [attr.d]="path()"/></svg>',
  styles:
    ':host{display:inline-flex;width:20px;height:20px;flex-shrink:0}svg{width:100%;height:100%}',
})
export class Icon {
  readonly name = input('grid');
  path() {
    return paths[this.name()] ?? paths['grid'];
  }
}
