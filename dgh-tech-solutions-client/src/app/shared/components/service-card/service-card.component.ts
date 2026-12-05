import { Component, Input } from '@angular/core';
import { Service } from '../../../core/models';

@Component({
  selector: 'app-service-card',
  standalone: true,
  template: `
    <article class="service-card">
      @if (service.imageUrl) {
        <div class="card-thumb">
          <img [src]="service.imageUrl" [alt]="service.title" loading="lazy" />
        </div>
      }
      <div class="card-body">
        @if (!service.imageUrl) {
          <div class="icon" aria-hidden="true">{{ service.icon || '⚙️' }}</div>
        }
        <h3>{{ service.title }}</h3>
        <p>{{ service.shortDescription }}</p>
        @if (service.fullDescription) {
          <p class="full">{{ service.fullDescription }}</p>
        }
      </div>
    </article>
  `,
  styles: [`
    .service-card {
      background:#fff; border-radius:16px; border:1px solid var(--clr-border);
      overflow:hidden; transition:box-shadow .25s,transform .25s,border-color .25s; height:100%;
      display:flex; flex-direction:column;
    }
    .service-card:hover { box-shadow:var(--shadow-lg); transform:translateY(-6px); border-color:transparent; }
    .card-thumb { height:180px; overflow:hidden; flex-shrink:0; }
    .card-thumb img { width:100%; height:100%; object-fit:cover; transition:transform .4s ease; }
    .card-thumb:hover img { transform:scale(1.05); }
    .card-body { padding:1.75rem; display:flex; flex-direction:column; gap:.75rem; flex:1; }
    .icon { font-size:1.75rem; line-height:1; width:56px; height:56px; border-radius:14px; background:#e8f0fe; display:flex; align-items:center; justify-content:center; }
    h3 { font-size:1.2rem; font-weight:700; color:var(--clr-ink); margin:0; letter-spacing:-.015em; }
    p { color:var(--clr-text-sub); font-size:.95rem; line-height:1.6; margin:0; }
    .full { color:var(--clr-text-muted); font-size:.875rem; line-height:1.5; margin:0; }
  `],
})
export class ServiceCardComponent {
  @Input({ required: true }) service!: Service;
}
