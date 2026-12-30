import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ProjectScreenshot } from '../../data/portfolio.data';

@Component({
  selector: 'app-project-gallery',
  templateUrl: './project-gallery.html',
  styleUrl: './project-gallery.scss',
})
export class ProjectGallery {
  readonly screenshots = input.required<readonly ProjectScreenshot[]>();
  readonly name = input.required<string>();
  readonly page = signal(0);
  readonly pages = computed(() => Math.ceil(this.screenshots().length / 2));
  readonly visible = computed(() => this.screenshots().slice(this.page() * 2, this.page() * 2 + 2));
  readonly enlarged = signal<number | null>(null);
  readonly enlargedShot = computed(() => {
    const index = this.enlarged();
    return index === null ? null : this.screenshots()[index];
  });
  private readonly viewer = viewChild.required<ElementRef<HTMLDialogElement>>('viewer');
  private readonly preview = viewChild.required<ElementRef<HTMLElement>>('preview');
  private readonly injector = inject(Injector);

  step(direction: number) {
    const count = this.pages();
    this.page.update((page) => (page + direction + count) % count);
  }

  enlarge(index: number) {
    this.enlarged.set(index);
    this.viewer().nativeElement.showModal();
  }

  stepEnlarged(direction: number) {
    const count = this.screenshots().length;
    this.enlarged.update((index) => ((index ?? 0) + direction + count) % count);
  }

  /** Returns to the screenshot that was last enlarged, which may be on another page by now. */
  closed() {
    const index = this.enlarged() ?? 0;
    this.page.set(Math.floor(index / 2));
    this.enlarged.set(null);
    afterNextRender(
      () => this.preview().nativeElement.querySelectorAll('button')[index % 2]?.focus(),
      { injector: this.injector },
    );
  }
}
