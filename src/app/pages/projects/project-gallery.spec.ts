import { TestBed } from '@angular/core/testing';
import { projects } from '../../data/portfolio.data';
import { ProjectGallery } from './project-gallery';

describe('Project gallery', () => {
  beforeEach(() => {
    // jsdom draws no top layer, so opening and closing only need to flip the attribute.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });

  it('enlarges a screenshot, steps through the rest and returns to the one last viewed', async () => {
    const fixture = TestBed.createComponent(ProjectGallery);
    fixture.componentRef.setInput('name', projects[0].name);
    fixture.componentRef.setInput('screenshots', projects[0].screenshots);
    await fixture.whenStable();
    const gallery: HTMLElement = fixture.nativeElement;
    const dialog = gallery.querySelector('dialog')!;
    const caption = () => dialog.querySelector('figcaption')?.textContent;

    gallery.querySelectorAll<HTMLButtonElement>('.shot')[1].click();
    await fixture.whenStable();
    expect(dialog.open).toBe(true);
    expect(caption()).toBe(projects[0].screenshots[1].alt);
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    dialog.querySelector<HTMLButtonElement>('[aria-label="Next screenshot"]')!.click();
    await fixture.whenStable();
    expect(caption()).toBe(projects[0].screenshots[3].alt);

    dialog.querySelector<HTMLButtonElement>('.close')!.click();
    await fixture.whenStable();
    expect(dialog.open).toBe(false);
    expect(gallery.querySelector('[role="status"]')?.textContent).toContain('3–4 of 6');
    expect(document.activeElement).toBe(gallery.querySelectorAll('.shot')[1]);
  });
});
